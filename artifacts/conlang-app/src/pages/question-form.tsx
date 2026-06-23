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
import { ArrowLeft, Plus, X, Loader2 } from "lucide-react";

export default function QuestionForm() {
  const [, setLocation] = useLocation();
  const params = useParams();
  const isEditing = !!params.id;
  const questionId = isEditing ? parseInt(params.id as string) : undefined;
  
  const { toast } = useToast();
  
  const [type, setType] = useState<string>("multiple_choice");
  const [prompt, setPrompt] = useState("");
  const [tags, setTags] = useState("");
  
  // multiple_choice
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [correctIndex, setCorrectIndex] = useState(0);
  
  // cloze
  const [sentence, setSentence] = useState("");
  const [clozeAnswer, setClozeAnswer] = useState("");
  
  // type_answer
  const [typeAnswer, setTypeAnswer] = useState("");
  const [variants, setVariants] = useState("");
  
  // connect
  const [pairs, setPairs] = useState<{left: string, right: string}[]>([{left: "", right: ""}]);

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
      setTags(question.tags.join(", "));
      
      if (question.type === "multiple_choice") {
        setOptions(question.content.options as string[] || ["", ""]);
        setCorrectIndex(question.content.correctIndex as number || 0);
      } else if (question.type === "cloze") {
        setSentence(question.content.sentence as string || "");
        setClozeAnswer(question.content.answer as string || "");
      } else if (question.type === "type_answer") {
        setTypeAnswer(question.content.answer as string || "");
        setVariants((question.content.acceptedVariants as string[] || []).join(", "));
      } else if (question.type === "connect") {
        setPairs(question.content.pairs as any || [{left: "", right: ""}]);
      }
    }
  }, [question, isEditing]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    let content: any = {};
    if (type === "multiple_choice") {
      content = { options: options.filter(o => o.trim() !== ""), correctIndex };
    } else if (type === "cloze") {
      content = { sentence, answer: clozeAnswer };
    } else if (type === "type_answer") {
      content = { answer: typeAnswer, acceptedVariants: variants.split(",").map(v => v.trim()).filter(v => v !== "") };
    } else if (type === "connect") {
      content = { pairs: pairs.filter(p => p.left.trim() !== "" && p.right.trim() !== "") };
    }
    
    const data = {
      type: type as any,
      prompt: prompt.trim() || (type === "cloze" ? "Fill in the blank" : "Connect the pairs"),
      tags: tags.split(",").map(t => t.trim()).filter(t => t !== ""),
      content
    };

    if (isEditing && questionId) {
      updateQuestion.mutate({ id: questionId, data }, {
        onSuccess: () => {
          toast({ title: "Question updated successfully" });
          setLocation("/questions");
        }
      });
    } else {
      createQuestion.mutate({ data }, {
        onSuccess: () => {
          toast({ title: "Question created successfully" });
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
          <p className="text-muted-foreground mt-1">Create a new drill for your collection.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          <Card>
            <CardContent className="p-6 space-y-6">
              <div className="grid gap-2">
                <Label htmlFor="type">Question Type</Label>
                <Select value={type} onValueChange={setType} disabled={isEditing}>
                  <SelectTrigger id="type">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="multiple_choice">Multiple Choice</SelectItem>
                    <SelectItem value="cloze">Cloze (Fill in the blank)</SelectItem>
                    <SelectItem value="type_answer">Type Answer</SelectItem>
                    <SelectItem value="connect">Connect Pairs</SelectItem>
                  </SelectContent>
                </Select>
                {isEditing && <p className="text-xs text-muted-foreground">Type cannot be changed after creation.</p>}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="prompt">{type === "cloze" || type === "connect" ? "Prompt (Optional)" : "Prompt"}</Label>
                <Input 
                  id="prompt" 
                  value={prompt} 
                  onChange={(e) => setPrompt(e.target.value)} 
                  placeholder={type === "cloze" ? "e.g. Translate this sentence" : "e.g. How do you say 'hello'?"}
                  required={type === "multiple_choice" || type === "type_answer"}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="tags">Tags (comma separated)</Label>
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
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label>Options</Label>
                    <Button type="button" variant="outline" size="sm" onClick={() => setOptions([...options, ""])}>
                      <Plus className="mr-2 h-4 w-4" /> Add Option
                    </Button>
                  </div>
                  
                  <div className="space-y-3">
                    {options.map((opt, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8">
                          <input 
                            type="radio" 
                            name="correct_option" 
                            checked={correctIndex === i}
                            onChange={() => setCorrectIndex(i)}
                            className="w-4 h-4 text-primary focus:ring-primary"
                          />
                        </div>
                        <Input 
                          value={opt} 
                          onChange={(e) => {
                            const newOpts = [...options];
                            newOpts[i] = e.target.value;
                            setOptions(newOpts);
                          }} 
                          placeholder={`Option ${i+1}`}
                          required
                        />
                        <Button 
                          type="button" 
                          variant="ghost" 
                          size="icon" 
                          onClick={() => {
                            if (options.length > 2) {
                              const newOpts = options.filter((_, idx) => idx !== i);
                              setOptions(newOpts);
                              if (correctIndex === i) setCorrectIndex(0);
                              else if (correctIndex > i) setCorrectIndex(prev => prev - 1);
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
              )}

              {type === "cloze" && (
                <div className="space-y-4">
                  <div className="grid gap-2">
                    <Label>Sentence</Label>
                    <Input 
                      value={sentence} 
                      onChange={(e) => setSentence(e.target.value)} 
                      placeholder="The cat sat on the ___."
                      required
                    />
                    <p className="text-xs text-muted-foreground">Use ___ (three underscores) to indicate the blank.</p>
                  </div>
                  <div className="grid gap-2">
                    <Label>Answer</Label>
                    <Input 
                      value={clozeAnswer} 
                      onChange={(e) => setClozeAnswer(e.target.value)} 
                      placeholder="mat"
                      required
                    />
                  </div>
                </div>
              )}

              {type === "type_answer" && (
                <div className="space-y-4">
                  <div className="grid gap-2">
                    <Label>Answer</Label>
                    <Input 
                      value={typeAnswer} 
                      onChange={(e) => setTypeAnswer(e.target.value)} 
                      placeholder="Exact answer required"
                      required
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label>Accepted Variants (comma separated)</Label>
                    <Input 
                      value={variants} 
                      onChange={(e) => setVariants(e.target.value)} 
                      placeholder="e.g. alternate spelling, another option"
                    />
                    <p className="text-xs text-muted-foreground">Other acceptable answers that should be marked correct.</p>
                  </div>
                </div>
              )}

              {type === "connect" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label>Matching Pairs</Label>
                    <Button type="button" variant="outline" size="sm" onClick={() => setPairs([...pairs, {left: "", right: ""}])}>
                      <Plus className="mr-2 h-4 w-4" /> Add Pair
                    </Button>
                  </div>
                  
                  <div className="space-y-3">
                    {pairs.map((pair, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <Input 
                          value={pair.left} 
                          onChange={(e) => {
                            const newPairs = [...pairs];
                            newPairs[i].left = e.target.value;
                            setPairs(newPairs);
                          }} 
                          placeholder="Left item"
                          required
                        />
                        <Input 
                          value={pair.right} 
                          onChange={(e) => {
                            const newPairs = [...pairs];
                            newPairs[i].right = e.target.value;
                            setPairs(newPairs);
                          }} 
                          placeholder="Right item"
                          required
                        />
                        <Button 
                          type="button" 
                          variant="ghost" 
                          size="icon" 
                          onClick={() => {
                            if (pairs.length > 1) {
                              setPairs(pairs.filter((_, idx) => idx !== i));
                            }
                          }}
                          disabled={pairs.length <= 1}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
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
