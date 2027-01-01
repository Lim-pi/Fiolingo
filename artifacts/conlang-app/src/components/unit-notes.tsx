import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

export type UnitNote = { unit: string; body: string };
export const unitNotesKey = (languageId: number) => ["unit-notes", languageId];
export const useUnitNotes = (languageId: number, enabled = true) =>
  useQuery({ queryKey: unitNotesKey(languageId), queryFn: () => api<UnitNote[]>(`/languages/${languageId}/unit-notes`), enabled });

/** Lesson notes per unit. Owners write them; everyone who can open the language can read them. */
export function UnitNotes({ languageId, units, isOwner }: { languageId: number; units: string[]; isOwner: boolean }) {
  const { data: notes = [] } = useUnitNotes(languageId);
  const qc = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const save = useMutation({
    mutationFn: (v: { unit: string; body: string }) => api(`/languages/${languageId}/unit-notes`, { method: "PUT", body: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: unitNotesKey(languageId) });
      setEditing(null);
      toast({ title: "Lesson saved" });
    },
    onError: (e: Error) => toast({ title: "Could not save", description: e.message, variant: "destructive" }),
  });
  const byUnit = new Map(notes.map((n) => [n.unit, n.body]));
  const list = isOwner ? units : units.filter((u) => byUnit.has(u));
  if (list.length === 0) return null;

  return (
    <details className="group rounded-2xl border bg-card/90 backdrop-blur-sm p-5" open={notes.length > 0 && !isOwner}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
        <span>
          <span className="flex items-center gap-2 font-semibold"><BookOpen className="h-4 w-4" aria-hidden /> Lessons <span className="text-sm font-normal text-muted-foreground">({notes.length} of {list.length} units)</span></span>
          <span className="block text-sm text-muted-foreground">{isOwner ? "A short explanation shown before a unit is practised." : "Short explanations that come before each unit."}</span>
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="mt-3 space-y-2">
        {list.map((u) => (
          <li key={u} className="rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{u}</span>
              {isOwner && editing !== u && (
                <Button size="sm" variant="ghost" onClick={() => { setEditing(u); setDraft(byUnit.get(u) ?? ""); }}>{byUnit.has(u) ? "Edit lesson" : "Add lesson"}</Button>
              )}
            </div>
            {editing === u ? (
              <div className="mt-2 space-y-2">
                <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={6} maxLength={8000} aria-label={`Lesson for ${u}`} placeholder="Explain the grammar or words this unit covers. Leave empty to remove the lesson." />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                  <Button size="sm" disabled={save.isPending} onClick={() => save.mutate({ unit: u, body: draft })}>Save</Button>
                </div>
              </div>
            ) : byUnit.has(u) ? (
              <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">{byUnit.get(u)}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  );
}
