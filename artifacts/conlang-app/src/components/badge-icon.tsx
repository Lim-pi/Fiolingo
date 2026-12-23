import { Flame, Mic, PenLine, Play, Star, Users, Trophy, Target, Languages, BookOpen, Globe, Sparkles, Heart, Award } from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, typeof Trophy> = {
  "first-answer": Play,
  "answers-100": Target,
  "answers-500": Target,
  "answers-1000": Target,
  "first-session": Award,
  "perfect-session": Sparkles,
  "streak-3": Flame,
  "streak-7": Flame,
  "streak-30": Flame,
  "level-5": Star,
  "level-10": Star,
  "first-language": Languages,
  "questions-25": PenLine,
  "questions-100": PenLine,
  "audio-5": Mic,
  reference: BookOpen,
  "script-10": PenLine,
  "public-language": Globe,
  "first-friend": Heart,
};

export function BadgeIcon({ id, earned = true, className }: { id: string; earned?: boolean; className?: string }) {
  const Icon = ICONS[id] ?? Users;
  return (
    <span
      className={cn(
        "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
        earned ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground/50",
        className,
      )}
    >
      <Icon className="h-6 w-6" />
    </span>
  );
}
