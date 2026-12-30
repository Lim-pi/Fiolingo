import { POS_LIST, sensesOf, type Sense, type Word } from "@/lib/words";

/** A word as it travels in and out of files (CSV, LIFT). */
export interface ExchangeWord {
  form: string;
  senses: Sense[];
  pos?: string;
  pronunciation?: string;
  variants?: string[];
  notes?: string;
}

const NATIVE_CODES: Record<string, string> = { english: "en", dutch: "nl", french: "fr", german: "de", spanish: "es", italian: "it", portuguese: "pt", swedish: "sv", norwegian: "no", danish: "da", finnish: "fi", polish: "pl", russian: "ru", czech: "cs", japanese: "ja", chinese: "zh", korean: "ko", latin: "la", turkish: "tr", arabic: "ar" };
export const nativeCode = (name: string) => NATIVE_CODES[name.trim().toLowerCase()] ?? "en";
/** A private-use language tag, the standard way to mark a conlang in LIFT / FLEx. */
export const conlangTag = (name: string) => `qaa-x-${(name.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toLowerCase() || "conlang").slice(0, 8)}`;

export function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const posFrom = (v: string | null | undefined): string | undefined => {
  const s = (v ?? "").toLowerCase().trim();
  if (!s) return undefined;
  return POS_LIST.find((p) => s === p || s.startsWith(p) || s.includes(p)) ?? (s.startsWith("prep") || s.startsWith("postp") ? "adposition" : s.startsWith("adj") ? "adjective" : s.startsWith("adv") ? "adverb" : s.startsWith("pron") ? "pronoun" : s.startsWith("conj") ? "conjunction" : s.startsWith("num") ? "numeral" : s.startsWith("interj") ? "interjection" : s.startsWith("n") && s.length <= 4 ? "noun" : s.startsWith("v") && s.length <= 4 ? "verb" : "other");
};

/* ---------- CSV ---------- */

