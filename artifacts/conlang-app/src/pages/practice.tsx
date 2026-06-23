import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import {
  useStartSession,
  useCompleteSession,
  useGetDueCards,
  getGetDueCardsQueryKey,
  useListQuestions,
  getListQuestionsQueryKey,
  useSubmitReview
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Loader2, ArrowRight, XCircle, CheckCircle2, RotateCcw, Home, Shuffle } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Pattern matching helpers
// ---------------------------------------------------------------------------

function expandPattern(pattern: string): string[] {
  const tokens = pattern.trim().split(/\s+/);
  const groups = tokens.map(token => token.split("/"));
  let combos: string[][] = [[]];
  for (const group of groups) {
    combos = combos.flatMap(existing => group.map(alt => [...existing, alt]));
  }
  return combos.map(c => c.join(" "));
}

function normalize(s: string) {
  return s.trim().toLowerCase().replace(/[.,!?;:'"]+$/, "").trim();
}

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
// Types
// ---------------------------------------------------------------------------

interface CardItem {
  question: {
    id: number;
    type: string;
    prompt: string;
    content: Record<string, unknown>;
    tags: string[];
    createdAt: string;
  };
  progress: {
    id: number;
    questionId: number;
    interval: number;
    easeFactor: number;
    reviewCount: number;
    correctCount: number;
    nextReview: string;
    lastReviewed: string | null;
  };
  flipped?: boolean; // for bidirectional questions
}

// ---------------------------------------------------------------------------
// Main Practice component
// ---------------------------------------------------------------------------

export default function Practice() {
  const [, setLocation] = useLocation();
  const searchString = useSearch();
  const practiceAll = new URLSearchParams(searchString).get("all") === "true";

  const [sessionId, setSessionId] = useState<number | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [cardsReviewed, setCardsReviewed] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [feedback, setFeedback] = useState<"correct" | "incorrect" | null>(null);
  const [feedbackMeta, setFeedbackMeta] = useState<{ matchedVia: "answer" | "variant" | null; canonical: string } | null>(null);
  const [cards, setCards] = useState<CardItem[] | null>(null);

  const startSession = useStartSession();
  const completeSession = useCompleteSession();
  const submitReview = useSubmitReview();

  const { data: dueCardsData, isLoading: dueLoading } = useGetDueCards(
    { limit: 50 },
    { query: { queryKey: getGetDueCardsQueryKey({ limit: 50 }), refetchOnWindowFocus: false, enabled: !practiceAll } }
  );

  const { data: allQuestionsData, isLoading: allLoading } = useListQuestions(
    {},
    { query: { queryKey: getListQuestionsQueryKey(), refetchOnWindowFocus: false, enabled: practiceAll } }
  );

  // Build the card list once data has loaded, applying bidirectional flipping
  useEffect(() => {
    if (cards !== null) return; // already built
    // Wait until data has actually arrived
    const dataReady = practiceAll ? !!allQuestionsData : !!dueCardsData;
    if (!dataReady) return;

    const rawCards: CardItem[] = practiceAll
      ? (allQuestionsData ?? []).map(q => ({
          question: q as CardItem["question"],
          progress: {
            id: 0, questionId: q.id, interval: 1, easeFactor: 2.5,
            reviewCount: 0, correctCount: 0,
            nextReview: new Date().toISOString(), lastReviewed: null
          }
        }))
      : (dueCardsData ?? []).map(c => ({
          question: c.question as CardItem["question"],
          progress: c.progress as CardItem["progress"]
        }));

    // Apply bidirectional flipping
    const processed = rawCards.map(card => {
      const content = card.question.content;
      if (
        card.question.type === "type_answer" &&
        content.source &&
        content.bidirectional
      ) {
        return { ...card, flipped: Math.random() < 0.5 };
      }
      return card;
    });

    // Shuffle if practicing all
    if (practiceAll) processed.sort(() => Math.random() - 0.5);

    setCards(processed); // always set, even if empty (triggers "All caught up" state)
  }, [dueCardsData, allQuestionsData, practiceAll, cards]);

  useEffect(() => {
    if (!sessionId && !startSession.isPending) {
      startSession.mutate({ data: {} }, {
        onSuccess: (data) => setSessionId(data.id)
      });
    }
  }, [sessionId, startSession]);

  const finishSession = useCallback(() => {
    if (sessionId) {
      completeSession.mutate({ id: sessionId, data: { cardsReviewed, correctCount } });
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

  useEffect(() => {
    if (!feedback) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Enter") { e.preventDefault(); handleNext(); }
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
          sessionId
        }
      });
    }
  };

  const dataLoading = practiceAll ? allLoading : dueLoading;
  // Show spinner while: data is fetching, session is starting, or cards haven't been built yet
  const showSpinner = dataLoading || startSession.isPending || !sessionId || cards === null;

  if (showSpinner && !isFinished) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Preparing your session...</p>
      </div>
    );
  }

  if (!isFinished && (!cards || cards.length === 0)) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="bg-secondary/50 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="h-12 w-12 text-primary" />
          </div>
          <h2 className="text-3xl font-serif font-bold text-foreground">All caught up!</h2>
          <p className="text-muted-foreground text-lg">
            No cards are due right now — your schedule is clear.
          </p>
          <div className="pt-4 space-y-3">
            <Button size="lg" className="w-full" onClick={() => setLocation("/practice?all=true")}>
              <Shuffle className="mr-2 h-4 w-4" /> Practice anyway
            </Button>
            <Button variant="outline" size="lg" className="w-full" onClick={() => setLocation("/")}>
              <Home className="mr-2 h-4 w-4" /> Back to Dashboard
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
            flipped={currentCard.flipped ?? false}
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
                {feedback === "correct"
                  ? <><CheckCircle2 className="h-6 w-6 shrink-0" /> Correct!</>
                  : <><XCircle className="h-6 w-6 shrink-0" /> Incorrect</>}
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

function QuestionDisplay({ question, flipped, feedback, onAnswer }: {
  question: CardItem["question"];
  flipped: boolean;
  feedback: "correct" | "incorrect" | null;
  onAnswer: (correct: boolean, meta?: { matchedVia: "answer" | "variant" | null; canonical: string }) => void;
}) {
  const [inputValue, setInputValue] = useState("");
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  useEffect(() => {
    setInputValue("");
    setSelectedOption(null);
  }, [question.id]);

  const content = question.content;

  // Resolve effective prompt and answer, accounting for bidirectional flip
  let displayPrompt = question.prompt;
  let effectiveAnswer = content.answer as string | undefined;
  let effectiveVariants = (content.acceptedVariants as string[]) ?? [];
  let effectiveSource = content.source as string | undefined;

  if (flipped && content.source) {
    // Reversed: show the translation as the stimulus, expect the source back
    displayPrompt = `Translate: \u201c${content.answer}\u201d`;
    effectiveAnswer = content.source as string;
    effectiveVariants = [];
    effectiveSource = content.answer as string;
  }

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback || !inputValue.trim()) return;

    const answer = effectiveAnswer ?? "";
    const variants = effectiveVariants;

    const result = checkAnswer(inputValue, answer, variants);
    onAnswer(result.correct, result);
  };

  const handleMultipleChoice = (index: number) => {
    if (feedback) return;
    setSelectedOption(index);
    const correctIndex = content.correctIndex as number;
    const isCorrect = index === correctIndex;
    const canonical = (content.options as string[])[correctIndex];
    onAnswer(isCorrect, { matchedVia: isCorrect ? "answer" : null, canonical });
  };

  // Resolved display prompt (may use source as stimulus)
  const stimulus = effectiveSource ?? displayPrompt;

  return (
    <div className="w-full space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
      {displayPrompt && (
        <h2 className="text-2xl sm:text-3xl font-serif font-medium text-foreground text-center leading-relaxed">
          {displayPrompt}
        </h2>
      )}

      {question.type === "multiple_choice" && (
        <MultipleChoiceInput
          options={content.options as string[]}
          correctIndex={content.correctIndex as number}
          selectedOption={selectedOption}
          feedback={feedback}
          onSelect={handleMultipleChoice}
        />
      )}

      {(question.type === "cloze") && (
        <ClozeInput
          sentence={content.sentence as string}
          answer={content.answer as string}
          inputValue={inputValue}
          feedback={feedback}
          onChange={setInputValue}
          onSubmit={handleTextSubmit}
        />
      )}

      {question.type === "type_answer" && (
        <TypeAnswerInput
          stimulus={!flipped && content.source ? (content.source as string) : undefined}
          inputValue={inputValue}
          feedback={feedback}
          onChange={setInputValue}
          onSubmit={handleTextSubmit}
          correctAnswer={effectiveAnswer}
        />
      )}

      {question.type === "connect" && (
        <ConnectInput
          pairs={content.pairs as { left: string; right: string }[]}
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

        let btnClass = "justify-start h-auto py-4 px-6 text-lg whitespace-normal text-left font-normal border-2 transition-all duration-150";

        if (feedback) {
          if (isCorrectAnswer) btnClass = cn(btnClass, "border-emerald-500 bg-emerald-50 text-emerald-900");
          else if (isSelected) btnClass = cn(btnClass, "border-destructive bg-destructive/10 text-destructive");
          else btnClass = cn(btnClass, "opacity-40");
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
// Cloze
// ---------------------------------------------------------------------------

function ClozeInput({ sentence, answer, inputValue, feedback, onChange, onSubmit }: {
  sentence: string;
  answer: string;
  inputValue: string;
  feedback: "correct" | "incorrect" | null;
  onChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const parts = sentence.split("___");
  return (
    <form onSubmit={onSubmit} className="space-y-6 mt-8 text-center">
      <div className="text-2xl sm:text-3xl font-medium leading-relaxed flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1">
        {parts.map((part, i) => (
          <span key={i} className="flex items-baseline gap-x-2">
            <span>{part}</span>
            {i < parts.length - 1 && (
              <input
                autoFocus
                value={inputValue}
                onChange={(e) => onChange(e.target.value)}
                disabled={feedback !== null}
                className={cn(
                  "inline-block w-40 text-center text-2xl sm:text-3xl font-bold border-b-2 border-t-0 border-x-0 rounded-none px-0 shadow-none focus:outline-none bg-transparent transition-colors duration-150",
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
        <Button type="submit" size="lg" disabled={!inputValue.trim()}>Check Answer</Button>
      )}
      {feedback === "incorrect" && (
        <p className="text-emerald-700 font-medium text-lg">
          Answer: <span className="font-bold">{answer}</span>
        </p>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Type answer
// ---------------------------------------------------------------------------

function TypeAnswerInput({ stimulus, inputValue, feedback, onChange, onSubmit, correctAnswer }: {
  stimulus?: string;
  inputValue: string;
  feedback: "correct" | "incorrect" | null;
  onChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  correctAnswer?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!feedback) inputRef.current?.focus();
  }, [feedback]);

  return (
    <form onSubmit={onSubmit} className="space-y-6 mt-8 max-w-lg mx-auto w-full">
      {stimulus && (
        <p className="text-2xl sm:text-3xl font-serif font-medium text-foreground text-center">
          {stimulus}
        </p>
      )}
      <input
        ref={inputRef}
        autoFocus
        placeholder="Type your answer..."
        value={inputValue}
        onChange={(e) => onChange(e.target.value)}
        disabled={feedback !== null}
        className={cn(
          "w-full text-center text-2xl sm:text-3xl font-medium border-b-2 border-t-0 border-x-0 rounded-none px-0 py-2 shadow-none focus:outline-none bg-transparent placeholder:text-foreground/25 placeholder:text-xl transition-colors duration-150",
          feedback === "correct" && "border-emerald-500 text-emerald-700",
          feedback === "incorrect" && "border-destructive text-destructive",
          !feedback && "border-foreground/30 focus:border-primary"
        )}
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
  const [matched, setMatched] = useState<Map<number, number>>(new Map());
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
      setTimeout(() => { setWrongPair(null); setSelectedLeft(null); }, 600);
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
                "w-full py-3 px-4 rounded-lg border-2 text-left font-medium transition-all duration-150 text-sm cursor-pointer",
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
                "w-full py-3 px-4 rounded-lg border-2 text-left font-medium transition-all duration-150 text-sm cursor-pointer",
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
