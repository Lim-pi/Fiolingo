import fs from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { toNodeHandler } from "better-auth/node";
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
  app.use(express.static(staticDir, { index: false, maxAge: "1h" }));
  // Single-page app: any non-API GET falls back to index.html.
  app.get("/{*splat}", (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile(path.join(staticDir, "index.html"));
  });
}

export default app;
