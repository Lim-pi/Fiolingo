import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileUp, ListPlus } from "lucide-react";
import { getListQuestionsQueryKey, useCreateQuestion } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

const MAX_LINES = 300;

const cleanCell = (v: string) =>
  v
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Read a CSV / TSV / Anki "notes in plain text" export and return "front<TAB>back" lines.
 * Quoted fields, the delimiter (tab, semicolon or comma) and Anki's `#` header lines are handled;
 * only the first two columns are used and simple HTML is stripped.
 */
export function delimitedToPairs(raw: string): string {
  const text = raw.replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).filter(l => l.trim() && !l.startsWith("#"));
  if (lines.length === 0) return "";
  const first = lines[0]!;
  const delim = first.includes("\t") ? "\t" : (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const body = lines.join("\n");
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  row.push(cell);
  rows.push(row);
  // Drop a header row such as "front,back" or "word;meaning".
  const HEADERS = /^(front|back|question|answer|word|term|meaning|translation|source|target|prompt|english|native)$/i;
  if (rows[0] && rows[0].length >= 2 && HEADERS.test(cleanCell(rows[0][0] ?? "")) && HEADERS.test(cleanCell(rows[0][1] ?? ""))) rows.shift();
  return rows
    .map(r => [cleanCell(r[0] ?? ""), cleanCell(r[1] ?? "")])
    .filter(([a, b]) => a && b)
    .map(([a, b]) => `${a}\t${b}`)
    .join("\n");
}

/** "word - meaning", "word = meaning", "word<TAB>meaning" or "word ; meaning". */
export function parseWordList(text: string): { left: string; right: string }[] {
  const out: { left: string; right: string }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(.+?)\s*(?:\t|\s-\s|\s–\s|\s—\s|=|;)\s*(.+)$/);
    if (m && m[1].trim() && m[2].trim()) out.push({ left: m[1].trim(), right: m[2].trim() });
  }
  return out;
}

export function BulkAdd({
  languageId,
  onDone,
  open: controlledOpen,
  onOpenChange,
}: {
  languageId: number;
  onDone?: () => void;
  /** Pass both to control the dialog from outside (no trigger button is shown). */
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const create = useCreateQuestion();
  const [innerOpen, setInnerOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : innerOpen;
  const setOpen = controlled ? (o: boolean) => onOpenChange?.(o) : setInnerOpen;
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [reverse, setReverse] = useState(false);
  const [busy, setBusy] = useState(false);
  const pairs = parseWordList(text).slice(0, MAX_LINES);
  const lineCount = text.split("\n").filter(l => l.trim()).length;

  const run = async () => {
    setBusy(true);
    let added = 0;
    for (const p of pairs) {
      const [ask, answerRaw] = reverse ? [p.right, p.left] : [p.left, p.right];
      const answers = answerRaw.split("/").map(a => a.trim()).filter(Boolean);
      try {
        await create.mutateAsync({
          data: {
            type: "type_answer",
            prompt: `Translate: \u201c${ask}\u201d`,
            content: { answer: answers[0], acceptedVariants: answers.slice(1), source: ask, sourceLang: reverse ? "conlang" : "native" },
            tags: [],
            languageId,
          },
        });
        added++;
      } catch {
        /* skip this line */
      }
    }
    setBusy(false);
    qc.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
    toast({ title: `${added} question${added === 1 ? "" : "s"} added` });
    setText("");
    setOpen(false);
    onDone?.();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!controlled && (
        <DialogTrigger asChild>
          <Button size="default" variant="outline" className="bg-background">
            <ListPlus className="mr-2 h-4 w-4" /> Add many
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add many words at once</DialogTitle>
          <DialogDescription>
            One pair per line, like <code>aqa - water</code>. You can separate with a dash, =, ; or a tab.
            Put several accepted answers with a slash: <code>aqa - water / liquid</code>.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}><FileUp className="mr-1.5 h-4 w-4" />Load a file</Button>
          <span className="text-xs text-muted-foreground">.csv, .tsv or .txt, for example an Anki export (&ldquo;Notes in Plain Text&rdquo;). The first two columns are used.</span>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose a CSV, TSV or text file"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (f.size > 2_000_000) { toast({ title: "That file is too large", description: "Keep it under 2 MB.", variant: "destructive" }); return; }
              const loaded = delimitedToPairs(await f.text());
              if (!loaded) { toast({ title: "No word pairs found", description: "Each line needs two columns.", variant: "destructive" }); return; }
              setText((t) => (t.trim() ? `${t.trim()}\n${loaded}` : loaded));
            }}
          />
        </div>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} className="font-mono text-sm" placeholder={"aqa - water\nfiro - fire\nterra - earth"} />
        <div className="flex items-center gap-2">
          <input id="bulk-rev" type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} className="h-4 w-4" />
          <Label htmlFor="bulk-rev" className="font-normal">
            Ask for the left word instead (the right side is shown as the prompt)
          </Label>
        </div>
        <p className="text-xs text-muted-foreground">
          {pairs.length} question{pairs.length === 1 ? "" : "s"} ready
          {lineCount > pairs.length && ` · ${lineCount - pairs.length} line${lineCount - pairs.length === 1 ? "" : "s"} skipped (no separator, or over ${MAX_LINES})`}
        </p>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={run} disabled={busy || pairs.length === 0}>{busy ? "Adding…" : `Add ${pairs.length}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
