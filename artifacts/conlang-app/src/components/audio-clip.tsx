import { cn } from "@/lib/utils";

type AudioClipProps = {
  src: string;
  label?: string;
  className?: string;
};

/** Small native audio player for a question's recorded word or sentence. */
export function AudioClip({ src, label = "Question audio", className }: AudioClipProps) {
  return (
    <audio
      controls
      preload="metadata"
      src={src}
      aria-label={label}
      className={cn("h-10 w-full max-w-sm", className)}
    />
  );
}
