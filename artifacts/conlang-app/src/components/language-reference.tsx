import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, ChevronDown, Loader2, Sparkles } from "lucide-react";
import {
  getListQuestionsQueryKey,
  useCreateQuestion,
  useDraftQuestions,
  useGetAiStatus,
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

function describe(q: QuestionInput): string {
  const c = q.content as Record<string, unknown>;
  if (q.type === "type_answer") return `Answer: ${c.answer}`;
  if (q.type === "multiple_choice") {
    const o = (c.options as string[]) ?? [];
    return `Options: ${o.join(" / ")} (correct: ${o[Number(c.correctIndex)]})`;
  }
  if (q.type === "arrange") return `Build: ${((c.answer as string[]) ?? []).join(" ")}`;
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
  const { data: status } = useGetAiStatus();
  const { data } = useSources(languageId);
  const [ownKey] = useAiKey();
  const [open, setOpen] = useState(false);
  const sources = data?.sources ?? [];
  if (!data) return null;
  if (!isOwner && sources.length === 0) return null;

  return (
    <Card className="shadow-sm">
     <details className="group" open={sources.length === 0}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2 text-sm font-medium"><BookOpen className="h-4 w-4 text-primary" aria-hidden />References <span className="font-normal text-muted-foreground">({sources.length})</span></span>
        <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-3 px-5 pb-5 [&_h2]:sr-only">
      <LanguageSources
        languageId={languageId}
        isOwner={isOwner}
        isPublic={isPublic}
        extra={
          isOwner && aiEnabled ? (
            <Button size="sm" variant="outline" onClick={() => setOpen(true)} disabled={sources.length === 0 || (status?.available === false && !ownKey)}>
              <Sparkles className="mr-2 h-4 w-4" /> Draft questions with AI
            </Button>
          ) : null
        }
      />
      {isOwner && !aiEnabled && (
        <p className="text-xs text-muted-foreground">
          AI help is off for this language. You can turn it on in the language's edit dialog.
        </p>
      )}
      </div>
     </details>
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
