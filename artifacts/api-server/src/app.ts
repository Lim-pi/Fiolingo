import fs from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { toNodeHandler } from "better-auth/node";
import { and, eq } from "drizzle-orm";
import { db, languagesTable } from "@workspace/db";
import router from "./routes";
import { logger } from "./lib/logger";
import { auth, AUTH_BASE_PATH } from "./lib/auth";
import { authMiddleware } from "./middlewares/authMiddleware";

const app: Express = express();

// Render (and most hosts) terminate HTTPS in front of the app; trust their
// X-Forwarded-* headers so req.protocol and secure cookies are correct.
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors({ credentials: true, origin: true }));

// Better Auth reads the raw request itself, so it must be mounted before the
// body parsers below.
app.all(`${AUTH_BASE_PATH}/*splat`, toNodeHandler(auth));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(authMiddleware);

app.use("/api", router);

// In production one server hosts both the API and the built web app.
const staticDir = path.resolve(
  process.cwd(),
  process.env.STATIC_DIR ?? "artifacts/conlang-app/dist/public",
);

if (fs.existsSync(path.join(staticDir, "index.html"))) {
  // The service worker must always be revalidated so updates reach installed copies.
  app.get("/sw.js", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Service-Worker-Allowed", "/");
    res.type("application/javascript").sendFile(path.join(staticDir, "sw.js"));
  });
  app.use(express.static(staticDir, { index: false, maxAge: "1h" }));
  // Single-page app: any non-API GET falls back to index.html.
  const indexHtml = fs.readFileSync(path.join(staticDir, "index.html"), "utf8");
  const esc = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // Link previews (chat apps, social sites) don't run JavaScript, so a public language's
  // page gets its own title and description written into the HTML.
  app.get("/languages/:id", async (req, res, next) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      next();
      return;
    }
    try {
      const [lang] = await db
        .select({ name: languagesTable.name, description: languagesTable.description })
        .from(languagesTable)
        .where(and(eq(languagesTable.id, id), eq(languagesTable.isPublic, true)));
      if (!lang) {
        next();
        return;
      }
      const title = `${lang.name} · Fiolingo`;
      const desc = (lang.description?.trim() || `Practice ${lang.name} on Fiolingo, with spaced repetition.`).slice(0, 200);
      const html = indexHtml
        .replace(/<title>.*?<\/title>/, () => `<title>${esc(title)}</title>`)
        .replace(/(<meta (?:name="description"|property="og:title"|property="og:description"|name="twitter:title"|name="twitter:description") content=")[^"]*(")/g, (_m, a, b) => a + "@@" + b);
      // Fill the placeholders in order: description, og:title, og:description, twitter:title, twitter:description.
      const values = [desc, title, desc, title, desc];
      let i = 0;
      res.type("html").send(html.replace(/@@/g, () => esc(values[i++] ?? "")));
    } catch {
      next();
    }
  });

  app.get("/{*splat}", (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile(path.join(staticDir, "index.html"));
  });
}

export default app;
