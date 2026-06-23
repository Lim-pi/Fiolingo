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
import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Plus, X, Loader2, ArrowLeftRight } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Auto-prompt generation
// ---------------------------------------------------------------------------

function buildAutoPrompt(type: string, source: string): string {
  if (!source.trim()) {
    if (type === "connect") return "Connect the translations:";
    if (type === "multiple_choice") return "Choose the correct translation:";
    if (type === "cloze") return "Fill in the blank:";
    return "";
  }
  if (type === "type_answer") return `Translate: \u201c${source.trim()}\u201d`;
  if (type === "multiple_choice") return `Choose the correct translation of \u201c${source.trim()}\u201d:`;
  if (type === "connect") return "Connect the translations:";
  if (type === "cloze") return "Fill in the blank:";
  return `Translate: \u201c${source.trim()}\u201d`;
}

// ---------------------------------------------------------------------------
// Form state
// ---------------------------------------------------------------------------

interface FormState {
  type: string;
  source: string;           // what to translate FROM (shown as stimulus)
  prompt: string;           // manual override for the prompt
  promptOverridden: boolean; // user manually edited prompt
  tags: string;
  // multiple_choice
  options: string[];
  correctIndex: number;
  // cloze
  sentence: string;
  clozeAnswer: string;
  // type_answer
  typeAnswer: string;
  variants: string[];
  bidirectional: boolean;
  // connect
  pairs: { left: string; right: string }[];
}

function defaultState(): FormState {
  return {
    type: "type_answer",
    source: "",
    prompt: "",
    promptOverridden: false,
    tags: "",
    options: ["", ""],
    correctIndex: 0,
    sentence: "",
    clozeAnswer: "",
    typeAnswer: "",
    variants: [],
    bidirectional: false,
    pairs: [{ left: "", right: "" }],
  };
}

// ---------------------------------------------------------------------------
// Main form component — keyed by questionId to force remount on navigation
// ---------------------------------------------------------------------------

export default function QuestionFormPage() {
  const params = useParams();
  const isEditing = !!params.id;
  const questionId = isEditing ? parseInt(params.id as string, 10) : undefined;

  return <QuestionForm key={questionId ?? "new"} isEditing={isEditing} questionId={questionId} />;
}

