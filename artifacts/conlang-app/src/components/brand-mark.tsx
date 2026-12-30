import { cn } from "@/lib/utils";

/** The Fiolingo mark: a tail tile holding an "fi" ligature. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" className={cn("h-7 w-7 shrink-0", className)}>
      <path d="M11 1.5H25A9.5 9.5 0 0 1 34.5 11V25A9.5 9.5 0 0 1 25 34.5H5A3 3 0 0 1 2 31.5V11A9.5 9.5 0 0 1 11 1.5Z" fill="hsl(var(--primary))" />
      <g fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M13.5 27V15.5a4.5 4.5 0 0 1 4.5-4.5h1.5M9.5 18.5H18" />
        <path d="M24 18.5V27" />
      </g>
      <circle cx="24" cy="12.4" r="2" fill="#fff" />
    </svg>
  );
}
