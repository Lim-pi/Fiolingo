import { useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QuestionDisplay, type AnswerMeta } from "@/pages/practice";
import { cn } from "@/lib/utils";

/** Shows a question exactly as a learner will see it, so it can be tried before saving. */
export function QuestionPreview({
  type,
  prompt,
  content,
  specialChars,
  fontPath,
}: {
  fontPath?: string | null;
  type: string;
  prompt: string;
  content: Record<string, unknown>;
  specialChars?: string;
}) {
  const [round, setRound] = useState(0);
  const [feedback, setFeedback] = useState<"correct" | "incorrect" | null>(null);
  const [meta, setMeta] = useState<AnswerMeta | null>(null);

  const retry = () => {
    setFeedback(null);
    setMeta(null);
    setRound(r => r + 1);
  };

  return (
    <div className="space-y-6">
      <p className="text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Preview — nothing is saved or scored
      </p>
      <QuestionDisplay
        key={round}
        question={{ id: 0, type, prompt, content, tags: [], createdAt: "" }}
        flipped={false}
        specialChars={specialChars}
        fontPath={fontPath}
        feedback={feedback}
        onAnswer={(ok, m) => {
          setFeedback(ok ? "correct" : "incorrect");
          setMeta(m ?? null);
        }}
      />
      {feedback && (
        <div
          className={cn(
            "flex flex-col items-start justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center",
            feedback === "correct" ? "border-emerald-500/20 bg-emerald-500/10" : "border-destructive/20 bg-destructive/10",
          )}
        >
          <div>
            <p className={cn("flex items-center gap-2 font-semibold", feedback === "correct" ? "text-emerald-800 dark:text-emerald-300" : "text-destructive")}>
              {feedback === "correct" ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
              {feedback === "correct" ? "Correct!" : "Incorrect"}
            </p>
            {feedback === "incorrect" && meta?.canonical && (
              <p className="mt-1 text-sm text-muted-foreground">
                Answer: <span className="font-medium text-foreground">{meta.canonical}</span>
              </p>
            )}
            {feedback === "correct" && meta?.matchedVia === "variant" && (
              <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-300">Accepted as an alternative: {meta.canonical}</p>
            )}
          </div>
          <Button type="button" variant="outline" onClick={retry}>
            <RotateCcw className="mr-2 h-4 w-4" /> Try again
          </Button>
        </div>
      )}
    </div>
  );
}
