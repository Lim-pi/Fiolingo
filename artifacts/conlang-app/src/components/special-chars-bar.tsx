import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Delete, Eye, EyeOff, Keyboard } from "lucide-react";

/** The current language's alphabet (space-separated letters); lets the bar offer a full on-screen keyboard. */
export const AlphabetContext = createContext<string>("");

export const HIDDEN_KEY = "fiolingo-special-chars-hidden";
export const readHidden = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
};

type SpecialCharsBarProps = {
  chars: string | null | undefined;
  /** Custom insertion; by default the letter goes into whichever answer box was focused last. */
  onInsert?: (char: string) => void;
  disabled?: boolean;
};

type TextField = HTMLInputElement | HTMLTextAreaElement;
const isTextField = (el: unknown): el is TextField =>
  el instanceof HTMLInputElement
    ? !["checkbox", "radio", "button", "submit"].includes(el.type)
    : el instanceof HTMLTextAreaElement;

/** Buttons for letters that are awkward to type; the language owner picks the set. */
export function SpecialCharsBar({ chars, onInsert, disabled }: SpecialCharsBarProps) {
  const lastField = useRef<TextField | null>(null);
  const [hidden, setHidden] = useState(readHidden);
  const [kbOpen, setKbOpen] = useState(false);
  const alphabet = useContext(AlphabetContext);
  const letters = alphabet.split(/\s+/).filter(Boolean);

  const toggleHidden = () => {
    const next = !hidden;
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN_KEY, next ? "1" : "0");
    } catch {
      // The choice just will not be remembered.
    }
  };

  useEffect(() => {
    const remember = (event: FocusEvent) => {
      if (isTextField(event.target)) lastField.current = event.target;
    };
    document.addEventListener("focusin", remember);
    return () => document.removeEventListener("focusin", remember);
  }, []);

  const list = (chars ?? "").split(/\s+/).filter(Boolean);
  if (list.length === 0 && letters.length === 0) return null;

  const insertIntoField = (char: string, backspace = false) => {
    const field = isTextField(document.activeElement)
      ? document.activeElement
      : lastField.current?.isConnected
        ? lastField.current
        : document.querySelector<TextField>("main input[type=text], main input:not([type]), main textarea");
    if (!field || !field.isConnected || field.disabled) return;
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? field.value.length;
    const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    // Set the value the way a keystroke would so React's onChange sees it.
    const from = backspace && start === end ? Math.max(0, start - 1) : start;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, field.value.slice(0, from) + char + field.value.slice(end));
    field.dispatchEvent(new Event("input", { bubbles: true }));
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(from + char.length, from + char.length);
    });
  };

  const toggle = (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={toggleHidden}
      className="inline-flex cursor-pointer items-center gap-1 rounded-chip px-2 py-1 text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
      {hidden ? "Show special letters" : "Hide"}
    </button>
  );

  if (hidden) return <div className="flex justify-center">{toggle}</div>;

  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Special characters">
      {list.map((char) => (
        <button
          key={char}
          type="button"
          disabled={disabled}
          // Keep focus (and the cursor position) in the answer box.
          onMouseDown={(event) => event.preventDefault()}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => (onInsert ?? insertIntoField)(char)}
          className="cursor-pointer min-h-10 min-w-10 touch-manipulation rounded-md border border-border bg-background px-2 py-1 text-lg leading-none text-foreground shadow-sm transition hover:border-primary/60 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
        >
          {char}
        </button>
      ))}
      {letters.length > 0 && (
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => setKbOpen((v) => !v)}
          aria-expanded={kbOpen}
          className="inline-flex cursor-pointer items-center gap-1 rounded-chip px-2 py-1 text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Keyboard className="h-3.5 w-3.5" />
          {kbOpen ? "Close keyboard" : "Keyboard"}
        </button>
      )}
      {toggle}
      {kbOpen && letters.length > 0 && (
        <div className="mt-1 flex w-full flex-wrap justify-center gap-1.5 rounded-2xl border bg-card/90 backdrop-blur-sm p-2" role="group" aria-label="Alphabet keyboard">
          {letters.map((l) => (
            <button key={l} type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onPointerDown={(e) => e.preventDefault()} onClick={() => (onInsert ?? insertIntoField)(l)} className="min-h-10 min-w-10 touch-manipulation rounded-md border border-border bg-background px-2 py-1 text-lg leading-none text-foreground shadow-sm transition hover:border-primary/60 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40">{l}</button>
          ))}
          <button type="button" disabled={disabled} aria-label="Space" onMouseDown={(e) => e.preventDefault()} onPointerDown={(e) => e.preventDefault()} onClick={() => (onInsert ?? insertIntoField)(" ")} className="min-h-10 min-w-10 touch-manipulation rounded-md border border-border bg-background px-2 py-1 text-lg leading-none text-foreground shadow-sm transition hover:border-primary/60 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 px-8">␣</button>
          <button type="button" disabled={disabled} aria-label="Backspace" onMouseDown={(e) => e.preventDefault()} onPointerDown={(e) => e.preventDefault()} onClick={() => insertIntoField("", true)} className="min-h-10 min-w-10 touch-manipulation rounded-md border border-border bg-background px-2 py-1 text-lg leading-none text-foreground shadow-sm transition hover:border-primary/60 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"><Delete className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}
