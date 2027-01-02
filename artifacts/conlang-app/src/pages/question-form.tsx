import { Layout } from "@/components/layout";
import { WordCheck } from "@/components/word-check";
import { useLocation, useParams, useSearch } from "wouter";
import {
  useGetQuestion,
  getGetQuestionQueryKey,
  useCreateQuestion,
  useUpdateQuestion,
  useListLanguages,
  getListLanguagesQueryKey,
  useCopyQuestion,
} from "@workspace/api-client-react";
import type { Question } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Plus, X, Loader2, CheckSquare, Minus, Upload, Copy } from "lucide-react";
import { getListQuestionsQueryKey, getGetDueCardsQueryKey, useListQuestions } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { splitAnnotationText, type AnnotationCategory } from "@/lib/annotation";
import { useAuth } from "@workspace/auth-web";
import { ZoomableImage } from "@/components/zoomable-image";
import { Switch } from "@/components/ui/switch";
import { AudioClip } from "@/components/audio-clip";
import { QUESTION_TYPES } from "@/components/new-question-dialog";
import { uploadToStorage } from "@/lib/upload";
import { QuestionPreview } from "@/components/question-preview";
import { AudioRecorder } from "@/components/audio-recorder";
import { LibraryFilePicker } from "@/components/library-picker";
import { useConlangFont } from "@/lib/conlang-font";
import { IMAGE_TYPES } from "@/lib/upload";
import { LangHintsProvider, LangInput, LangSwitch, useLangHints, langName, otherSide, type LangSide } from "@/components/lang-input";

// ---------------------------------------------------------------------------
// Auto-prompt generation
// ---------------------------------------------------------------------------

function buildAutoPrompt(type: string, source: string, hasAudio = false): string {
  // A recording without source text is a listening question.
  if (hasAudio && !source.trim()) {
    if (type === "type_answer") return "Type what you hear:";
    if (type === "multiple_choice") return "Choose what you hear:";
    if (type === "arrange") return "Put the words you hear in order:";
  }
  if (!source.trim()) {
    if (type === "connect") return "Connect the translations:";
    if (type === "multiple_choice") return "Choose the correct translation:";
    if (type === "cloze") return "Fill in the blank:";
    if (type === "arrange") return "Put the words in the correct order:";
    if (type === "paradigm") return "Fill in the paradigm:";
    if (type === "annotate") return "Mark the words by category:";
    if (type === "gloss") return "Gloss each word of the sentence:";
    return "";
  }
  if (type === "type_answer") return `Translate: \u201c${source.trim()}\u201d`;
  if (type === "multiple_choice") return `Choose the correct translation of \u201c${source.trim()}\u201d:`;
  if (type === "connect") return "Connect the translations:";
  if (type === "cloze") return "Fill in the blank:";
  if (type === "arrange") return `Put in order: \u201c${source.trim()}\u201d`;
  if (type === "paradigm") return `Paradigm for \u201c${source.trim()}\u201d:`;
  return `Translate: \u201c${source.trim()}\u201d`;
}

// ---------------------------------------------------------------------------
// Form state
// ---------------------------------------------------------------------------

interface FormState {
  languageId: number | null;
  type: string;
  source: string;
  // which language the source text is written in (the answer is the other one)
  sourceLang: LangSide;
  prompt: string;
  promptOverridden: boolean;
  tags: string;
  unit: string;
  // optional text the question is about (reading practice)
  passage: string;
  // multiple_choice
  options: string[];
  correctIndex: number;
  // cloze
  sentence: string;
  clozeAnswer: string;
  clozeTranslation: string;
  clozeOptions: string[];     // empty = typed answer; non-empty = MC cloze
  clozeCorrectIndex: number;
  // type_answer
  typeAnswer: string;
  variants: string[];
  direction: "forward" | "reverse";
  // arrange
  arrangeTiles: string[];
  arrangeDistractors: string[];
  arrangeAlternatives: string[];
  // paradigm
  paradigmTitle: string;
  paradigmColumns: string[];
  paradigmRows: { label: string; answers: string[] }[];
  paradigmMcMode: boolean;
  paradigmMcDistractors: string;
  // connect
  pairs: { left: string; right: string }[];
  connectLeftLang: LangSide;
  // optional image shown during practice
  imageUrl: string;
  imagePath: string;
  imageAlt: string;
  // optional audio clip (word or sentence) played during practice
  audioPath: string;
  // listening-question options: hide the written prompt, start playing on its own
  hidePrompt: boolean;
  audioAutoplay: boolean;
  // annotate
  annotateText: string;
  annotateCategories: AnnotationCategory[];
  annotateAssignments: Record<number, string>;
  // gloss
  glossText: string;
  glossTranslation: string;
  glossAnswers: string[];
  glossSegments: string[];
  glossMode: "type" | "pick";
  glossDistractors: string;
}

function defaultState(): FormState {
  return {
    languageId: null,
    type: "type_answer",
    source: "",
    sourceLang: "native",
    prompt: "",
    promptOverridden: false,
    tags: "",
    unit: "",
    passage: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    sentence: "",
    clozeAnswer: "",
    clozeTranslation: "",
    clozeOptions: [],
    clozeCorrectIndex: 0,
    typeAnswer: "",
    variants: [],
    direction: "forward" as const,
    arrangeTiles: [""],
    arrangeDistractors: [],
    arrangeAlternatives: [],
    paradigmTitle: "",
    paradigmColumns: [""],
    paradigmRows: [{ label: "", answers: [""] }, { label: "", answers: [""] }],
    paradigmMcMode: false,
    paradigmMcDistractors: "",
    pairs: [{ left: "", right: "" }, { left: "", right: "" }],
    connectLeftLang: "conlang",
    imageUrl: "",
    imagePath: "",
    imageAlt: "",
    audioPath: "",
    hidePrompt: false,
    audioAutoplay: false,
    annotateText: "",
    annotateCategories: [
      { id: "category-1", name: "Category 1", color: "#f59e0b" },
      { id: "category-2", name: "Category 2", color: "#3b82f6" },
    ],
    annotateAssignments: {},
    glossText: "",
    glossTranslation: "",
    glossAnswers: [],
    glossSegments: [],
    glossMode: "type",
    glossDistractors: "",
  };
}

function stateFromQuestion(q: Question): FormState {
  const c = q.content as Record<string, unknown>;
  const hasSource = typeof c.source === "string" && (c.source as string).length > 0;
  const rawPairs = (c.pairs as { left: string; right: string }[] | undefined) ?? [];
  const rawOptions = (c.options as string[] | undefined) ?? [];
  const rawClozeOptions = (c.clozeOptions as string[] | undefined) ?? [];
  const rawCategories = Array.isArray(c.categories)
    ? (c.categories as AnnotationCategory[])
    : [];
  const rawAnnotations = Array.isArray(c.annotations)
    ? (c.annotations as { tokenIndex: number; categoryId: string }[])
    : [];

  return {
    languageId: q.languageId ?? null,
    type: q.type,
    source: hasSource ? (c.source as string) : "",
    sourceLang: c.sourceLang === "conlang" ? "conlang" : "native",
    connectLeftLang: c.leftLang === "native" ? "native" : "conlang",
    prompt: q.prompt ?? "",
    promptOverridden: true, // when editing, always treat prompt as custom
    tags: q.tags.join(", "),
    unit: q.unit ?? "",
    passage: typeof c.passage === "string" ? c.passage : "",
    options: rawOptions.length > 0 ? rawOptions : ["", "", "", ""],
    correctIndex: (c.correctIndex as number) ?? 0,
    sentence: (c.sentence as string) ?? "",
    clozeAnswer: (c.answer as string) ?? "",
    clozeTranslation: (c.translation as string) ?? "",
    clozeOptions: rawClozeOptions,
    clozeCorrectIndex: (c.clozeCorrectIndex as number) ?? 0,
    typeAnswer: (c.answer as string) ?? "",
    variants: (c.acceptedVariants as string[]) ?? [],
    direction: c.direction === "reverse" ? "reverse" : "forward",
    arrangeTiles: Array.isArray(c.answer) ? (c.answer as string[]) : [""],
    arrangeDistractors: (c.distractors as string[]) ?? [],
    arrangeAlternatives: (c.alternatives as string[][] | undefined)?.map(a => a.join(" ")) ?? [],
    paradigmTitle: (c.title as string) ?? "",
    paradigmColumns: Array.isArray(c.columns) && (c.columns as string[]).length > 0
      ? (c.columns as string[])
      : [""],
    paradigmRows: Array.isArray(c.rows) && (c.rows as unknown[]).length > 0
      ? (c.rows as { label: string; answer?: string; answers?: string[] }[]).map(r => ({
          label: r.label,
          answers: r.answers ?? (r.answer != null ? [r.answer] : [""]),
        }))
      : [{ label: "", answers: [""] }],
    paradigmMcMode: !!(c.mcMode),
    paradigmMcDistractors: Array.isArray(c.mcDistractors) ? (c.mcDistractors as string[]).join(", ") : "",
    pairs: rawPairs.length > 0 ? rawPairs : [{ left: "", right: "" }, { left: "", right: "" }],
    imageUrl: typeof c.imageUrl === "string" ? c.imageUrl : "",
    imagePath: typeof c.imagePath === "string" ? c.imagePath : "",
    imageAlt: typeof c.imageAlt === "string" ? c.imageAlt : "",
    audioPath: typeof c.audioPath === "string" ? c.audioPath : "",
    hidePrompt: c.hidePrompt === true,
    audioAutoplay: c.audioAutoplay === true,
    annotateText: typeof c.text === "string" ? c.text : "",
    annotateCategories: rawCategories,
    annotateAssignments: Object.fromEntries(
      rawAnnotations.map(({ tokenIndex, categoryId }) => [tokenIndex, categoryId])
    ),
    glossText: typeof c.text === "string" && Array.isArray(c.glosses) ? c.text : "",
    glossTranslation: typeof c.translation === "string" ? c.translation : "",
    glossAnswers: Array.isArray(c.glosses) ? (c.glosses as unknown[]).map((g) => String(g)) : [],
    glossSegments: Array.isArray(c.segments) ? (c.segments as unknown[]).map((g) => String(g)) : [],
    glossMode: c.glossMode === "pick" ? "pick" : "type",
    glossDistractors: Array.isArray(c.distractors) ? (c.distractors as string[]).join(", ") : "",
  };
}

