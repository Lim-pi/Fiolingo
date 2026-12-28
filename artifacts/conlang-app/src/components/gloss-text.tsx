import { useEffect, useMemo, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AudioClip } from "@/components/audio-clip";
import { fileUrl } from "@/lib/library";
import { normForm, POS_SHORT, sensesOf, tokenize, useWords, wordHintsOn, wordIndex, type Word } from "@/lib/words";

function Hint({ word, shown }: { word: Word; shown: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <span
          role="button"
          tabIndex={0}
          className="cursor-help rounded-sm underline decoration-dotted decoration-primary/60 underline-offset-4 hover:bg-primary/10"
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen((o) => !o); } }}
        >
          {shown}
        </span>
      </PopoverTrigger>
      <PopoverContent className="w-auto max-w-xs space-y-1 p-3 text-left font-sans text-sm" onOpenAutoFocus={(e) => e.preventDefault()} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
        <p className="font-medium">{word.form}{word.pronunciation && <span className="ml-2 font-normal text-muted-foreground">/{word.pronunciation.replace(/^\/|\/$/g, "")}/</span>}</p>
        {word.pos && <p className="text-xs italic text-muted-foreground">{POS_SHORT[word.pos] ?? word.pos}</p>}
        {(() => {
          const senses = sensesOf(word);
          return senses.length === 1
            ? <p>{senses[0].meaning}{senses[0].note && <span className="text-muted-foreground"> ({senses[0].note})</span>}</p>
            : <ol className="list-decimal space-y-0.5 pl-4">{senses.map((x, i) => <li key={i}>{x.meaning}{x.note && <span className="text-muted-foreground"> ({x.note})</span>}</li>)}</ol>;
        })()}
        {word.audioPath && <AudioClip src={fileUrl(word.audioPath)} label={`Hear ${word.form}`} compact />}
      </PopoverContent>
    </Popover>
  );
}

/** Text in which words from the language's word list show their meaning on hover or tap. */
export function GlossText({ text, languageId }: { text: string; languageId: number | null | undefined }) {
  const [on, setOn] = useState(wordHintsOn);
  useEffect(() => {
    const h = () => setOn(wordHintsOn());
    window.addEventListener("fiolingo-word-hints", h);
    return () => window.removeEventListener("fiolingo-word-hints", h);
  }, []);
  const { data: words } = useWords(languageId, on);
  const byForm = useMemo(() => wordIndex(words ?? []), [words]);
  if (!on || !byForm.size) return <>{text}</>;
  return (
    <>
      {tokenize(text).map((t, i) => {
        const w = t.word ? byForm.get(normForm(t.text)) : undefined;
        return w ? <Hint key={i} word={w} shown={t.text} /> : <span key={i}>{t.text}</span>;
      })}
    </>
  );
}
