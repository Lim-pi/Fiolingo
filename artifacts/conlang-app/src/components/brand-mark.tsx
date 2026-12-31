import { cn } from "@/lib/utils";

/** The Fiolingo mark: a speech dot with two rings radiating from it. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" className={cn("h-8 w-8 shrink-0", className)}>
      <circle cx="18" cy="18" r="16.5" fill="none" stroke="hsl(var(--primary))" strokeOpacity="0.28" strokeWidth="1.5" />
      <circle cx="18" cy="18" r="12.5" fill="hsl(var(--primary))" />
      <path d="M13.2 24.5V14.2a4.2 4.2 0 0 1 4.2-4.2h2.3M10.6 17.4h7.6M23.6 17.4v7.1" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