/** Build the stored `content` from the form. Calls `report` and returns null when something is missing. */
function buildContent(state: FormState, report: (msg: string) => void): Record<string, unknown> | null {
  let content: Record<string, unknown> = {};

  if (state.type === "multiple_choice") {
    // Filter out blank options; remap correctIndex to the trimmed array
    const nonEmptyOptions = state.options
      .map((o, i) => ({ o, i }))
      .filter(({ o }) => o.trim());
    if (nonEmptyOptions.length < 2) {
      report("Add at least 2 options");
      return null;
    }
    const remappedCorrect = nonEmptyOptions.findIndex(({ i }) => i === state.correctIndex);
    content = {
      options: nonEmptyOptions.map(({ o }) => o),
      correctIndex: remappedCorrect >= 0 ? remappedCorrect : 0,
      ...(state.source.trim() ? { source: state.source.trim(), sourceLang: state.sourceLang } : {}),
    };
  } else if (state.type === "cloze") {
    if (!state.sentence.includes("___")) {
      report('Sentence must contain ___ for the blank');
      return null;
    }
    const isMcCloze = state.clozeOptions.length >= 2;
    if (isMcCloze) {
      // Filter blank choices; remap clozeCorrectIndex
      const nonEmpty = state.clozeOptions
        .map((o, i) => ({ o, i }))
        .filter(({ o }) => o.trim());
      if (nonEmpty.length < 2) {
        report("Add at least 2 choices for MC cloze");
        return null;
      }
      const remappedCorrect = nonEmpty.findIndex(({ i }) => i === state.clozeCorrectIndex);
      const finalCorrect = remappedCorrect >= 0 ? remappedCorrect : 0;
      const finalOptions = nonEmpty.map(({ o }) => o);
      content = {
        sentence: state.sentence,
        answer: finalOptions[finalCorrect] ?? "",
        clozeOptions: finalOptions,
        clozeCorrectIndex: finalCorrect,
        ...(state.clozeTranslation.trim() ? { translation: state.clozeTranslation.trim() } : {}),
      };
    } else {
      if (!state.clozeAnswer.trim()) {
        report("Enter the answer for the blank");
        return null;
      }
      content = {
        sentence: state.sentence,
        answer: state.clozeAnswer,
        ...(state.clozeTranslation.trim() ? { translation: state.clozeTranslation.trim() } : {}),
      };
    }
  } else if (state.type === "type_answer") {
    if (!state.typeAnswer.trim()) {
      report("Enter the correct answer");
      return null;
    }
    content = {
      answer: state.typeAnswer,
      acceptedVariants: state.variants.filter(v => v.trim()),
      ...(state.source.trim() ? { source: state.source.trim(), sourceLang: state.sourceLang } : {}),
      ...(state.direction === "reverse" ? { direction: "reverse" } : {}),
    };
  } else if (state.type === "connect") {
    const validPairs = state.pairs.filter(p => p.left.trim() && p.right.trim());
    if (validPairs.length < 2) {
      report("Add at least 2 complete pairs");
      return null;
    }
    content = { pairs: validPairs, leftLang: state.connectLeftLang };
  } else if (state.type === "arrange") {
    const validTiles = state.arrangeTiles.filter(t => t.trim());
    if (validTiles.length < 2) {
      report("Add at least 2 answer tiles");
      return null;
    }
    const validAlts = state.arrangeAlternatives
      .map(a => a.trim().split(/\s+/).filter(Boolean))
      .filter(a => a.length > 0);
    content = {
      answer: validTiles,
      distractors: state.arrangeDistractors.filter(t => t.trim()),
      ...(validAlts.length > 0 ? { alternatives: validAlts } : {}),
      ...(state.source.trim() ? { source: state.source.trim(), sourceLang: state.sourceLang } : {}),
    };
  } else if (state.type === "paradigm") {
    const numCols = state.paradigmColumns.length;
    const validRows = state.paradigmRows.filter(r =>
      r.label.trim() && r.answers.slice(0, numCols).some(a => a.trim())
    );
    if (validRows.length < 1) {
      report("Add at least 1 complete row");
      return null;
    }
    const cols = state.paradigmColumns.map(c => c.trim());
    const mcDistractors = state.paradigmMcDistractors.split(",").map(s => s.trim()).filter(Boolean);
    const correctOptions = validRows.flatMap(row => row.answers.slice(0, numCols).map(answer => answer.trim()).filter(Boolean));
    if (state.paradigmMcMode && new Set([...correctOptions, ...mcDistractors]).size < 2) {
      report("Add a distractor for multiple choice");
      return null;
    }
    content = {
      ...(state.paradigmTitle.trim() ? { title: state.paradigmTitle.trim() } : {}),
      ...(cols.some(c => c) ? { columns: cols } : {}),
      ...(state.paradigmMcMode ? { mcMode: true } : {}),
      ...(state.paradigmMcMode && mcDistractors.length > 0 ? { mcDistractors } : {}),
      rows: validRows.map(r => ({ label: r.label.trim(), answers: r.answers.slice(0, numCols) })),
    };
  } else if (state.type === "annotate") {
    const validCategories = state.annotateCategories
      .filter(category => category.name.trim())
      .map(category => ({ ...category, name: category.name.trim() }));
    const categoryIds = new Set(validCategories.map(category => category.id));
    const wordCount = splitAnnotationText(state.annotateText)
      .filter(token => token.wordIndex !== null).length;
    const annotations = Object.entries(state.annotateAssignments)
      .map(([tokenIndex, categoryId]) => ({
        tokenIndex: Number(tokenIndex),
        categoryId,
      }))
      .filter(annotation =>
        Number.isInteger(annotation.tokenIndex) &&
        annotation.tokenIndex >= 0 &&
        annotation.tokenIndex < wordCount &&
        categoryIds.has(annotation.categoryId)
      );

    if (!state.annotateText.trim()) {
      report("Enter the text to annotate");
      return null;
    }
    if (validCategories.length === 0) {
      report("Add at least one category with a name");
      return null;
    }
    if (annotations.length === 0) {
      report("Mark at least one word in the answer key");
      return null;
    }
    content = {
      text: state.annotateText,
      categories: validCategories,
      annotations,
    };
  } else if (state.type === "gloss") {
    const words = splitAnnotationText(state.glossText).filter(t => t.wordIndex !== null);
    if (words.length === 0) {
      report("Enter the sentence to gloss");
      return null;
    }
    const glosses = words.map((_, i) => (state.glossAnswers[i] ?? "").trim());
    if (glosses.some(g => !g)) {
      report("Give every word a gloss");
      return null;
    }
    const segments = words.map((_, i) => (state.glossSegments[i] ?? "").trim());
    for (let i = 0; i < words.length; i++) {
      const n = segments[i]!.split("-").filter(x => x.trim()).length;
      if (n > 1) {
        const bad = glosses[i]!.split("|").some(f => f.split("-").filter(x => x.trim()).length !== n);
        if (bad) {
          report(`"${words[i]!.text}" is split into ${n} morphemes, so every accepted gloss needs ${n} parts joined by hyphens`);
          return null;
        }
      }
    }
    const distractors = state.glossDistractors.split(",").map(s => s.trim()).filter(Boolean);
    content = {
      text: state.glossText.trim(),
      ...(state.glossTranslation.trim() ? { translation: state.glossTranslation.trim() } : {}),
      glosses,
      ...(segments.some(x => x.split("-").filter(y => y.trim()).length > 1) ? { segments } : {}),
      glossMode: state.glossMode,
      ...(state.glossMode === "pick" && distractors.length > 0 ? { distractors } : {}),
    };
  }

  if (state.passage.trim()) content = { ...content, passage: state.passage.trim() };

  if (state.audioPath.trim()) {
    content = {
      ...content,
      audioPath: state.audioPath.trim(),
      ...(state.hidePrompt ? { hidePrompt: true } : {}),
      ...(state.audioAutoplay ? { audioAutoplay: true } : {}),
    };
  }

  if (state.imagePath.trim()) {
    content = {
      ...content,
      imagePath: state.imagePath.trim(),
      ...(state.imageAlt.trim() ? { imageAlt: state.imageAlt.trim() } : {}),
    };
  } else if (state.imageUrl.trim()) {
    let imageUrl: URL;
    try {
      imageUrl = new URL(state.imageUrl.trim());
    } catch {
      report("Enter a valid image URL");
      return null;
    }
    if (imageUrl.protocol !== "http:" && imageUrl.protocol !== "https:") {
      report("Use an http or https image URL");
      return null;
    }
    content = {
      ...content,
      imageUrl: imageUrl.toString(),
      ...(state.imageAlt.trim() ? { imageAlt: state.imageAlt.trim() } : {}),
    };
  }
  return content;
}

