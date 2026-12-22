import { and, eq, sql } from "drizzle-orm";
import { aiUsageTable, db } from "@workspace/db";

/*
 * Thin Gemini client plus a per-user daily allowance.
 * Configure on the server with GEMINI_API_KEY (required), GEMINI_MODEL (optional),
 * AI_DAILY_LIMIT (optional, default 20 requests per user per UTC day).
 */

export const aiAvailable = () => !!process.env.GEMINI_API_KEY;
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

export async function generate(opts: {
  system: string;
  prompt: string;
  json?: boolean;
  maxTokens?: number;
}): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError("AI is not configured on this server.");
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
      console.error(`[ai] request to ${model} failed:`, err instanceof Error ? err.message : err);
      throw new AiError("The AI service did not respond. Try again in a moment.");
    }
    if (res.ok) break;
    const body = (await res.text().catch(() => "")).slice(0, 500);
    console.error(`[ai] ${model} -> HTTP ${res.status}: ${body}`);
    // Model missing or not allowed for this key: try the next one. Anything else stops here.
    if (![400, 403, 404].includes(res.status)) break;
  }
  if (!res) throw new AiError("The AI service did not respond.");
  if (res.status === 429) throw new AiError("The shared AI quota is used up for now. Try again later.");
  if (res.status === 400 || res.status === 403)
    throw new AiError("Google rejected the request. The API key may be invalid, restricted or not allowed in your region.");
  if (res.status === 404) throw new AiError("The configured AI model is not available. Remove or change GEMINI_MODEL.");
  if (!res.ok) throw new AiError("The AI service returned an error. Try again later.");
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.map(p => p.text ?? "").join("").trim();
  if (!text) throw new AiError("The AI returned no answer.");
  return text;
}