const csvCell = (v: string) => (/[",\n\r;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function wordsToCsv(words: Word[]): string {
  const head = ["form", "meaning", "pos", "pronunciation", "variants", "notes"];
  const rows = words.map((w) => [w.form, sensesOf(w).map((s) => s.meaning).join("; "), w.pos ?? "", w.pronunciation ?? "", (w.variants ?? []).join("; "), w.notes ?? ""]);
  return "\uFEFF" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function parseCsvRows(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, "");
  const first = t.split(/\r?\n/, 1)[0] ?? "";
  const delim = [",", ";", "\t"].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const HEADS: Record<string, string[]> = {
  form: ["form", "word", "lemma", "entry", "headword", "conlang", "lexeme"],
  meaning: ["meaning", "meanings", "gloss", "glosses", "translation", "definition", "english", "native"],
  pos: ["pos", "part of speech", "partofspeech", "class", "type"],
  pronunciation: ["pronunciation", "ipa", "pron", "phonetic", "phonemic"],
  variants: ["variants", "variant", "other forms", "forms"],
  notes: ["notes", "note", "comment", "comments", "etymology"],
};

export function parseCsv(text: string): ExchangeWord[] {
  const rows = parseCsvRows(text);
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (k: string) => head.findIndex((h) => HEADS[k].includes(h));
  const hasHead = col("form") >= 0;
  const ix = hasHead ? { form: col("form"), meaning: col("meaning"), pos: col("pos"), pronunciation: col("pronunciation"), variants: col("variants"), notes: col("notes") } : { form: 0, meaning: 1, pos: -1, pronunciation: -1, variants: -1, notes: -1 };
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  return (hasHead ? rows.slice(1) : rows)
    .map((r) => ({
      form: get(r, ix.form),
      senses: get(r, ix.meaning).split(/\s*[;/]\s*/).filter(Boolean).map((meaning) => ({ meaning })),
      pos: posFrom(get(r, ix.pos)),
      pronunciation: get(r, ix.pronunciation) || undefined,
      variants: get(r, ix.variants).split(/\s*;\s*/).filter(Boolean),
      notes: get(r, ix.notes) || undefined,
    }))
    .filter((w) => w.form);
}

/* ---------- LIFT (the lexicon format of FLEx, WeSay, Lexique Pro ...) ---------- */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export function wordsToLift(words: Word[], languageName: string, nativeName: string): string {
  const L = conlangTag(languageName), N = nativeCode(nativeName), now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const form = (lang: string, t: string) => `<form lang="${lang}"><text>${esc(t)}</text></form>`;
  const entries = words.map((w) => {
    const id = uuid();
    const senses = sensesOf(w).map((s, i) => `
    <sense id="${id}-s${i + 1}" order="${i}">${w.pos ? `\n      <grammatical-info value="${esc(w.pos[0].toUpperCase() + w.pos.slice(1))}"/>` : ""}
      <gloss lang="${N}"><text>${esc(s.meaning)}</text></gloss>${s.note ? `\n      <note>${form(N, s.note)}</note>` : ""}
    </sense>`).join("");
    return `  <entry id="${esc(w.form)}_${id}" guid="${id}" dateCreated="${now}" dateModified="${now}">
    <lexical-unit>${form(L, w.form)}</lexical-unit>${w.pronunciation ? `\n    <pronunciation>${form(`${L.replace("qaa-x-", "qaa-fonipa-x-")}`, w.pronunciation)}</pronunciation>` : ""}${(w.variants ?? []).map((v) => `\n    <variant>${form(L, v)}</variant>`).join("")}${senses}${w.notes ? `\n    <note>${form(N, w.notes)}</note>` : ""}
  </entry>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<lift version="0.13" producer="Fiolingo">\n  <header><ranges/><fields/></header>\n${entries.join("\n")}\n</lift>\n`;
}

export function parseLift(xml: string, nativeName: string): ExchangeWord[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("That file is not valid LIFT/XML.");
  const N = nativeCode(nativeName);
  const kids = (el: Element, name: string) => [...el.children].filter((c) => c.localName === name);
  const textOf = (holder: Element | undefined, prefer?: string): string => {
    if (!holder) return "";
    const forms = kids(holder, "form");
    const pick = (prefer && forms.find((f) => (f.getAttribute("lang") ?? "").startsWith(prefer))) || forms[0];
    return kids(pick ?? holder, "text")[0]?.textContent?.trim() ?? "";
  };
  const out: ExchangeWord[] = [];
  for (const e of [...doc.getElementsByTagName("entry")]) {
    if (e.getAttribute("dateDeleted")) continue;
    const form = textOf(kids(e, "lexical-unit")[0]);
    if (!form) continue;
    const senses: Sense[] = [];
    let pos: string | undefined;
    for (const s of kids(e, "sense")) {
      pos ??= posFrom(kids(s, "grammatical-info")[0]?.getAttribute("value"));
      const glosses = kids(s, "gloss");
      const g = glosses.find((x) => (x.getAttribute("lang") ?? "").startsWith(N)) ?? glosses[0];
      const meaning = g?.textContent?.trim() || textOf(kids(s, "definition")[0], N);
      if (meaning) senses.push({ meaning, ...(textOf(kids(s, "note")[0], N) ? { note: textOf(kids(s, "note")[0], N) } : {}) });
    }
    out.push({
      form, senses, pos,
      pronunciation: textOf(kids(e, "pronunciation")[0]) || undefined,
      variants: kids(e, "variant").map((v) => textOf(v)).filter(Boolean),
      notes: textOf(kids(e, "note")[0], N) || undefined,
    });
  }
  return out;
}

export function parseDictionaryFile(name: string, text: string, nativeName: string): ExchangeWord[] {
  return /\.(lift|xml)$/i.test(name) || /^\s*<\?xml|^\s*<lift/i.test(text) ? parseLift(text, nativeName) : parseCsv(text);
}