// ---------------------------------------------------------------------------
// Page wrapper — fetches data, shows spinner, then mounts form with data
// ---------------------------------------------------------------------------

export default function QuestionFormPage() {
  const params = useParams();
  const [, setLocation] = useLocation();
  const { user, isAuthenticated, login } = useAuth();
  const queryClient = useQueryClient();
  const copyQuestion = useCopyQuestion();
  const searchString = useSearch();
  const urlParams = new URLSearchParams(searchString);
  const initialLanguageId = urlParams.get("languageId") ? parseInt(urlParams.get("languageId")!, 10) : null;
  const initialTypeParam = urlParams.get("type");
  const initialType = QUESTION_TYPES.some(t => t.id === initialTypeParam) ? initialTypeParam : null;

  const isEditing = !!params.id;
  const questionId = isEditing ? parseInt(params.id as string, 10) : undefined;

  const { data: question, isLoading } = useGetQuestion(questionId ?? 0, {
    query: {
      enabled: isEditing && !!questionId && !isNaN(questionId ?? NaN),
      queryKey: [...getGetQuestionQueryKey(questionId ?? 0), user?.id ?? "anonymous"],
      refetchOnMount: "always",
    },
  });

  if (isEditing && isLoading) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[50vh]">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  if (isEditing && !question) {
    return (
      <Layout>
        <div className="mx-auto max-w-lg space-y-4 py-16 text-center">
          <h1 className="text-2xl font-semibold">Question not found</h1>
          <p className="text-muted-foreground">This question is not in your workspace or the shared collection.</p>
          <Button onClick={() => setLocation("/questions")}>Back to questions</Button>
        </div>
      </Layout>
    );
  }

  if (isEditing && question?.ownerId === null) {
    const copySharedQuestion = () => {
      if (!isAuthenticated) {
        login(`${window.location.pathname}${window.location.search}`);
        return;
      }
      copyQuestion.mutate(
        { id: question.id },
        {
          onSuccess: async (copy) => {
            await queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
            setLocation(`/questions/${copy.id}/edit`);
          },
        },
      );
    };
    return (
      <Layout>
        <div className="mx-auto max-w-xl py-16">
          <Card>
            <CardContent className="space-y-4 p-6">
              <h1 className="text-2xl font-semibold">Shared questions are read-only</h1>
              <p className="text-muted-foreground">
                Copy this question to your workspace before editing it. The shared version will remain unchanged.
              </p>
              <div className="flex gap-2">
                <Button onClick={copySharedQuestion} disabled={copyQuestion.isPending}>
                  <Copy className="mr-2 h-4 w-4" /> Copy to workspace
                </Button>
                <Button variant="outline" onClick={() => setLocation("/questions")}>Back</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </Layout>
    );
  }

  // Key changes when a different question is loaded, forcing fresh state
  const formKey = `${isEditing ? `edit-${questionId}` : "new"}-${user?.id ?? "anonymous"}`;

  return (
    <QuestionForm
      key={formKey}
      isEditing={isEditing}
      questionId={questionId}
      initialQuestion={question}
      initialLanguageId={initialLanguageId}
      initialType={initialType}
    />
  );
}

// ---------------------------------------------------------------------------
// Inner form — state initialized synchronously from initialQuestion
// ---------------------------------------------------------------------------

