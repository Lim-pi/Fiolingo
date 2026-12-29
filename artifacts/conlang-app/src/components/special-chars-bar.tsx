import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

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
  if (list.length === 0) return null;

  const insertIntoField = (char: string) => {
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
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, field.value.slice(0, start) + char + field.value.slice(end));
    field.dispatchEvent(new Event("input", { bubbles: true }));
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(start + char.length, start + char.length);
    });
  };

  const toggle = (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={toggleHidden}
      className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      {toggle}
    </div>
  );
}
