import { SpeakBack } from "@/components/speak-back";
import { GlossText } from "@/components/gloss-text";
import { Illustration } from "@/components/illustration";
import { PassageCard } from "@/components/passage-card";
import { useUnitNotes } from "@/components/unit-notes";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useConlangFont } from "@/lib/conlang-font";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { orderChars } from "@/lib/alphabet";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import { useLocation, useSearch } from "wouter";
import {
  useStartSession,
  useCompleteSession,
  useGetDueCards,
  getGetDueCardsQueryKey,
  useListQuestions,
  getListQuestionsQueryKey,
  useSubmitReview,
  useGetMistakeCards,
  getGetWeeklySummaryQueryKey,
  getGetMistakeCardsQueryKey,
  useListLanguages,
  useUpdateQuestion,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Loader2, ArrowRight, XCircle, CheckCircle2, RotateCcw, Home, Shuffle, Star, Tag, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { splitAnnotationText, type AnnotationCategory } from "@/lib/annotation";
import { ZoomableImage } from "@/components/zoomable-image";
import { AudioClip } from "@/components/audio-clip";
import { browserTimeZone } from "@/components/daily-goal";
import { AlphabetContext, SpecialCharsBar } from "@/components/special-chars-bar";
import { AiExplain } from "@/components/ai-explain";
import { ReferenceHint } from "@/components/reference-hint";

/** What the answer check tells the page; `typed` is the learner's own text for typed answers. */
export type AnswerMeta = { matchedVia: "answer" | "variant" | null; canonical: string; typed?: string };
import { useAuth } from "@workspace/auth-web";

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
    languageId?: number | null;
    ownerId?: string | null;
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
  /** 0/undefined = first time this session; 1+ = a repeat of an earlier mistake. */
  retry?: number;
}

// Missed cards come back after this many other cards, up to MAX_RETRIES times.
const RETRY_GAP = 3;
const MAX_RETRIES = 2;

type PracticeMode = "srs" | "all" | "starred" | "tag" | "language" | "mistakes";

// ---------------------------------------------------------------------------
// Main Practice component
// ---------------------------------------------------------------------------

