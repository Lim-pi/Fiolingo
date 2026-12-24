import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, Loader2, Sparkles, Upload } from "lucide-react";
import {
  getGetLanguageReferenceQueryKey,
  getListQuestionsQueryKey,
  useCreateQuestion,
  useDraftQuestions,
  useGetAiStatus,
  useGetLanguageReference,
  useSetLanguageReference,
} from "@workspace/api-client-react";
import type { QuestionInput } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { aiRequest, providerName, useAiKey } from "@/lib/ai-key";
import { LanguageSources, useSources } from "@/components/language-sources";

const MAX = 150000;

/** Read a text file whatever its encoding: UTF-8/16 (with or without BOM), else Windows-1252. */
async function readTextFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const b = new Uint8Array(buf);
  let text: string;
  if (b[0] === 0xff && b[1] === 0xfe) text = new TextDecoder("utf-16le").decode(buf);
  else if (b[0] === 0xfe && b[1] === 0xff) text = new TextDecoder("utf-16be").decode(buf);
  else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder("windows-1252").decode(buf);
    }
  }
  // Drop a BOM, unify line endings, and compose letters with their accents.
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").normalize("NFC");
}

function describe(q: QuestionInput): string {
  const c = q.content as Record<string, unknown>;
  if (q.type === "type_answer") return `Answer: ${c.answer}`;
  if (q.type === "multiple_choice") {
    const o = (c.options as string[]) ?? [];
    return `Options: ${o.join(" / ")} (correct: ${o[Number(c.correctIndex)]})`;
  }
  return `${c.sentence} → ${c.answer}`;
}

