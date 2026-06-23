import { useState, useEffect } from "react";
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

export default function Practice() {
  const [, setLocation] = useLocation();
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [cardsReviewed, setCardsReviewed] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [feedback, setFeedback] = useState<"correct" | "incorrect" | null>(null);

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

  const finishSession = () => {
    if (sessionId) {
      completeSession.mutate({
        id: sessionId,
        data: { cardsReviewed, correctCount }
      });
    }
    setIsFinished(true);
  };

  const handleNext = () => {
    if (cards && currentIndex < cards.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setFeedback(null);
    } else {
      finishSession();
    }
  };

  const handleAnswer = (isCorrect: boolean) => {
    setFeedback(isCorrect ? "correct" : "incorrect");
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
  const progress = ((currentIndex) / cards.length) * 100;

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
            "w-full p-6 rounded-xl border flex flex-col sm:flex-row items-center justify-between gap-4 animate-in slide-in-from-bottom-4",
            feedback === "correct" 
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-900 dark:text-emerald-400" 
              : "bg-destructive/10 border-destructive/20 text-destructive-foreground dark:text-destructive"
          )}>
            <div className="flex items-center gap-3 font-semibold text-lg">
              {feedback === "correct" ? (
                <><CheckCircle2 className="h-6 w-6" /> Correct!</>
              ) : (
                <><XCircle className="h-6 w-6" /> Incorrect</>
              )}
            </div>
            <Button 
              size="lg" 
              onClick={handleNext}
              className={cn(
                "w-full sm:w-auto",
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

function QuestionDisplay({ question, feedback, onAnswer }: { 
  question: any; 
  feedback: "correct" | "incorrect" | null; 
  onAnswer: (correct: boolean) => void;
}) {
  const [inputValue, setInputValue] = useState("");
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  // Reset local state when question changes
  useEffect(() => {
    setInputValue("");
    setSelectedOption(null);
  }, [question.id]);

  const handleMultipleChoice = (index: number) => {
    if (feedback) return;
    setSelectedOption(index);
    const correctIndex = question.content.correctIndex as number;
    onAnswer(index === correctIndex);
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback || !inputValue.trim()) return;
    
    if (question.type === "cloze") {
      const isCorrect = inputValue.trim().toLowerCase() === (question.content.answer as string).toLowerCase();
      onAnswer(isCorrect);
    } else if (question.type === "type_answer") {
      const answer = (question.content.answer as string).toLowerCase();
      const variants = (question.content.acceptedVariants as string[] || []).map(v => v.toLowerCase());
      const input = inputValue.trim().toLowerCase();
      
      const isCorrect = input === answer || variants.includes(input);
      onAnswer(isCorrect);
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
        <div className="grid gap-3 mt-8">
          {(question.content.options as string[]).map((opt, i) => {
            const isSelected = selectedOption === i;
            const isCorrectAnswer = i === question.content.correctIndex;
            
            let btnClass = "justify-start h-auto py-4 px-6 text-lg whitespace-normal text-left font-normal border-2 hover:border-primary/50 transition-all";
            
            if (feedback) {
              if (isCorrectAnswer) {
                btnClass = cn(btnClass, "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-400");
              } else if (isSelected && !isCorrectAnswer) {
                btnClass = cn(btnClass, "border-destructive bg-destructive/10 text-destructive-foreground dark:text-destructive");
              } else {
                btnClass = cn(btnClass, "opacity-50");
              }
            } else if (isSelected) {
              btnClass = cn(btnClass, "border-primary bg-primary/5");
            }

            return (
              <Button
                key={i}
                variant="outline"
                className={btnClass}
                onClick={() => handleMultipleChoice(i)}
                disabled={feedback !== null}
              >
                {opt}
              </Button>
            );
          })}
        </div>
      )}

      {question.type === "cloze" && (
        <form onSubmit={handleTextSubmit} className="space-y-6 mt-8 text-center">
          <div className="text-2xl sm:text-3xl font-medium leading-relaxed flex flex-wrap items-center justify-center gap-3">
            {question.content.sentence.split("___").map((part: string, i: number, arr: any[]) => (
              <span key={i} className="flex items-center">
                {part}
                {i < arr.length - 1 && (
                  <Input
                    autoFocus
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    disabled={feedback !== null}
                    className={cn(
                      "mx-2 w-40 text-center text-xl font-bold border-b-2 border-t-0 border-x-0 rounded-none px-0 shadow-none focus-visible:ring-0 focus-visible:border-primary",
                      feedback === "correct" && "border-emerald-500 text-emerald-600 dark:text-emerald-400",
                      feedback === "incorrect" && "border-destructive text-destructive"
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
            <div className="text-emerald-600 dark:text-emerald-400 font-medium text-lg mt-4">
              Correct answer: {question.content.answer}
            </div>
          )}
        </form>
      )}

      {question.type === "type_answer" && (
        <form onSubmit={handleTextSubmit} className="space-y-6 mt-8 max-w-md mx-auto">
          <Input
            autoFocus
            placeholder="Type your answer..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            disabled={feedback !== null}
            className={cn(
              "text-lg p-6",
              feedback === "correct" && "border-emerald-500 bg-emerald-50/50",
              feedback === "incorrect" && "border-destructive bg-destructive/10"
            )}
          />
          {!feedback && (
            <Button type="submit" size="lg" className="w-full" disabled={!inputValue.trim()}>Check Answer</Button>
          )}
          {feedback === "incorrect" && (
            <div className="text-emerald-600 dark:text-emerald-400 font-medium text-lg text-center mt-4">
              Correct answer: {question.content.answer}
            </div>
          )}
        </form>
      )}
      
      {question.type === "connect" && (
        <div className="mt-8 text-center text-muted-foreground p-8 bg-secondary/50 rounded-xl border border-dashed">
          <p>Connect question type requires a custom interaction UI.</p>
          <Button onClick={() => onAnswer(true)} className="mt-4">Simulate Correct Answer</Button>
        </div>
      )}
    </div>
  );
}
