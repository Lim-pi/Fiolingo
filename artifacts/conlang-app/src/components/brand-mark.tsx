import { cn } from "@/lib/utils";

/** The Fiolingo mark: a target of fine concentric rings with a solid centre, in a soft two-colour gradient. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" className={cn("h-8 w-8 shrink-0", className)}>
      <defs>
        <linearGradient id="bm-g" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="hsl(var(--primary))" /><stop offset="1" stopColor="hsl(var(--hue-lavender))" /></linearGradient>
      </defs>
      <g fill="none" stroke="url(#bm-g)" strokeLinecap="round">
        <circle cx="18" cy="18" r="15.500" strokeWidth="1.600" opacity="0.45" />
        <circle cx="18" cy="18" r="10.500" strokeWidth="2.200" opacity="0.75" />
        <circle cx="18" cy="18" r="5.800" strokeWidth="2.800" />
      </g>
      <circle cx="18" cy="18" r="2" fill="url(#bm-g)" />
    </svg>
  );
}
