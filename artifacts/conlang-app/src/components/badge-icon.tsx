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

const TONE: Record<string, string> = {
  answers: "bg-hue-ocean/12 text-hue-ocean",
  session: "bg-hue-sage/12 text-hue-sage",
  streak: "bg-hue-sun/15 text-hue-sun",
  level: "bg-hue-lavender/12 text-hue-lavender",
  make: "bg-hue-coral/12 text-hue-coral",
  social: "bg-hue-rose/12 text-hue-rose",
};
function toneFor(id: string) {
  if (id.startsWith("answers") || id === "first-answer") return TONE.answers;
  if (id.includes("session")) return TONE.session;
  if (id.startsWith("streak")) return TONE.streak;
  if (id.startsWith("level")) return TONE.level;
  if (id.includes("friend") || id.includes("public")) return TONE.social;
  return TONE.make;
}

export function BadgeIcon({ id, earned = true, className }: { id: string; earned?: boolean; className?: string }) {
  const Icon = ICONS[id] ?? Users;
  return (
    <span
      className={cn(
        "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
        earned ? toneFor(id) : "bg-muted text-muted-foreground/50",
        className,
      )}
    >
      <Icon className="h-6 w-6" />
    </span>
  );
}
