import { Layout } from "@/components/layout";
import { useLocation, useParams } from "wouter";
import {
  useGetQuestion,
  getGetQuestionQueryKey,
  useCreateQuestion,
  useUpdateQuestion
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState, useEffect, useRef } from "react";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Plus, X, Loader2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Auto-prompt helpers
// ---------------------------------------------------------------------------

function buildAutoPrompt(type: string, answer: string, sentence?: string): string {
  if (type === "type_answer" && answer.trim()) {
    return `Translate: \u201c${answer.trim()}\u201d`;
  }
  if (type === "cloze" && sentence?.trim()) {
    return "Fill in the blank:";
  }
  if (type === "connect") {
    return "Match each word to its translation:";
  }
  return "";
}

// ---------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------

export default function QuestionForm() {
  const [, setLocation] = useLocation();
  const params = useParams();
  const isEditing = !!params.id;
  const questionId = isEditing ? parseInt(params.id as string) : undefined;

  const { toast } = useToast();

  const [type, setType] = useState<string>("multiple_choice");
  const [prompt, setPrompt] = useState("");
  const [promptTouched, setPromptTouched] = useState(false);
  const [tags, setTags] = useState("");

  // multiple_choice
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [correctIndex, setCorrectIndex] = useState(0);

  // cloze
  const [sentence, setSentence] = useState("");
  const [clozeAnswer, setClozeAnswer] = useState("");

  // type_answer
  const [typeAnswer, setTypeAnswer] = useState("");
  const [variants, setVariants] = useState<string[]>([]);

  // connect
  const [pairs, setPairs] = useState<{ left: string; right: string }[]>([{ left: "", right: "" }]);

  const prevAutoPromptRef = useRef("");

  const { data: question, isLoading } = useGetQuestion(questionId as number, {
    query: {
      enabled: isEditing && !!questionId,
      queryKey: getGetQuestionQueryKey(questionId as number)
    }
  });

  const createQuestion = useCreateQuestion();
  const updateQuestion = useUpdateQuestion();

  useEffect(() => {
    if (question && isEditing) {
      setType(question.type);
      setPrompt(question.prompt || "");
      setPromptTouched(true);
      setTags(question.tags.join(", "));

      if (question.type === "multiple_choice") {
        setOptions(question.content.options as string[] || ["", ""]);
        setCorrectIndex(question.content.correctIndex as number || 0);
      } else if (question.type === "cloze") {
        setSentence(question.content.sentence as string || "");
        setClozeAnswer(question.content.answer as string || "");
      } else if (question.type === "type_answer") {
        setTypeAnswer(question.content.answer as string || "");
        setVariants(question.content.acceptedVariants as string[] || []);
      } else if (question.type === "connect") {
        setPairs(question.content.pairs as { left: string; right: string }[] || [{ left: "", right: "" }]);
      }
    }
  }, [question, isEditing]);

  // Auto-generate prompt when answer/sentence changes and prompt hasn't been manually touched
  useEffect(() => {
    if (promptTouched) return;
    const suggested = buildAutoPrompt(type, typeAnswer, sentence);
    if (suggested && (prompt === "" || prompt === prevAutoPromptRef.current)) {
      prevAutoPromptRef.current = suggested;
      setPrompt(suggested);
    }
  }, [type, typeAnswer, sentence, prompt, promptTouched]);

  // Reset promptTouched when type changes
  const handleTypeChange = (newType: string) => {
    setType(newType);
    setPromptTouched(false);
    setPrompt("");
    prevAutoPromptRef.current = "";
  };

  const applySuggestedPrompt = () => {
    const suggested = buildAutoPrompt(type, typeAnswer, sentence);
    if (suggested) {
      setPrompt(suggested);
      prevAutoPromptRef.current = suggested;
      setPromptTouched(false);
    }
  };

  const autoPromptSuggestion = buildAutoPrompt(type, typeAnswer, sentence);
  const showSuggestButton = !isEditing && autoPromptSuggestion && promptTouched && prompt !== autoPromptSuggestion;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    let content: Record<string, unknown> = {};
    if (type === "multiple_choice") {
      content = { options: options.filter(o => o.trim() !== ""), correctIndex };
    } else if (type === "cloze") {
      content = { sentence, answer: clozeAnswer };
    } else if (type === "type_answer") {
      content = { answer: typeAnswer, acceptedVariants: variants.filter(v => v.trim() !== "") };
    } else if (type === "connect") {
      content = { pairs: pairs.filter(p => p.left.trim() !== "" && p.right.trim() !== "") };
    }

    const effectivePrompt = prompt.trim() || buildAutoPrompt(type, typeAnswer, sentence) || "Translate this.";

    const data = {
      type: type as "multiple_choice" | "cloze" | "type_answer" | "connect",
      prompt: effectivePrompt,
      tags: tags.split(",").map(t => t.trim()).filter(t => t !== ""),
      content
    };

    if (isEditing && questionId) {
      updateQuestion.mutate({ id: questionId, data }, {
        onSuccess: () => {
          toast({ title: "Question updated" });
          setLocation("/questions");
        }
      });
    } else {
      createQuestion.mutate({ data }, {
        onSuccess: () => {
          toast({ title: "Question created" });
          setLocation("/questions");
        }
      });
    }
  };

  if (isEditing && isLoading) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[50vh]">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  const isSubmitting = createQuestion.isPending || updateQuestion.isPending;

  return (
    <Layout>
      <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-300">
        <Button variant="ghost" className="mb-2 -ml-4" onClick={() => setLocation("/questions")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Questions
        </Button>

        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            {isEditing ? "Edit Question" : "New Question"}
          </h1>
          <p className="text-muted-foreground mt-1">
            {isEditing ? "Update this drill." : "Add a new drill to your collection."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          <Card>
            <CardContent className="p-6 space-y-6">
              <div className="grid gap-2">
                <Label htmlFor="type">Question Type</Label>
                <Select value={type} onValueChange={handleTypeChange} disabled={isEditing}>
                  <SelectTrigger id="type">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="multiple_choice">Multiple Choice</SelectItem>
                    <SelectItem value="cloze">Cloze (fill in the blank)</SelectItem>
                    <SelectItem value="type_answer">Type Answer</SelectItem>
                    <SelectItem value="connect">Connect Pairs</SelectItem>
                  </SelectContent>
                </Select>
                {isEditing && <p className="text-xs text-muted-foreground">Type cannot be changed after creation.</p>}
              </div>

              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="prompt">
                    Prompt{(type === "cloze" || type === "connect") && <span className="text-muted-foreground font-normal"> (optional)</span>}
                  </Label>
                  {showSuggestButton && (
                    <button
                      type="button"
                      onClick={applySuggestedPrompt}
                      className="flex items-center gap-1 text-xs text-primary hover:underline cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      Use: &ldquo;{autoPromptSuggestion}&rdquo;
                    </button>
                  )}
                </div>
                <Input
                  id="prompt"
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    setPromptTouched(true);
                  }}
                  placeholder={
                    type === "type_answer"
                      ? "e.g. Translate: \u201cthe cat sleeps\u201d"
                      : type === "cloze"
                      ? "e.g. Fill in the blank:"
                      : type === "connect"
                      ? "e.g. Match each word to its translation:"
                      : "e.g. What does this word mean?"
                  }
                  required={type === "multiple_choice"}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="tags">Tags <span className="text-muted-foreground font-normal">(comma separated)</span></Label>
                <Input
                  id="tags"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="e.g. greetings, nouns, chapter 1"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              {type === "multiple_choice" && (
                <MultipleChoiceFields
                  options={options}
                  correctIndex={correctIndex}
                  onOptionsChange={setOptions}
                  onCorrectIndexChange={setCorrectIndex}
                />
              )}
              {type === "cloze" && (
                <ClozeFields
                  sentence={sentence}
                  answer={clozeAnswer}
                  onSentenceChange={setSentence}
                  onAnswerChange={setClozeAnswer}
                />
              )}
              {type === "type_answer" && (
                <TypeAnswerFields
                  answer={typeAnswer}
                  variants={variants}
                  onAnswerChange={setTypeAnswer}
                  onVariantsChange={setVariants}
                />
              )}
              {type === "connect" && (
                <ConnectFields pairs={pairs} onPairsChange={setPairs} />
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setLocation("/questions")}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? "Save Changes" : "Create Question"}
            </Button>
          </div>
        </form>
      </div>
    </Layout>
  );
}

