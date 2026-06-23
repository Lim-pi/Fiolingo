import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import {
  useStartSession,
  useCompleteSession,
  useGetDueCards,
  getGetDueCardsQueryKey,
  useSubmitReview
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Loader2, ArrowRight, XCircle, CheckCircle2, RotateCcw, Home } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

// ---------------------------------------------------------------------------
// Pattern matching helpers
// ---------------------------------------------------------------------------

/**
 * Parse a pattern like "cat/kitty" or "The cat/kitty sits on the mat/rug"
 * into every possible combination: ["The cat sits on the mat", "The cat sits on the rug", ...]
 */
function expandPattern(pattern: string): string[] {
  const tokens = pattern.trim().split(/\s+/);
  const groups = tokens.map(token => token.split("/"));
  // Cartesian product
  let combos: string[][] = [[]];
  for (const group of groups) {
    combos = combos.flatMap(existing => group.map(alt => [...existing, alt]));
  }
  return combos.map(c => c.join(" "));
}

function normalize(s: string) {
  return s.trim().toLowerCase().replace(/[.,!?;:'"]+$/, "").trim();
}

/**
 * Check if `input` matches `answer` or any of `acceptedVariants`.
 * Both answer and variants support the word/alternative syntax.
 * Returns the canonical answer if matched via a variant (to show "also accepted").
 */
function checkAnswer(
  input: string,
  answer: string,
  acceptedVariants: string[]
): { correct: boolean; matchedVia: "answer" | "variant" | null; canonical: string } {
  const inp = normalize(input);
  const canonicalExpansions = expandPattern(normalize(answer));

  if (canonicalExpansions.includes(inp)) {
    return { correct: true, matchedVia: "answer", canonical: answer };
  }

  for (const variant of acceptedVariants) {
    const variantExpansions = expandPattern(normalize(variant));
    if (variantExpansions.includes(inp)) {
      return { correct: true, matchedVia: "variant", canonical: answer };
    }
  }

  return { correct: false, matchedVia: null, canonical: answer };
}

// ---------------------------------------------------------------------------
// Main Practice component
// ---------------------------------------------------------------------------

export default function Practice() {
  const [, setLocation] = useLocation();
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [cardsReviewed, setCardsReviewed] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [feedback, setFeedback] = useState<"correct" | "incorrect" | null>(null);
  const [feedbackMeta, setFeedbackMeta] = useState<{ matchedVia: "answer" | "variant" | null; canonical: string } | null>(null);

  const startSession = useStartSession();
  const completeSession = useCompleteSession();
  const submitReview = useSubmitReview();

  const { data: cards, isLoading: cardsLoading } = useGetDueCards(
    { limit: 20 },
    { query: { queryKey: getGetDueCardsQueryKey({ limit: 20 }), refetchOnWindowFocus: false } }
  );

  useEffect(() => {
    if (!sessionId && !startSession.isPending) {
      startSession.mutate({ data: {} }, {
        onSuccess: (data) => setSessionId(data.id)
      });
    }
  }, [sessionId, startSession]);

  const finishSession = useCallback(() => {
    if (sessionId) {
      completeSession.mutate({
        id: sessionId,
        data: { cardsReviewed, correctCount }
      });
    }
    setIsFinished(true);
  }, [sessionId, completeSession, cardsReviewed, correctCount]);

  const handleNext = useCallback(() => {
    if (cards && currentIndex < cards.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setFeedback(null);
      setFeedbackMeta(null);
    } else {
      finishSession();
    }
  }, [cards, currentIndex, finishSession]);

  // Enter key → Continue when feedback is visible
  useEffect(() => {
    if (!feedback) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [feedback, handleNext]);

  const handleAnswer = (isCorrect: boolean, meta?: { matchedVia: "answer" | "variant" | null; canonical: string }) => {
    setFeedback(isCorrect ? "correct" : "incorrect");
    setFeedbackMeta(meta ?? null);
    setCardsReviewed(prev => prev + 1);
    if (isCorrect) setCorrectCount(prev => prev + 1);

    if (cards && cards[currentIndex]) {
      submitReview.mutate({
        data: {
          questionId: cards[currentIndex].question.id,
          quality: isCorrect ? 5 : 1,
          sessionId: sessionId
        }
      });
    }
  };

  if (cardsLoading || startSession.isPending || !sessionId) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Preparing your session...</p>
      </div>
    );
  }

  if (!cards || cards.length === 0) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="bg-secondary/50 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="h-12 w-12 text-primary" />
          </div>
          <h2 className="text-3xl font-serif font-bold text-foreground">All caught up!</h2>
          <p className="text-muted-foreground text-lg">You have no cards due right now. Take a break or add some new questions.</p>
          <div className="pt-8">
            <Button size="lg" onClick={() => setLocation("/")} className="w-full">
              Back to Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (isFinished) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 animate-in fade-in zoom-in duration-500">
        <Card className="max-w-md w-full border-border shadow-xl">
          <CardContent className="p-8 text-center space-y-6">
            <h2 className="text-3xl font-serif font-bold text-foreground mb-2">Session Complete</h2>

            <div className="grid grid-cols-2 gap-4 my-8">
              <div className="bg-secondary/50 p-4 rounded-xl">
                <div className="text-sm text-muted-foreground mb-1">Reviewed</div>
                <div className="text-3xl font-bold">{cardsReviewed}</div>
              </div>
              <div className="bg-secondary/50 p-4 rounded-xl">
                <div className="text-sm text-muted-foreground mb-1">Score</div>
                <div className="text-3xl font-bold text-primary">
                  {cardsReviewed > 0 ? Math.round((correctCount / cardsReviewed) * 100) : 0}%
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-4">
              <Button size="lg" className="w-full" onClick={() => window.location.reload()}>
                <RotateCcw className="mr-2 h-4 w-4" /> Practice Again
              </Button>
              <Button variant="outline" size="lg" className="w-full" onClick={() => setLocation("/")}>
                <Home className="mr-2 h-4 w-4" /> Go Home
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const currentCard = cards[currentIndex];
  const progress = (currentIndex / cards.length) * 100;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="p-4 border-b border-border bg-card sticky top-0 z-10">
        <div className="max-w-3xl mx-auto flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => setLocation("/")}>
            <XCircle className="h-5 w-5 text-muted-foreground" />
          </Button>
          <div className="flex-1">
            <Progress value={progress} className="h-2" />
          </div>
          <div className="text-sm font-medium text-muted-foreground min-w-[3rem] text-right">
            {currentIndex + 1} / {cards.length}
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center p-4 sm:p-8 max-w-3xl mx-auto w-full">
        <div className="w-full flex-1 flex flex-col justify-center max-w-2xl mx-auto py-8">
          <QuestionDisplay
            question={currentCard.question}
            feedback={feedback}
            onAnswer={handleAnswer}
          />
        </div>

        {feedback && (
          <div className={cn(
            "w-full p-6 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in slide-in-from-bottom-4",
            feedback === "correct"
              ? "bg-emerald-500/10 border-emerald-500/20"
              : "bg-destructive/10 border-destructive/20"
          )}>
            <div className="space-y-1">
              <div className={cn(
                "flex items-center gap-3 font-semibold text-lg",
                feedback === "correct" ? "text-emerald-800" : "text-destructive"
              )}>
                {feedback === "correct" ? (
                  <><CheckCircle2 className="h-6 w-6 shrink-0" /> Correct!</>
                ) : (
                  <><XCircle className="h-6 w-6 shrink-0" /> Incorrect</>
                )}
              </div>
              {feedback === "correct" && feedbackMeta?.matchedVia === "variant" && (
                <p className="text-sm text-emerald-700 pl-9">
                  Also accepted: <span className="font-medium">{feedbackMeta.canonical}</span>
                </p>
              )}
              {feedback === "incorrect" && feedbackMeta?.canonical && (
                <p className="text-sm text-muted-foreground pl-9">
                  Answer: <span className="font-medium text-foreground">{feedbackMeta.canonical}</span>
                </p>
              )}
            </div>
            <Button
              size="lg"
              onClick={handleNext}
              className={cn(
                "w-full sm:w-auto shrink-0",
                feedback === "correct"
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-destructive hover:bg-destructive/90 text-white"
              )}
            >
              Continue <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// QuestionDisplay
// ---------------------------------------------------------------------------

function QuestionDisplay({ question, feedback, onAnswer }: {
  question: any;
  feedback: "correct" | "incorrect" | null;
  onAnswer: (correct: boolean, meta?: { matchedVia: "answer" | "variant" | null; canonical: string }) => void;
}) {
  const [inputValue, setInputValue] = useState("");
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  useEffect(() => {
    setInputValue("");
    setSelectedOption(null);
  }, [question.id]);

  const handleMultipleChoice = (index: number) => {
    if (feedback) return;
    setSelectedOption(index);
    const correctIndex = question.content.correctIndex as number;
    const isCorrect = index === correctIndex;
    const canonical = (question.content.options as string[])[correctIndex];
    onAnswer(isCorrect, { matchedVia: isCorrect ? "answer" : null, canonical });
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback || !inputValue.trim()) return;

    if (question.type === "cloze") {
      const answer = question.content.answer as string;
      const result = checkAnswer(inputValue, answer, []);
      onAnswer(result.correct, result);
    } else if (question.type === "type_answer") {
      const answer = question.content.answer as string;
      const variants = (question.content.acceptedVariants as string[]) || [];
      const result = checkAnswer(inputValue, answer, variants);
      onAnswer(result.correct, result);
    }
  };

  return (
    <div className="w-full space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
      {question.prompt && (
        <h2 className="text-2xl sm:text-3xl font-serif font-medium text-foreground text-center leading-relaxed">
          {question.prompt}
        </h2>
      )}

      {question.type === "multiple_choice" && (
        <MultipleChoiceInput
          options={question.content.options as string[]}
          correctIndex={question.content.correctIndex as number}
          selectedOption={selectedOption}
          feedback={feedback}
          onSelect={handleMultipleChoice}
        />
      )}

      {(question.type === "cloze" || question.type === "type_answer") && (
        <TextAnswerInput
          type={question.type}
          sentence={question.type === "cloze" ? (question.content.sentence as string) : undefined}
          inputValue={inputValue}
          feedback={feedback}
          onChange={setInputValue}
          onSubmit={handleTextSubmit}
        />
      )}

      {question.type === "connect" && (
        <ConnectInput
          pairs={question.content.pairs as { left: string; right: string }[]}
          feedback={feedback}
          onAnswer={onAnswer}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Multiple choice
// ---------------------------------------------------------------------------

function MultipleChoiceInput({ options, correctIndex, selectedOption, feedback, onSelect }: {
  options: string[];
  correctIndex: number;
  selectedOption: number | null;
  feedback: "correct" | "incorrect" | null;
  onSelect: (i: number) => void;
}) {
  return (
    <div className="grid gap-3 mt-8">
      {options.map((opt, i) => {
        const isSelected = selectedOption === i;
        const isCorrectAnswer = i === correctIndex;

        let btnClass = "justify-start h-auto py-4 px-6 text-lg whitespace-normal text-left font-normal border-2 transition-all";

        if (feedback) {
          if (isCorrectAnswer) {
            btnClass = cn(btnClass, "border-emerald-500 bg-emerald-50 text-emerald-900");
          } else if (isSelected && !isCorrectAnswer) {
            btnClass = cn(btnClass, "border-destructive bg-destructive/10 text-destructive");
          } else {
            btnClass = cn(btnClass, "opacity-40");
          }
        } else if (isSelected) {
          btnClass = cn(btnClass, "border-primary bg-primary/5");
        } else {
          btnClass = cn(btnClass, "hover:border-primary/50");
        }

        return (
          <Button
            key={i}
            variant="outline"
            className={btnClass}
            onClick={() => onSelect(i)}
            disabled={feedback !== null}
          >
            {opt}
          </Button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Text answer (cloze + type_answer)
// ---------------------------------------------------------------------------

function TextAnswerInput({ type, sentence, inputValue, feedback, onChange, onSubmit }: {
  type: "cloze" | "type_answer";
  sentence?: string;
  inputValue: string;
  feedback: "correct" | "incorrect" | null;
  onChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!feedback) inputRef.current?.focus();
  }, [feedback, inputValue]);

  const inputClass = cn(
    "text-2xl sm:text-3xl font-medium text-center border-b-2 border-t-0 border-x-0 rounded-none px-0 shadow-none focus-visible:ring-0 bg-transparent h-auto py-2",
    feedback === "correct" && "border-emerald-500 text-emerald-700",
    feedback === "incorrect" && "border-destructive text-destructive",
    !feedback && "border-foreground/30 focus-visible:border-primary"
  );

  if (type === "cloze" && sentence) {
    const parts = sentence.split("___");
    return (
      <form onSubmit={onSubmit} className="space-y-6 mt-8 text-center">
        <div className="text-2xl sm:text-3xl font-medium leading-relaxed flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1">
          {parts.map((part, i) => (
            <span key={i} className="flex items-baseline gap-x-2">
              <span>{part}</span>
              {i < parts.length - 1 && (
                <input
                  ref={inputRef}
                  autoFocus
                  value={inputValue}
                  onChange={(e) => onChange(e.target.value)}
                  disabled={feedback !== null}
                  className={cn(
                    "inline-block w-40 text-center text-2xl sm:text-3xl font-bold border-b-2 border-t-0 border-x-0 rounded-none px-0 shadow-none focus:outline-none bg-transparent",
                    feedback === "correct" && "border-emerald-500 text-emerald-700",
                    feedback === "incorrect" && "border-destructive text-destructive",
                    !feedback && "border-foreground/40 focus:border-primary"
                  )}
                />
              )}
            </span>
          ))}
        </div>
        {!feedback && (
          <Button type="submit" size="lg" disabled={!inputValue.trim()}>
            Check Answer
          </Button>
        )}
      </form>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6 mt-8 max-w-lg mx-auto w-full">
      <input
        ref={inputRef}
        autoFocus
        placeholder="Type your answer..."
        value={inputValue}
        onChange={(e) => onChange(e.target.value)}
        disabled={feedback !== null}
        className={cn(inputClass, "w-full placeholder:text-foreground/25 placeholder:text-xl")}
      />
      {!feedback && (
        <Button type="submit" size="lg" className="w-full" disabled={!inputValue.trim()}>
          Check Answer
        </Button>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Connect (match pairs)
// ---------------------------------------------------------------------------

function ConnectInput({ pairs, feedback, onAnswer }: {
  pairs: { left: string; right: string }[];
  feedback: "correct" | "incorrect" | null;
  onAnswer: (correct: boolean, meta?: { matchedVia: "answer" | "variant" | null; canonical: string }) => void;
}) {
  const [shuffledRight] = useState(() => [...pairs.map(p => p.right)].sort(() => Math.random() - 0.5));
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<Map<number, number>>(new Map()); // leftIdx -> rightIdx
  const [wrongPair, setWrongPair] = useState<[number, number] | null>(null);

  const rightToLeftIdx = new Map(pairs.map((p, i) => [p.right, i]));

  const handleLeftClick = (i: number) => {
    if (feedback || matched.has(i)) return;
    setSelectedLeft(prev => prev === i ? null : i);
  };

  const handleRightClick = (rightItem: string) => {
    if (feedback || selectedLeft === null) return;
    const rightIdx = shuffledRight.indexOf(rightItem);
    const correctLeftIdx = rightToLeftIdx.get(rightItem)!;
    const isCorrectMatch = correctLeftIdx === selectedLeft;

    if (isCorrectMatch) {
      const newMatched = new Map(matched);
      newMatched.set(selectedLeft, rightIdx);
      setMatched(newMatched);
      setSelectedLeft(null);

      if (newMatched.size === pairs.length) {
        setTimeout(() => onAnswer(true, { matchedVia: "answer", canonical: "" }), 300);
      }
    } else {
      setWrongPair([selectedLeft, rightIdx]);
      setTimeout(() => {
        setWrongPair(null);
        setSelectedLeft(null);
      }, 600);
    }
  };

  const matchedRightIdxs = new Set(matched.values());

  return (
    <div className="mt-8 grid grid-cols-2 gap-3 max-w-lg mx-auto w-full">
      <div className="space-y-2">
        {pairs.map((pair, i) => {
          const isMatched = matched.has(i);
          const isSelected = selectedLeft === i;
          const isWrong = wrongPair?.[0] === i;
          return (
            <button
              key={i}
              onClick={() => handleLeftClick(i)}
              disabled={!!feedback || isMatched}
              className={cn(
                "w-full py-3 px-4 rounded-lg border-2 text-left font-medium transition-all text-sm cursor-pointer",
                isMatched && "border-emerald-500 bg-emerald-50 text-emerald-800 opacity-70 cursor-default",
                isSelected && !isMatched && "border-primary bg-primary/10 shadow-sm",
                isWrong && "border-destructive bg-destructive/10 animate-pulse",
                !isMatched && !isSelected && !isWrong && "border-border hover:border-primary/50 hover:bg-secondary/50"
              )}
            >
              {pair.left}
            </button>
          );
        })}
      </div>
      <div className="space-y-2">
        {shuffledRight.map((rightItem, i) => {
          const isMatched = matchedRightIdxs.has(i);
          const isWrong = wrongPair?.[1] === i;
          return (
            <button
              key={i}
              onClick={() => handleRightClick(rightItem)}
              disabled={!!feedback || isMatched || selectedLeft === null}
              className={cn(
                "w-full py-3 px-4 rounded-lg border-2 text-left font-medium transition-all text-sm cursor-pointer",
                isMatched && "border-emerald-500 bg-emerald-50 text-emerald-800 opacity-70 cursor-default",
                isWrong && "border-destructive bg-destructive/10 animate-pulse",
                !isMatched && !isWrong && selectedLeft !== null && "border-border hover:border-primary/50 hover:bg-secondary/50",
                !isMatched && !isWrong && selectedLeft === null && "border-border opacity-60 cursor-not-allowed"
              )}
            >
              {rightItem}
            </button>
          );
        })}
      </div>
    </div>
  );
}
