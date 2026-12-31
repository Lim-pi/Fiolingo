import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Small original line-and-tint illustrations for empty states.
 * They only use theme tokens, so they follow the accent colour and dark mode.
 */
const INK = "hsl(var(--foreground) / 0.78)";
const TINT = "hsl(var(--primary) / 0.14)";
const TINT2 = "hsl(var(--primary) / 0.28)";
const ACC = "hsl(var(--primary))";
const PAPER = "hsl(var(--card))";
const SOFT = "hsl(var(--muted-foreground) / 0.35)";

const line = { stroke: INK, strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const ART = {
  /** Open book with a sprout: no languages yet. */
  book: (
    <>
      <ellipse cx="80" cy="104" rx="52" ry="6" fill={SOFT} opacity="0.5" />
      <path d="M80 54 C66 44 44 44 30 50 V96 C44 90 66 90 80 100 Z" fill={PAPER} {...line} />
      <path d="M80 54 C94 44 116 44 130 50 V96 C116 90 94 90 80 100 Z" fill={TINT} {...line} />
      <path d="M42 62 C50 59 58 59 66 62 M42 72 C50 69 58 69 66 72" {...line} strokeWidth={2} stroke={SOFT} />
      <path d="M80 54 V30" {...line} />
      <path d="M80 38 C80 28 70 24 62 26 C62 35 70 40 80 38 Z" fill={ACC} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <path d="M80 32 C80 22 90 18 98 20 C98 29 90 34 80 32 Z" fill={TINT2} {...line} />
    </>
  ),
  /** Signpost with a question mark: page not found. */
  lost: (
    <>
      <ellipse cx="80" cy="106" rx="46" ry="5" fill={SOFT} opacity="0.5" />
      <path d="M80 28 V106" {...line} />
      <path d="M80 36 H122 L131 45 L122 54 H80 Z" fill={TINT2} {...line} />
      <path d="M80 62 H38 L29 71 L38 80 H80 Z" fill={PAPER} {...line} />
      <path d="M52 71 H66" {...line} stroke={SOFT} strokeWidth={2} />
      <path d="M92 45 H112" {...line} stroke={ACC} strokeWidth={2} />
      <path d="M124 14 C124 8 134 8 134 14 C134 19 128 19 128 24" {...line} stroke={ACC} />
      <circle cx="128" cy="29" r="1.6" fill={ACC} />
      <circle cx="26" cy="30" r="3" fill={TINT2} />
      <circle cx="40" cy="20" r="1.8" fill={SOFT} />
    </>
  ),
  /** Two speech bubbles: friends. */
  friends: (
    <>
      <ellipse cx="80" cy="106" rx="48" ry="5" fill={SOFT} opacity="0.5" />
      <path d="M32 34 H80 a12 12 0 0 1 12 12 V62 a12 12 0 0 1 -12 12 H52 L38 86 V74 H32 a12 12 0 0 1 -12 -12 V46 a12 12 0 0 1 12 -12 Z" fill={PAPER} {...line} />
      <path d="M80 52 H128 a12 12 0 0 1 12 12 V78 a12 12 0 0 1 -12 12 H122 V100 L108 90 H80 a12 12 0 0 1 -12 -12 V64 a12 12 0 0 1 12 -12 Z" fill={TINT} {...line} />
      <path d="M36 50 H72 M36 60 H58" {...line} stroke={SOFT} strokeWidth={2} />
      <path d="M92 66 H118 M92 76 H108" {...line} stroke={ACC} strokeWidth={2} />
      <path d="M122 28 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 Z" fill={ACC} />
    </>
  ),
  /** Fanned flashcards: no questions / nothing to show. */
  cards: (
    <>
      <ellipse cx="80" cy="106" rx="46" ry="5" fill={SOFT} opacity="0.5" />
      <g transform="rotate(-12 80 70)"><rect x="42" y="30" width="62" height="70" rx="14" fill={PAPER} {...line} /></g>
      <g transform="rotate(10 80 70)"><rect x="56" y="30" width="62" height="70" rx="14" fill={TINT} {...line} /></g>
      <rect x="49" y="26" width="62" height="70" rx="14" fill={PAPER} {...line} />
      <path d="M62 48 H98 M62 60 H88" {...line} stroke={SOFT} strokeWidth={2} />
      <circle cx="68" cy="80" r="5" fill={ACC} />
      <path d="M80 80 H98" {...line} stroke={ACC} strokeWidth={2} />
    </>
  ),
  /** Globe with an orbit: discover. */
  globe: (
    <>
      <ellipse cx="80" cy="106" rx="40" ry="5" fill={SOFT} opacity="0.5" />
      <circle cx="80" cy="60" r="34" fill={TINT} {...line} />
      <path d="M46 60 H114 M80 26 C66 40 66 80 80 94 M80 26 C94 40 94 80 80 94" {...line} strokeWidth={2} stroke={SOFT} />
      <path d="M36 78 C20 62 60 30 112 36 C140 40 142 56 124 74" {...line} stroke={ACC} strokeWidth={2.5} strokeDasharray="1 7" />
      <circle cx="124" cy="74" r="5" fill={ACC} stroke={INK} strokeWidth={2.5} />
    </>
  ),
  /** Calm check mark with sparkles: all done. */
  done: (
    <>
      <ellipse cx="80" cy="106" rx="40" ry="5" fill={SOFT} opacity="0.5" />
      <circle cx="80" cy="58" r="34" fill={TINT} {...line} />
      <path d="M64 58 L76 70 L98 46" {...line} stroke={ACC} strokeWidth={5} />
      <path d="M126 28 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5 Z" fill={ACC} />
      <path d="M30 40 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2 Z" fill={TINT2} />
      <circle cx="132" cy="84" r="3" fill={TINT2} />
    </>
  ),
  /** Stack of pages: library. */
  library: (
    <>
      <ellipse cx="80" cy="106" rx="46" ry="5" fill={SOFT} opacity="0.5" />
      <rect x="34" y="78" width="92" height="20" rx="9" fill={TINT} {...line} />
      <rect x="42" y="56" width="80" height="20" rx="9" fill={PAPER} {...line} />
      <rect x="30" y="34" width="86" height="20" rx="9" fill={TINT2} {...line} />
      <path d="M44 88 H70 M52 66 H78 M42 44 H66" {...line} stroke={INK} strokeWidth={2} opacity="0.5" />
      <circle cx="108" cy="44" r="3.5" fill={ACC} />
    </>
  ),
  /** Magnifier over a page: search with no matches. */
  search: (
    <>
      <ellipse cx="80" cy="106" rx="46" ry="5" fill={SOFT} opacity="0.5" />
      <rect x="32" y="26" width="70" height="74" rx="14" fill={PAPER} {...line} />
      <path d="M46 46 H88 M46 58 H76 M46 70 H62" {...line} stroke={SOFT} strokeWidth={2} />
      <circle cx="98" cy="68" r="20" fill={TINT} {...line} />
      <path d="M113 83 L130 100" {...line} strokeWidth={5} />
      <path d="M90 68 H106" {...line} stroke={ACC} strokeWidth={2.5} />
    </>
  ),
  /** Trophy: badges and achievements. */
  trophy: (
    <>
      <ellipse cx="80" cy="106" rx="38" ry="5" fill={SOFT} opacity="0.5" />
      <path d="M56 28 H104 V54 a24 24 0 0 1 -48 0 Z" fill={TINT2} {...line} />
      <path d="M56 36 H42 a6 6 0 0 0 -6 6 c0 12 8 20 22 22 M104 36 H118 a6 6 0 0 1 6 6 c0 12 -8 20 -22 22" {...line} />
      <path d="M80 78 V92 M62 98 H98" {...line} strokeWidth={4} />
      <path d="M80 38 l3.5 7 7.5 1 -5.5 5 1.5 7.5 -7 -3.8 -7 3.8 1.5 -7.5 -5.5 -5 7.5 -1 Z" fill={ACC} />
    </>
  ),
  /** Seedling in a pot: getting started. */
  sprout: (
    <>
      <ellipse cx="80" cy="106" rx="34" ry="5" fill={SOFT} opacity="0.5" />
      <path d="M56 70 H104 L98 100 a6 6 0 0 1 -6 4 H68 a6 6 0 0 1 -6 -4 Z" fill={TINT2} {...line} />
      <path d="M80 70 V40" {...line} />
      <path d="M80 54 C80 40 66 34 54 38 C54 52 66 58 80 54 Z" fill={ACC} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <path d="M80 46 C80 32 94 26 106 30 C106 44 94 50 80 46 Z" fill={TINT} {...line} />
      <circle cx="34" cy="44" r="3" fill={TINT2} /><circle cx="128" cy="60" r="2.5" fill={SOFT} />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IllustrationName = keyof typeof ART;

export function Illustration({ name, className }: { name: IllustrationName; className?: string }) {
  return (
    <svg viewBox="0 0 160 116" role="presentation" aria-hidden="true" className={cn("illustration-float mx-auto block h-28 w-auto select-none overflow-visible", className)}>
      <g fill="none">
        <g stroke={SOFT} strokeWidth="1" opacity="0.5"><circle cx="80" cy="58" r="54" /><circle cx="80" cy="58" r="74" opacity="0.6" /><circle cx="80" cy="58" r="94" opacity="0.3" /></g>{ART[name]}</g>
    </svg>
  );
}
