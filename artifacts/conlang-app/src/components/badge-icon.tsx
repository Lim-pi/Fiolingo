import { Illustration, type IllustrationName } from "@/components/illustration";
import { cn } from "@/lib/utils";

const ART_FOR: Record<string, IllustrationName> = {
  "first-answer": "spark",
  "answers-100": "target",
  "answers-500": "target",
  "answers-1000": "target",
  "first-session": "medal",
  "perfect-session": "spark",
  "streak-3": "flame",
  "streak-7": "flame",
  "streak-30": "flame",
  "level-5": "star",
  "level-10": "star",
  "first-language": "globe",
  "questions-25": "pen",
  "questions-100": "pen",
  "audio-5": "mic",
  reference: "book",
  "script-10": "blocks",
  "public-language": "globe",
  "first-friend": "heart",
};

/** A badge's art: the same glowing style as the illustrations, greyed out until earned. */
export function BadgeIcon({ id, earned = true, className }: { id: string; earned?: boolean; className?: string }) {
  return (
    <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center", earned ? "" : "art-still opacity-40 grayscale", className)}>
      <Illustration name={ART_FOR[id] ?? "medal"} compact className="h-14 w-14" />
    </span>
  );
}