/** Shows a unit's lesson once per browser session before practising that unit. */
function LessonIntro() {
  const params = new URLSearchParams(useSearch());
  const languageId = params.get("languageId") ? parseInt(params.get("languageId")!, 10) : undefined;
  const unit = params.get("unit") || undefined;
  const { data: notes } = useUnitNotes(languageId ?? 0, !!languageId && !!unit);
  const note = notes?.find((n) => n.unit === unit);
  const seenKey = `fiolingo.lesson.${languageId}.${unit}`;
  const [closed, setClosed] = useState(() => {
    try { return sessionStorage.getItem(seenKey) === "1"; } catch { return false; }
  });
  if (!note || closed) return null;
  const close = () => {
    setClosed(true);
    try { sessionStorage.setItem(seenKey, "1"); } catch { /* ignore */ }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif">{unit}</DialogTitle>
          <DialogDescription>Before you start</DialogDescription>
        </DialogHeader>
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{note.body}</p>
        <DialogFooter><Button onClick={close}>Start practising</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Practice() {
  return (
    <>
      <LessonIntro />
      <PracticeSession />
    </>
  );
}

function PracticeSession() {
  const [, setLocation] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading, login } = useAuth();
  const userCacheScope = user?.id ?? "anonymous";
  const searchString = useSearch();
  const urlParams = new URLSearchParams(searchString);

  const langIdStr = urlParams.get("languageId");
  const languageId = langIdStr ? parseInt(langIdStr, 10) : undefined;
  const unit = urlParams.get("unit") || undefined;

  const mode: PracticeMode =
    urlParams.get("mistakes") === "true" ? "mistakes" :
    urlParams.get("starred") === "true" ? "starred" :
    urlParams.get("all") === "true" ? "all" :
    urlParams.get("tag") ? "tag" :
    languageId ? "language" :
    "srs";
  const tagFilter = urlParams.get("tag") ?? undefined;
  // Mixed practice: shuffled, and word questions are asked in a random direction.
  const mix = urlParams.get("mix") === "1";
  // Hub options: only some question types, a card limit, and plain shuffling.
  const typeFilter = (urlParams.get("types") ?? "").split(",").filter(Boolean);
  const typeKey = typeFilter.join(",");
  const readingOnly = urlParams.get("reading") === "1";
  const cardLimit = Math.max(0, parseInt(urlParams.get("limit") ?? "", 10) || 0);
  const shuffleOnly = urlParams.get("shuffle") === "1";

  const isSrs = mode === "srs" || (mode === "language" && !urlParams.get("all"));
  const isMistakes = mode === "mistakes";
  const isFiltered = !isSrs && !isMistakes;

  const [sessionId, setSessionId] = useState<number | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [cardsReviewed, setCardsReviewed] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [feedback, setFeedback] = useState<"correct" | "incorrect" | null>(null);
  const [feedbackMeta, setFeedbackMeta] = useState<AnswerMeta | null>(null);
  const [cards, setCards] = useState<CardItem[] | null>(null);

  const startSession = useStartSession();
  const completeSession = useCompleteSession();
  const [xpEarned, setXpEarned] = useState<number | null>(null);
  const submitReview = useSubmitReview();
  const updateQuestion = useUpdateQuestion();

  // track star state locally so the button is instant
  const [starredOverrides, setStarredOverrides] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setCards(null);
    setCurrentIndex(0);
    setSessionId(null);
    setCardsReviewed(0);
    setCorrectCount(0);
    setIsFinished(false);
    setFeedback(null);
    setFeedbackMeta(null);
    setStarredOverrides({});
  }, [userCacheScope]);

  const queryClient = useQueryClient();
  const { data: dueCardsData, isLoading: dueLoading, isFetching: dueFetching } = useGetDueCards(
    { limit: 50, ...(languageId ? { languageId } : {}), ...(unit ? { unit } : {}) },
    { query: { queryKey: [...getGetDueCardsQueryKey({ limit: 50, ...(languageId ? { languageId } : {}), ...(unit ? { unit } : {}) }), userCacheScope], refetchOnWindowFocus: false, refetchOnMount: "always", enabled: isSrs } }
  );

  const { data: mistakeCardsData, isLoading: mistakesLoading } = useGetMistakeCards(
    { limit: 30, ...(languageId ? { languageId } : {}) },
    { query: { queryKey: [...getGetMistakeCardsQueryKey({ limit: 30, ...(languageId ? { languageId } : {}) }), userCacheScope], refetchOnWindowFocus: false, refetchOnMount: "always", enabled: isMistakes && isAuthenticated } }
  );
  const { data: allLanguages } = useListLanguages({ query: { queryKey: ["languages-for-practice", userCacheScope], staleTime: 60_000 } });
  const aiLanguages = new Set((allLanguages ?? []).filter((l) => l.aiEnabled).map((l) => l.id));
  const { data: alphabets } = useQuery({ queryKey: ["language-alphabets", userCacheScope], queryFn: () => api<Record<string, string>>("/language-alphabets"), staleTime: 60_000, retry: false });
  const specialCharsByLanguage = new Map((allLanguages ?? []).map((l) => [l.id, orderChars(l.specialChars ?? "", alphabets?.[String(l.id)])]));

  // Build listQuestions params based on mode
  const listParams = mode === "starred" ? { starred: true, languageId } :
    mode === "tag" && tagFilter ? { tag: tagFilter, languageId } :
    { languageId, ...(unit ? { unit } : {}) }; // includes 'all' and 'language' modes (when 'all=true')

  const listQueryKey = [...getListQuestionsQueryKey(listParams), userCacheScope];
  const { data: listQuestionsData, isLoading: listLoading } = useListQuestions(
    listParams,
    { query: { queryKey: listQueryKey, refetchOnWindowFocus: false, refetchOnMount: "always", enabled: isFiltered } }
  );

  // Build card list once data arrives
  useEffect(() => {
    if (cards !== null) return;
    if (isSrs && dueFetching) return; // wait for fresh SRS data before building
    const dataReady = isMistakes
      ? (isAuthenticated ? !!mistakeCardsData : !authLoading)
      : isSrs ? !!dueCardsData : !!listQuestionsData;
    if (!dataReady) return;

    const rawCards: CardItem[] = (isSrs || isMistakes)
      ? ((isMistakes ? mistakeCardsData : dueCardsData) ?? []).map(c => ({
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
        return { ...card, flipped: mix ? Math.random() < 0.5 : c.direction === "reverse" };
      }
      return card;
    });

    const byType = typeKey ? processed.filter((c) => typeKey.split(",").includes(c.question.type)) : processed;
    const ofTypes = readingOnly ? byType.filter((c) => { const ps = (c.question.content as Record<string, unknown> | null)?.passage; return typeof ps === "string" && ps.trim() !== ""; }) : byType;
    const ordered = isFiltered || mix || shuffleOnly ? fisherYates(ofTypes) : ofTypes;
    setCards(cardLimit ? ordered.slice(0, cardLimit) : ordered);
  }, [dueCardsData, listQuestionsData, mistakeCardsData, isSrs, isMistakes, isAuthenticated, authLoading, isFiltered, cards, dueFetching, typeKey, readingOnly, cardLimit, shuffleOnly]);

  useEffect(() => {
    if (authLoading) return;
    if (!sessionId && !startSession.isPending) {
      startSession.mutate({ data: {} }, {
        onSuccess: (data) => setSessionId(data.id)
      });
    }
  }, [authLoading, sessionId, startSession]);

  const finishSession = useCallback(() => {
    if (sessionId) {
      completeSession.mutate(
        { id: sessionId, data: { cardsReviewed, correctCount, tz: browserTimeZone() } },
        {
          onSuccess: (result) => {
            setXpEarned(result.xpEarned ?? null);
            queryClient.invalidateQueries({ queryKey: getGetWeeklySummaryQueryKey() });
          },
        },
      );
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
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      if (feedback) {
        e.preventDefault();
        handleNext();
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], button")) return;
      const action = document.querySelector<HTMLElement>("[data-practice-enter-action]");
      if (action && !(action as HTMLButtonElement).disabled) {
        e.preventDefault();
        action.click();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [feedback, handleNext]);

  const handleAnswer = (isCorrect: boolean, meta?: AnswerMeta) => {
    setFeedback(isCorrect ? "correct" : "incorrect");
    setFeedbackMeta(meta ?? null);
    const current = cards?.[currentIndex];
    if (!current) return;
    const retries = current.retry ?? 0;

    // Repeats of a mistake are practice only: the schedule and the score use the first try.
    if (retries === 0) {
      setCardsReviewed(prev => prev + 1);
      if (isCorrect) setCorrectCount(prev => prev + 1);
      submitReview.mutate({
        data: { questionId: current.question.id, quality: isCorrect ? 5 : 1, sessionId }
      });
    }

    if (!isCorrect && retries < MAX_RETRIES) {
      setCards(prev => {
        if (!prev) return prev;
        const next = [...prev];
        next.splice(Math.min(currentIndex + 1 + RETRY_GAP, next.length), 0, { ...current, retry: retries + 1 });
        return next;
      });
    }
  };

  const acceptTypedAnswer = (question: CardItem["question"], typed: string) => {
    const content = question.content as Record<string, unknown>;
    const existing = Array.isArray(content.acceptedVariants) ? (content.acceptedVariants as string[]) : [];
    if (existing.some(v => v.trim().toLowerCase() === typed.toLowerCase())) return;
    updateQuestion.mutate({ id: question.id, data: { content: { ...content, acceptedVariants: [...existing, typed] } } });
  };

  const dataLoading = isMistakes ? (isAuthenticated && mistakesLoading) : isSrs ? (dueLoading || dueFetching) : listLoading;
  const showSpinner = dataLoading || startSession.isPending || !sessionId || cards === null;

  if (showSpinner && !isFinished) {
    return (
      <div className="min-h-screen practice-bg rings-deco rings-bl flex flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Preparing your session…</p>
      </div>
    );
  }

  // Empty queue
  if (!isFinished && (!cards || cards.length === 0)) {
    const hasTagFilter = urlParams.get("tag");
    const hasStarredFilter = urlParams.get("starred") === "true";
    const filterLabel = hasTagFilter ? `"${hasTagFilter}"` : hasStarredFilter ? "starred" : isMistakes ? "mistake" : null;

    return (
      <div className="min-h-screen practice-bg rings-deco rings-bl flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full text-center space-y-6">
          <Illustration name="done" className="mb-2 h-32" />
          <h2 className="text-3xl font-serif font-bold text-foreground">
            {filterLabel ? `No ${filterLabel} cards found` : "Nothing due right now"}
          </h2>
          <p className="text-muted-foreground text-lg">
            {filterLabel
              ? `No questions match the ${filterLabel} filter.`
              : "Everything is scheduled for later. Nice work."}
          </p>
          <div className="pt-4 space-y-3">
            {isSrs && (
              <Button size="lg" className="w-full" onClick={() => {
                const p = new URLSearchParams(searchString);
                p.set("all", "true");
                setLocation(`/practice?${p.toString()}`);
              }}>
                <Shuffle className="mr-2 h-4 w-4" /> Practice all cards anyway
              </Button>
            )}
            <Button variant={isSrs ? "outline" : "default"} size="lg" className="w-full" onClick={() => setLocation("/practice")}>
              <Home className="mr-2 h-4 w-4" /> Choose something else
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
      ? { bg: "", icon: "", score: "bg-gradient-to-r from-primary to-grad-2 bg-clip-text text-transparent", card: "bg-gradient-to-br from-primary/15 to-grad-2/15" }
      : isGreat
      ? { bg: "bg-hue-sage/12", icon: "text-hue-sage", score: "text-hue-sage", card: "bg-hue-sage/12" }
      : { bg: "bg-secondary", icon: "text-muted-foreground", score: "text-primary", card: "bg-secondary/50" };

    const art = isPerfect ? "star" : isGreat ? "flame" : score >= 50 ? "sprout" : "book";
    return (
      <div className="min-h-screen practice-bg rings-deco rings-bl flex flex-col items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-500">
        <Card className="max-w-md w-full border-border bg-card/75 shadow-xl">
          <CardContent className="p-8 text-center space-y-5">
            <div className="relative animate-in zoom-in duration-700">
              <span className="ring-ripple absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2" />
              <Illustration name={art} className="relative mb-0 h-36" />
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
              {!isGreat && score >= 50 && <p className="text-sm text-muted-foreground mt-1">Growing nicely. The missed ones come back sooner.</p>}
              {score < 50 && <p className="text-sm text-muted-foreground mt-1">Tough round. Those cards will return until they stick.</p>}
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
              {xpEarned !== null && xpEarned > 0 && (
                <div className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-primary/10 p-3 animate-in zoom-in duration-500">
                  <Sparkles className="h-5 w-5 text-primary" />
                  <span className="text-xl font-bold text-primary">+{xpEarned} XP</span>
                </div>
              )}
            </div>
            <div className="space-y-3 pt-2">
              <Button size="lg" className="w-full" onClick={() => window.location.reload()}>
                <RotateCcw className="mr-2 h-4 w-4" /> Practice Again
              </Button>
              <Button variant="outline" size="lg" className="w-full" onClick={() => setLocation("/practice")}>
                <Home className="mr-2 h-4 w-4" /> Practice menu
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const currentCard = cards![currentIndex];
  const passageRaw = (currentCard.question.content as Record<string, unknown> | null)?.passage;
  const passage = typeof passageRaw === "string" && passageRaw.trim() ? passageRaw : "";
  const progress = (currentIndex / cards!.length) * 100;
  const currentId = currentCard.question.id;
  const isStarred = starredOverrides[currentId] ?? currentCard.question.starred ?? false;

  const handleToggleStar = () => {
    if (!isAuthenticated) {
      login(`${window.location.pathname}${window.location.search}`);
      return;
    }
    const next = !isStarred;
    setStarredOverrides(prev => ({ ...prev, [currentId]: next }));
    updateQuestion.mutate({ id: currentId, data: { starred: next } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
      },
    });
  };

  return (
    <div className="min-h-screen practice-bg rings-deco rings-bl flex flex-col">
      <header className="p-4 border-b border-border bg-card/70 sticky top-0 z-10">
        <div className="max-w-3xl mx-auto flex items-center gap-4">
          <Button aria-label="Leave practice" variant="ghost" size="icon" onClick={() => setLocation("/practice")}>
            <XCircle className="h-5 w-5 text-muted-foreground" />
          </Button>
          <div className="flex-1">
            <Progress value={progress} className="h-2" />
          </div>
          <div className="flex items-center gap-2">
            {mode === "tag" && tagFilter && <span className="text-xs text-muted-foreground font-medium">{tagFilter}</span>}
            {isAuthenticated && (
              <Button aria-label={isStarred ? "Unstar question" : "Star question"}
                variant="ghost"
                size="icon"
                onClick={handleToggleStar}
                title={isStarred ? "Unstar question" : "Star question"}
                className="shrink-0"
              >
                <Star className={cn("h-4 w-4 transition-colors", isStarred ? "fill-hue-sun stroke-hue-sun" : "stroke-muted-foreground")} />
              </Button>
            )}
            <span className="text-sm font-medium text-muted-foreground min-w-[3rem] text-right">
              {currentIndex + 1} / {cards!.length}
            </span>
          </div>
        </div>
      </header>

      <main className={cn("flex-1 flex flex-col items-center p-4 sm:p-8 mx-auto w-full", passage ? "max-w-6xl" : "max-w-3xl")}>
        <div className={cn("w-full flex-1 flex flex-col justify-center mx-auto py-8", passage ? "lg:grid lg:grid-cols-2 lg:gap-x-8 lg:auto-rows-min lg:content-center lg:[&>*:not([data-passage])]:col-start-2" : "max-w-2xl")}>
          {passage && <PassageCard passage={passage} fontPath={(allLanguages ?? []).find((l) => l.id === currentCard.question.languageId)?.fontPath} languageId={currentCard.question.languageId} className="mb-5 lg:sticky lg:top-24 lg:col-start-1 lg:row-span-6 lg:row-start-1 lg:mb-0" />}
          {(currentCard.retry ?? 0) > 0 && (
            <p className="mb-4 text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Another try — you missed this one earlier
            </p>
          )}
          <AlphabetContext.Provider value={alphabets?.[String(currentCard.question.languageId ?? -1)] ?? ""}>
          <QuestionDisplay
            key={`${currentCard.question.id}-${currentIndex}`}
            question={currentCard.question}
            flipped={currentCard.flipped ?? false}
            specialChars={specialCharsByLanguage.get(currentCard.question.languageId ?? -1) ?? ""}
            fontPath={(allLanguages ?? []).find((l) => l.id === currentCard.question.languageId)?.fontPath}
            feedback={feedback}
            onAnswer={handleAnswer}
          />
          </AlphabetContext.Provider>
          {feedback && !!(currentCard.question.content as Record<string, unknown>)?.audioPath && (
            <SpeakBack key={`speak-${currentCard.question.id}-${currentIndex}`} />
          )}
        </div>

        {feedback && (
          <div role="status" aria-live="polite" className={cn(
            "rings-corner w-full p-6 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in slide-in-from-bottom-4",
            feedback === "correct"
              ? "bg-gradient-to-br from-hue-sage/15 to-hue-sage/5 border-hue-sage/20 [--rc:hsl(var(--hue-sage)/0.3)]"
              : "bg-gradient-to-br from-destructive/15 to-destructive/5 border-destructive/20 [--rc:hsl(var(--destructive)/0.25)]"
          )}>
            <div className="space-y-1">
              <div className={cn(
                "flex items-center gap-3 font-semibold text-lg",
                feedback === "correct" ? "text-hue-sage" : "text-destructive"
              )}>
                {feedback === "correct"
                  ? <><span className="relative inline-flex"><span className="ring-ripple absolute inset-0" /><CheckCircle2 className="relative h-6 w-6 shrink-0" /></span> Correct!</>
                  : <><XCircle className="h-6 w-6 shrink-0" /> Incorrect</>}
              </div>
              {feedback === "correct" && feedbackMeta?.matchedVia === "variant" && (
                <p className="text-sm text-hue-sage pl-9">
                  Also accepted: <span className="font-medium"><GlossText text={feedbackMeta.canonical} languageId={currentCard.question.languageId} /></span>
                </p>
              )}
              {feedback === "incorrect" && feedbackMeta?.canonical && (
                <p className="text-sm text-muted-foreground pl-9">
                  Answer: <span className="font-medium text-foreground"><GlossText text={feedbackMeta.canonical} languageId={currentCard.question.languageId} /></span>
                </p>
              )}
              {feedback === "incorrect" && feedbackMeta?.canonical && currentCard.question.languageId != null && (
                <div className="pl-9 pt-2">
                  <ReferenceHint languageId={currentCard.question.languageId} answer={feedbackMeta.canonical} />
                </div>
              )}
              {feedback === "incorrect" && isAuthenticated && aiLanguages.has(currentCard.question.languageId ?? -1) && (
                <div className="pl-9 pt-2">
                  <AiExplain
                    key={`${currentCard.question.id}-${currentIndex}`}
                    questionId={currentCard.question.id}
                    userAnswer={feedbackMeta?.typed}
                    onAccept={
                      feedbackMeta?.typed &&
                      currentCard.question.type === "type_answer" &&
                      !currentCard.flipped &&
                      user?.id &&
                      currentCard.question.ownerId === user.id
                        ? () => acceptTypedAnswer(currentCard.question, feedbackMeta.typed!)
                        : undefined
                    }
                  />
                </div>
              )}
            </div>
            <Button
              size="lg"
              onClick={handleNext}
              className={cn(
                "w-full sm:w-auto shrink-0",
                feedback === "correct"
                  ? "bg-hue-sage hover:bg-hue-sage/90 text-background"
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
  onAnswer: (correct: boolean, meta?: AnswerMeta) => void;
}) {
  const [allTiles] = useState<string[]>(() => fisherYates([...answer, ...distractors]));
  const [usedIndices, setUsedIndices] = useState<number[]>([]);
  const tileDragRef = useRef<{ source: 'pool'; tileIdx: number } | { source: 'answer'; pos: number } | null>(null);
  const [dropZone, setDropZone] = useState<'answer' | null>(null);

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

  const handleCheck = useCallback(() => {
    if (!usedIndices.length || feedback) return;
    const selected = usedIndices.map(i => allTiles[i]);
    const isCorrect =
      matchOrder(selected, answer) ||
      alternatives.some(alt => matchOrder(selected, alt));
    const canonical = answer.join(" ");
    onAnswer(isCorrect, { matchedVia: isCorrect ? "answer" : null, canonical });
  }, [usedIndices, feedback, allTiles, answer, alternatives, onAnswer]);

  const isCorrect = feedback === "correct";
  const isIncorrect = feedback === "incorrect";

  const tileBase = "px-3 py-1.5 rounded-lg border-2 text-sm font-medium cursor-pointer select-none transition-colors duration-150";
  const tileDuration = 0.18;

  return (
    <LayoutGroup>
      <div className="space-y-5 mt-6">
        {/* Answer drop zone */}
        <div
          onDragOver={(e) => { if (!feedback && tileDragRef.current?.source === 'pool') { e.preventDefault(); setDropZone('answer'); } }}
          onDragLeave={() => setDropZone(null)}
          onDrop={(e) => {
            e.preventDefault();
            setDropZone(null);
            const d = tileDragRef.current;
            if (!d || feedback || d.source !== 'pool') return;
            handleSelect(d.tileIdx);
            tileDragRef.current = null;
          }}
          className={cn(
            "min-h-[58px] p-3 rounded-xl border-2 border-dashed flex flex-wrap gap-2 items-center transition-colors duration-300",
            !feedback && dropZone !== 'answer' && "border-border bg-secondary/30",
            !feedback && dropZone === 'answer' && "border-primary bg-primary/5",
            isCorrect && "border-hue-sage bg-hue-sage/60",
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
                transition={{ duration: tileDuration }}
                className="text-muted-foreground text-sm"
              >
                Tap or drag tiles below…
              </motion.span>
            )}
            {usedIndices.map((tileIdx, pos) => (
              <motion.button
                key={`selected-${tileIdx}`}
                layoutId={`tile-${tileIdx}`}
                type="button"
                draggable={!feedback}
                onDragStart={() => { tileDragRef.current = { source: 'answer', pos }; }}
                onDragEnd={() => { tileDragRef.current = null; setDropZone(null); }}
                onClick={() => handleDeselect(pos)}
                disabled={!!feedback}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: tileDuration }}
                className={cn(
                  tileBase,
                  !feedback && "border-primary bg-primary/10 text-primary hover:bg-destructive/10 hover:border-destructive hover:text-destructive",
                  isCorrect && "border-hue-sage bg-hue-sage/12 text-hue-sage",
                  isIncorrect && "border-destructive/70 bg-destructive/10 text-destructive"
                )}
              >
                {allTiles[tileIdx]}
              </motion.button>
            ))}
          </AnimatePresence>
        </div>

        {/* Tile pool */}
        <div
          className="flex flex-wrap gap-2 justify-center min-h-[40px]"
          onDragOver={(e) => { if (!feedback && tileDragRef.current?.source === 'answer') e.preventDefault(); }}
          onDrop={(e) => {
            e.preventDefault();
            const d = tileDragRef.current;
            if (!d || feedback || d.source !== 'answer') return;
            handleDeselect(d.pos);
            tileDragRef.current = null;
          }}
        >
          <AnimatePresence mode="popLayout">
            {poolIndices.map(i => (
              <motion.button
                key={`pool-${i}`}
                layoutId={`tile-${i}`}
                type="button"
                draggable={!feedback}
                onDragStart={() => { tileDragRef.current = { source: 'pool', tileIdx: i }; }}
                onDragEnd={() => { tileDragRef.current = null; setDropZone(null); }}
                onClick={() => handleSelect(i)}
                disabled={!!feedback}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: tileDuration }}
                className={cn(
                  tileBase,
                  "border-border bg-card",
                  !feedback && "hover:border-primary/60 hover:bg-primary/5 hover:text-primary"
                )}
              >
                {allTiles[i]}
              </motion.button>
            ))}
          </AnimatePresence>
        </div>

        {!feedback && (
          <Button
            size="lg"
            className="w-full"
            onClick={handleCheck}
            disabled={!usedIndices.length}
            data-practice-enter-action=""
          >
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

function ParadigmInput({ title, columns: colHeaders, rows: rawRows, mcOptions, feedback, onAnswer }: {
  title?: string;
  columns?: string[];
  rows: { label: string; answer?: string; answers?: string[] }[];
  mcOptions?: string[];
  feedback: "correct" | "incorrect" | null;
  onAnswer: (correct: boolean, meta?: AnswerMeta) => void;
}) {
  // Normalize rows: handle old { answer } and new { answers } format
  const rows = rawRows.map(r => ({
    label: r.label,
    answers: r.answers ?? (r.answer != null ? [r.answer] : [""]),
  }));
  const numCols = rows[0]?.answers.length ?? 1;
  const isMcMode = !!(mcOptions && mcOptions.length >= 2);

  const [values, setValues] = useState<string[][]>(() => rows.map(() => Array(numCols).fill("")));
  const [mcSelected, setMcSelected] = useState<(number | null)[][]>(() => rows.map(() => Array(numCols).fill(null)));
  const [activeCell, setActiveCell] = useState<{ row: number; column: number } | null>(
    rows.length ? { row: 0, column: 0 } : null
  );
  const [cellResults, setCellResults] = useState<boolean[][] | null>(null);

  if (!rows.length) {
    return (
      <div className="mt-8 text-center text-muted-foreground space-y-4">
        <p>No rows defined for this paradigm.</p>
        <Button variant="outline" onClick={() => onAnswer(true, { matchedVia: "answer", canonical: "" })}>Skip</Button>
      </div>
    );
  }

  const handleMcSelect = (optIdx: number) => {
    if (feedback) return;
    const target = activeCell ?? rows.flatMap((row, ri) =>
      row.answers.map((_, ci) => ({ row: ri, column: ci }))
    ).find(cell => mcSelected[cell.row]?.[cell.column] === null);
    if (!target) return;
    setMcSelected(prev => prev.map((row, ri) =>
      ri === target.row ? row.map((value, ci) => ci === target.column ? optIdx : value) : row
    ));
    const nextCell = rows.flatMap((row, ri) =>
      row.answers.map((_, ci) => ({ row: ri, column: ci }))
    ).find(cell =>
      (cell.row !== target.row || cell.column !== target.column) &&
      mcSelected[cell.row]?.[cell.column] === null
    );
    setActiveCell(nextCell ?? null);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (feedback) return;
    const results = rows.map((row, ri) =>
      row.answers.map((ans, ci) => {
        if (isMcMode) {
          const sel = mcSelected[ri]?.[ci];
          return sel !== null && sel !== undefined && mcOptions![sel]?.trim().toLowerCase() === ans.trim().toLowerCase();
        }
        return checkAnswer(values[ri]?.[ci] ?? "", ans, []).correct;
      })
    );
    setCellResults(results);
    const allCorrect = results.every(row => row.every(v => v));
    const canonical = rows.map(r => `${r.label}: ${r.answers.join(" / ")}`).join(" | ");
    onAnswer(allCorrect, { matchedVia: allCorrect ? "answer" : null, canonical });
  };

  const canSubmit = isMcMode
    ? mcSelected.every((row, ri) => row.every((v, ci) => ci >= rows[ri].answers.length || v !== null))
    : values.some(row => row.some(v => v.trim()));

  const showHeaders = colHeaders && colHeaders.some(h => h.trim());

  const tableEl = (
    <div className="rounded-xl border border-border overflow-x-auto">
      <table className="w-full min-w-[26rem] text-sm">
        {showHeaders && (
          <thead>
            <tr className="bg-secondary/40 border-b border-border">
              <th className="px-4 py-2 text-left font-medium text-muted-foreground text-xs" />
              {colHeaders!.map((h, i) => (
                <th key={i} className="px-4 py-2 text-left font-medium text-muted-foreground text-xs">{h}</th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, ri) => {
            const rowOk = cellResults ? cellResults[ri].every(v => v) : null;
            const rowBad = cellResults ? cellResults[ri].some(v => !v) : false;
            return (
              <tr key={ri} className={cn(
                "border-b border-border last:border-b-0 transition-colors",
                rowOk && "bg-hue-sage/12",
                rowBad && !rowOk && "bg-destructive/5"
              )}>
                <td className="px-4 py-3 font-medium text-foreground" style={{ width: `${Math.round(100 / (numCols + 1))}%` }}>
                  {row.label}
                </td>
                {row.answers.map((ans, ci) => {
                  const cellOk = cellResults?.[ri]?.[ci];
                  return (
                    <td key={ci} className="px-4 py-2">
                      {feedback ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={cn("font-medium", cellOk ? "text-hue-sage" : "text-destructive")}>
                            {isMcMode
                              ? (mcSelected[ri]?.[ci] !== null && mcSelected[ri]?.[ci] !== undefined
                                  ? mcOptions![mcSelected[ri]![ci]!]
                                  : "—")
                              : (values[ri]?.[ci] || "—")}
                          </span>
                          {cellOk === false && (
                            <span className="text-muted-foreground text-xs">→ {ans}</span>
                          )}
                        </div>
                      ) : isMcMode ? (
                        <button
                          type="button"
                          onClick={() => setActiveCell({ row: ri, column: ci })}
                          aria-label={`Choose answer for ${row.label}, column ${ci + 1}`}
                          aria-pressed={activeCell?.row === ri && activeCell.column === ci}
                          className={cn(
                            "min-h-9 min-w-24 rounded-md border px-3 py-1 text-left text-sm transition-colors",
                            activeCell?.row === ri && activeCell.column === ci
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-card hover:border-primary/50",
                            mcSelected[ri]?.[ci] === null && "text-muted-foreground"
                          )}
                        >
                          {mcSelected[ri]?.[ci] !== null && mcSelected[ri]?.[ci] !== undefined
                            ? mcOptions![mcSelected[ri]![ci]!]
                            : "Select"}
                        </button>
                      ) : (
                        <input
                          autoFocus={ri === 0 && ci === 0}
                          value={values[ri]?.[ci] ?? ""}
                          onChange={e => setValues(prev => prev.map((r, ridx) =>
                            ridx === ri ? r.map((v, cidx) => cidx === ci ? e.target.value : v) : r
                          ))}
                          data-cell={`${ri}-${ci}`}
                          onKeyDown={e => {
                            const el = e.currentTarget;
                            let dr = 0, dc = 0;
                            if (e.key === "ArrowDown") dr = 1;
                            else if (e.key === "ArrowUp") dr = -1;
                            else if (e.key === "ArrowRight" && el.selectionStart === el.value.length && el.selectionEnd === el.value.length) dc = 1;
                            else if (e.key === "ArrowLeft" && el.selectionStart === 0 && el.selectionEnd === 0) dc = -1;
                            else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
                              // Enter hops to the next cell (wrapping to the next row); submit stays on the button.
                              const next = ci + 1 < row.answers.length ? [ri, ci + 1] : [ri + 1, 0];
                              const target = el.closest("table")?.querySelector<HTMLInputElement>(`[data-cell="${next[0]}-${next[1]}"]`);
                              if (target) { e.preventDefault(); e.stopPropagation(); target.focus(); }
                              return;
                            }
                            if (!dr && !dc) return;
                            const target = el.closest("table")?.querySelector<HTMLInputElement>(`[data-cell="${ri + dr}-${ci + dc}"]`);
                            if (target) { e.preventDefault(); target.focus(); target.select(); }
                          }}
                          className="w-full bg-transparent border-b border-foreground/30 focus:border-primary focus:outline-none py-1 text-sm"
                          placeholder="…"
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  if (isMcMode) {
    return (
      <div className="space-y-5 mt-6 w-full max-w-2xl mx-auto">
        {title && <p className="text-sm font-medium text-center text-muted-foreground">{title}</p>}
        {tableEl}
        {!feedback && (
          <div className="space-y-2 rounded-xl border border-border bg-secondary/20 p-3">
            <p className="text-xs font-medium text-muted-foreground">
              {activeCell
                ? `Options for ${rows[activeCell.row]?.label ?? "selected cell"}`
                : "Select a cell to change its answer"}
            </p>
            <div className="flex flex-wrap gap-2">
              {mcOptions!.map((option, optionIndex) => (
                <button
                  key={`${option}-${optionIndex}`}
                  type="button"
                  onClick={() => handleMcSelect(optionIndex)}
                  disabled={!activeCell}
                  data-practice-enter-action={optionIndex === 0 && !canSubmit ? "" : undefined}
                  className={cn(
                    "rounded-lg border-2 border-border bg-card px-3 py-2 text-sm font-medium transition-colors",
                    activeCell && "cursor-pointer hover:border-primary hover:bg-primary/5",
                    !activeCell && "cursor-not-allowed opacity-50"
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        )}
        {!feedback && (
          <Button
            size="lg"
            className="w-full"
            onClick={() => handleSubmit()}
            disabled={!canSubmit}
            data-practice-enter-action=""
          >
            Check All
          </Button>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 mt-6 w-full max-w-2xl mx-auto">
      {title && <p className="text-sm font-medium text-center text-muted-foreground">{title}</p>}
      {tableEl}
      {!feedback && (
        <Button type="submit" size="lg" className="w-full" disabled={!canSubmit} data-practice-enter-action="">
          Check All
        </Button>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Text annotation
// ---------------------------------------------------------------------------

function AnnotateInput({
  text,
  categories,
  annotations,
  feedback,
  onAnswer,
}: {
  text: string;
  categories: AnnotationCategory[];
  annotations: { tokenIndex: number; categoryId: string }[];
  feedback: "correct" | "incorrect" | null;
  onAnswer: (correct: boolean, meta?: AnswerMeta) => void;
}) {
  const [assignments, setAssignments] = useState<Record<number, string>>({});
  const [selectedCategoryId, setSelectedCategoryId] = useState(categories[0]?.id ?? "");
  const tokens = splitAnnotationText(text);
  const words = tokens.filter(token => token.wordIndex !== null);
  const expected = Object.fromEntries(annotations.map(item => [item.tokenIndex, item.categoryId]));
  const activeCategoryId = categories.some(category => category.id === selectedCategoryId)
    ? selectedCategoryId
    : categories[0]?.id ?? "";
  const canSubmit = Object.keys(assignments).length > 0;
  const wordFeedback = words.flatMap(token => {
    const wordIndex = token.wordIndex!;
    const actualCategoryId = assignments[wordIndex] ?? "";
    const expectedCategoryId = expected[wordIndex] ?? "";
    if (!actualCategoryId && !expectedCategoryId) return [];
    return [{
      text: token.text,
      correct: actualCategoryId === expectedCategoryId,
      actualCategory: categories.find(category => category.id === actualCategoryId)?.name ?? "Unmarked",
      expectedCategory: categories.find(category => category.id === expectedCategoryId)?.name ?? "Unmarked",
    }];
  });

  if (!categories.length || !annotations.length || !words.length) {
    return (
      <div className="mt-8 space-y-3 text-center text-muted-foreground">
        <p>This annotation question is missing its answer key.</p>
        <Button
          variant="outline"
          onClick={() => onAnswer(true, { matchedVia: "answer", canonical: "" })}
          data-practice-enter-action=""
        >
          Skip
        </Button>
      </div>
    );
  }

  const handleWordClick = (wordIndex: number) => {
    if (feedback || !activeCategoryId) return;
    setAssignments(previous => {
      const next = { ...previous };
      if (next[wordIndex] === activeCategoryId) delete next[wordIndex];
      else next[wordIndex] = activeCategoryId;
      return next;
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (feedback || !canSubmit) return;
    const isCorrect = words.every(({ wordIndex }) => {
      const index = wordIndex!;
      return (assignments[index] ?? "") === (expected[index] ?? "");
    });
    const canonical = annotations
      .map(annotation => {
        const word = words.find(token => token.wordIndex === annotation.tokenIndex)?.text ?? "";
        const category = categories.find(item => item.id === annotation.categoryId)?.name ?? "category";
        return `${word}: ${category}`;
      })
      .join(", ");
    onAnswer(isCorrect, { matchedVia: isCorrect ? "answer" : null, canonical });
  };

  return (
    <form onSubmit={handleSubmit} className="mt-6 w-full max-w-2xl mx-auto space-y-5">
      <div className="flex flex-wrap justify-center gap-2">
        {categories.map(category => (
          <button
            key={category.id}
            type="button"
            onClick={() => setSelectedCategoryId(category.id)}
            aria-pressed={activeCategoryId === category.id}
            className={cn(
              "cursor-pointer rounded-full border-2 px-3 py-1.5 text-sm font-medium transition-shadow disabled:cursor-default",
              activeCategoryId === category.id && "ring-2 ring-offset-2 ring-primary"
            )}
            disabled={!!feedback}
            style={{ borderColor: category.color, backgroundColor: `${category.color}18` }}
          >
            {category.name}
          </button>
        ))}
      </div>
      <p className="text-center text-sm text-muted-foreground">
        Select a category, then tap the words that belong to it.
      </p>
      <div className="rounded-xl border border-border bg-card p-4 text-lg leading-10 whitespace-pre-wrap break-words">
        {tokens.map((token, tokenPartIndex) => {
          if (token.wordIndex === null) return <span key={`space-${tokenPartIndex}`}>{token.text}</span>;
          const wordIndex = token.wordIndex;
          const actualCategoryId = assignments[wordIndex] ?? "";
          const expectedCategoryId = expected[wordIndex] ?? "";
          const displayedCategoryId = feedback
            ? (expectedCategoryId || actualCategoryId)
            : actualCategoryId;
          const category = categories.find(item => item.id === displayedCategoryId);
          const isMarked = !!actualCategoryId || !!expectedCategoryId;
          const isWordCorrect = actualCategoryId === expectedCategoryId;
          const isWrong = !!feedback && isMarked && !isWordCorrect;
          return (
            <button
              key={`word-${wordIndex}`}
              type="button"
              onClick={() => handleWordClick(wordIndex)}
              disabled={!!feedback}
              aria-label={feedback
                ? `${token.text}. You chose ${categories.find(item => item.id === actualCategoryId)?.name ?? "Unmarked"}; expected ${categories.find(item => item.id === expectedCategoryId)?.name ?? "Unmarked"}`
                : `${token.text}: ${categories.find(item => item.id === actualCategoryId)?.name ?? "unmarked"}`}
              title={feedback
                ? `You: ${categories.find(item => item.id === actualCategoryId)?.name ?? "Unmarked"} · Expected: ${categories.find(item => item.id === expectedCategoryId)?.name ?? "Unmarked"}`
                : categories.find(item => item.id === actualCategoryId)?.name ?? "Unmarked"}
              className={cn(
                "rounded px-1 py-0.5 transition-colors",
                !feedback && "cursor-pointer underline decoration-dotted decoration-muted-foreground/50 underline-offset-4 hover:bg-primary/10",
                !!feedback && isMarked && isWordCorrect && "ring-2 ring-hue-sage",
                isWrong && "ring-2 ring-destructive"
              )}
              style={category ? {
                backgroundColor: `${category.color}30`,
                boxShadow: `inset 0 -2px ${category.color}`,
              } : undefined}
            >
              {token.text}
            </button>
          );
        })}
      </div>
      {feedback && wordFeedback.length > 0 && (
        <div className="space-y-2" aria-live="polite">
          <p className="text-sm font-medium text-muted-foreground">Word-by-word feedback</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {wordFeedback.map((item, index) => (
              <div
                key={`${item.text}-${index}`}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm",
                  item.correct
                    ? "border-hue-sage/40 bg-hue-sage/12 text-hue-sage"
                    : "border-destructive/40 bg-destructive/5 text-destructive"
                )}
              >
                <span className="font-semibold">{item.text}</span>
                <span className="text-right">
                  {item.correct
                    ? item.expectedCategory
                    : `${item.actualCategory} → ${item.expectedCategory}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {!feedback && (
        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={!canSubmit}
          data-practice-enter-action=""
        >
          Check annotations
        </Button>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// QuestionDisplay
// ---------------------------------------------------------------------------

export function QuestionDisplay({ question, flipped, specialChars, fontPath, feedback, onAnswer }: {
  question: CardItem["question"];
  flipped: boolean;
  specialChars?: string;
  /** Uploaded font of the language, for showing and typing its own script. */
  fontPath?: string | null;
  feedback: "correct" | "incorrect" | null;
  onAnswer: (correct: boolean, meta?: AnswerMeta) => void;
}) {
  const conlangFont = useConlangFont(fontPath, question.languageId ?? fontPath ?? undefined);
  const [inputValue, setInputValue] = useState("");
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  const content = question.content;
  const storedImagePath = typeof content.imagePath === "string" ? content.imagePath : "";
  const appBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const imageSrc = storedImagePath
    ? `${appBase}/api/storage${storedImagePath}`
    : typeof content.imageUrl === "string"
    ? content.imageUrl.trim()
    : "";

  const audioSrc = typeof content.audioPath === "string" && content.audioPath
    ? `${appBase}/api/storage${content.audioPath}`
    : "";

  // Shuffle MC options once per mount (parent keys by question.id so this is per-question)
  const [shuffledMc] = useState<{ options: string[]; correctIndex: number }>(() => {
    if (question.type === "multiple_choice" && Array.isArray(content.options)) {
      const opts = content.options as string[];
      const correct = (content.correctIndex as number) ?? 0;
      const indices = fisherYates(opts.map((_, i) => i));
      return { options: indices.map(i => opts[i]), correctIndex: indices.indexOf(correct) };
    }
    return { options: [], correctIndex: 0 };
  });

  const [shuffledCloze] = useState<{ options: string[]; correctIndex: number }>(() => {
    if (question.type === "cloze") {
      const opts = (content.clozeOptions as string[] | undefined) ?? [];
      if (opts.length >= 2) {
        const correct = (content.clozeCorrectIndex as number) ?? 0;
        const indices = fisherYates(opts.map((_, i) => i));
        return { options: indices.map(i => opts[i]), correctIndex: indices.indexOf(correct) };
      }
    }
    return { options: [], correctIndex: 0 };
  });

  const [shuffledParadigmOptions] = useState<string[] | undefined>(() => {
    if (question.type !== "paradigm") return undefined;
    if (Array.isArray(content.mcOptions) && (content.mcOptions as string[]).length >= 2) {
      return fisherYates([...(content.mcOptions as string[])]);
    }
    if (content.mcMode) {
      const rawRows = (content.rows as { answers?: string[]; answer?: string }[]) ?? [];
      const correct = [...new Set(rawRows.flatMap(row => row.answers ?? (row.answer ? [row.answer] : [])))];
      const distractors = (content.mcDistractors as string[] | undefined) ?? [];
      const options = [...correct, ...distractors.filter(option => !correct.includes(option))];
      return options.length >= 2 ? fisherYates(options) : undefined;
    }
    return undefined;
  });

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

  const stimulusIsConlang = (content.sourceLang === "conlang") !== flipped;

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback || !inputValue.trim()) return;
    const result = checkAnswer(inputValue, effectiveAnswer ?? "", effectiveVariants);
    onAnswer(result.correct, { ...result, typed: inputValue.trim() });
  };

  const handleMultipleChoice = (index: number) => {
    if (feedback) return;
    setSelectedOption(index);
    const isCorrect = index === shuffledMc.correctIndex;
    const canonical = shuffledMc.options[shuffledMc.correctIndex] ?? "";
    onAnswer(isCorrect, { matchedVia: isCorrect ? "answer" : null, canonical });
  };

  return (
    <div className="w-full space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
      {displayPrompt && !(content.hidePrompt === true && audioSrc) && (
        <h2 className="text-2xl sm:text-3xl font-serif font-medium text-foreground text-center leading-relaxed">
          <GlossText text={displayPrompt} languageId={question.languageId} />
        </h2>
      )}
      {audioSrc && (
        <div className="flex justify-center">
          <AudioClip src={audioSrc} autoPlay={content.audioAutoplay === true} />
        </div>
      )}
      {imageSrc && (
        <ZoomableImage
          src={imageSrc}
          alt={(content.imageAlt as string | undefined) || "Question image"}
          className="mx-auto w-fit max-w-full"
          imageClassName="max-h-72 max-w-full rounded-xl border border-border object-contain"
        />
      )}

      {question.type === "multiple_choice" && (
        <MultipleChoiceInput
          options={shuffledMc.options.length > 0 ? shuffledMc.options : ((content.options as string[]) ?? [])}
          correctIndex={shuffledMc.options.length > 0 ? shuffledMc.correctIndex : ((content.correctIndex as number) ?? 0)}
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
          font={conlangFont}
          clozeOptions={shuffledCloze.options.length > 0 ? shuffledCloze.options : (content.clozeOptions as string[] | undefined)}
          clozeCorrectIndex={shuffledCloze.options.length > 0 ? shuffledCloze.correctIndex : ((content.clozeCorrectIndex as number | undefined) ?? 0)}
          inputValue={inputValue}
          feedback={feedback}
          onChange={setInputValue}
          onSubmit={handleTextSubmit}
          onAnswer={onAnswer}
        />
      )}
      {question.type === "cloze" && !feedback && ((content.clozeOptions as string[] | undefined)?.length ?? 0) < 2 && (
        <SpecialCharsBar chars={specialChars} />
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
          specialChars={specialChars}
          stimulusFont={stimulusIsConlang ? conlangFont : undefined}
          inputFont={stimulusIsConlang ? undefined : conlangFont}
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
          columns={content.columns as string[] | undefined}
          rows={(content.rows as { label: string; answer?: string; answers?: string[] }[] | undefined) ?? []}
          mcOptions={shuffledParadigmOptions}
          feedback={feedback}
          onAnswer={onAnswer}
        />
      )}
      {question.type === "paradigm" && !feedback && !shuffledParadigmOptions && (
        <SpecialCharsBar chars={specialChars} />
      )}

      {question.type === "gloss" && (
        <GlossInput
          text={(content.text as string) ?? ""}
          translation={content.translation as string | undefined}
          glosses={(content.glosses as string[] | undefined) ?? []}
          segments={content.segments as string[] | undefined}
          pick={content.glossMode === "pick"}
          distractors={(content.distractors as string[] | undefined) ?? []}
          font={conlangFont}
          feedback={feedback}
          onAnswer={onAnswer}
        />
      )}

      {question.type === "annotate" && (
        <AnnotateInput
          text={(content.text as string) ?? ""}
          categories={(content.categories as AnnotationCategory[] | undefined) ?? []}
          annotations={(content.annotations as { tokenIndex: number; categoryId: string }[] | undefined) ?? []}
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
          if (isCorrectAnswer) btnClass = cn(btnClass, "border-hue-sage bg-hue-sage/12 text-hue-sage");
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
            data-practice-enter-action={i === 0 && !feedback ? "" : undefined}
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

function ClozeInput({
  sentence,
  answer,
  translation,
  font,
  clozeOptions,
  clozeCorrectIndex,
  inputValue,
  feedback,
  onChange,
  onSubmit,
  onAnswer,
}: {
  font?: string;
  sentence: string;
  answer: string;
  translation?: string;
  clozeOptions?: string[];
  clozeCorrectIndex: number;
  inputValue: string;
  feedback: "correct" | "incorrect" | null;
  onChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onAnswer: (correct: boolean, meta?: AnswerMeta) => void;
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
    <div className="text-2xl sm:text-3xl font-medium leading-relaxed flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1" style={{ fontFamily: font }}>
      {parts.map((part, i) => (
        <span key={i} className="flex items-baseline gap-x-2">
          <span>{part}</span>
          {i < parts.length - 1 && (
            isMcMode ? (
              <span className={cn(
                "inline-block min-w-[6rem] px-3 border-b-2 text-center font-bold transition-colors duration-150",
                feedback === "correct" && "border-hue-sage text-hue-sage",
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
                  feedback === "correct" && "border-hue-sage text-hue-sage",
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
              if (isCorrectAnswer) btnClass = cn(btnClass, "border-hue-sage bg-hue-sage/12 text-hue-sage");
              else if (isSelected) btnClass = cn(btnClass, "border-destructive bg-destructive/10 text-destructive");
              else btnClass = cn(btnClass, "opacity-40");
            } else {
              btnClass = cn(btnClass, "hover:border-primary/50");
            }
            return (
              <Button
                key={i}
                variant="outline"
                className={btnClass}
                onClick={() => handleMcSelect(i)}
                disabled={!!feedback}
                data-practice-enter-action={i === 0 && !feedback ? "" : undefined}
              >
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
        {!feedback && <Button type="submit" size="lg" disabled={!inputValue.trim()} data-practice-enter-action="">Check Answer</Button>}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Type answer
// ---------------------------------------------------------------------------

function TypeAnswerInput({ stimulus, inputValue, feedback, specialChars, stimulusFont, inputFont, onChange, onSubmit }: {
  stimulus?: string;
  stimulusFont?: string;
  inputFont?: string;
  specialChars?: string;
  inputValue: string;
  feedback: "correct" | "incorrect" | null;
  onChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!feedback) inputRef.current?.focus(); }, [feedback]);

  // Insert a letter where the cursor is, then put the cursor right after it.
  const insertChar = (char: string) => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? inputValue.length;
    const end = input?.selectionEnd ?? inputValue.length;
    onChange(inputValue.slice(0, start) + char + inputValue.slice(end));
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + char.length, start + char.length);
    });
  };

  return (
    <form onSubmit={onSubmit} className="space-y-6 mt-8 max-w-lg mx-auto w-full">
      {stimulus && (
        <p className="text-2xl sm:text-3xl font-serif font-medium text-foreground text-center" style={{ fontFamily: stimulusFont }}>{stimulus}</p>
      )}
      <input
        ref={inputRef}
        autoFocus
        placeholder="Type your answer…"
        value={inputValue}
        style={{ fontFamily: inputFont }}
        onChange={(e) => onChange(e.target.value)}
        disabled={feedback !== null}
        className={cn(
          "w-full text-center text-2xl sm:text-3xl font-medium border-b-2 border-t-0 border-x-0 rounded-none px-0 py-2 shadow-none focus:outline-none focus-visible:outline-none bg-transparent placeholder:text-foreground/25 placeholder:text-xl transition-colors duration-150",
          feedback === "correct" && "border-hue-sage text-hue-sage",
          feedback === "incorrect" && "border-destructive text-destructive",
          !feedback && "border-foreground/30 focus:border-primary focus:border-b-[3px]"
        )}
      />
      {!feedback && <SpecialCharsBar chars={specialChars} onInsert={insertChar} />}
      {!feedback && (
        <Button type="submit" size="lg" className="w-full" disabled={!inputValue.trim()} data-practice-enter-action="">Check Answer</Button>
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
  onAnswer: (correct: boolean, meta?: AnswerMeta) => void;
}) {
  const safePairs = pairs ?? [];

  const [shuffledRight] = useState(() =>
    fisherYates(safePairs.map(p => p.right))
  );
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<Map<number, number>>(new Map());
  const [wrongPair, setWrongPair] = useState<[number, number] | null>(null);
  const leftButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const rightButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);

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
    if (selectedLeft === i) {
      setSelectedLeft(null);
      return;
    }
    setSelectedLeft(i);
    const usedRight = new Set(matched.values());
    const nextRight = shuffledRight.findIndex((_, index) => !usedRight.has(index));
    if (nextRight >= 0) requestAnimationFrame(() => rightButtonRefs.current[nextRight]?.focus());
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
      } else {
        const nextLeft = safePairs.findIndex((_, index) => !newMatched.has(index));
        if (nextLeft >= 0) requestAnimationFrame(() => leftButtonRefs.current[nextLeft]?.focus());
      }
    } else {
      setWrongPair([selectedLeft, rightIdx]);
      const previousLeft = selectedLeft;
      setTimeout(() => {
        setWrongPair(null);
        setSelectedLeft(null);
        leftButtonRefs.current[previousLeft]?.focus();
      }, 600);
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
              ref={element => { leftButtonRefs.current[i] = element; }}
              onClick={() => handleLeftClick(i)}
              disabled={!!feedback || isMatched}
              data-practice-enter-action={!selectedLeft && !isMatched && i === safePairs.findIndex((_, index) => !matched.has(index)) ? "" : undefined}
              className={cn(
                "w-full py-3 px-4 rounded-lg border-2 text-left font-medium transition-all duration-150 text-sm cursor-pointer",
                isMatched && "border-hue-sage bg-hue-sage/12 text-hue-sage opacity-70 cursor-default",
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
              ref={element => { rightButtonRefs.current[i] = element; }}
              onClick={() => handleRightClick(rightItem)}
              disabled={!!feedback || isMatched || selectedLeft === null}
              className={cn(
                "w-full py-3 px-4 rounded-lg border-2 text-left font-medium transition-all duration-150 text-sm cursor-pointer",
                isMatched && "border-hue-sage bg-hue-sage/12 text-hue-sage opacity-70 cursor-default",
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


// ---------------------------------------------------------------------------
// Interlinear gloss
// ---------------------------------------------------------------------------

const glossForms = (g: string) => g.split("|").map(x => x.trim()).filter(Boolean);
const glossKey = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, "");

function GlossInput({
  text,
  translation,
  glosses,
  segments,
  pick,
  distractors,
  font,
  feedback,
  onAnswer,
}: {
  text: string;
  translation?: string;
  glosses: string[];
  segments?: string[];
  pick: boolean;
  distractors: string[];
  font?: string;
  feedback: "correct" | "incorrect" | null;
  onAnswer: (correct: boolean, meta?: AnswerMeta) => void;
}) {
  const words = splitAnnotationText(text).filter(t => t.wordIndex !== null).map(t => t.text);
  // A word with a segmentation ("kata-ni") is parsed morpheme by morpheme; others get one gloss.
  const morphs = words.map((w, i) => {
    const parts = (segments?.[i] ?? "").split("-").map(x => x.trim()).filter(Boolean);
    return parts.length > 1 ? parts : [w];
  });
  const formsFor = (i: number) =>
    glossForms(glosses[i] ?? "")
      .map(f => (morphs[i]!.length > 1 ? f.split("-").map(x => x.trim()) : [f]))
      .filter(parts => parts.length === morphs[i]!.length);
  const [values, setValues] = useState<string[][]>(() => morphs.map(m => m.map(() => "")));
  const [checked, setChecked] = useState<boolean[][] | null>(null);
  const options = useMemo(
    () =>
      fisherYates([
        ...new Set([
          ...words.flatMap((_, i) => formsFor(i)[0] ?? []),
          ...distractors,
        ]),
      ]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [glosses.join("\u0001"), (segments ?? []).join("\u0001"), distractors.join("\u0001")],
  );
  const set = (i: number, k: number, v: string) =>
    setValues(all => all.map((row, a) => (a === i ? row.map((x, b) => (b === k ? v : x)) : row)));

  if (!words.length || glosses.length < words.length || words.some((_, i) => formsFor(i).length === 0)) {
    return (
      <div className="mt-8 space-y-3 text-center text-muted-foreground">
        <p>This gloss question is missing its answer key.</p>
        <Button variant="outline" onClick={() => onAnswer(true, { matchedVia: "answer", canonical: "" })} data-practice-enter-action="">Skip</Button>
      </div>
    );
  }

  const empty = values.some(row => row.some(v => !v.trim()));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback || empty) return;
    // Alternatives are whole-word: the typed parts must match one alternative entirely.
    const wordOk = words.map((_, i) => formsFor(i).some(parts => parts.every((f, k) => glossKey(f) === glossKey(values[i]![k]!))));
    // Per-morpheme marks, judged against the closest alternative.
    const marks = words.map((_, i) => {
      const forms = formsFor(i);
      const best = forms.reduce((a, f) => (f.filter((x, k) => glossKey(x) === glossKey(values[i]![k]!)).length > a.filter((x, k) => glossKey(x) === glossKey(values[i]![k]!)).length ? f : a), forms[0]!);
      return best.map((f, k) => wordOk[i] || glossKey(f) === glossKey(values[i]![k]!));
    });
    setChecked(marks);
    const ok = wordOk.every(Boolean);
    onAnswer(ok, {
      matchedVia: ok ? "answer" : null,
      canonical: words.map((w, i) => `${w}: ${formsFor(i)[0]!.join("-")}`).join("  "),
      typed: values.map(r => r.join("-")).join(" "),
    });
  };

  const cell = (i: number, k: number, label: string, mark: boolean | undefined) =>
    pick ? (
      <select
        key={k}
        value={values[i]![k]}
        disabled={!!feedback}
        aria-label={label}
        onChange={e => set(i, k, e.target.value)}
        className={cn("h-9 rounded-pill border border-input bg-background/80 px-2 text-sm", mark === true && "border-hue-sage ring-1 ring-hue-sage", mark === false && "border-destructive ring-1 ring-destructive")}
      >
        <option value="">Choose&hellip;</option>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    ) : (
      <Input
        key={k}
        value={values[i]![k]}
        disabled={!!feedback}
        aria-label={label}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        onChange={e => set(i, k, e.target.value)}
        className={cn("h-9 min-w-[4.5rem] text-center text-sm", mark === true && "border-hue-sage ring-1 ring-hue-sage", mark === false && "border-destructive ring-1 ring-destructive")}
      />
    );

  return (
    <form onSubmit={submit} className="mt-6 w-full max-w-3xl mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-center gap-x-5 gap-y-6">
        {words.map((w, i) => {
          const parts = morphs[i]!;
          return (
            <div key={i} className="flex flex-col items-stretch gap-1.5 text-center">
              <div className="flex gap-1.5">
                {parts.map((m, k) => (
                  <div key={k} className="flex min-w-[4.5rem] flex-1 flex-col gap-1.5">
                    <span className="text-xl font-medium" style={{ fontFamily: font }}>{k > 0 && <span className="text-muted-foreground">-</span>}{m}</span>
                    {cell(i, k, parts.length > 1 ? `Gloss of ${m} in ${w}` : `Gloss of ${w}`, checked?.[i]?.[k])}
                    {feedback && checked?.[i]?.[k] === false && <span className="text-xs font-medium text-hue-sage">{formsFor(i)[0]![k]}</span>}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {translation && <p className="text-center text-sm italic text-muted-foreground">&lsquo;{translation}&rsquo;</p>}
      {!feedback && (
        <Button type="submit" size="lg" className="w-full" disabled={empty} data-practice-enter-action="">
          Check
        </Button>
      )}
    </form>
  );
}
