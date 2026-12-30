import { download } from "@/lib/dictionary-exchange";

interface Q { type: string; prompt: string; unit?: string | null; tags: string[]; content: unknown }

const asObj = (c: unknown) => (c && typeof c === "object" ? (c as Record<string, unknown>) : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");
const answersOf = (q: Q): string[] => {
  const c = asObj(q.content);
  return [str(c.answer), ...(Array.isArray(c.acceptedVariants) ? (c.acceptedVariants as unknown[]).map(str) : [])].filter(Boolean);
};
const cell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Every question as one spreadsheet row; simple types get their answers, others keep prompt and type. */
export function questionsToCsv(qs: Q[]): string {
  const rows = qs.map((q) => [q.type, q.unit ?? "", q.tags.join("; "), q.prompt, str(asObj(q.content).source), answersOf(q).join("; ")]);
  return "\uFEFF" + [["type", "unit", "tags", "prompt", "source", "answers"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Tab-separated front/back for Anki's text import. Only question types with a single answer fit a card. */
export function questionsToAnki(qs: Q[]): { text: string; count: number } {
  const lines = qs
    .filter((q) => q.type === "type_answer" && answersOf(q).length)
    .map((q) => {
      const c = asObj(q.content);
      const front = str(c.source) || q.prompt;
      return [front, answersOf(q).join("; "), q.tags.join(" ").replace(/\s+/g, "_")].map((v) => v.replace(/[\t\r\n]+/g, " ")).join("\t");
    });
  return { text: "#separator:tab\n#html:false\n#tags column:3\n" + lines.join("\n") + "\n", count: lines.length };
}

export const saveText = download;