function QuestionForm({ isEditing, questionId }: { isEditing: boolean; questionId?: number }) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [state, setState] = useState<FormState>(defaultState);
  const set = (patch: Partial<FormState>) => setState(prev => ({ ...prev, ...patch }));

  const { data: question, isLoading } = useGetQuestion(questionId ?? 0, {
    query: {
      enabled: isEditing && !!questionId && !isNaN(questionId),
      queryKey: getGetQuestionQueryKey(questionId ?? 0)
    }
  });

  const createQuestion = useCreateQuestion();
  const updateQuestion = useUpdateQuestion();

  // Populate form when question data arrives
  useEffect(() => {
    if (!question || !isEditing) return;

    const c = question.content;
    const hasSource = typeof c.source === "string" && (c.source as string).length > 0;

    setState({
      type: question.type,
      source: hasSource ? (c.source as string) : "",
      prompt: question.prompt ?? "",
      promptOverridden: !hasSource, // if no source, assume prompt was manually set
      tags: question.tags.join(", "),
      options: (c.options as string[]) ?? ["", ""],
      correctIndex: (c.correctIndex as number) ?? 0,
      sentence: (c.sentence as string) ?? "",
      clozeAnswer: (c.answer as string) ?? "",
      typeAnswer: (c.answer as string) ?? "",
      variants: (c.acceptedVariants as string[]) ?? [],
      bidirectional: !!(c.bidirectional),
      pairs: (c.pairs as { left: string; right: string }[]) ?? [{ left: "", right: "" }],
    });
  }, [question, isEditing]);

  // Auto-generate prompt from source
  const autoPrompt = buildAutoPrompt(state.type, state.source);
  const effectivePrompt = state.promptOverridden ? state.prompt : (autoPrompt || state.prompt);

  const handleTypeChange = (newType: string) => {
    set({ type: newType, promptOverridden: false, prompt: "" });
  };

  const handleSourceChange = (val: string) => {
    set({ source: val, promptOverridden: false });
  };

  const handlePromptChange = (val: string) => {
    set({ prompt: val, promptOverridden: true });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    let content: Record<string, unknown> = {};
    if (state.type === "multiple_choice") {
      content = {
        options: state.options.filter(o => o.trim()),
        correctIndex: state.correctIndex,
        ...(state.source.trim() ? { source: state.source.trim() } : {})
      };
    } else if (state.type === "cloze") {
      content = { sentence: state.sentence, answer: state.clozeAnswer };
    } else if (state.type === "type_answer") {
      content = {
        answer: state.typeAnswer,
        acceptedVariants: state.variants.filter(v => v.trim()),
        ...(state.source.trim() ? { source: state.source.trim() } : {}),
        ...(state.bidirectional ? { bidirectional: true } : {}),
      };
    } else if (state.type === "connect") {
      content = { pairs: state.pairs.filter(p => p.left.trim() && p.right.trim()) };
    }

    const finalPrompt = effectivePrompt.trim() || buildAutoPrompt(state.type, "") || "Translate this.";

    const data = {
      type: state.type as "multiple_choice" | "cloze" | "type_answer" | "connect",
      prompt: finalPrompt,
      tags: state.tags.split(",").map(t => t.trim()).filter(Boolean),
      content,
    };

    if (isEditing && questionId) {
      updateQuestion.mutate({ id: questionId, data }, {
        onSuccess: () => { toast({ title: "Question updated" }); setLocation("/questions"); }
      });
    } else {
      createQuestion.mutate({ data }, {
        onSuccess: () => { toast({ title: "Question created" }); setLocation("/questions"); }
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
  const showSource = state.type !== "cloze"; // cloze is self-contained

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

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Type + Tags */}
          <Card>
            <CardContent className="p-6 space-y-5">
              <div className="grid gap-2">
                <Label htmlFor="type">Question Type</Label>
                <Select value={state.type} onValueChange={handleTypeChange} disabled={isEditing}>
                  <SelectTrigger id="type">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="type_answer">Type Answer</SelectItem>
                    <SelectItem value="multiple_choice">Multiple Choice</SelectItem>
                    <SelectItem value="cloze">Cloze (fill in the blank)</SelectItem>
                    <SelectItem value="connect">Connect Pairs</SelectItem>
                  </SelectContent>
                </Select>
                {isEditing && <p className="text-xs text-muted-foreground">Type cannot be changed after creation.</p>}
              </div>

              {/* Source field — what to translate FROM */}
              {showSource && (
                <div className="grid gap-2">
                  <Label htmlFor="source">
                    Source{" "}
                    <span className="text-muted-foreground font-normal text-xs">
                      — the word or phrase to translate (shown as the question stimulus)
                    </span>
                  </Label>
                  <Input
                    id="source"
                    value={state.source}
                    onChange={(e) => handleSourceChange(e.target.value)}
                    placeholder={
                      state.type === "connect"
                        ? "Optional — pairs already show both sides"
                        : "e.g. the ancient forest"
                    }
                    disabled={state.type === "connect"}
                  />
                </div>
              )}

              {/* Prompt — auto-generated or manually overridden */}
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="prompt">
                    Prompt{" "}
                    <span className="text-muted-foreground font-normal text-xs">
                      {state.promptOverridden ? "— custom" : "— auto-generated"}
                    </span>
                  </Label>
                  {state.promptOverridden && autoPrompt && (
                    <button
                      type="button"
                      onClick={() => set({ prompt: "", promptOverridden: false })}
                      className="text-xs text-primary hover:underline cursor-pointer"
                    >
                      Reset to auto
                    </button>
                  )}
                </div>
                <Input
                  id="prompt"
                  value={effectivePrompt}
                  onChange={(e) => handlePromptChange(e.target.value)}
                  placeholder="e.g. Translate: &quot;the cat&quot;"
                />
                {!state.promptOverridden && autoPrompt && (
                  <p className="text-xs text-muted-foreground">
                    Generated from source. Edit to override.
                  </p>
                )}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="tags">
                  Tags{" "}
                  <span className="text-muted-foreground font-normal text-xs">(comma separated)</span>
                </Label>
                <Input
                  id="tags"
                  value={state.tags}
                  onChange={(e) => set({ tags: e.target.value })}
                  placeholder="e.g. greetings, nouns, chapter 1"
                />
              </div>
            </CardContent>
          </Card>

          {/* Type-specific content */}
          <Card>
            <CardContent className="p-6">
              {state.type === "multiple_choice" && (
                <MultipleChoiceFields
                  options={state.options}
                  correctIndex={state.correctIndex}
                  onOptionsChange={(options) => set({ options })}
                  onCorrectIndexChange={(correctIndex) => set({ correctIndex })}
                />
              )}
              {state.type === "cloze" && (
                <ClozeFields
                  sentence={state.sentence}
                  answer={state.clozeAnswer}
                  onSentenceChange={(sentence) => set({ sentence })}
                  onAnswerChange={(clozeAnswer) => set({ clozeAnswer })}
                />
              )}
              {state.type === "type_answer" && (
                <TypeAnswerFields
                  answer={state.typeAnswer}
                  variants={state.variants}
                  bidirectional={state.bidirectional}
                  hasSource={state.source.trim().length > 0}
                  onAnswerChange={(typeAnswer) => set({ typeAnswer })}
                  onVariantsChange={(variants) => set({ variants })}
                  onBidirectionalChange={(bidirectional) => set({ bidirectional })}
                />
              )}
              {state.type === "connect" && (
                <ConnectFields
                  pairs={state.pairs}
                  onPairsChange={(pairs) => set({ pairs })}
                />
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setLocation("/questions")}>Cancel</Button>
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
        <Label>Answer options</Label>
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
              className="w-4 h-4 text-primary cursor-pointer shrink-0"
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
              type="button" variant="ghost" size="icon"
              onClick={() => {
                if (options.length > 2) {
                  onOptionsChange(options.filter((_, idx) => idx !== i));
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
    <div className="space-y-5">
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
        <Label>Answer for the blank</Label>
        <Input
          value={answer}
          onChange={(e) => onAnswerChange(e.target.value)}
          placeholder="mat"
          required
        />
        <p className="text-xs text-muted-foreground">
          Use <code className="bg-secondary px-1 rounded text-xs">word1/word2</code> to accept multiple words, e.g.{" "}
          <span className="font-medium">mat/rug</span>.
        </p>
      </div>
    </div>
  );
}

function TypeAnswerFields({ answer, variants, bidirectional, hasSource, onAnswerChange, onVariantsChange, onBidirectionalChange }: {
  answer: string;
  variants: string[];
  bidirectional: boolean;
  hasSource: boolean;
  onAnswerChange: (s: string) => void;
  onVariantsChange: (v: string[]) => void;
  onBidirectionalChange: (b: boolean) => void;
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
        <Label>Correct answer</Label>
        <Input
          value={answer}
          onChange={(e) => onAnswerChange(e.target.value)}
          placeholder="e.g. i thariel druen"
          required
        />
        <p className="text-xs text-muted-foreground">
          Use <code className="bg-secondary px-1 rounded text-xs">word1/word2</code> for in-place alternatives, e.g.{" "}
          <span className="font-medium">The cat/kitty sleeps on the mat/rug</span>.
        </p>
      </div>

      {/* Bidirectional toggle — only meaningful when source is set */}
      {hasSource && (
        <div
          className={cn(
            "flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-all duration-150",
            bidirectional
              ? "border-primary bg-primary/5"
              : "border-border hover:border-primary/40"
          )}
          onClick={() => onBidirectionalChange(!bidirectional)}
        >
          <div className={cn(
            "mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-150",
            bidirectional ? "border-primary bg-primary" : "border-muted-foreground"
          )}>
            {bidirectional && <ArrowLeftRight className="h-3 w-3 text-white" />}
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">Practice both directions</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Randomly flips source and answer during practice — drills you in both translation directions.
            </p>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <Label>Alternative full sentences <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <p className="text-xs text-muted-foreground mt-0.5">
              Each entry is an entirely different correct answer. Also supports the{" "}
              <code className="bg-secondary px-1 rounded text-xs">word1/word2</code> syntax.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addVariant}>
            <Plus className="mr-2 h-4 w-4" /> Add
          </Button>
        </div>

        {variants.length === 0 && (
          <p className="text-xs text-muted-foreground italic">None added.</p>
        )}

        {variants.map((v, i) => (
          <div key={i} className="flex items-center gap-3">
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
  const removePair = (i: number) => { if (pairs.length > 1) onPairsChange(pairs.filter((_, idx) => idx !== i)); };
  const updatePair = (i: number, side: "left" | "right", val: string) => {
    const next = pairs.map((p, idx) => idx === i ? { ...p, [side]: val } : p);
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
        <span>Source language</span>
        <span>Target language</span>
        <span />
      </div>

      <div className="space-y-3">
        {pairs.map((pair, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_2rem] items-center gap-2">
            <Input value={pair.left} onChange={(e) => updatePair(i, "left", e.target.value)} placeholder="Word / phrase" required />
            <Input value={pair.right} onChange={(e) => updatePair(i, "right", e.target.value)} placeholder="Translation" required />
            <Button type="button" variant="ghost" size="icon" onClick={() => removePair(i)} disabled={pairs.length <= 1} className="h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
