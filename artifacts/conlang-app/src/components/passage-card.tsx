import { Illustration } from "@/components/illustration";
import { useConlangFont } from "@/lib/conlang-font";
import { cn } from "@/lib/utils";

/** The text a question is about ("reading practice"): shown beside the question on wide screens and above it on narrow ones. */
export function PassageCard({ passage, fontPath, languageId, className }: { passage: string; fontPath?: string | null; languageId?: number | null; className?: string }) {
  const font = useConlangFont(fontPath, languageId ?? undefined);
  return (
    <details open data-passage className={cn("group rounded-2xl border bg-card/90 shadow-sm", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <Illustration name="scroll" compact className="h-10 w-10 shrink-0" />
        <span className="font-serif text-lg font-semibold">Read the text</span>
        <span className="ml-auto text-xs text-muted-foreground group-open:hidden">Show</span>
        <span className="ml-auto hidden text-xs text-muted-foreground group-open:inline">Hide</span>
      </summary>
      <div className="max-h-[50vh] overflow-auto px-5 pb-5 lg:max-h-[65vh]">
        <p className="whitespace-pre-wrap text-lg leading-relaxed" style={font ? { fontFamily: font } : undefined}>{passage}</p>
      </div>
    </details>
  );
}
