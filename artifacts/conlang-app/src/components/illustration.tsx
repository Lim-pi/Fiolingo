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

const ART = {
  /** Open book: no languages yet. */
  book: (
    <>
      <path d="M80 42C68 33 50 33 36 39V82C50 76 68 76 80 85Z" fill={GA} />
      <path className="art-page" d="M80 42C92 33 110 33 124 39V82C110 76 92 76 80 85Z" fill={GB} opacity="0.9" />
      <rect x="44" y="48" width="26" height="4" rx="2" fill={W} /><rect x="44" y="57" width="20" height="4" rx="2" fill={W2} />
      <rect x="90" y="48" width="26" height="4" rx="2" fill={W2} /><rect x="90" y="57" width="18" height="4" rx="2" fill={W2} />
      <circle cx="118" cy="30" r="5" fill={GA} /><circle cx="40" cy="26" r="3" fill={GB} />
    </>
  ),
  /** Signpost: page not found. */
  lost: (
    <>
      <rect x="76" y="28" width="8" height="68" rx="4" fill={GC} />
      <g className="art-sway"><rect x="46" y="34" width="62" height="20" rx="10" fill={GA} />
      <rect x="62" y="60" width="58" height="20" rx="10" fill={GB} /></g>
      <circle cx="58" cy="44" r="3" fill={W} /><circle cx="68" cy="44" r="3" fill={W} opacity="0.7" /><circle cx="78" cy="44" r="3" fill={W} opacity="0.45" />
      <circle cx="108" cy="70" r="3" fill={W} />
    </>
  ),
  /** Two people: friends. */
  friends: (
    <>
      <path d="M38 88a22 22 0 0 1 44 0Z" fill={GA} opacity="0.95" />
      <path d="M78 88a22 22 0 0 1 44 0Z" fill={GB} opacity="0.9" />
      <circle cx="60" cy="52" r="13" fill={GA} /><circle cx="100" cy="52" r="13" fill={GB} />
      <circle cx="56" cy="48" r="4" fill={W} />
      <rect className="art-pop" x="82" y="26" width="30" height="16" rx="8" fill={GC} /><circle cx="91" cy="34" r="2" fill={W} /><circle cx="97" cy="34" r="2" fill={W} /><circle cx="103" cy="34" r="2" fill={W} />
    </>
  ),
  /** Stack of cards: no questions yet. */
  cards: (
    <>
      <rect x="46" y="34" width="58" height="54" rx="14" fill={GB} opacity="0.75" transform="rotate(-9 75 61)" className="art-fan" />
      <rect x="54" y="30" width="58" height="54" rx="14" fill={GC} transform="rotate(7 83 57)" />
      <rect x="50" y="32" width="58" height="56" rx="14" fill={GA} />
      <rect x="60" y="46" width="26" height="5" rx="2.5" fill={W} /><rect x="60" y="57" width="38" height="5" rx="2.5" fill={W2} /><rect x="60" y="68" width="18" height="5" rx="2.5" fill={W2} />
    </>
  ),
  /** Globe: Discover. */
  globe: (
    <>
      <circle cx="80" cy="58" r="30" fill={GB} />
      <ellipse className="art-squash" cx="80" cy="58" rx="12" ry="30" fill={W2} />
      <rect x="50" y="52" width="60" height="12" rx="6" fill={W2} />
      <circle cx="112" cy="32" r="8" fill={GA} /><circle cx="46" cy="84" r="4" fill={GA} opacity="0.7" />
    </>
  ),
  /** Check: nothing due. */
  done: (
    <>
      <circle className="art-pulse" cx="80" cy="58" r="30" fill={GA} />
      <path d="M66 59l10 10 19-21" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="42" cy="34" r="4" fill={GB} /><circle cx="122" cy="46" r="5" fill={GC} /><circle cx="116" cy="88" r="3" fill={GA} opacity="0.7" />
    </>
  ),
  /** Shelf of books: Library. */
  library: (
    <>
      <rect x="40" y="40" width="20" height="54" rx="8" fill={GA} />
      <rect x="64" y="28" width="20" height="66" rx="8" fill={GB} />
      <rect x="88" y="46" width="20" height="48" rx="8" fill={GC} />
      <rect className="art-fan" x="110" y="40" width="20" height="54" rx="8" fill={GA} opacity="0.8" transform="rotate(8 120 94)" />
      <rect x="46" y="52" width="8" height="4" rx="2" fill={W} /><rect x="70" y="42" width="8" height="4" rx="2" fill={W} /><rect x="94" y="58" width="8" height="4" rx="2" fill={W} />
    </>
  ),
  /** Magnifier: search. */
  search: (
    <>
      <g className="art-scan"><circle cx="74" cy="52" r="25" fill={W2} />
      <circle cx="74" cy="52" r="25" fill="none" stroke={GA} strokeWidth="9" />
      <rect x="92" y="70" width="34" height="11" rx="5.5" fill={GB} transform="rotate(45 92 70)" />
      <rect x="62" y="44" width="16" height="5" rx="2.5" fill={W} /></g>
    </>
  ),
  /** Trophy: badges. */
  trophy: (
    <>
      <path d="M56 30H104V52a24 24 0 0 1-48 0Z" fill={GA} />
      <circle cx="50" cy="42" r="10" fill="none" stroke={GC} strokeWidth="6" /><circle cx="110" cy="42" r="10" fill="none" stroke={GC} strokeWidth="6" />
      <rect x="74" y="72" width="12" height="14" rx="3" fill={GB} /><rect x="60" y="84" width="40" height="12" rx="6" fill={GB} />
      <path className="art-twinkle" d="M80 36l4 8 9 1.2-6.5 6 1.7 9L80 56l-8.2 4.2 1.7-9L67 45.200l9-1.200Z" fill={W} />
    </>
  ),
  /** Seedling: getting started. */
  sprout: (
    <>
      <path d="M56 68H104L98 90a8 8 0 0 1-8 6H70a8 8 0 0 1-8-6Z" fill={GB} />
      <rect x="77" y="40" width="6" height="30" rx="3" fill={GC} />
      <g className="art-leaf"><path d="M80 56C80 42 66 36 52 40C52 54 66 60 80 56Z" fill={GA} />
      <path d="M80 46C80 32 94 26 108 30C108 44 94 50 80 46Z" fill={GB} opacity="0.9" /></g>
      <circle cx="40" cy="30" r="3.5" fill={GC} /><circle cx="124" cy="62" r="3" fill={GA} opacity="0.7" />
    </>
  ),
  /** Pen nib: writing systems. */
  pen: (
    <>
      <g className="art-write"><path d="M80 24L100 60 80 90 60 60Z" fill={GA} />
      <path d="M80 24L100 60 80 66 60 60Z" fill={W2} />
      <circle cx="80" cy="56" r="5" fill={W} /><rect x="78.500" y="62" width="3" height="26" rx="1.500" fill={W2} /></g>
      <circle cx="116" cy="38" r="4" fill={GB} /><circle cx="42" cy="76" r="3" fill={GC} />
    </>
  ),
  /** Alphabet blocks: dictionary. */
  blocks: (
    <>
      <rect x="38" y="58" width="36" height="36" rx="11" fill={GA} />
      <rect x="82" y="58" width="36" height="36" rx="11" fill={GB} />
      <rect className="art-tilt" x="58" y="22" width="36" height="36" rx="11" fill={GC} transform="rotate(-8 76 40)" />
      <path d="M48 84V72a6 6 0 0 1 12 0v12M48 78h12" fill="none" stroke={W} strokeWidth="3.500" strokeLinecap="round" />
      <circle cx="100" cy="76" r="8" fill="none" stroke={W} strokeWidth="3.500" />
      <circle cx="76" cy="40" r="4" fill={W} />
    </>
  ),
  /** Star: starred questions. */
  star: (
    <>
      <path className="art-twinkle" d="M80 24l10.500 21.500 23.500 3.300-17 16.500 4 23.500L80 77.500 59 88.800l4-23.500-17-16.500 23.500-3.300Z" fill={GA} stroke={GA} strokeWidth="8" strokeLinejoin="round" />
      <circle cx="72" cy="48" r="4" fill={W} /><circle cx="122" cy="30" r="3.500" fill={GB} /><circle cx="38" cy="70" r="3" fill={GC} />
    </>
  ),
  /** Flame: streaks. */
  flame: (
    <>
      <g className="art-flicker"><path d="M80 24C84 40 104 50 104 72a24 24 0 0 1-48 0c0-10 5-17 11-23 1 7 4 11 8 12C75 50 74 36 80 24Z" fill={GA} />
      <path d="M80 62C83 70 92 73 92 82a12 12 0 0 1-24 0c0-6 4-10 8-13 1 3 2 5 4 5 0-4 0-8 0-12Z" fill={W} /></g>
      <circle cx="122" cy="40" r="4" fill={GB} /><circle cx="40" cy="52" r="3" fill={GC} />
    </>
  ),
  /** Bell: reminders. */
  bell: (
    <>
      <g className="art-sway"><path d="M52 78c6-6 8-14 8-26a20 20 0 0 1 40 0c0 12 2 20 8 26Z" fill={GA} />
      <circle cx="80" cy="30" r="5" fill={GC} /><rect x="68" y="82" width="24" height="10" rx="5" fill={GB} />
      <rect x="66" y="46" width="12" height="5" rx="2.500" fill={W} /></g>
      <circle cx="122" cy="40" r="4" fill={GB} /><circle cx="38" cy="44" r="3" fill={GC} />
    </>
  ),
  /** Microphone: speaking practice. */
  mic: (
    <>
      <path className="art-wave art-wave-1" d="M46 40a40 40 0 0 0 0 36M114 40a40 40 0 0 1 0 36" fill="none" stroke={GB} strokeWidth="3" strokeLinecap="round" />
      <path className="art-wave art-wave-2" d="M36 34a54 54 0 0 0 0 48M124 34a54 54 0 0 1 0 48" fill="none" stroke={GB} strokeWidth="3" strokeLinecap="round" />
      <rect className="art-pulse" x="64" y="24" width="32" height="50" rx="16" fill={GA} />
      <rect x="72" y="34" width="8" height="5" rx="2.500" fill={W} /><rect x="72" y="46" width="16" height="4" rx="2" fill={W2} /><rect x="72" y="56" width="16" height="4" rx="2" fill={W2} />
      <path d="M54 62a26 26 0 0 0 52 0" fill="none" stroke={GB} strokeWidth="6" strokeLinecap="round" />
      <rect x="77" y="88" width="6" height="6" rx="3" fill={GB} /><rect x="64" y="92" width="32" height="5" rx="2.500" fill={GB} />
    </>
  ),
  /** Target: answer milestones. */
  target: (
    <>
      <circle cx="80" cy="58" r="32" fill={GB} /><circle cx="80" cy="58" r="22" fill={W2} /><circle className="art-pulse" cx="80" cy="58" r="12" fill={GA} />
      <path d="M80 58L112 26" stroke={GC} strokeWidth="4" strokeLinecap="round" /><path d="M104 22l8 4-4 8" fill="none" stroke={GC} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  /** Medal: sessions. */
  medal: (
    <>
      <path d="M60 24l14 30h12L100 24Z" fill={GB} />
      <g className="art-sway"><circle cx="80" cy="74" r="24" fill={GA} /><circle cx="80" cy="74" r="15" fill="none" stroke={W} strokeWidth="3.500" /><circle cx="80" cy="74" r="5" fill={W} /></g>
    </>
  ),
  /** Heart: friends. */
  heart: (
    <>
      <path className="art-beat" d="M80 92C54 74 46 60 46 48a18 18 0 0 1 34-8 18 18 0 0 1 34 8c0 12-8 26-34 44Z" fill={GA} />
      <circle cx="62" cy="46" r="4" fill={W} />
    </>
  ),
  /** Burst: first steps and perfect sessions. */
  spark: (
    <>
      <path className="art-twinkle" d="M80 22C84 44 92 52 114 58C92 64 84 72 80 94C76 72 68 64 46 58C68 52 76 44 80 22Z" fill={GA} />
      <circle cx="116" cy="30" r="5" fill={GB} /><circle cx="44" cy="86" r="4" fill={GC} />
    </>
  ),
  /** Scroll: reading practice. */
  scroll: (
    <>
      <rect x="44" y="30" width="72" height="56" rx="10" fill={GB} opacity="0.55" />
      <rect x="50" y="24" width="60" height="60" rx="10" fill={GA} />
      <rect x="44" y="20" width="72" height="12" rx="6" fill={GC} /><rect x="44" y="78" width="72" height="12" rx="6" fill={GC} />
      <rect x="60" y="44" width="40" height="4" rx="2" fill={W} /><rect x="60" y="54" width="32" height="4" rx="2" fill={W2} /><rect x="60" y="64" width="38" height="4" rx="2" fill={W2} />
      <circle className="art-twinkle" cx="118" cy="40" r="5" fill={GB} />
    </>
  ),
  /** Sound bars: phonology. */
  wave: (
    <>
      {[[44, 40], [58, 24], [72, 12], [86, 30], [100, 18], [114, 42]].map(([x, h], i) => (
        <rect key={x} className={`art-eq art-eq-${(i % 3) + 1}`} x={x} y={58 - h / 2 - 8} width="8" height={h + 16} rx="4" fill={i % 2 ? GB : GA} />
      ))}
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IllustrationName = keyof typeof ART;

export function Illustration({ name, className, compact }: { name: IllustrationName; className?: string; compact?: boolean }) {
  return (
    <svg viewBox={compact ? "22 0 116 116" : "0 0 160 116"} role="presentation" aria-hidden="true" className={cn(compact ? "block aspect-square select-none overflow-visible" : "illustration-float mx-auto mb-6 block h-32 w-auto select-none overflow-visible", className)}>
      <defs>
        <linearGradient id="fg-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="hsl(var(--primary))" /><stop offset="1" stopColor="hsl(var(--grad-2))" /></linearGradient>
        <linearGradient id="fg-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="hsl(var(--hue-ocean))" /><stop offset="1" stopColor="hsl(var(--grad-2))" /></linearGradient>
        <linearGradient id="fg-c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="hsl(var(--primary) / 0.45)" /><stop offset="1" stopColor="hsl(var(--grad-2) / 0.35)" /></linearGradient>
        <radialGradient id="fg-glow"><stop offset="0" stopColor="hsl(var(--primary) / 0.34)" /><stop offset="0.6" stopColor="hsl(var(--grad-2) / 0.14)" /><stop offset="1" stopColor="hsl(var(--grad-2) / 0)" /></radialGradient>
        <radialGradient id="fg-r"><stop offset="0" stopColor="hsl(var(--primary))" /><stop offset="1" stopColor="hsl(var(--grad-2))" /></radialGradient>
      </defs>
      <circle className="ill-glow" cx="80" cy="60" r={compact ? 56 : 52} fill="url(#fg-glow)" />
      {!compact && [60, 49, 38].map((r, i) => (
        <circle key={r} className={`ill-ring ill-ring-${i + 1}`} cx="80" cy="58" r={r} fill="none" stroke="url(#fg-a)" strokeWidth="1" />
      ))}
      {ART[name]}
    </svg>
  );
}