export function LanguageReference({
  languageId,
  isOwner,
  aiEnabled,
  hasQuestions,
  isPublic = false,
}: {
  languageId: number;
  isOwner: boolean;
  aiEnabled: boolean;
  hasQuestions: boolean;
  isPublic?: boolean;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useGetLanguageReference(languageId);
  const save = useSetLanguageReference();
  const { data: status } = useGetAiStatus();
  const { data: srcData } = useSources(languageId);
  const hasSources = (srcData?.sources.length ?? 0) > 0;
  const [ownKey] = useAiKey();
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (data && !editing) setText(data.content);
  }, [data, editing]);

  if (isLoading || !data) return null;
  const empty = data.content.trim().length === 0;
  if (empty && !hasSources && !isOwner) return null;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX * 4) {
      toast({ title: "That file is too large", description: "Use a text file under about 150,000 characters.", variant: "destructive" });
      return;
    }
    const content = await readTextFile(file);
    setText(prev => (prev.trim() ? `${prev.trimEnd()}\n\n${content}` : content));
    setEditing(true);
  };

  const onSave = () => {
    save.mutate(
      { id: languageId, data: { content: text } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getGetLanguageReferenceQueryKey(languageId) });
          setEditing(false);
          toast({ title: "Reference saved" });
        },
        onError: () => toast({ title: "Could not save", description: "The text may be too long (150,000 characters max).", variant: "destructive" }),
      },
    );
  };

  return (
    <Card className="shadow-sm p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <BookOpen className="h-4 w-4 text-primary" /> References
          <span className="text-xs font-normal text-muted-foreground">grammar, dictionary and notes</span>
        </h2>
        {isOwner && !editing && (
          <div className="flex gap-2">
            {aiEnabled && (
              <Button size="sm" variant="outline" onClick={() => setOpen(true)} disabled={(empty && !hasSources) || (status?.available === false && !ownKey)}>
                <Sparkles className="mr-2 h-4 w-4" /> Draft questions with AI
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              {empty ? "Write reference" : "Edit"}
            </Button>
          </div>
        )}
      </div>

      {editing ? (
        <div className="space-y-3">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={14}
            className="font-mono text-sm"
            placeholder={"Phonology, grammar rules, paradigms, a word list...\nPlain text or Markdown."}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.md,.markdown,text/plain,text/markdown"
                className="hidden"
                onChange={(e) => {
                  onFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <Upload className="mr-2 h-4 w-4" /> Add from .txt / .md file
              </Button>
              <span className={text.length > MAX ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                {text.length.toLocaleString()} / {MAX.toLocaleString()}
              </span>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => { setEditing(false); setText(data.content); }}>
                Cancel
              </Button>
              <Button type="button" size="sm" onClick={onSave} disabled={save.isPending || text.length > MAX}>
                {save.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </div>
        </div>
      ) : empty ? (
        isOwner && !hasSources ? (
          <p className="text-sm text-muted-foreground">
            Add your grammar, dictionary or notes here. Visitors can read it, and AI help (if you turn it on) uses it.
          </p>
        ) : null
      ) : (
        <details className="group">
          <summary className="cursor-pointer text-sm text-primary hover:underline">Show reference</summary>
          <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-muted/50 p-3 font-sans text-sm text-foreground">
            {data.content}
          </pre>
        </details>
      )}

      {!editing && <LanguageSources languageId={languageId} isOwner={isOwner} isPublic={isPublic} />}

      {isOwner && !aiEnabled && !editing && (
        <p className="text-xs text-muted-foreground">
          AI help is off for this language. You can turn it on in the language's edit dialog.
        </p>
      )}

      {open && (
        <DraftDialog
          languageId={languageId}
          dailyLeft={status && !ownKey ? status.dailyLimit - status.usedToday : undefined}
          providerLabel={providerName(ownKey?.provider ?? status?.provider)}
          ownKey={!!ownKey}
          hasQuestions={hasQuestions}
          onClose={() => setOpen(false)}
        />
      )}
    </Card>
  );
}

function DraftDialog({
  languageId,
  dailyLeft,
  providerLabel,
  ownKey,
  hasQuestions,
  onClose,
}: {
  languageId: number;
  dailyLeft?: number;
  providerLabel: string;
  ownKey: boolean;
  hasQuestions: boolean;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [personalKey] = useAiKey();
  const draft = useDraftQuestions({ request: aiRequest(personalKey) });
  const create = useCreateQuestion();
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(5);
  const [drafts, setDrafts] = useState<QuestionInput[] | null>(null);
  const [picked, setPicked] = useState<boolean[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | undefined>(dailyLeft);
  const [saving, setSaving] = useState(false);

  const run = () => {
    setError(null);
    draft.mutate(
      { data: { languageId, topic: topic.trim() || undefined, count } },
      {
        onSuccess: (r) => {
          setDrafts(r.questions);
          setPicked(r.questions.map(() => true));
          setRemaining(r.remaining);
        },
        onError: (e) => setError((e as { data?: { error?: string } })?.data?.error ?? "Could not draft questions right now."),
      },
    );
  };

  const addSelected = async () => {
    if (!drafts) return;
    setSaving(true);
    let added = 0;
    for (let i = 0; i < drafts.length; i++) {
      if (!picked[i]) continue;
      try {
        await create.mutateAsync({ data: drafts[i] });
        added++;
      } catch {
        /* keep going */
      }
    }
    setSaving(false);
    qc.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
    toast({ title: `${added} question${added === 1 ? "" : "s"} added`, description: 'They are tagged "ai-draft" so you can review them.' });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Draft questions with AI</DialogTitle>
          <DialogDescription>
            Your language's reference text{hasQuestions ? " and the titles of your existing questions" : ""} are sent to {providerLabel} to write suggestions.
            Nothing is saved until you add it. Free plans may let the provider use submitted text to improve its products, so avoid anything personal.
            {ownKey ? " This uses your own API key." : remaining !== undefined && ` You have ${Math.max(remaining, 0)} AI requests left today.`}
          </DialogDescription>
        </DialogHeader>

        {!drafts ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="ai-topic">Focus (optional)</Label>
              <Input id="ai-topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. plural nouns, food words" maxLength={300} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-count">How many (1–10)</Label>
              <Input id="ai-count" type="number" min={1} max={10} value={count} onChange={(e) => setCount(Math.min(10, Math.max(1, Number(e.target.value) || 1)))} className="w-24" />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        ) : (
          <div className="max-h-80 space-y-2 overflow-auto">
            {drafts.map((q, i) => (
              <label key={i} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm">
                <Checkbox checked={picked[i]} onCheckedChange={(v) => setPicked(p => p.map((x, j) => (j === i ? v === true : x)))} className="mt-0.5" />
                <span className="space-y-0.5">
                  <span className="block font-medium">{q.prompt}</span>
                  <span className="block text-muted-foreground">{describe(q)}</span>
                </span>
              </label>
            ))}
            <p className="text-xs text-muted-foreground">AI can make mistakes about made-up languages. Check each one against your reference.</p>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          {!drafts ? (
            <Button onClick={run} disabled={draft.isPending}>
              {draft.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Draft questions
            </Button>
          ) : (
            <Button onClick={addSelected} disabled={saving || !picked.some(Boolean)}>
              {saving ? "Adding…" : `Add ${picked.filter(Boolean).length} selected`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
