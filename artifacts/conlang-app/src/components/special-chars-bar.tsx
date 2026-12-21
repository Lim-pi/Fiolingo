type SpecialCharsBarProps = {
  chars: string | null | undefined;
  onInsert: (char: string) => void;
  disabled?: boolean;
};

/** Buttons for letters that are awkward to type; the language owner picks the set. */
export function SpecialCharsBar({ chars, onInsert, disabled }: SpecialCharsBarProps) {
  const list = (chars ?? "").split(/\s+/).filter(Boolean);
  if (list.length === 0) return null;
  return (
    <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Special characters">
      {list.map((char) => (
        <button
          key={char}
          type="button"
          disabled={disabled}
          // Keep focus (and the cursor position) in the answer box.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onInsert(char)}
          className="min-w-9 rounded-md border border-border bg-background px-2 py-1 text-lg leading-none text-foreground shadow-sm transition hover:border-primary/60 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
        >
          {char}
        </button>
      ))}
    </div>
  );
}
