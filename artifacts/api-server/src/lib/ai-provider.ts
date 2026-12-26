import { and, eq, sql } from "drizzle-orm";
import { aiUsageTable, db } from "@workspace/db";

/*
 * Thin Gemini client plus a per-user daily allowance.
 * Personal keys (sent per request) are the default. A shared server key is used only with AI_SHARED=on,
 * plus GEMINI_API_KEY and/or MISTRAL_API_KEY; GEMINI_MODEL is optional.
 * AI_DAILY_LIMIT (optional, default 20 requests per user per UTC day).
 */

export type Provider = "mistral" | "gemini";
export type UserKey = { provider: Provider; key: string };

const serverKey = (p: Provider) => (p === "mistral" ? process.env.MISTRAL_API_KEY : process.env.GEMINI_API_KEY);

/**
 * The provider the server itself pays for. Off unless AI_SHARED=on: a shared free key can break the
 * provider's terms (Google, for one, only allows paid use for apps with users in the EEA, UK and
 * Switzerland), so by default everyone brings their own key.
 */
export function serverProvider(): Provider | null {
  if (process.env.AI_SHARED !== "on") return null;
  const wanted = process.env.AI_PROVIDER;
  if ((wanted === "mistral" || wanted === "gemini") && serverKey(wanted)) return wanted;
  if (serverKey("mistral")) return "mistral";
  if (serverKey("gemini")) return "gemini";
  return null;
}
export const aiAvailable = () => serverProvider() !== null;

/** Read an optional personal key from request headers (never stored or logged). */
export function userKeyFrom(headers: Record<string, unknown>): UserKey | null {
  const provider = headers["x-ai-provider"];
  const key = headers["x-ai-key"];
  if ((provider !== "mistral" && provider !== "gemini") || typeof key !== "string") return null;
  const k = key.trim();
  return /^[\w.\-]{8,200}$/.test(k) ? { provider, key: k } : null;
}

export const dailyLimit = () => {
  const n = Number(process.env.AI_DAILY_LIMIT);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 20;
};
const today = () => new Date().toISOString().slice(0, 10);

export async function usedToday(userId: string): Promise<number> {
  const [row] = await db
    .select({ count: aiUsageTable.count })
    .from(aiUsageTable)
    .where(and(eq(aiUsageTable.ownerId, userId), eq(aiUsageTable.day, today())));
  return row?.count ?? 0;
}

/** Atomically use one request of today's allowance. Returns the new count, or null if used up. */
export async function takeAllowance(userId: string): Promise<number | null> {
  const limit = dailyLimit();
  const rows = await db
    .insert(aiUsageTable)
    .values({ ownerId: userId, day: today(), count: 1 })
    .onConflictDoUpdate({
      target: [aiUsageTable.ownerId, aiUsageTable.day],
      set: { count: sql`${aiUsageTable.count} + 1` },
      setWhere: sql`${aiUsageTable.count} < ${limit}`,
    })
    .returning({ count: aiUsageTable.count });
  return rows[0]?.count ?? null;
}

export async function refundAllowance(userId: string): Promise<void> {
  await db
    .update(aiUsageTable)
    .set({ count: sql`GREATEST(${aiUsageTable.count} - 1, 0)` })
    .where(and(eq(aiUsageTable.ownerId, userId), eq(aiUsageTable.day, today())));
}

export class AiError extends Error {}

type GenOpts = { system: string; prompt: string; json?: boolean; maxTokens?: number };

export async function generate(opts: GenOpts, own?: UserKey | null): Promise<string> {
  const provider = own?.provider ?? serverProvider();
  const key = own?.key ?? (provider ? serverKey(provider) : undefined);
  if (!provider || !key) throw new AiError("AI is not configured on this server.");
  const run = (p: Provider, k: string) => (p === "mistral" ? mistral(opts, k) : gemini(opts, k));
  try {
    return await run(provider, key);
  } catch (err) {
    // The server's own key failed (billing, quota, bad key): try the other provider if it is configured.
    const other: Provider = provider === "mistral" ? "gemini" : "mistral";
    const otherKey = process.env.AI_SHARED === "on" ? serverKey(other) : undefined;
    if (!own && otherKey && err instanceof AiError) {
      console.error(`[ai] ${provider} failed, falling back to ${other}`);
      return run(other, otherKey);
    }
    throw err;
  }
}

function failure(provider: string, status: number, own: boolean): AiError {
  if (status === 429) return new AiError(own ? "Your AI key has hit its limit. Try again later." : "The shared AI quota is used up for now. Try again later.");
  if (status === 402)
    return new AiError(own ? "Your AI account needs a plan or credit before it can be used." : `${provider} needs an active plan on the server's account.`);
  if (status === 401 || status === 403 || status === 400)
    return new AiError(own ? "The provider rejected your API key." : `${provider} rejected the request. The server's API key may be invalid.`);
  if (status === 404) return new AiError("The configured AI model is not available.");
  return new AiError("The AI service returned an error. Try again later.");
}

async function mistral(opts: GenOpts, key: string): Promise<string> {
  const model = process.env.MISTRAL_MODEL || "mistral-small-latest";
  const base = process.env.MISTRAL_API_BASE || "https://api.mistral.ai";
  let res: Response;
  try {
    res = await fetch(`${base}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: opts.maxTokens ?? 1500,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.prompt },
        ],
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });
  } catch (err) {
    console.error("[ai] mistral request failed:", err instanceof Error ? err.message : err);
    throw new AiError("The AI service did not respond. Try again in a moment.");
  }
  if (!res.ok) {
    console.error(`[ai] mistral -> HTTP ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
    throw failure("Mistral", res.status, key !== process.env.MISTRAL_API_KEY);
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new AiError("The AI returned no answer.");
  return text;
}

async function gemini(opts: GenOpts, key: string): Promise<string> {
  const base = process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com";
  // Try the configured model first, then current fallbacks if Google says it is unavailable.
  const models = [
    ...new Set([process.env.GEMINI_MODEL, "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash"].filter(Boolean) as string[]),
  ];
  let res: Response | null = null;
  for (const model of models) {
    try {
      res = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: opts.system }] },
          contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: opts.maxTokens ?? 1500,
            ...(opts.json ? { responseMimeType: "application/json" } : {}),
          },
        }),
      });
    } catch (err) {
      console.error(`[ai] gemini ${model} failed:`, err instanceof Error ? err.message : err);
      throw new AiError("The AI service did not respond. Try again in a moment.");
    }
    if (res.ok) break;
    console.error(`[ai] gemini ${model} -> HTTP ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
    if (![400, 403, 404].includes(res.status)) break;
  }
  if (!res) throw new AiError("The AI service did not respond.");
  if (!res.ok) throw failure("Gemini", res.status, key !== process.env.GEMINI_API_KEY);
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.map(p => p.text ?? "").join("").trim();
  if (!text) throw new AiError("The AI returned no answer.");
  return text;
}
