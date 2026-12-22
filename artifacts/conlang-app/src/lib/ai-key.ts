import { useEffect, useState } from "react";

export type AiKey = { provider: "mistral" | "gemini"; key: string };
const STORAGE = "fiolingo-ai-key";
const EVENT = "fiolingo-ai-key-change";

export function readAiKey(): AiKey | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE) ?? "null");
    if ((v?.provider === "mistral" || v?.provider === "gemini") && typeof v.key === "string" && v.key) return v;
  } catch {
    /* storage unavailable */
  }
  return null;
}

export function saveAiKey(k: AiKey | null) {
  try {
    if (k) localStorage.setItem(STORAGE, JSON.stringify(k));
    else localStorage.removeItem(STORAGE);
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** The user's own key (kept only in this browser) and a setter. */
export function useAiKey(): [AiKey | null, (k: AiKey | null) => void] {
  const [key, setKey] = useState<AiKey | null>(() => readAiKey());
  useEffect(() => {
    const on = () => setKey(readAiKey());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return [key, saveAiKey];
}

/** Extra request options that send the personal key with an AI call. */
export function aiRequest(k: AiKey | null): { headers?: Record<string, string> } {
  return k ? { headers: { "x-ai-provider": k.provider, "x-ai-key": k.key } } : {};
}

export const providerName = (p?: string | null) => (p === "mistral" ? "Mistral" : p === "gemini" ? "Google Gemini" : "an AI provider");
