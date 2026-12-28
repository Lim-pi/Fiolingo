export const ACCENTS = [
  { id: "coral", label: "Coral", swatch: "hsl(11 63% 47%)" },
  { id: "lavender", label: "Lavender", swatch: "hsl(255 45% 52%)" },
  { id: "sage", label: "Sage", swatch: "hsl(150 30% 33%)" },
  { id: "ocean", label: "Ocean", swatch: "hsl(200 70% 35%)" },
] as const;

export type AccentId = (typeof ACCENTS)[number]["id"];
const KEY = "fiolingo.accent";

export function readAccent(): AccentId {
  try {
    const v = localStorage.getItem(KEY);
    if (ACCENTS.some((a) => a.id === v)) return v as AccentId;
  } catch { /* storage unavailable */ }
  return "coral";
}

export function applyAccent(id: AccentId) {
  if (id === "coral") document.documentElement.removeAttribute("data-accent");
  else document.documentElement.setAttribute("data-accent", id);
}

export function saveAccent(id: AccentId) {
  try { localStorage.setItem(KEY, id); } catch { /* not critical */ }
  applyAccent(id);
}
