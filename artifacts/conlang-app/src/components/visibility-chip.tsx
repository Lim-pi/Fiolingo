import { Globe, Library, Lock, Users } from "lucide-react";
import { cn } from "@/lib/utils";

type Kind = "public" | "private" | "shared" | "friends";

const STYLES: Record<Kind, { label: string; hint: string; className: string; Icon: typeof Globe }> = {
  public: {
    label: "Public",
    hint: "Anyone with the link can view and copy this language.",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    Icon: Globe,
  },
  private: {
    label: "Private",
    hint: "Only you can see this language.",
    className: "bg-muted text-muted-foreground",
    Icon: Lock,
  },
  friends: {
    label: "Friends",
    hint: "Only your friends can view and copy this language.",
    className: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
    Icon: Users,
  },
  shared: {
    label: "Shared collection",
    hint: "Read-only. Copy it to your workspace to edit or practice.",
    className: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    Icon: Library,
  },
};

/** Soft label chip showing who can see a language. */
export function VisibilityChip({ kind, label, className }: { kind: Kind; label?: string; className?: string }) {
  const { label: defaultLabel, hint, className: tone, Icon } = STYLES[kind];
  return (
    <span
      title={hint}
      className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium", tone, className)}
    >
      <Icon className="h-3 w-3" />
      {label ?? defaultLabel}
    </span>
  );
}
