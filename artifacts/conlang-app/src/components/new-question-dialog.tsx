import { useState } from "react";
import { useLocation } from "wouter";
import { AlignLeft, BookOpen, Grid3x3, Highlighter, Languages, Link2, ListChecks, TextCursorInput, Type, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

export const QUESTION_TYPES: { id: string; title: string; hint: string; example: string; icon: LucideIcon }[] = [
  { id: "type_answer", title: "Type the answer", hint: "Show a word or phrase, the learner types the translation. Also works for listening and pictures.", example: "“water” → aqa", icon: Type },
  { id: "multiple_choice", title: "Multiple choice", hint: "Pick the right translation from several options.", example: "“fire” → firo / aqa / terra", icon: ListChecks },
  { id: "cloze", title: "Fill in the blank", hint: "A sentence with a gap to complete.", example: "Mi ___ aqa → drinku", icon: TextCursorInput },
  { id: "connect", title: "Connect pairs", hint: "Match words on the left with their partners on the right.", example: "aqa — water, firo — fire", icon: Link2 },
  { id: "arrange", title: "Word order", hint: "Tap the tiles in the right order to build a sentence.", example: "i · sil · druen", icon: AlignLeft },
  { id: "paradigm", title: "Paradigm table", hint: "Fill in the forms of a verb or noun table.", example: "1sg, 2sg, 3sg …", icon: Grid3x3 },
  { id: "gloss", title: "Gloss a sentence", hint: "Give each word of a sentence its gloss, like a linguist's interlinear.", example: "dog-PL run-3PL", icon: Languages },
  { id: "annotate", title: "Mark words", hint: "Tag the words of a text by category (noun, verb …).", example: "Click each verb", icon: Highlighter },
];

/** Choose the question type first; the form then opens with it already selected. */
export function NewQuestionDialog({
  open,
  onOpenChange,
  languageId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  languageId?: number | null;
}) {
  const [, setLocation] = useLocation();
  const go = (type: string, reading = false) => {
    onOpenChange(false);
    const q = new URLSearchParams({ type });
    if (reading) q.set("reading", "1");
    if (languageId) q.set("languageId", String(languageId));
    setLocation(`/questions/new?${q}`);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>What kind of question?</DialogTitle>
          <DialogDescription>You can fill in the details on the next page.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-2 overflow-auto sm:grid-cols-2">
          {QUESTION_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => go(t.id)}
              className="flex cursor-pointer items-start gap-3 rounded-lg border-2 border-border p-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/5"
            >
              <t.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{t.title}</span>
                <span className="block text-xs text-muted-foreground">{t.hint}</span>
                <span className="mt-1 block text-xs italic text-muted-foreground/80">{t.example}</span>
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => go("type_answer", true)}
            className="flex cursor-pointer items-start gap-3 rounded-lg border-2 border-border p-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/5 sm:col-span-2"
          >
            <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block text-sm font-medium">Reading practice</span>
              <span className="block text-xs text-muted-foreground">A text to read beside a question about it. You can add several questions about the same text.</span>
            </span>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A button that opens the picker. */
export function NewQuestionButton({
  languageId,
  children,
  variant,
  className,
}: {
  languageId?: number | null;
  children?: React.ReactNode;
  variant?: "default" | "outline";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} className={className} onClick={() => setOpen(true)}>
        {children ?? (
          <>
            <Plus className="mr-2 h-4 w-4" /> New Question
          </>
        )}
      </Button>
      <NewQuestionDialog open={open} onOpenChange={setOpen} languageId={languageId} />
    </>
  );
}

