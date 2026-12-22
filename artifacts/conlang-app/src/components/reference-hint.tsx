import { BookOpen } from "lucide-react";
import { getGetLanguageReferenceQueryKey, useGetLanguageReference } from "@workspace/api-client-react";

/** After a wrong answer: shows the lines of the language's reference that mention the right answer. */
export function ReferenceHint({ languageId, answer }: { languageId: number; answer: string }) {
  const { data } = useGetLanguageReference(languageId, { query: { queryKey: getGetLanguageReferenceQueryKey(languageId), staleTime: 60_000 } });
  const needle = answer.trim().toLowerCase();
  if (!data?.content || needle.length < 2) return null;
  const lines = data.content
    .split("\n")
    .map(l => l.trim())
    .filter(l => l && l.toLowerCase().includes(needle))
    .slice(0, 3)
    .map(l => (l.length > 220 ? `${l.slice(0, 220)}…` : l));
  if (!lines.length) return null;
  return (
    <div className="rounded-md border border-border bg-background/60 p-2.5 text-sm">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <BookOpen className="h-3.5 w-3.5" /> From your reference
      </p>
      {lines.map((l, i) => (
        <p key={i} className="whitespace-pre-wrap text-foreground">{l}</p>
      ))}
    </div>
  );
}
