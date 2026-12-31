import { cn } from "@/lib/utils";

/** The Fiolingo mark: "fi" as a ligature. The ball at the end of the f hook doubles as the dot of the i. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" className={cn("h-8 w-8 shrink-0", className)}>
      <defs>
        <linearGradient id="bm-g" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="hsl(var(--primary))" /><stop offset="1" stopColor="hsl(var(--hue-lavender))" /></linearGradient>
      </defs>
      <g fill="none" stroke="url(#bm-g)" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 31V14.500C11 9.500 14 6.500 18.500 6.500H21" />
        <path d="M5.500 16H19" />
        <path d="M25 15V31" />
      </g>
      <circle cx="25" cy="6.800" r="2.700" fill="url(#bm-g)" />
    </svg>
  );
}
