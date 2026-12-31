import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Empty-state art in the Fiolingo style: borderless, rounded, gradient-filled objects
 * sitting inside breathing concentric rings. Only theme tokens are used, so it follows the
 * accent colour and dark mode.
 */
const GA = "url(#fg-a)"; // accent to lavender
const GB = "url(#fg-b)"; // ocean to lavender
const GC = "url(#fg-c)"; // soft accent glass
const W = "hsl(0 0% 100% / 0.55)";
const W2 = "hsl(0 0% 100% / 0.28)";
const SHADOW = "hsl(var(--foreground) / 0.10)";

const ART = {
  /** Open book: no languages yet. */
  book: (
    <>
      <ellipse cx="80" cy="96" rx="40" ry="4.5" fill={SHADOW} />
      <path d="M80 42C68 33 50 33 36 39V82C50 76 68 76 80 85Z" fill={GA} />
      <path d="M80 42C92 33 110 33 124 39V82C110 76 92 76 80 85Z" fill={GB} opacity="0.9" />
      <rect x="44" y="48" width="26" height="4" rx="2" fill={W} /><rect x="44" y="57" width="20" height="4" rx="2" fill={W2} />
      <rect x="90" y="48" width="26" height="4" rx="2" fill={W2} /><rect x="90" y="57" width="18" height="4" rx="2" fill={W2} />
      <circle cx="118" cy="30" r="5" fill={GA} /><circle cx="40" cy="26" r="3" fill={GB} />
    </>
  ),
  /** Signpost: page not found. */
  lost: (
    <>
      <ellipse cx="80" cy="97" rx="34" ry="4.5" fill={SHADOW} />
      <rect x="76" y="28" width="8" height="68" rx="4" fill={GC} />
      <rect x="46" y="34" width="62" height="20" rx="10" fill={GA} />
      <rect x="62" y="60" width="58" height="20" rx="10" fill={GB} />
      <circle cx="58" cy="44" r="3" fill={W} /><circle cx="68" cy="44" r="3" fill={W} opacity="0.7" /><circle cx="78" cy="44" r="3" fill={W} opacity="0.45" />
      <circle cx="108" cy="70" r="3" fill={W} />
    </>
  ),
  /** Two people: friends. */
  friends: (
    <>
      <ellipse cx="80" cy="97" rx="42" ry="4.5" fill={SHADOW} />
      <path d="M38 88a22 22 0 0 1 44 0Z" fill={GA} opacity="0.95" />
      <path d="M78 88a22 22 0 0 1 44 0Z" fill={GB} opacity="0.9" />
      <circle cx="60" cy="52" r="13" fill={GA} /><circle cx="100" cy="52" r="13" fill={GB} />
      <circle cx="56" cy="48" r="4" fill={W} />
      <rect x="82" y="26" width="30" height="16" rx="8" fill={GC} /><circle cx="91" cy="34" r="2" fill={W} /><circle cx="97" cy="34" r="2" fill={W} /><circle cx="103" cy="34" r="2" fill={W} />
    </>
  ),
  /** Stack of cards: no questions yet. */
  cards: (
    <>
      <ellipse cx="80" cy="98" rx="38" ry="4.5" fill={SHADOW} />
      <rect x="46" y="34" width="58" height="54" rx="14" fill={GB} opacity="0.75" transform="rotate(-9 75 61)" />
      <rect x="54" y="30" width="58" height="54" rx="14" fill={GC} transform="rotate(7 83 57)" />
      <rect x="50" y="32" width="58" height="56" rx="14" fill={GA} />
      <rect x="60" y="46" width="26" height="5" rx="2.5" fill={W} /><rect x="60" y="57" width="38" height="5" rx="2.5" fill={W2} /><rect x="60" y="68" width="18" height="5" rx="2.5" fill={W2} />
    </>
  ),
  /** Globe: Discover. */
  globe: (
    <>
      <ellipse cx="80" cy="98" rx="30" ry="4.5" fill={SHADOW} />
      <circle cx="80" cy="58" r="30" fill={GB} />
      <ellipse cx="80" cy="58" rx="12" ry="30" fill={W2} />
      <rect x="50" y="52" width="60" height="12" rx="6" fill={W2} />
      <circle cx="112" cy="32" r="8" fill={GA} /><circle cx="46" cy="84" r="4" fill={GA} opacity="0.7" />
    </>
  ),
  /** Check: nothing due. */
  done: (
    <>
      <ellipse cx="80" cy="98" rx="30" ry="4.5" fill={SHADOW} />
      <circle cx="80" cy="58" r="30" fill={GA} />
      <path d="M66 59l10 10 19-21" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="42" cy="34" r="4" fill={GB} /><circle cx="122" cy="46" r="5" fill={GC} /><circle cx="116" cy="88" r="3" fill={GA} opacity="0.7" />
    </>
  ),
  /** Shelf of books: Library. */
  library: (
    <>
      <ellipse cx="80" cy="98" rx="44" ry="4.5" fill={SHADOW} />
      <rect x="40" y="40" width="20" height="54" rx="8" fill={GA} />
      <rect x="64" y="28" width="20" height="66" rx="8" fill={GB} />
      <rect x="88" y="46" width="20" height="48" rx="8" fill={GC} />
      <rect x="110" y="40" width="20" height="54" rx="8" fill={GA} opacity="0.8" transform="rotate(8 120 94)" />
      <rect x="46" y="52" width="8" height="4" rx="2" fill={W} /><rect x="70" y="42" width="8" height="4" rx="2" fill={W} /><rect x="94" y="58" width="8" height="4" rx="2" fill={W} />
    </>
  ),
  /** Magnifier: search. */
  search: (
    <>
      <ellipse cx="80" cy="98" rx="34" ry="4.5" fill={SHADOW} />
      <circle cx="74" cy="52" r="25" fill={W2} />
      <circle cx="74" cy="52" r="25" fill="none" stroke={GA} strokeWidth="9" />
      <rect x="92" y="70" width="34" height="11" rx="5.5" fill={GB} transform="rotate(45 92 70)" />
      <rect x="62" y="44" width="16" height="5" rx="2.5" fill={W} />
    </>
  ),
  /** Trophy: badges. */
  trophy: (
    <>
      <ellipse cx="80" cy="98" rx="30" ry="4.5" fill={SHADOW} />
      <path d="M56 30H104V52a24 24 0 0 1-48 0Z" fill={GA} />
      <circle cx="50" cy="42" r="10" fill="none" stroke={GC} strokeWidth="6" /><circle cx="110" cy="42" r="10" fill="none" stroke={GC} strokeWidth="6" />
      <rect x="74" y="72" width="12" height="14" rx="3" fill={GB} /><rect x="60" y="84" width="40" height="12" rx="6" fill={GB} />
      <path d="M80 36l4 8 9 1.2-6.5 6 1.7 9L80 56l-8.2 4.2 1.7-9L67 45.200l9-1.200Z" fill={W} />
    </>
  ),
  /** Seedling: getting started. */
  sprout: (
    <>
      <ellipse cx="80" cy="98" rx="30" ry="4.5" fill={SHADOW} />
      <path d="M56 68H104L98 90a8 8 0 0 1-8 6H70a8 8 0 0 1-8-6Z" fill={GB} />
      <rect x="77" y="40" width="6" height="30" rx="3" fill={GC} />
      <path d="M80 56C80 42 66 36 52 40C52 54 66 60 80 56Z" fill={GA} />
      <path d="M80 46C80 32 94 26 108 30C108 44 94 50 80 46Z" fill={GB} opacity="0.9" />
      <circle cx="40" cy="30" r="3.5" fill={GC} /><circle cx="124" cy="62" r="3" fill={GA} opacity="0.7" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IllustrationName = keyof typeof ART;

export function Illustration({ name, className }: { name: IllustrationName; className?: string }) {
  return (
    <svg viewBox="0 0 160 116" role="presentation" aria-hidden="true" className={cn("illustration-float mx-auto mb-6 block h-32 w-auto select-none overflow-visible", className)}>
      <defs>
        <linearGradient id="fg-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="hsl(var(--primary))" /><stop offset="1" stopColor="hsl(var(--hue-lavender))" /></linearGradient>
        <linearGradient id="fg-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="hsl(var(--hue-ocean))" /><stop offset="1" stopColor="hsl(var(--hue-lavender))" /></linearGradient>
        <linearGradient id="fg-c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="hsl(var(--primary) / 0.45)" /><stop offset="1" stopColor="hsl(var(--hue-lavender) / 0.35)" /></linearGradient>
        <radialGradient id="fg-r"><stop offset="0" stopColor="hsl(var(--primary))" /><stop offset="1" stopColor="hsl(var(--hue-lavender))" /></radialGradient>
      </defs>
      <circle className="ill-ring ill-ring-3" cx="80" cy="58" r="84" fill="url(#fg-r)" />
      <circle className="ill-ring ill-ring-2" cx="80" cy="58" r="64" fill="url(#fg-r)" />
      <circle className="ill-ring ill-ring-1" cx="80" cy="58" r="46" fill="url(#fg-r)" />
      {ART[name]}
    </svg>
  );
}