function QuestionForm({
  isEditing,
  questionId,
  initialQuestion,
  initialLanguageId,
  initialType,
}: {
  isEditing: boolean;
  questionId?: number;
  initialQuestion?: Question;
  initialLanguageId?: number | null;
  initialType?: string | null;
}) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: authLoading, login } = useAuth();
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const draftKey = `lexicon-question-draft:${user?.id ?? "anonymous"}:${initialLanguageId ?? "none"}`;
  const pendingDraftKey = "lexicon-question-pending-draft";

  const { data: languages } = useListLanguages({
    query: {
      queryKey: [...getListLanguagesQueryKey(), user?.id ?? "anonymous"],
      refetchOnMount: "always",
    },
  });

  const [state, setState] = useState<FormState>(() => {
    if (isEditing && initialQuestion) {
      return stateFromQuestion(initialQuestion);
    }
    const def = defaultState();
    if (!isEditing) {
      try {
        if (isAuthenticated) {
          const pendingDraft = sessionStorage.getItem(pendingDraftKey);
          if (pendingDraft) {
            sessionStorage.removeItem(pendingDraftKey);
            return { ...def, ...(JSON.parse(pendingDraft) as Partial<FormState>) };
          }
        }
        const savedDraft = initialType ? null : sessionStorage.getItem(draftKey);
        if (savedDraft) {
          sessionStorage.removeItem(draftKey);
          return { ...def, ...(JSON.parse(savedDraft) as Partial<FormState>) };
        }
      } catch {
        // Ignore unavailable or invalid browser storage and start with a clean form.
      }
    }
    if (initialLanguageId) {
      def.languageId = initialLanguageId;
    }
    if (initialType) def.type = initialType;
    return def;
  });

  useEffect(() => {
    if (isEditing) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(state));
    } catch {
      // The form remains usable if browser storage is unavailable.
    }
  }, [draftKey, isEditing, state]);

  const set = (patch: Partial<FormState>) => setState(prev => ({ ...prev, ...patch }));
  const unitParams = state.languageId ? { languageId: state.languageId } : undefined;
  const { data: sameLanguage } = useListQuestions(unitParams, {
    query: { queryKey: getListQuestionsQueryKey(unitParams), enabled: !!state.languageId },
  });
  const unitSuggestions = [...new Set((sameLanguage ?? []).map(q => q.unit).filter((u): u is string => !!u))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );

  const selectedLang = languages?.find(l => l.id === state.languageId);
  const conlangFont = useConlangFont(selectedLang?.fontPath, selectedLang?.id);
  const hints = {
    conlang: selectedLang?.name || "Your language",
    native: selectedLang?.nativeLanguage || "English",
    source: (state.type === "paradigm" ? "conlang" : state.sourceLang) as LangSide,
    fontFamily: conlangFont,
  };

  const createQuestion = useCreateQuestion();
  const updateQuestion = useUpdateQuestion();

  // Auto-generate prompt from source
  const autoPrompt = buildAutoPrompt(state.type, state.source, !!state.audioPath);
  const effectivePrompt = state.promptOverridden
    ? state.prompt
    : (autoPrompt || state.prompt);

  const preserveDraftAndSignIn = () => {
    try {
      const serialized = JSON.stringify(state);
      sessionStorage.setItem(draftKey, serialized);
      sessionStorage.setItem(pendingDraftKey, serialized);
    } catch {
      // Continue to sign-in even when the browser blocks session storage.
    }
    login(`${window.location.pathname}${window.location.search}`);
  };

  const clearDraft = () => {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {
      // Ignore unavailable browser storage after a successful save.
    }
  };

  // Shared 3-step upload: request a URL, PUT the bytes, finalize. Returns the stored object path.
  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const allowedTypes = IMAGE_TYPES;
    if (!allowedTypes.has(file.type.toLowerCase()) || file.size <= 0 || file.size > 10 * 1024 * 1024) {
      toast({
        title: "Choose a supported image under 10 MiB",
        description: "Use AVIF, GIF, JPEG, PNG, SVG or WebP.",
        variant: "destructive",
      });
      return;
    }

    setIsUploadingImage(true);
    try {
      const imagePath = await uploadToStorage(file, file.type);
      set({ imagePath, imageUrl: "" });
      toast({ title: "Image uploaded" });
    } catch (error) {
      toast({
        title: "Image upload failed",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleAudioUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void uploadAudioFile(file);
  };

  const uploadAudioFile = async (file: File) => {

    // Browsers often leave the type empty for some audio files, so fall back to the extension.
    const byExtension: Record<string, string> = {
      mp3: "audio/mpeg", m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac",
      ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", webm: "audio/webm",
      wav: "audio/wav", flac: "audio/flac",
    };
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const contentType = (file.type || byExtension[ext] || "").toLowerCase();
    const allowedTypes = new Set([
      "audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/ogg",
      "audio/webm", "audio/wav", "audio/x-wav", "audio/flac",
    ]);
    if (!allowedTypes.has(contentType) || file.size <= 0 || file.size > 5 * 1024 * 1024) {
      toast({
        title: "Choose a supported audio clip under 5 MiB",
        description: "Use MP3, M4A, AAC, OGG, WebM, WAV, or FLAC.",
        variant: "destructive",
      });
      return;
    }

    setIsUploadingAudio(true);
    try {
      const audioPath = await uploadToStorage(file, contentType);
      set({ audioPath });
      toast({ title: "Audio uploaded" });
    } catch (error) {
      toast({
        title: "Audio upload failed",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsUploadingAudio(false);
    }
  };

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
    if (!isAuthenticated) {
      preserveDraftAndSignIn();
      return;
    }

    const content = buildContent(state, msg => toast({ title: msg, variant: "destructive" }));
    if (!content) return;

    const finalPrompt =
      effectivePrompt.trim() ||
      buildAutoPrompt(state.type, "", !!state.audioPath) ||
      "Translate this.";

    const data = {
      type: state.type as "multiple_choice" | "cloze" | "type_answer" | "connect" | "arrange" | "paradigm" | "annotate" | "gloss",
      prompt: finalPrompt,
      languageId: state.languageId,
      unit: state.unit.trim() || null,
      tags: state.tags
        .split(",")
        .map(t => t.trim())
        .filter(Boolean),
      content,
    };

    if (isEditing && questionId) {
      updateQuestion.mutate({ id: questionId, data }, {
        onSuccess: () => {
          clearDraft();
          // Bust the stale cached copy so re-opening edit shows fresh data
          queryClient.invalidateQueries({ queryKey: getGetQuestionQueryKey(questionId) });
          queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
          toast({ title: "Question updated" });
          setLocation("/questions");
        },
        onError: () => {
          toast({ title: "Failed to save", variant: "destructive" });
        },
      });
    } else {
      createQuestion.mutate({ data }, {
        onSuccess: () => {
          clearDraft();
          queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
          if (addAnotherRef.current) {
            setState({ ...defaultState(), languageId: state.languageId, type: state.type, unit: state.unit, tags: state.tags, passage: state.passage });
            toast({ title: "Question created", description: "Add another one about the same text." });
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
          }
          toast({ title: "Question created" });
          setLocation("/questions");
        },
        onError: () => {
          toast({ title: "Failed to create", variant: "destructive" });
        },
      });
    }
  };

  const addAnotherRef = useRef(false);
  const isSubmitting = createQuestion.isPending || updateQuestion.isPending;

  // Preview: try the question as a learner would, before saving.
  const [previewData, setPreviewData] = useState<{ prompt: string; content: Record<string, unknown> } | null>(null);
  const openPreview = () => {
    const content = buildContent(state, msg => toast({ title: msg, variant: "destructive" }));
    if (!content) return;
    setPreviewData({
      prompt: effectivePrompt.trim() || buildAutoPrompt(state.type, "", !!state.audioPath) || "Translate this.",
      content,
    });
  };
  const showSource = state.type !== "cloze" && state.type !== "annotate" && state.type !== "gloss";
  const appBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const imagePreviewSrc = state.imagePath
    ? `${appBase}/api/storage${state.imagePath}`
    : state.imageUrl;

  return (
    <Layout>
      <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-300">
        <Button
          variant="ghost"
          className="mb-2 -ml-4"
          onClick={() => setLocation("/questions")}
        >
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Questions
        </Button>

        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground">
            {isEditing ? "Edit Question" : "New Question"}
          </h1>
          <p className="text-muted-foreground mt-1">
            {isEditing
              ? "Update this drill."
              : "Add a new drill to your collection."}
          </p>
        </div>

        <LangHintsProvider value={hints}>
        <div className="mb-4 inline-flex rounded-md border border-border p-0.5" role="tablist" aria-label="Edit or preview">
          <button
            type="button"
            role="tab"
            aria-selected={!previewData}
            onClick={() => setPreviewData(null)}
            className={cn("cursor-pointer rounded px-3 py-1 text-sm transition-colors", !previewData ? "bg-primary text-primary-foreground" : "hover:bg-secondary")}
          >
            Edit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!!previewData}
            onClick={openPreview}
            className={cn("cursor-pointer rounded px-3 py-1 text-sm transition-colors", previewData ? "bg-primary text-primary-foreground" : "hover:bg-secondary")}
          >
            Preview
          </button>
        </div>
        {previewData && (
          <Card className="mb-6">
            <CardContent className="p-6 sm:p-8">
              <QuestionPreview
                type={state.type}
                prompt={previewData.prompt}
                content={previewData.content}
                specialChars={selectedLang?.specialChars ?? ""}
                fontPath={selectedLang?.fontPath}
              />
            </CardContent>
          </Card>
        )}
        <form onSubmit={handleSubmit} className={cn("space-y-6", previewData && "hidden")}>
          {/* Card 1: meta */}
          <Card>
            <CardContent className="p-6 space-y-5">
              <div className="grid gap-2">
                <Label htmlFor="language">Language</Label>
                <Select
                  value={state.languageId ? state.languageId.toString() : "none"}
                  onValueChange={(val) => set({ languageId: val === "none" ? null : parseInt(val, 10) })}
                >
                  <SelectTrigger id="language">
                    <SelectValue placeholder="Select language" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— none —</SelectItem>
                    {languages?.map(lang => (
                      <SelectItem key={lang.id} value={lang.id.toString()}>{lang.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="type">Question type</Label>
                <Select
                  value={state.type}
                  onValueChange={handleTypeChange}
                  disabled={isEditing}
                >
                  <SelectTrigger id="type">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="type_answer">Type the answer</SelectItem>
                    <SelectItem value="multiple_choice">Multiple choice</SelectItem>
                    <SelectItem value="cloze">Fill in the blank</SelectItem>
                    <SelectItem value="connect">Connect pairs</SelectItem>
                    <SelectItem value="arrange">Word order</SelectItem>
                    <SelectItem value="paradigm">Paradigm table</SelectItem>
                    <SelectItem value="annotate">Mark words by category</SelectItem>
                    <SelectItem value="gloss">Gloss a sentence</SelectItem>
                  </SelectContent>
                </Select>
                {isEditing && (
                  <p className="text-xs text-muted-foreground">
                    Type cannot be changed after creation.
                  </p>
                )}
              </div>

              {showSource && (
                <div className="grid gap-2">
                  <Label htmlFor="source">
                    Source{" "}
                    <span className="text-muted-foreground font-normal text-xs">
                      — word/phrase to translate (shown as the question stimulus)
                    </span>
                  </Label>
                  <LangInput
                    id="source"
                    lang={state.type === "connect" ? undefined : langName(hints, hints.source)}
                    value={state.source}
                    onChange={e => handleSourceChange(e.target.value)}
                    placeholder={
                      state.type === "connect"
                        ? "Optional — pairs already show both sides"
                        : "e.g. the ancient forest"
                    }
                    disabled={state.type === "connect"}
                  />
                  {state.type !== "connect" && state.type !== "paradigm" && (
                    <LangSwitch
                      label="The source text is written in"
                      value={state.sourceLang}
                      onChange={sourceLang => set({ sourceLang })}
                    />
                  )}
                </div>
              )}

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
                <LangInput
                  lang={hints.native}
                  id="prompt"
                  value={effectivePrompt}
                  onChange={e => handlePromptChange(e.target.value)}
                  placeholder='e.g. Translate: "the cat"'
                />
                {!state.promptOverridden && autoPrompt && (
                  <p className="text-xs text-muted-foreground">
                    Generated from source. Edit to override.
                  </p>
                )}
              </div>

              {(state.source.trim() || state.typeAnswer.trim()) && state.languageId && (
                <WordCheck
                  languageId={state.languageId}
                  texts={[
                    state.sourceLang === "conlang" ? state.source : "",
                    state.type === "type_answer" && state.sourceLang !== "conlang" ? state.typeAnswer : "",
                  ]}
                />
              )}

              <div className="grid gap-2">
                <Label htmlFor="unit">
                  Unit{" "}
                  <span className="text-muted-foreground font-normal text-xs">
                    (optional, groups questions into a course; units sort by name, so number them)
                  </span>
                </Label>
                <Input
                  id="unit"
                  list="unit-options"
                  value={state.unit}
                  onChange={e => set({ unit: e.target.value })}
                  placeholder="e.g. 1. Greetings"
                  maxLength={60}
                />
                <datalist id="unit-options">
                  {unitSuggestions.map(u => <option key={u} value={u} />)}
                </datalist>
              </div>

              <div className="space-y-2">
                <Label htmlFor="passage">
                  Text to read{" "}
                  <span className="text-muted-foreground font-normal text-xs">
                    (optional, shown next to the question for reading practice)
                  </span>
                </Label>
                <Textarea
                  id="passage"
                  value={state.passage}
                  onChange={e => set({ passage: e.target.value })}
                  placeholder="Paste a short text in your language. Questions can then ask about it."
                  rows={state.passage || new URLSearchParams(window.location.search).get("reading") ? 6 : 3}
                  maxLength={6000}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="tags">
                  Tags{" "}
                  <span className="text-muted-foreground font-normal text-xs">
                    (comma separated)
                  </span>
                </Label>
                <Input
                  id="tags"
                  value={state.tags}
                  onChange={e => set({ tags: e.target.value })}
                  placeholder="e.g. greetings, nouns, chapter 1"
                />
              </div>

              <div className="grid gap-3 border-t border-border pt-5">
                <div>
                  <Label htmlFor="imageUrl">Question image <span className="text-muted-foreground font-normal">(optional)</span></Label>
                  <Input
                    id="imageUrl"
                    type="url"
                    value={state.imageUrl}
                    onChange={e => set({
                      imageUrl: e.target.value,
                      ...(e.target.value.trim() ? { imagePath: "" } : {}),
                    })}
                    placeholder="https://example.com/image.jpg"
                    className="mt-2"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Paste a public image URL, or upload an image from your device.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/avif,image/gif,image/jpeg,image/png,image/svg+xml,image/webp"
                    className="hidden"
                    onChange={handleImageUpload}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={isAuthenticated ? () => imageInputRef.current?.click() : preserveDraftAndSignIn}
                    disabled={authLoading || isUploadingImage}
                  >
                    {isUploadingImage || authLoading
                      ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      : <Upload className="mr-2 h-4 w-4" />}
                    {authLoading
                      ? "Checking sign-in…"
                      : isUploadingImage
                      ? "Uploading…"
                      : isAuthenticated
                      ? "Upload from device"
                      : "Sign in to upload"}
                  </Button>
                  {isAuthenticated && <LibraryFilePicker kind="image" disabled={isUploadingImage} onPick={(imagePath) => set({ imagePath, imageUrl: "" })} />}
                  {state.imagePath && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => set({ imagePath: "", imageAlt: "" })}
                    >
                      Remove uploaded image
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Uploaded images are public to anyone who can view the question. Maximum file size: 10 MiB.
                </p>
                {imagePreviewSrc && (
                  <>
                    <div className="grid gap-2">
                      <Label htmlFor="imageAlt">Image description <span className="text-muted-foreground font-normal">(optional)</span></Label>
                      <LangInput
                        lang={hints.native}
                        id="imageAlt"
                        value={state.imageAlt}
                        onChange={e => set({ imageAlt: e.target.value })}
                        placeholder="Describe the image for screen readers"
                      />
                    </div>
                    <ZoomableImage
                      src={imagePreviewSrc}
                      alt={state.imageAlt || "Question image preview"}
                      className="w-fit max-w-full"
                      imageClassName="max-h-48 max-w-full rounded-lg border border-border object-contain"
                    />
                  </>
                )}
              </div>

              <div className="grid gap-3 border-t border-border pt-5">
                <div>
                  <Label>Pronunciation audio <span className="text-muted-foreground font-normal">(optional)</span></Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Upload or record the word or sentence. It plays with the question during practice.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/*,.mp3,.m4a,.aac,.ogg,.opus,.webm,.wav,.flac"
                    className="hidden"
                    onChange={handleAudioUpload}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={isAuthenticated ? () => audioInputRef.current?.click() : preserveDraftAndSignIn}
                    disabled={authLoading || isUploadingAudio}
                  >
                    {isUploadingAudio || authLoading
                      ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      : <Upload className="mr-2 h-4 w-4" />}
                    {authLoading
                      ? "Checking sign-in…"
                      : isUploadingAudio
                      ? "Uploading…"
                      : isAuthenticated
                      ? (state.audioPath ? "Replace audio" : "Upload audio")
                      : "Sign in to upload"}
                  </Button>
                  {isAuthenticated && (
                    <AudioRecorder
                      disabled={isUploadingAudio}
                      onRecorded={(file) => void uploadAudioFile(file)}
                      onError={(message) => toast({ title: "Recording failed", description: message, variant: "destructive" })}
                    />
                  )}
                  {isAuthenticated && <LibraryFilePicker kind="audio" disabled={isUploadingAudio} onPick={(audioPath) => set({ audioPath })} />}
                  {state.audioPath && (
                    <Button type="button" variant="ghost" onClick={() => set({ audioPath: "" })}>
                      Remove audio
                    </Button>
                  )}
                </div>
                {state.audioPath && <AudioClip src={`${appBase}/api/storage${state.audioPath}`} label="Uploaded audio preview" />}
                {state.audioPath && (
                  <div className="grid gap-3 rounded-lg border p-3">
                    <label className="flex items-start gap-3 text-sm">
                      <Switch
                        checked={state.hidePrompt}
                        onCheckedChange={(checked) => set({ hidePrompt: checked })}
                        className="mt-0.5"
                      />
                      <span>
                        <span className="font-medium">Audio only: hide the written prompt</span>
                        <span className="block text-xs text-muted-foreground">
                          The learner only hears the clip. Leave "Source" empty for an auto prompt such as "Type what you hear:".
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-3 text-sm">
                      <Switch
                        checked={state.audioAutoplay}
                        onCheckedChange={(checked) => set({ audioAutoplay: checked })}
                        className="mt-0.5"
                      />
                      <span>
                        <span className="font-medium">Play automatically</span>
                        <span className="block text-xs text-muted-foreground">Starts the clip when the question appears in practice.</span>
                      </span>
                    </label>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  Uploaded audio is public to anyone who can view the question. Maximum file size: 5 MiB.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: type-specific fields */}
          <Card>
            <CardContent className="p-6">
              {state.type === "multiple_choice" && (
                <MultipleChoiceFields
                  options={state.options}
                  correctIndex={state.correctIndex}
                  onOptionsChange={options => set({ options })}
                  onCorrectIndexChange={correctIndex => set({ correctIndex })}
                />
              )}
              {state.type === "cloze" && (
                <ClozeFields
                  sentence={state.sentence}
                  answer={state.clozeAnswer}
                  translation={state.clozeTranslation}
                  clozeOptions={state.clozeOptions}
                  clozeCorrectIndex={state.clozeCorrectIndex}
                  onSentenceChange={sentence => set({ sentence })}
                  onAnswerChange={clozeAnswer => set({ clozeAnswer })}
                  onTranslationChange={clozeTranslation => set({ clozeTranslation })}
                  onClozeOptionsChange={clozeOptions => set({ clozeOptions })}
                  onClozeCorrectIndexChange={clozeCorrectIndex => set({ clozeCorrectIndex })}
                />
              )}
              {state.type === "type_answer" && (
                <TypeAnswerFields
                  answer={state.typeAnswer}
                  variants={state.variants}
                  direction={state.direction}
                  hasSource={state.source.trim().length > 0}
                  onAnswerChange={typeAnswer => set({ typeAnswer })}
                  onVariantsChange={variants => set({ variants })}
                  onDirectionChange={direction => set({ direction })}
                />
              )}
              {state.type === "connect" && (
                <ConnectFields
                  pairs={state.pairs}
                  leftLang={state.connectLeftLang}
                  onPairsChange={pairs => set({ pairs })}
                  onLeftLangChange={connectLeftLang => set({ connectLeftLang })}
                />
              )}
              {state.type === "arrange" && (
                <ArrangeFields
                  tiles={state.arrangeTiles}
                  distractors={state.arrangeDistractors}
                  alternatives={state.arrangeAlternatives}
                  onTilesChange={arrangeTiles => set({ arrangeTiles })}
                  onDistractorsChange={arrangeDistractors => set({ arrangeDistractors })}
                  onAlternativesChange={arrangeAlternatives => set({ arrangeAlternatives })}
                />
              )}
              {state.type === "paradigm" && (
                <ParadigmFields
                  title={state.paradigmTitle}
                  columns={state.paradigmColumns}
                  rows={state.paradigmRows}
                  mcMode={state.paradigmMcMode}
                  mcDistractors={state.paradigmMcDistractors}
                  onTitleChange={paradigmTitle => set({ paradigmTitle })}
                  onColumnsChange={paradigmColumns => set({ paradigmColumns })}
                  onRowsChange={paradigmRows => set({ paradigmRows })}
                  onMcModeChange={paradigmMcMode => set({ paradigmMcMode })}
                  onMcDistractorsChange={paradigmMcDistractors => set({ paradigmMcDistractors })}
                />
              )}
              {state.type === "gloss" && (
                <GlossFields
                  text={state.glossText}
                  translation={state.glossTranslation}
                  answers={state.glossAnswers}
                  segments={state.glossSegments}
                  mode={state.glossMode}
                  distractors={state.glossDistractors}
                  onChange={patch => set(patch)}
                />
              )}

              {state.type === "annotate" && (
                <AnnotationFields
                  text={state.annotateText}
                  categories={state.annotateCategories}
                  assignments={state.annotateAssignments}
                  onTextChange={annotateText => set({ annotateText })}
                  onCategoriesChange={annotateCategories => set({ annotateCategories })}
                  onAssignmentsChange={annotateAssignments => set({ annotateAssignments })}
                />
              )}
            </CardContent>
          </Card>

          {isEditing && questionId && state.type === "paradigm" && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-4 text-sm">
              <p className="flex-1 basis-60 text-muted-foreground">Want to drill the forms one at a time? This adds a &ldquo;type the form&rdquo; question for every filled cell of the saved table. Run it again after editing and only new cells are added.</p>
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  try {
                    const r = await api<{ created: number; skipped: number }>(`/questions/${questionId}/drills`, { method: "POST" });
                    queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
                    queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
                    toast({ title: `Added ${r.created} drill${r.created === 1 ? "" : "s"}`, description: r.skipped ? `${r.skipped} already existed.` : undefined });
                  } catch (e) {
                    toast({ title: "Could not add drills", description: (e as Error).message, variant: "destructive" });
                  }
                }}
              >
                Make a drill for every cell
              </Button>
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLocation("/questions")}
            >
              Cancel
            </Button>
            {!isEditing && state.passage.trim() && (
              <Button type="submit" variant="outline" disabled={isSubmitting} onClick={() => { addAnotherRef.current = true; }}>
                Create and add another about this text
              </Button>
            )}
            <Button type="submit" disabled={isSubmitting} onClick={() => { addAnotherRef.current = false; }}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? "Save Changes" : "Create Question"}
            </Button>
          </div>
        </form>
        </LangHintsProvider>
      </div>
    </Layout>
  );
}

// ---------------------------------------------------------------------------
// Multiple Choice fields
// ---------------------------------------------------------------------------

function MultipleChoiceFields({
  options,
  correctIndex,
  onOptionsChange,
  onCorrectIndexChange,
}: {
  options: string[];
  correctIndex: number;
  onOptionsChange: (opts: string[]) => void;
  onCorrectIndexChange: (i: number) => void;
}) {
  const h = useLangHints();
  const addOption = () => onOptionsChange([...options, ""]);
  const removeOption = (i: number) => {
    if (options.length <= 2) return;
    onOptionsChange(options.filter((_, idx) => idx !== i));
    if (correctIndex === i) onCorrectIndexChange(0);
    else if (correctIndex > i) onCorrectIndexChange(correctIndex - 1);
  };
  const updateOption = (i: number, val: string) => {
    const next = options.slice();
    next[i] = val;
    onOptionsChange(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label>Answer options</Label>
        <Button type="button" variant="outline" size="sm" onClick={addOption}>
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
            <LangInput
              lang={langName(h, otherSide(h.source))}
              value={opt}
              onChange={e => updateOption(i, e.target.value)}
              placeholder={`Option ${i + 1}`}
            />
            <Button aria-label="Remove option"
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => removeOption(i)}
              disabled={options.length <= 2}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Select the radio button next to the correct option.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cloze fields
// ---------------------------------------------------------------------------

function ClozeFields({
  sentence,
  answer,
  translation,
  clozeOptions,
  clozeCorrectIndex,
  onSentenceChange,
  onAnswerChange,
  onTranslationChange,
  onClozeOptionsChange,
  onClozeCorrectIndexChange,
}: {
  sentence: string;
  answer: string;
  translation: string;
  clozeOptions: string[];
  clozeCorrectIndex: number;
  onSentenceChange: (s: string) => void;
  onAnswerChange: (s: string) => void;
  onTranslationChange: (s: string) => void;
  onClozeOptionsChange: (opts: string[]) => void;
  onClozeCorrectIndexChange: (i: number) => void;
}) {
  const h = useLangHints();
  const isMcMode = clozeOptions.length >= 1;

  const toggleMc = () => {
    if (isMcMode) {
      onClozeOptionsChange([]);
    } else {
      // Seed with the current answer as correct option
      onClozeOptionsChange([answer || "", "", "", ""]);
      onClozeCorrectIndexChange(0);
    }
  };

  const addClozeOption = () => onClozeOptionsChange([...clozeOptions, ""]);
  const removeClozeOption = (i: number) => {
    if (clozeOptions.length <= 2) return;
    onClozeOptionsChange(clozeOptions.filter((_, idx) => idx !== i));
    if (clozeCorrectIndex === i) onClozeCorrectIndexChange(0);
    else if (clozeCorrectIndex > i) onClozeCorrectIndexChange(clozeCorrectIndex - 1);
  };
  const updateClozeOption = (i: number, val: string) => {
    const next = clozeOptions.slice();
    next[i] = val;
    onClozeOptionsChange(next);
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-2">
        <Label>Sentence</Label>
        <LangInput
          lang={h.conlang}
          value={sentence}
          onChange={e => onSentenceChange(e.target.value)}
          placeholder="The cat ___ on the mat."
        />
        <p className="text-xs text-muted-foreground">
          Use <code className="bg-secondary px-1 rounded text-xs">___</code> (three underscores) for the blank.
        </p>
      </div>

      <div className="grid gap-2">
        <Label>
          Translation hint{" "}
          <span className="text-muted-foreground font-normal">(optional)</span>
        </Label>
        <LangInput
          lang={h.native}
          value={translation}
          onChange={e => onTranslationChange(e.target.value)}
          placeholder='e.g. "The cat is sleeping."'
        />
        <p className="text-xs text-muted-foreground">
          Shown during practice to give context. Leave blank to make it harder.
        </p>
      </div>

      {/* MC toggle */}
      <div
        className={cn(
          "flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-all duration-150",
          isMcMode
            ? "border-primary bg-primary/5"
            : "border-border hover:border-primary/40"
        )}
        onClick={toggleMc}
      >
        <div
          className={cn(
            "mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors duration-150",
            isMcMode ? "border-primary bg-primary" : "border-muted-foreground"
          )}
        >
          {isMcMode && <CheckSquare className="h-3.5 w-3.5 text-white" />}
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">Multiple choice mode</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Show clickable answer choices instead of a free-text input.
          </p>
        </div>
      </div>

      {!isMcMode && (
        <div className="grid gap-2">
          <Label>Answer for the blank</Label>
          <LangInput
            lang={h.conlang}
            value={answer}
            onChange={e => onAnswerChange(e.target.value)}
            placeholder="e.g. sīl"
          />
          <p className="text-xs text-muted-foreground">
            Use{" "}
            <code className="bg-secondary px-1 rounded text-xs">word1/word2</code> to accept
            alternatives.
          </p>
        </div>
      )}

      {isMcMode && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Label>Answer choices</Label>
            <Button type="button" variant="outline" size="sm" onClick={addClozeOption}>
              <Plus className="mr-2 h-4 w-4" /> Add Choice
            </Button>
          </div>
          <div className="space-y-3">
            {clozeOptions.map((opt, i) => (
              <div key={i} className="flex items-center gap-3">
                <input
                  type="radio"
                  name="cloze_correct"
                  checked={clozeCorrectIndex === i}
                  onChange={() => onClozeCorrectIndexChange(i)}
                  className="w-4 h-4 text-primary cursor-pointer shrink-0"
                  title="Mark as correct answer"
                />
                <LangInput
                  lang={h.conlang}
                  value={opt}
                  onChange={e => updateClozeOption(i, e.target.value)}
                  placeholder={`Choice ${i + 1}`}
                />
                <Button aria-label="Remove option"
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeClozeOption(i)}
                  disabled={clozeOptions.length <= 2}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Select the radio button next to the correct choice.
          </p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Type Answer fields
// ---------------------------------------------------------------------------

function TypeAnswerFields({
  answer,
  variants,
  direction,
  hasSource,
  onAnswerChange,
  onVariantsChange,
  onDirectionChange,
}: {
  answer: string;
  variants: string[];
  direction: "forward" | "reverse";
  hasSource: boolean;
  onAnswerChange: (s: string) => void;
  onVariantsChange: (v: string[]) => void;
  onDirectionChange: (d: "forward" | "reverse") => void;
}) {
  const h = useLangHints();
  const addVariant = () => onVariantsChange([...variants, ""]);
  const removeVariant = (i: number) =>
    onVariantsChange(variants.filter((_, idx) => idx !== i));
  const updateVariant = (i: number, val: string) => {
    const next = variants.slice();
    next[i] = val;
    onVariantsChange(next);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-2">
        <Label>Correct answer</Label>
        <LangInput
          lang={langName(h, otherSide(h.source))}
          value={answer}
          onChange={e => onAnswerChange(e.target.value)}
          placeholder="e.g. i sīl druen"
        />
        <p className="text-xs text-muted-foreground">
          Use{" "}
          <code className="bg-secondary px-1 rounded text-xs">word1/word2</code> for in-place
          alternatives.
        </p>
      </div>

      {hasSource && (
        <div className="space-y-2">
          <Label>Practice direction</Label>
          <div className="grid grid-cols-2 gap-2">
            {(["forward", "reverse"] as const).map(d => (
              <div
                key={d}
                className={cn(
                  "flex items-start gap-2 p-3 rounded-lg border-2 cursor-pointer transition-all duration-150",
                  direction === d
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/40"
                )}
                onClick={() => onDirectionChange(d)}
              >
                <div className={cn(
                  "mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-150",
                  direction === d ? "border-primary bg-primary" : "border-muted-foreground"
                )}>
                  {direction === d && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground leading-tight">
                    {d === "forward" ? "Source → Answer" : "Answer → Source"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {d === "forward" ? "Show source, type the answer" : "Show answer, type the source"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <Label>
              Alternative answers{" "}
              <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <p className="text-xs text-muted-foreground mt-0.5">
              Each is an entirely different correct answer.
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
            <LangInput
              lang={langName(h, otherSide(h.source))}
              value={v}
              onChange={e => updateVariant(i, e.target.value)}
              placeholder={`Alternative ${i + 1}`}
            />
            <Button aria-label="Remove accepted answer"
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => removeVariant(i)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ArrangeFields component
// ---------------------------------------------------------------------------

function ArrangeFields({
  tiles,
  distractors,
  alternatives,
  onTilesChange,
  onDistractorsChange,
  onAlternativesChange,
}: {
  tiles: string[];
  distractors: string[];
  alternatives: string[];
  onTilesChange: (t: string[]) => void;
  onDistractorsChange: (t: string[]) => void;
  onAlternativesChange: (a: string[]) => void;
}) {
  const h = useLangHints();
  const addTile = () => onTilesChange([...tiles, ""]);
  const removeTile = (i: number) => onTilesChange(tiles.filter((_, idx) => idx !== i));
  const updateTile = (i: number, v: string) => { const n = [...tiles]; n[i] = v; onTilesChange(n); };
  const addDistractor = () => onDistractorsChange([...distractors, ""]);
  const removeDistractor = (i: number) => onDistractorsChange(distractors.filter((_, idx) => idx !== i));
  const updateDistractor = (i: number, v: string) => { const n = [...distractors]; n[i] = v; onDistractorsChange(n); };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <Label>Answer tiles <span className="text-muted-foreground font-normal text-xs">(correct order)</span></Label>
            <p className="text-xs text-muted-foreground mt-0.5">Each tile is one clickable unit.</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addTile}>
            <Plus className="mr-2 h-4 w-4" /> Add tile
          </Button>
        </div>
        {tiles.map((tile, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="flex items-center justify-center w-7 h-7 rounded-full bg-secondary text-xs font-medium shrink-0">{i + 1}</div>
            <LangInput lang={langName(h, otherSide(h.source))} value={tile} onChange={e => updateTile(i, e.target.value)} placeholder={`Tile ${i + 1}`} />
            <Button aria-label="Remove tile" type="button" variant="ghost" size="icon" onClick={() => removeTile(i)} className="h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <Label>Distractors <span className="text-muted-foreground font-normal text-xs">(optional wrong tiles)</span></Label>
            <p className="text-xs text-muted-foreground mt-0.5">Shown mixed in but not part of the answer.</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addDistractor}>
            <Plus className="mr-2 h-4 w-4" /> Add
          </Button>
        </div>
        {distractors.length === 0 && <p className="text-xs text-muted-foreground italic">None added.</p>}
        {distractors.map((tile, i) => (
          <div key={i} className="flex items-center gap-3">
            <LangInput lang={langName(h, otherSide(h.source))} value={tile} onChange={e => updateDistractor(i, e.target.value)} placeholder={`Distractor ${i + 1}`} />
            <Button aria-label="Remove extra tile" type="button" variant="ghost" size="icon" onClick={() => removeDistractor(i)} className="h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ParadigmFields component
// ---------------------------------------------------------------------------

/** Arrow keys and Enter move between the cells of the paradigm table (Tab already does). */
function paradigmGridKeys(e: React.KeyboardEvent<HTMLElement>) {
  const el = e.target as HTMLInputElement;
  const cell = el.dataset?.pgCell;
  if (!cell) return;
  const [r, c] = cell.split("-").map(Number);
  let dr = 0, dc = 0;
  if (e.key === "ArrowDown") dr = 1;
  else if (e.key === "ArrowUp") dr = -1;
  else if (e.key === "ArrowRight" && el.selectionStart === el.value.length && el.selectionEnd === el.value.length) dc = 1;
  else if (e.key === "ArrowLeft" && el.selectionStart === 0 && el.selectionEnd === 0) dc = -1;
  else if (e.key === "Enter") dc = 1;
  else return;
  const root = e.currentTarget;
  let target = root.querySelector<HTMLInputElement>(`[data-pg-cell="${r + dr}-${c + dc}"]`);
  if (!target && e.key === "Enter") target = root.querySelector<HTMLInputElement>(`[data-pg-cell="${r + 1}-0"]`);
  if (e.key === "Enter") e.preventDefault();
  if (target) { e.preventDefault(); target.focus(); target.select(); }
}

function ParadigmFields({
  title,
  columns,
  rows,
  mcMode,
  mcDistractors,
  onTitleChange,
  onColumnsChange,
  onRowsChange,
  onMcModeChange,
  onMcDistractorsChange,
}: {
  title: string;
  columns: string[];
  rows: { label: string; answers: string[] }[];
  mcMode: boolean;
  mcDistractors: string;
  onTitleChange: (t: string) => void;
  onColumnsChange: (c: string[]) => void;
  onRowsChange: (r: { label: string; answers: string[] }[]) => void;
  onMcModeChange: (v: boolean) => void;
  onMcDistractorsChange: (v: string) => void;
}) {
  const h = useLangHints();
  const numCols = columns.length;

  const addColumn = () => {
    onColumnsChange([...columns, ""]);
    onRowsChange(rows.map(r => ({ ...r, answers: [...r.answers, ""] })));
  };
  const removeLastColumn = () => {
    if (numCols <= 1) return;
    onColumnsChange(columns.slice(0, -1));
    onRowsChange(rows.map(r => ({ ...r, answers: r.answers.slice(0, -1) })));
  };
  const updateColumn = (i: number, v: string) =>
    onColumnsChange(columns.map((c, ci) => ci === i ? v : c));
  const addRow = () => onRowsChange([...rows, { label: "", answers: Array(numCols).fill("") }]);
  const removeRow = (i: number) => { if (rows.length <= 1) return; onRowsChange(rows.filter((_, idx) => idx !== i)); };
  const updateRowLabel = (i: number, v: string) =>
    onRowsChange(rows.map((r, ri) => ri === i ? { ...r, label: v } : r));
  const updateRowAnswer = (i: number, ci: number, v: string) =>
    onRowsChange(rows.map((r, ri) => ri === i ? { ...r, answers: r.answers.map((a, aci) => aci === ci ? v : a) } : r));

  const colTemplate = `1fr ${Array(numCols).fill("1fr").join(" ")} 2rem`;

  return (
    <div className="space-y-6">
      <div className="grid gap-2">
        <Label>Table title <span className="text-muted-foreground font-normal text-xs">(optional)</span></Label>
        <LangInput lang={h.native} value={title} onChange={e => onTitleChange(e.target.value)} placeholder="e.g. Present tense conjugation" />
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">The answers in the table are written in {h.conlang}.</p>

      {numCols > 1 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Column headers <span className="text-muted-foreground font-normal text-xs">(optional)</span></Label>
            <Button type="button" variant="ghost" size="sm" onClick={removeLastColumn}>
              <Minus className="mr-2 h-4 w-4" /> Remove column
            </Button>
          </div>
          <div className="flex gap-2">
            {columns.map((col, i) => (
              <LangInput compact lang={h.native} key={i} value={col} onChange={e => updateColumn(i, e.target.value)} placeholder={`Column ${i + 1}`} />
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <Label>Rows</Label>
            <p className="text-xs text-muted-foreground mt-0.5">Label shown · answer{numCols > 1 ? "s" : ""} typed by user.</p>
          </div>
          <div className="flex gap-2">
            {numCols < 4 && (
              <Button type="button" variant="outline" size="sm" onClick={addColumn}>
                <Plus className="mr-2 h-4 w-4" /> Add column
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={addRow}>
              <Plus className="mr-2 h-4 w-4" /> Add row
            </Button>
          </div>
        </div>
        <div className="grid items-center gap-2 text-xs text-muted-foreground font-medium px-1" style={{ gridTemplateColumns: colTemplate }}>
          <span>Label</span>
          {columns.map((col, i) => <span key={i}>{col.trim() || (numCols > 1 ? `Answer ${i + 1}` : "Answer")}</span>)}
          <span />
        </div>
        <div className="space-y-3" onKeyDown={paradigmGridKeys}>
        {rows.map((row, i) => (
          <div key={i} className="grid items-center gap-2" style={{ gridTemplateColumns: colTemplate }}>
            <LangInput compact lang={h.native} data-pg-cell={`${i}-0`} value={row.label} onChange={e => updateRowLabel(i, e.target.value)} placeholder="e.g. 1sg" />
            {Array(numCols).fill(0).map((_, ci) => (
              <LangInput compact lang={h.conlang} key={ci} data-pg-cell={`${i}-${ci + 1}`} value={row.answers[ci] ?? ""} onChange={e => updateRowAnswer(i, ci, e.target.value)} placeholder="e.g. rīn" />
            ))}
            <Button aria-label="Remove row" type="button" variant="ghost" size="icon" onClick={() => removeRow(i)} disabled={rows.length <= 1} className="h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <Label>Multiple choice mode</Label>
            <p className="text-xs text-muted-foreground mt-0.5">
              Options are auto-generated from your answers and shown as tiles to pick from.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={mcMode}
            onClick={() => onMcModeChange(!mcMode)}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200",
              mcMode ? "bg-primary" : "bg-input"
            )}
          >
            <span className={cn(
              "pointer-events-none inline-block h-5 w-5 rounded-full bg-background shadow-lg transform transition-transform duration-200",
              mcMode ? "translate-x-5" : "translate-x-0"
            )} />
          </button>
        </div>
        {mcMode && (
          <div className="space-y-1.5 pl-0">
            <Label>Extra distractors <span className="text-muted-foreground font-normal text-xs">(optional, comma-separated)</span></Label>
            <LangInput
              lang={h.conlang}
              value={mcDistractors}
              onChange={e => onMcDistractorsChange(e.target.value)}
              placeholder="e.g. rīnam, dren — added to the answer pool as extra wrong options"
            />
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Text annotation fields
// ---------------------------------------------------------------------------

function AnnotationFields({
  text,
  categories,
  assignments,
  onTextChange,
  onCategoriesChange,
  onAssignmentsChange,
}: {
  text: string;
  categories: AnnotationCategory[];
  assignments: Record<number, string>;
  onTextChange: (text: string) => void;
  onCategoriesChange: (categories: AnnotationCategory[]) => void;
  onAssignmentsChange: (assignments: Record<number, string>) => void;
}) {
  const langHints = useLangHints();
  const conlangName = langHints.conlang;
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const activeCategoryId = categories.some(category => category.id === selectedCategoryId)
    ? selectedCategoryId
    : categories[0]?.id ?? "";
  const tokens = splitAnnotationText(text);

  const addCategory = () => {
    const category = {
      id: globalThis.crypto.randomUUID(),
      name: `Category ${categories.length + 1}`,
      color: ["#f59e0b", "#3b82f6", "#10b981", "#ec4899", "#8b5cf6"][categories.length % 5],
    };
    onCategoriesChange([...categories, category]);
    setSelectedCategoryId(category.id);
  };

  const updateCategory = (id: string, patch: Partial<AnnotationCategory>) => {
    onCategoriesChange(categories.map(category =>
      category.id === id ? { ...category, ...patch } : category
    ));
  };

  const removeCategory = (id: string) => {
    if (categories.length <= 1) return;
    onCategoriesChange(categories.filter(category => category.id !== id));
    onAssignmentsChange(Object.fromEntries(
      Object.entries(assignments).filter(([, categoryId]) => categoryId !== id)
    ));
  };

  const toggleWord = (wordIndex: number) => {
    if (!activeCategoryId) return;
    const next = { ...assignments };
    if (next[wordIndex] === activeCategoryId) delete next[wordIndex];
    else next[wordIndex] = activeCategoryId;
    onAssignmentsChange(next);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-2">
        <Label>Text to annotate</Label>
        <div className="relative">
          <textarea
            value={text}
            onChange={event => onTextChange(event.target.value)}
            placeholder="Enter a sentence or passage..."
            rows={5}
            className="w-full min-h-28 rounded-md border border-input bg-background px-3 py-2 pb-6 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2.5 max-w-[8rem] truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground/60">
            {conlangName}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">Words are separated by spaces. Select a category, then click each word that belongs to it.</p>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <Label>Categories</Label>
            <p className="text-xs text-muted-foreground mt-0.5">Choose a name and color for each label.</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addCategory}>
            <Plus className="mr-2 h-4 w-4" /> Add category
          </Button>
        </div>
        {categories.map(category => (
          <div key={category.id} className="flex items-center gap-2">
            <input
              type="color"
              value={category.color}
              onChange={event => updateCategory(category.id, { color: event.target.value })}
              aria-label={`${category.name} color`}
              className="h-10 w-10 shrink-0 cursor-pointer rounded border border-input bg-background p-1"
            />
            <LangInput
              lang={langHints.native}
              value={category.name}
              onChange={event => updateCategory(category.id, { name: event.target.value })}
              placeholder="Category name"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => removeCategory(category.id)}
              disabled={categories.length <= 1}
              aria-label={`Remove ${category.name}`}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <div>
          <Label>Answer key</Label>
          <p className="text-xs text-muted-foreground mt-0.5">Choose a category below, then mark the words in the passage.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {categories.map(category => (
            <button
              key={category.id}
              type="button"
              onClick={() => setSelectedCategoryId(category.id)}
              aria-pressed={activeCategoryId === category.id}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                activeCategoryId === category.id && "ring-2 ring-offset-2 ring-primary"
              )}
              style={{ borderColor: category.color, backgroundColor: `${category.color}18` }}
            >
              {category.name || "Unnamed category"}
            </button>
          ))}
        </div>
        <div className="min-h-24 rounded-lg border border-border bg-secondary/20 p-4 text-base leading-8 whitespace-pre-wrap break-words">
          {tokens.map((token, index) => {
            if (token.wordIndex === null) return <span key={`space-${index}`}>{token.text}</span>;
            const category = categories.find(item => item.id === assignments[token.wordIndex!]);
            return (
              <button
                key={`word-${token.wordIndex}`}
                type="button"
                onClick={() => toggleWord(token.wordIndex!)}
                aria-label={`${token.text}: ${category?.name || "unmarked"}`}
                title={category?.name || "Unmarked"}
                className={cn(
                  "cursor-pointer rounded px-1 py-0.5 transition-colors",
                  category ? "font-semibold" : "underline decoration-dotted decoration-muted-foreground/50 underline-offset-4 hover:bg-primary/10"
                )}
                style={category ? { backgroundColor: `${category.color}30`, boxShadow: `inset 0 -2px ${category.color}` } : undefined}
              >
                {token.text}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Connect fields
// ---------------------------------------------------------------------------

function ConnectFields({
  pairs,
  leftLang,
  onPairsChange,
  onLeftLangChange,
}: {
  pairs: { left: string; right: string }[];
  leftLang: LangSide;
  onPairsChange: (p: { left: string; right: string }[]) => void;
  onLeftLangChange: (l: LangSide) => void;
}) {
  const h = useLangHints();
  const addPair = () => onPairsChange([...pairs, { left: "", right: "" }]);
  const removePair = (i: number) => {
    if (pairs.length <= 1) return;
    onPairsChange(pairs.filter((_, idx) => idx !== i));
  };
  const updatePair = (i: number, side: "left" | "right", val: string) => {
    onPairsChange(pairs.map((p, idx) => (idx === i ? { ...p, [side]: val } : p)));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label>Matching Pairs</Label>
        <Button type="button" variant="outline" size="sm" onClick={addPair}>
          <Plus className="mr-2 h-4 w-4" /> Add Pair
        </Button>
      </div>
      <LangSwitch label="The left column is written in" value={leftLang} onChange={onLeftLangChange} />
      <div className="grid grid-cols-[1fr_1fr_2rem] gap-2 text-xs text-muted-foreground font-medium px-1">
        <span>Left column · {langName(h, leftLang)}</span>
        <span>Right column · {langName(h, otherSide(leftLang))}</span>
        <span />
      </div>
      <div className="space-y-3">
        {pairs.map((pair, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_2rem] items-center gap-2">
            <LangInput
              compact
              lang={langName(h, leftLang)}
              value={pair.left}
              onChange={e => updatePair(i, "left", e.target.value)}
              placeholder="Word / phrase"
            />
            <LangInput
              compact
              lang={langName(h, otherSide(leftLang))}
              value={pair.right}
              onChange={e => updatePair(i, "right", e.target.value)}
              placeholder="Translation"
            />
            <Button aria-label="Remove pair"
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


function GlossFields({
  text,
  translation,
  answers,
  segments,
  mode,
  distractors,
  onChange,
}: {
  text: string;
  translation: string;
  answers: string[];
  segments: string[];
  mode: "type" | "pick";
  distractors: string;
  onChange: (patch: Partial<FormState>) => void;
}) {
  const words = splitAnnotationText(text).filter(t => t.wordIndex !== null);
  const [parse, setParse] = useState(() => segments.some(x => x.trim()));
  return (
    <div className="space-y-5">
      <div className="grid gap-2">
        <Label htmlFor="gloss-text">Sentence</Label>
        <LangInput id="gloss-text" lang="conlang" value={text} onChange={e => onChange({ glossText: e.target.value })} placeholder="Type the sentence in your language" />
        <p className="text-xs text-muted-foreground">Words are separated by spaces.</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="gloss-translation">Free translation (optional)</Label>
        <LangInput id="gloss-translation" lang="native" value={translation} onChange={e => onChange({ glossTranslation: e.target.value })} placeholder="Shown under the sentence" />
      </div>

      {words.length > 0 && (
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3">
            <Label>{parse ? "Morphemes and gloss of each word" : "Gloss of each word"}</Label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={parse} onCheckedChange={v => { setParse(v); if (!v) onChange({ glossSegments: [] }); }} aria-label="Parse words into morphemes" />
              Parse into morphemes
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {words.map((w, i) => (
              <div key={`${w.wordIndex}`} className="flex flex-wrap items-center gap-2">
                <span className="w-24 shrink-0 truncate text-sm font-medium" title={w.text}>{w.text}</span>
                {parse && (
                  <LangInput
                    lang="conlang"
                    compact
                    value={segments[i] ?? ""}
                    aria-label={`Morphemes of ${w.text}`}
                    onChange={e => {
                      const next = words.map((_, j) => segments[j] ?? "");
                      next[i] = e.target.value;
                      onChange({ glossSegments: next });
                    }}
                    placeholder={w.text}
                    className="w-32"
                  />
                )}
                <LangInput
                  lang="native"
                  compact
                  value={answers[i] ?? ""}
                  aria-label={`Gloss of ${w.text}`}
                  onChange={e => {
                    const next = words.map((_, j) => answers[j] ?? "");
                    next[i] = e.target.value;
                    onChange({ glossAnswers: next });
                  }}
                  placeholder="dog-PL"
                />
              </div>
            ))}
          </div>
          {parse ? (
            <p className="text-xs text-muted-foreground">Split a word into its morphemes with hyphens, like <span className="font-mono">kata-ni</span>, then give one gloss per morpheme in the same order, like <span className="font-mono">house-LOC</span>. Learners fill in a box for each morpheme. Words you leave unsplit get a single gloss. Alternatives: <span className="font-mono"> | </span>.</p>
          ) : (
            <p className="text-xs text-muted-foreground">Write the whole word&rsquo;s gloss, like <span className="font-mono">dog-PL</span>. Accept more than one answer by separating them with <span className="font-mono"> | </span>.</p>
          )}
        </div>
      )}

      <div className="grid gap-2">
        <Label>How do learners answer?</Label>
        <div className="flex flex-wrap gap-2">
          {([["type", "Type each gloss"], ["pick", "Pick from a list"]] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => onChange({ glossMode: id })}
              className={cn("cursor-pointer rounded-full border px-3 py-1.5 text-sm transition-colors", mode === id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary")}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === "pick" && (
          <div className="grid gap-1.5">
            <Label htmlFor="gloss-distractors" className="text-xs text-muted-foreground">Extra wrong options (comma separated, optional)</Label>
            <Input id="gloss-distractors" value={distractors} onChange={e => onChange({ glossDistractors: e.target.value })} placeholder="cat-SG, eat-PST" />
          </div>
        )}
      </div>
    </div>
  );
}
