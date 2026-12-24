import * as React from "react";
import { createContext, useContext } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type LangSide = "conlang" | "native";

export interface LangHints {
  conlang: string;
  native: string;
  /** Which language the question's source text is written in. */
  source: LangSide;
  /** CSS font-family of the language's uploaded font, if any. */
  fontFamily?: string;
}

const LangHintsContext = createContext<LangHints>({ conlang: "Your language", native: "English", source: "native" });
export const LangHintsProvider = LangHintsContext.Provider;
export const useLangHints = () => useContext(LangHintsContext);

/** Display name for a side. */
export function langName(h: LangHints, side: LangSide) {
  return side === "conlang" ? h.conlang : h.native;
}
export const otherSide = (s: LangSide): LangSide => (s === "conlang" ? "native" : "conlang");

/** An input with a small, quiet language tag in its right-hand corner. */
export const LangInput = React.forwardRef<
  HTMLInputElement,
  React.ComponentProps<"input"> & { lang?: string; wrapperClassName?: string; compact?: boolean }
>(({ lang, className, wrapperClassName, compact, ...props }, ref) => {
  const h = useLangHints();
  const font = lang && lang === h.conlang && h.fontFamily ? { fontFamily: h.fontFamily } : undefined;
  if (!lang) return <Input ref={ref} className={className} {...props} />;
  return (
    <div className={cn("relative w-full min-w-0", wrapperClassName)}>
      <Input ref={ref} className={cn(compact ? "pr-12" : "pr-[5.5rem]", className)} {...props} style={{ ...font, ...props.style }} />
      <span
        aria-hidden="true"
        title={`Write this in ${lang}`}
        className={cn("pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground/60", compact ? "max-w-[2.25rem]" : "max-w-[5rem]")}
      >
        {lang}
      </span>
    </div>
  );
});
LangInput.displayName = "LangInput";

/** Small two-way switch: pick which language something is written in. */
export function LangSwitch({
  value,
  onChange,
  label,
}: {
  value: LangSide;
  onChange: (v: LangSide) => void;
  label: string;
}) {
  const h = useLangHints();
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span>{label}</span>
      <div className="inline-flex rounded-md border border-border p-0.5">
        {(["conlang", "native"] as const).map(side => (
          <button
            key={side}
            type="button"
            onClick={() => onChange(side)}
            aria-pressed={value === side}
            className={cn(
              "rounded px-2 py-0.5 text-xs transition-colors cursor-pointer",
              value === side ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
            )}
          >
            {langName(h, side)}
          </button>
        ))}
      </div>
    </div>
  );
}
