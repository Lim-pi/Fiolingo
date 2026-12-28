import { useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useListLanguages } from "@workspace/api-client-react";
import { Link2, Pencil, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { CONLANG_TAGS, RELATIONS, tagLabel } from "@/lib/conlang-tags";
import { cn } from "@/lib/utils";

interface Meta { tags: string[]; related: { id: number; name: string; relation: string }[] }

const relationLabel = (id: string) => RELATIONS.find((r) => r.id === id)?.short ?? id;

/** Kind tags (artlang, engelang, ...) and related languages of one language. */
export function LanguageTraits({ languageId, isOwner }: { languageId: number; isOwner: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [otherId, setOtherId] = useState("");
  const [relation, setRelation] = useState("sibling");
  const key = ["language-meta", languageId];
  const { data } = useQuery({ queryKey: key, queryFn: () => api<Meta>(`/languages/${languageId}/meta`) });
  const { data: languages } = useListLanguages({ query: { enabled: open && isOwner, queryKey: ["traits-languages"] } });

  const refresh = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ["language-tags"] }); };
  const fail = () => toast({ title: "That didn't save", description: "Please try again.", variant: "destructive" });
  const saveTags = useMutation({
    mutationFn: (tags: string[]) => api(`/languages/${languageId}/tags`, { method: "PUT", body: { tags } }),
    onSuccess: refresh, onError: fail,
  });
  const addRelated = useMutation({
    mutationFn: () => api(`/languages/${languageId}/related`, { method: "POST", body: { relatedId: Number(otherId), relation } }),
    onSuccess: () => { setOtherId(""); refresh(); }, onError: fail,
  });
  const removeRelated = useMutation({
    mutationFn: (id: number) => api(`/languages/${languageId}/related/${id}`, { method: "DELETE" }),
    onSuccess: refresh, onError: fail,
  });

  const tags = data?.tags ?? [];
  const related = data?.related ?? [];
  if (!isOwner && tags.length === 0 && related.length === 0) return null;

  const toggle = (id: string) => saveTags.mutate(tags.includes(id) ? tags.filter((t) => t !== id) : [...tags, id]);
  const choices = (languages ?? []).filter((l) => l.id !== languageId && (l.isPublic || l.ownerId !== null) && !related.some((r) => r.id === l.id));

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      {tags.map((t) => <Badge key={t} variant="secondary" className="font-normal">{tagLabel(t)}</Badge>)}
      {related.map((r) => (
        <Link key={r.id} href={`/languages/${r.id}`} className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground">
          <Link2 className="h-3 w-3" aria-hidden />{relationLabel(r.relation)}: <span className="font-medium text-foreground">{r.name}</span>
        </Link>
      ))}
      {isOwner && (
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => setOpen(true)} data-testid="edit-traits">
          <Pencil className="mr-1 h-3 w-3" />{tags.length || related.length ? "Edit" : "Add tags and related languages"}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Kind and family</DialogTitle>
            <DialogDescription>Tags help people find your language. Links connect it to its relatives.</DialogDescription>
          </DialogHeader>
          <section className="space-y-2">
            <h3 className="text-sm font-medium">What kind of language is it?</h3>
            <div className="flex flex-wrap gap-2">
              {CONLANG_TAGS.map((t) => (
                <button key={t.id} type="button" title={t.hint} aria-pressed={tags.includes(t.id)} onClick={() => toggle(t.id)}
                  className={cn("cursor-pointer rounded-full border px-3 py-1 text-sm", tags.includes(t.id) ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary")}>
                  {t.label}
                </button>
              ))}
            </div>
          </section>
          <section className="space-y-2">
            <h3 className="text-sm font-medium">Related languages</h3>
            {related.length > 0 && (
              <ul className="divide-y rounded-md border">
                {related.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span><span className="font-medium">{r.name}</span> <span className="text-muted-foreground">· {relationLabel(r.relation)}</span></span>
                    <button type="button" aria-label={`Remove link to ${r.name}`} className="cursor-pointer rounded p-1 text-muted-foreground hover:text-foreground" onClick={() => removeRelated.mutate(r.id)}><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <Select value={relation} onValueChange={setRelation}>
                <SelectTrigger className="w-full sm:w-56" aria-label="Relation"><SelectValue /></SelectTrigger>
                <SelectContent>{RELATIONS.map((r) => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={otherId} onValueChange={setOtherId}>
                <SelectTrigger className="min-w-0 flex-1" aria-label="Language"><SelectValue placeholder="Choose a language" /></SelectTrigger>
                <SelectContent>{choices.map((l) => <SelectItem key={l.id} value={String(l.id)}>{l.name}</SelectItem>)}</SelectContent>
              </Select>
              <Button type="button" disabled={!otherId || addRelated.isPending} onClick={() => addRelated.mutate()}>Link</Button>
            </div>
          </section>
        </DialogContent>
      </Dialog>
    </div>
  );
}