// ---------------------------------------------------------------------------
// Sub-form components
// ---------------------------------------------------------------------------

function MultipleChoiceFields({ options, correctIndex, onOptionsChange, onCorrectIndexChange }: {
  options: string[];
  correctIndex: number;
  onOptionsChange: (opts: string[]) => void;
  onCorrectIndexChange: (i: number) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label>Options</Label>
        <Button type="button" variant="outline" size="sm" onClick={() => onOptionsChange([...options, ""])}>
          <Plus className="mr-2 h-4 w-4" /> Add Option
        </Button>
      </div>
      <div className="space-y-3">
        {options.map((opt, i) => (
          <div key={i} className="flex items-center gap-3">
            <input
              type="radio"
              name="correct_option"
              checked={correctIndex === i}
              onChange={() => onCorrectIndexChange(i)}
              className="w-4 h-4 text-primary focus:ring-primary cursor-pointer shrink-0"
              title="Mark as correct answer"
            />
            <Input
              value={opt}
              onChange={(e) => {
                const next = [...options];
                next[i] = e.target.value;
                onOptionsChange(next);
              }}
              placeholder={`Option ${i + 1}`}
              required
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                if (options.length > 2) {
                  const next = options.filter((_, idx) => idx !== i);
                  onOptionsChange(next);
                  if (correctIndex === i) onCorrectIndexChange(0);
                  else if (correctIndex > i) onCorrectIndexChange(correctIndex - 1);
                }
              }}
              disabled={options.length <= 2}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Select the radio button next to the correct option.</p>
    </div>
  );
}

function ClozeFields({ sentence, answer, onSentenceChange, onAnswerChange }: {
  sentence: string;
  answer: string;
  onSentenceChange: (s: string) => void;
  onAnswerChange: (s: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-2">
        <Label>Sentence</Label>
        <Input
          value={sentence}
          onChange={(e) => onSentenceChange(e.target.value)}
          placeholder="The cat sat on the ___."
          required
        />
        <p className="text-xs text-muted-foreground">Use ___ (three underscores) to mark the blank.</p>
      </div>
      <div className="grid gap-2">
        <Label>Answer</Label>
        <Input
          value={answer}
          onChange={(e) => onAnswerChange(e.target.value)}
          placeholder="mat"
          required
        />
        <p className="text-xs text-muted-foreground">
          Use <code className="bg-secondary px-1 rounded text-xs">word1/word2</code> to accept multiple words in one position, e.g. <span className="font-medium">mat/rug</span>.
        </p>
      </div>
    </div>
  );
}

function TypeAnswerFields({ answer, variants, onAnswerChange, onVariantsChange }: {
  answer: string;
  variants: string[];
  onAnswerChange: (s: string) => void;
  onVariantsChange: (v: string[]) => void;
}) {
  const addVariant = () => onVariantsChange([...variants, ""]);
  const removeVariant = (i: number) => onVariantsChange(variants.filter((_, idx) => idx !== i));
  const updateVariant = (i: number, val: string) => {
    const next = [...variants];
    next[i] = val;
    onVariantsChange(next);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-2">
        <Label>Answer</Label>
        <Input
          value={answer}
          onChange={(e) => onAnswerChange(e.target.value)}
          placeholder="e.g. The cat sleeps on the mat"
          required
        />
        <p className="text-xs text-muted-foreground">
          Use <code className="bg-secondary px-1 rounded text-xs">word1/word2</code> for alternatives within a sentence, e.g.{" "}
          <span className="font-medium">The cat/kitty sleeps on the mat/rug</span> — any combination will be accepted.
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <Label>Alternative full sentences <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <p className="text-xs text-muted-foreground mt-1">
              Each entry is an entirely different correct answer. Also supports the{" "}
              <code className="bg-secondary px-1 rounded text-xs">word1/word2</code> syntax.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addVariant}>
            <Plus className="mr-2 h-4 w-4" /> Add
          </Button>
        </div>

        {variants.length === 0 && (
          <p className="text-xs text-muted-foreground italic py-1">No alternative sentences added.</p>
        )}

        {variants.map((v, i) => (
          <div key={i} className={cn("flex items-center gap-3", i === 0 && variants.length > 0 && "mt-2")}>
            <Input
              value={v}
              onChange={(e) => updateVariant(i, e.target.value)}
              placeholder={`Alternative answer ${i + 1}`}
            />
            <Button type="button" variant="ghost" size="icon" onClick={() => removeVariant(i)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function ConnectFields({ pairs, onPairsChange }: {
  pairs: { left: string; right: string }[];
  onPairsChange: (p: { left: string; right: string }[]) => void;
}) {
  const addPair = () => onPairsChange([...pairs, { left: "", right: "" }]);
  const removePair = (i: number) => {
    if (pairs.length > 1) onPairsChange(pairs.filter((_, idx) => idx !== i));
  };
  const updatePair = (i: number, side: "left" | "right", val: string) => {
    const next = [...pairs];
    next[i] = { ...next[i], [side]: val };
    onPairsChange(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label>Matching Pairs</Label>
        <Button type="button" variant="outline" size="sm" onClick={addPair}>
          <Plus className="mr-2 h-4 w-4" /> Add Pair
        </Button>
      </div>

      <div className="grid grid-cols-[1fr_1fr_2rem] gap-2 text-xs text-muted-foreground font-medium px-1">
        <span>Left</span>
        <span>Right</span>
        <span />
      </div>

      <div className="space-y-3">
        {pairs.map((pair, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_2rem] items-center gap-2">
            <Input
              value={pair.left}
              onChange={(e) => updatePair(i, "left", e.target.value)}
              placeholder="Word / phrase"
              required
            />
            <Input
              value={pair.right}
              onChange={(e) => updatePair(i, "right", e.target.value)}
              placeholder="Translation"
              required
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => removePair(i)}
              disabled={pairs.length <= 1}
              className="h-8 w-8"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
