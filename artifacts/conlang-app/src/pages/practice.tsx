import { useState, useEffect, useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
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
import { Loader2, ArrowRight, XCircle, CheckCircle2, RotateCcw, Home, Shuffle, Star, Tag, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Pattern matching helpers
// ---------------------------------------------------------------------------

function fisherYates<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function expandPattern(pattern: string): string[] {
  const tokens = pattern.trim().split(/\s+/);
  // Each token → list of alternatives, where "" means "omit this word"
  const groups: string[][] = tokens.map(token => {
    // [word] or (word) → optional: can appear or be omitted
    const optMatch = token.match(/^\[(.+)\]$/) || token.match(/^\((.+)\)$/);
    if (optMatch) {
      return ["", ...optMatch[1].split("/")];
    }
    // word1/word2 → pick one
    return token.split("/");
  });

  let combos: string[][] = [[]];
  for (const group of groups) {
    combos = combos.flatMap(existing =>
      group.map(alt => (alt ? [...existing, alt] : existing))
    );
  }

  // Join, normalise whitespace, deduplicate
  return [...new Set(combos.map(c => c.join(" ").replace(/\s+/g, " ").trim()))];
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
    if (expandPattern(normalize(variant)).includes(inp)) {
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
    starred?: boolean;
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
  flipped?: boolean;
}

type PracticeMode = "srs" | "all" | "starred" | "tag";

// ---------------------------------------------------------------------------
// Main Practice component
// ---------------------------------------------------------------------------

export default function Practice() {
  const [, setLocation] = useLocation();
  const searchString = useSearch();
  const urlParams = new URLSearchParams(searchString);

  const mode: PracticeMode =
    urlParams.get("starred") === "true" ? "starred" :
    urlParams.get("all") === "true" ? "all" :
    urlParams.get("tag") ? "tag" :
    "srs";
  const tagFilter = urlParams.get("tag") ?? undefined;

  const isSrs = mode === "srs";
  const isFiltered = !isSrs;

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

  const queryClient = useQueryClient();
  const { data: dueCardsData, isLoading: dueLoading, isFetching: dueFetching } = useGetDueCards(
    { limit: 50 },
    { query: { queryKey: getGetDueCardsQueryKey({ limit: 50 }), refetchOnWindowFocus: false, enabled: isSrs } }
  );

  // Build listQuestions params based on mode
  const listParams = mode === "starred" ? { starred: true } :
    mode === "tag" && tagFilter ? { tag: tagFilter } : {};

  const listQueryKey = [...getListQuestionsQueryKey(), mode, tagFilter];
  const { data: listQuestionsData, isLoading: listLoading } = useListQuestions(
    listParams,
    { query: { queryKey: listQueryKey, refetchOnWindowFocus: false, enabled: isFiltered } }
  );

  // Build card list once data arrives
  useEffect(() => {
    if (cards !== null) return;
    if (isSrs && dueFetching) return; // wait for fresh SRS data before building
    const dataReady = isSrs ? !!dueCardsData : !!listQuestionsData;
    if (!dataReady) return;

    const rawCards: CardItem[] = isSrs
      ? (dueCardsData ?? []).map(c => ({
          question: c.question as CardItem["question"],
          progress: c.progress as CardItem["progress"]
        }))
      : (listQuestionsData ?? []).map(q => ({
          question: q as CardItem["question"],
          progress: {
            id: 0, questionId: q.id, interval: 1, easeFactor: 2.5,
            reviewCount: 0, correctCount: 0,
            nextReview: new Date().toISOString(), lastReviewed: null
          }
        }));

    // Apply fixed direction (reverse = show answer, type source)
    const processed = rawCards.map(card => {
      const c = card.question.content;
      if (card.question.type === "type_answer" && c.source) {
        return { ...card, flipped: c.direction === "reverse" };
      }
      return card;
    });

    setCards(isFiltered ? fisherYates(processed) : processed);
  }, [dueCardsData, listQuestionsData, isSrs, isFiltered, cards, dueFetching]);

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
    queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
    setIsFinished(true);
  }, [sessionId, completeSession, cardsReviewed, correctCount, queryClient]);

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
    const handler = (e: KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); handleNext(); } };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [feedback, handleNext]);

  const handleAnswer = (isCorrect: boolean, meta?: { matchedVia: "answer" | "variant" | null; canonical: string }) => {
    setFeedback(isCorrect ? "correct" : "incorrect");
    setFeedbackMeta(meta ?? null);
    setCardsReviewed(prev => prev + 1);
    if (isCorrect) setCorrectCount(prev => prev + 1);
    if (cards?.[currentIndex]) {
      submitReview.mutate({
        data: { questionId: cards[currentIndex].question.id, quality: isCorrect ? 5 : 1, sessionId }
      });
    }
  };

  const dataLoading = isSrs ? (dueLoading || dueFetching) : listLoading;
  const showSpinner = dataLoading || startSession.isPending || !sessionId || cards === null;

  if (showSpinner && !isFinished) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Preparing your session…</p>
      </div>
    );
  }

  // "All caught up" — only for SRS mode with no due cards
  if (!isFinished && (!cards || cards.length === 0)) {
    const hasTagFilter = urlParams.get("tag");
    const hasStarredFilter = urlParams.get("starred") === "true";
    const filterLabel = hasTagFilter ? `"${hasTagFilter}"` : hasStarredFilter ? "starred" : null;

    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="bg-secondary/50 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="h-12 w-12 text-primary" />
          </div>
          <h2 className="text-3xl font-serif font-bold text-foreground">
            {filterLabel ? `No "${filterLabel}" cards` : "All caught up!"}
          </h2>
          <p className="text-muted-foreground text-lg">
            {filterLabel
              ? `No questions found for the ${filterLabel} filter.`
              : "No cards are due right now — your schedule is clear."}
          </p>
          <div className="pt-4 space-y-3">
            {isSrs && (
              <Button size="lg" className="w-full" onClick={() => setLocation("/practice?all=true")}>
                <Shuffle className="mr-2 h-4 w-4" /> Practice anyway (all cards)
              </Button>
            )}
            <Button variant="outline" size="lg" className="w-full" onClick={() => setLocation("/")}>
              <Home className="mr-2 h-4 w-4" /> Back to Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (isFinished) {
    const score = cardsReviewed > 0 ? Math.round((correctCount / cardsReviewed) * 100) : 0;
    const isPerfect = score === 100 && cardsReviewed > 0;
    const isGreat = score >= 80;
    const trophy = isPerfect
      ? { bg: "bg-yellow-100", icon: "text-yellow-500", score: "text-yellow-600", card: "bg-yellow-50" }
      : isGreat
      ? { bg: "bg-emerald-100", icon: "text-emerald-500", score: "text-emerald-600", card: "bg-emerald-50" }
      : { bg: "bg-secondary", icon: "text-muted-foreground", score: "text-primary", card: "bg-secondary/50" };

    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-500">
        <Card className="max-w-md w-full border-border shadow-xl">
          <CardContent className="p-8 text-center space-y-5">
            <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto ${trophy.bg} animate-in zoom-in duration-700`}>
              <Trophy className={`h-10 w-10 ${trophy.icon}`} />
            </div>
            <div>
              <h2 className="text-3xl font-serif font-bold text-foreground">
                {isPerfect ? "Perfect session!" : isGreat ? "Well done!" : "Session complete"}
              </h2>
              {isPerfect && (
                <p className="text-sm text-muted-foreground mt-1">Every answer correct — flawless.</p>
              )}
              {isGreat && !isPerfect && (
                <p className="text-sm text-muted-foreground mt-1">Great work keeping up the practice.</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-secondary/50 p-4 rounded-xl">
                <div className="text-sm text-muted-foreground mb-1">Reviewed</div>
                <div className="text-3xl font-bold text-foreground">{cardsReviewed}</div>
              </div>
              <div className={`p-4 rounded-xl ${trophy.card}`}>
                <div className="text-sm text-muted-foreground mb-1">Score</div>
                <div className={`text-3xl font-bold ${trophy.score}`}>{score}%</div>
              </div>
            </div>
            <div className="space-y-3 pt-2">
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

  const currentCard = cards![currentIndex];
  const progress = (currentIndex / cards!.length) * 100;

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
          <div className="flex items-center gap-2">
            {mode === "starred" && <Star className="h-4 w-4 fill-yellow-400 stroke-yellow-500" />}
            {mode === "tag" && tagFilter && <span className="text-xs text-muted-foreground font-medium">{tagFilter}</span>}
            <span className="text-sm font-medium text-muted-foreground min-w-[3rem] text-right">
              {currentIndex + 1} / {cards!.length}
            </span>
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
// ArrangeInput
// ---------------------------------------------------------------------------

function ArrangeInput({ answer, distractors, alternatives = [], feedback, onAnswer }: {
  answer: string[];
  distractors: string[];
  alternatives?: string[][];
  feedback: "correct" | "incorrect" | null;
  onAnswer: (correct: boolean, meta?: { matchedVia: "answer" | "variant" | null; canonical: string }) => void;
}) {
  const [allTiles] = useState<string[]>(() => fisherYates([...answer, ...distractors]));
  const [usedIndices, setUsedIndices] = useState<number[]>([]);
  const [shakeCount, setShakeCount] = useState(0);

  if (!answer.length) {
    return (
      <div className="mt-8 text-center text-muted-foreground space-y-4">
        <p>No tiles defined for this question.</p>
        <Button variant="outline" onClick={() => onAnswer(true, { matchedVia: "answer", canonical: "" })}>Skip</Button>
      </div>
    );
  }

  const poolIndices = allTiles.map((_, i) => i).filter(i => !usedIndices.includes(i));

  const handleSelect = (i: number) => { if (feedback) return; setUsedIndices(prev => [...prev, i]); };
  const handleDeselect = (pos: number) => { if (feedback) return; setUsedIndices(prev => prev.filter((_, idx) => idx !== pos)); };

  const matchOrder = (seq: string[], expected: string[]) =>
    seq.length === expected.length && seq.every((t, i) => t.trim().toLowerCase() === expected[i].trim().toLowerCase());

  const handleCheck = () => {
    if (!usedIndices.length || feedback) return;
    const selected = usedIndices.map(i => allTiles[i]);
    const isCorrect =
      matchOrder(selected, answer) ||
      alternatives.some(alt => matchOrder(selected, alt));
    if (!isCorrect) setShakeCount(k => k + 1);
    const canonical = answer.join(" ");
    onAnswer(isCorrect, { matchedVia: isCorrect ? "answer" : null, canonical });
  };

  const isCorrect = feedback === "correct";
  const isIncorrect = feedback === "incorrect";

  const tileBase = "px-3 py-1.5 rounded-lg border-2 text-sm font-medium cursor-pointer select-none";

  return (
    <LayoutGroup>
      <div className="space-y-5 mt-6">
        {/* Answer drop zone */}
        <motion.div
          key={shakeCount}
          animate={isIncorrect ? { x: [0, -8, 8, -6, 6, -4, 4, 0] } : { x: 0 }}
          transition={{ duration: 0.45 }}
          className={cn(
            "min-h-[58px] p-3 rounded-xl border-2 border-dashed flex flex-wrap gap-2 items-center transition-colors duration-300",
            !feedback && "border-border bg-secondary/30",
            isCorrect && "border-emerald-400 bg-emerald-50/60",
            isIncorrect && "border-destructive/60 bg-destructive/5"
          )}
        >
          <AnimatePresence mode="popLayout">
            {usedIndices.length === 0 && (
              <motion.span
                key="placeholder"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-muted-foreground text-sm"
              >
                Tap tiles below to build your answer…
              </motion.span>
            )}
            {usedIndices.map((tileIdx, pos) => (
              <motion.button
                key={`selected-${tileIdx}`}
                layoutId={`tile-${tileIdx}`}
                type="button"
                onClick={() => handleDeselect(pos)}
                disabled={!!feedback}
                initial={{ scale: 0.75, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.75, opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 26 }}
                whileHover={!feedback ? { scale: 1.05 } : {}}
                whileTap={!feedback ? { scale: 0.95 } : {}}
                className={cn(
                  tileBase,
                  "transition-colors duration-150",
                  !feedback && "border-primary bg-primary/10 text-primary hover:bg-destructive/10 hover:border-destructive hover:text-destructive",
                  isCorrect && "border-emerald-500 bg-emerald-50 text-emerald-800",
                  isIncorrect && "border-destructive/70 bg-destructive/10 text-destructive"
                )}
              >
                {allTiles[tileIdx]}
              </motion.button>
            ))}
          </AnimatePresence>
        </motion.div>

        {/* Tile pool */}
        <div className="flex flex-wrap gap-2 justify-center min-h-[40px]">
          <AnimatePresence mode="popLayout">
            {poolIndices.map(i => (
              <motion.button
                key={`pool-${i}`}
                layoutId={`tile-${i}`}
                type="button"
                onClick={() => handleSelect(i)}
                disabled={!!feedback}
                initial={{ scale: 0.75, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.75, opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 26 }}
                whileHover={!feedback ? { scale: 1.06, y: -2 } : {}}
                whileTap={!feedback ? { scale: 0.94 } : {}}
                className={cn(
                  tileBase,
                  "border-border bg-card transition-colors duration-150",
                  !feedback && "hover:border-primary/60 hover:bg-primary/5 hover:text-primary"
                )}
              >
                {allTiles[i]}
              </motion.button>
            ))}
          </AnimatePresence>
        </div>

        {!feedback && (
          <Button size="lg" className="w-full" onClick={handleCheck} disabled={!usedIndices.length}>
            Check Answer
          </Button>
        )}
      </div>
    </LayoutGroup>
  );
}

// ---------------------------------------------------------------------------
// ParadigmInput
// ---------------------------------------------------------------------------

function ParadigmInput({ title, rows, feedback, onAnswer }: {
  title?: string;
  rows: { label: string; answer: string }[];
  feedback: "correct" | "incorrect" | null;
  onAnswer: (correct: boolean, meta?: { matchedVia: "answer" | "variant" | null; canonical: string }) => void;
}) {
  const [values, setValues] = useState<string[]>(() => rows.map(() => ""));
  const [rowResults, setRowResults] = useState<boolean[] | null>(null);

  if (!rows.length) {
    return (
      <div className="mt-8 text-center text-muted-foreground space-y-4">
        <p>No rows defined for this paradigm.</p>
        <Button variant="outline" onClick={() => onAnswer(true, { matchedVia: "answer", canonical: "" })}>Skip</Button>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback) return;
    const results = rows.map((row, i) => checkAnswer(values[i], row.answer, []).correct);
    setRowResults(results);
    const allCorrect = results.every(r => r);
    const canonical = rows.map(r => `${r.label}: ${r.answer}`).join(" | ");
    onAnswer(allCorrect, { matchedVia: allCorrect ? "answer" : null, canonical });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 mt-6 w-full max-w-lg mx-auto">
      {title && <p className="text-sm font-medium text-center text-muted-foreground">{title}</p>}
      <div className="rounded-xl border border-border overflow-hidden">
        <table className="w-full text-sm">
          <tbody>
            {rows.map((row, i) => {
              const cellOk = rowResults ? rowResults[i] : null;
              return (
                <tr key={i} className={cn(
                  "border-b border-border last:border-b-0 transition-colors",
                  cellOk === true && "bg-emerald-50",
                  cellOk === false && "bg-destructive/5"
                )}>
                  <td className="px-4 py-3 font-medium text-foreground w-[45%]">{row.label}</td>
                  <td className="px-4 py-2 w-[55%]">
                    {feedback ? (
                      <div className="flex items-center gap-2">
                        <span className={cn("font-medium", cellOk ? "text-emerald-700" : "text-destructive")}>
                          {values[i] || "—"}
                        </span>
                        {cellOk === false && (
                          <span className="text-muted-foreground text-xs">→ {row.answer}</span>
                        )}
                      </div>
                    ) : (
                      <input
                        autoFocus={i === 0}
                        value={values[i]}
                        onChange={e => setValues(prev => prev.map((v, idx) => idx === i ? e.target.value : v))}
                        className="w-full bg-transparent border-b border-foreground/30 focus:border-primary focus:outline-none py-1 text-sm"
                        placeholder="…"
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!feedback && (
        <Button type="submit" size="lg" className="w-full" disabled={values.every(v => !v.trim())}>
          Check All
        </Button>
      )}
    </form>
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
  }, [question.id, flipped]);

  const content = question.content;

  let displayPrompt = question.prompt;
  let effectiveAnswer = content.answer as string | undefined;
  let effectiveVariants = (content.acceptedVariants as string[]) ?? [];
  let effectiveSource = content.source as string | undefined;

  if (flipped && content.source) {
    displayPrompt = `Translate: \u201c${content.answer}\u201d`;
    effectiveAnswer = content.source as string;
    effectiveVariants = [];
    effectiveSource = content.answer as string;
  }

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback || !inputValue.trim()) return;
    const result = checkAnswer(inputValue, effectiveAnswer ?? "", effectiveVariants);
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

  return (
    <div className="w-full space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
      {displayPrompt && (
        <h2 className="text-2xl sm:text-3xl font-serif font-medium text-foreground text-center leading-relaxed">
          {displayPrompt}
        </h2>
      )}

      {question.type === "multiple_choice" && (
        <MultipleChoiceInput
          options={(content.options as string[]) ?? []}
          correctIndex={(content.correctIndex as number) ?? 0}
          selectedOption={selectedOption}
          feedback={feedback}
          onSelect={handleMultipleChoice}
        />
      )}

      {question.type === "cloze" && (
        <ClozeInput
          sentence={(content.sentence as string) ?? ""}
          answer={(content.answer as string) ?? ""}
          translation={(content.translation as string | undefined)}
          clozeOptions={(content.clozeOptions as string[] | undefined)}
          clozeCorrectIndex={(content.clozeCorrectIndex as number | undefined) ?? 0}
          inputValue={inputValue}
          feedback={feedback}
          onChange={setInputValue}
          onSubmit={handleTextSubmit}
          onAnswer={onAnswer}
        />
      )}

      {question.type === "type_answer" && (
        <TypeAnswerInput
          stimulus={(() => {
            const src = effectiveSource?.split("/")[0]?.trim();
            if (!src) return undefined;
            if (displayPrompt.toLowerCase().includes(src.toLowerCase())) return undefined;
            return src;
          })()}
          inputValue={inputValue}
          feedback={feedback}
          onChange={setInputValue}
          onSubmit={handleTextSubmit}
        />
      )}

      {question.type === "connect" && (
        <ConnectInput
          pairs={(content.pairs as { left: string; right: string }[] | undefined) ?? []}
          feedback={feedback}
          onAnswer={onAnswer}
        />
      )}

      {question.type === "arrange" && (
        <ArrangeInput
          answer={(content.answer as string[]) ?? []}
          distractors={(content.distractors as string[] | undefined) ?? []}
          alternatives={(content.alternatives as string[][] | undefined) ?? []}
          feedback={feedback}
          onAnswer={onAnswer}
        />
      )}

      {question.type === "paradigm" && (
        <ParadigmInput
          title={content.title as string | undefined}
          rows={(content.rows as { label: string; answer: string }[] | undefined) ?? []}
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
          <Button key={i} variant="outline" className={btnClass} onClick={() => onSelect(i)} disabled={feedback !== null}>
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

function ClozeInput({
  sentence,
  answer,
  translation,
  clozeOptions,
  clozeCorrectIndex,
  inputValue,
  feedback,
  onChange,
  onSubmit,
  onAnswer,
}: {
  sentence: string;
  answer: string;
  translation?: string;
  clozeOptions?: string[];
  clozeCorrectIndex: number;
  inputValue: string;
  feedback: "correct" | "incorrect" | null;
  onChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onAnswer: (correct: boolean, meta?: { matchedVia: "answer" | "variant" | null; canonical: string }) => void;
}) {
  const parts = sentence.split("___");
  const isMcMode = clozeOptions && clozeOptions.length >= 2;
  const [selectedClozeOpt, setSelectedClozeOpt] = useState<number | null>(null);

  const handleMcSelect = (i: number) => {
    if (feedback) return;
    setSelectedClozeOpt(i);
    const isCorrect = i === clozeCorrectIndex;
    const canonical = clozeOptions![clozeCorrectIndex] ?? answer;
    onAnswer(isCorrect, { matchedVia: isCorrect ? "answer" : null, canonical });
  };

  const sentenceDisplay = (
    <div className="text-2xl sm:text-3xl font-medium leading-relaxed flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1">
      {parts.map((part, i) => (
        <span key={i} className="flex items-baseline gap-x-2">
          <span>{part}</span>
          {i < parts.length - 1 && (
            isMcMode ? (
              <span className={cn(
                "inline-block min-w-[6rem] px-3 border-b-2 text-center font-bold transition-colors duration-150",
                feedback === "correct" && "border-emerald-500 text-emerald-700",
                feedback === "incorrect" && "border-destructive text-destructive",
                !feedback && "border-foreground/30"
              )}>
                {feedback && (clozeOptions![clozeCorrectIndex] ?? "")}
              </span>
            ) : (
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
            )
          )}
        </span>
      ))}
    </div>
  );

  if (isMcMode) {
    return (
      <div className="space-y-6 mt-8 text-center">
        {sentenceDisplay}
        {translation && (
          <p className="text-base text-muted-foreground italic">"{translation}"</p>
        )}
        <div className="grid grid-cols-2 gap-3 max-w-lg mx-auto mt-4">
          {clozeOptions!.filter(o => o.trim()).map((opt, i) => {
            const isSelected = selectedClozeOpt === i;
            const isCorrectAnswer = i === clozeCorrectIndex;
            let btnClass = "h-auto py-3 px-4 text-base whitespace-normal font-normal border-2 transition-all duration-150";
            if (feedback) {
              if (isCorrectAnswer) btnClass = cn(btnClass, "border-emerald-500 bg-emerald-50 text-emerald-900");
              else if (isSelected) btnClass = cn(btnClass, "border-destructive bg-destructive/10 text-destructive");
              else btnClass = cn(btnClass, "opacity-40");
            } else {
              btnClass = cn(btnClass, "hover:border-primary/50");
            }
            return (
              <Button key={i} variant="outline" className={btnClass} onClick={() => handleMcSelect(i)} disabled={!!feedback}>
                {opt}
              </Button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6 mt-8 text-center">
      {sentenceDisplay}
      {translation && (
        <p className="text-base text-muted-foreground italic">"{translation}"</p>
      )}
      {!feedback && <Button type="submit" size="lg" disabled={!inputValue.trim()}>Check Answer</Button>}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Type answer
// ---------------------------------------------------------------------------

function TypeAnswerInput({ stimulus, inputValue, feedback, onChange, onSubmit }: {
  stimulus?: string;
  inputValue: string;
  feedback: "correct" | "incorrect" | null;
  onChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!feedback) inputRef.current?.focus(); }, [feedback]);

  return (
    <form onSubmit={onSubmit} className="space-y-6 mt-8 max-w-lg mx-auto w-full">
      {stimulus && (
        <p className="text-2xl sm:text-3xl font-serif font-medium text-foreground text-center">{stimulus}</p>
      )}
      <input
        ref={inputRef}
        autoFocus
        placeholder="Type your answer…"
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
        <Button type="submit" size="lg" className="w-full" disabled={!inputValue.trim()}>Check Answer</Button>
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
  const safePairs = pairs ?? [];

  const [shuffledRight] = useState(() =>
    fisherYates(safePairs.map(p => p.right))
  );
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<Map<number, number>>(new Map());
  const [wrongPair, setWrongPair] = useState<[number, number] | null>(null);

  if (safePairs.length === 0) {
    return (
      <div className="mt-8 text-center text-muted-foreground">
        <p>This connect question has no pairs defined yet.</p>
        <Button variant="outline" className="mt-4" onClick={() => onAnswer(true, { matchedVia: "answer", canonical: "" })}>
          Skip
        </Button>
      </div>
    );
  }

  const rightToLeftIdx = new Map(safePairs.map((p, i) => [p.right, i]));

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
      if (newMatched.size === safePairs.length) {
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
        {safePairs.map((pair, i) => {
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
