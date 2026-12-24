import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ListPlus } from "lucide-react";
import { getListQuestionsQueryKey, useCreateQuestion } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

const MAX_LINES = 100;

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
