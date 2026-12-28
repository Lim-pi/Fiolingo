import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { useExplainQuestion } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { aiRequest, useAiKey } from "@/lib/ai-key";

/** "Why?" button shown after a wrong answer when the language has AI enabled. */
export function AiExplain({
  questionId,
  userAnswer,
  onAccept,
}: {
  questionId: number;
  userAnswer?: string;
  /** Lets the owner add the learner's answer as an accepted variant. Only offered for typed answers. */
  onAccept?: () => void;
}) {
  const [ownKey] = useAiKey();
  const explain = useExplainQuestion({ request: aiRequest(ownKey) });
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  const ask = () => {
    setError(null);
    explain.mutate(
      { data: { questionId, userAnswer } },
      {
        onSuccess: (r) => setText(r.explanation),
        onError: (e) => {
          const msg = (e as { data?: { error?: string } })?.data?.error;
          setError(msg ?? "Could not get an explanation right now.");
        },
      },
    );
  };

  if (text) {
    return (
      <div className="w-full rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
        <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary">
          <Sparkles className="h-3.5 w-3.5" /> AI explanation
        </p>
        <p className="whitespace-pre-wrap text-foreground">{text}</p>
        {onAccept && userAnswer && (
          <div className="mt-2">
            {accepted ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-300">Added. “{userAnswer}” will count as correct next time.</p>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={() => { onAccept(); setAccepted(true); }}>
                Accept “{userAnswer}” as a correct answer in future
              </Button>
            )}
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          AI can be wrong, especially about made-up languages. Trust your own reference first.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" variant="outline" size="sm" onClick={ask} disabled={explain.isPending}>
        {explain.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
        Explain why{userAnswer ? " / was I close?" : ""}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
