import { useEffect, useState } from "react";

const loaded = new Map<string, Promise<void>>();

/** The uploaded font is registered once per language under its own family name. */
export function useConlangFont(fontPath: string | null | undefined, key: string | number | undefined): string | undefined {
  const family = fontPath && key !== undefined ? `conlang-${key}` : undefined;
  const [ready, setReady] = useState(() => !!family && loaded.has(`${family}|${fontPath}`));

  useEffect(() => {
    if (!family || !fontPath) return;
    const id = `${family}|${fontPath}`;
    let cancelled = false;
    let p = loaded.get(id);
    if (!p) {
      const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
      const face = new FontFace(family, `url("${base}/api/storage${fontPath}")`);
      p = face.load().then((f) => {
        document.fonts.add(f);
      });
      loaded.set(id, p);
      p.catch(() => loaded.delete(id));
    }
    p.then(() => !cancelled && setReady(true)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [family, fontPath]);

  return family && ready ? `"${family}", system-ui, sans-serif` : undefined;
}

export const FONT_TYPES: Record<string, string> = {
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
};

export function fontTypeFor(name: string): string | null {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return FONT_TYPES[ext] ?? null;
}
