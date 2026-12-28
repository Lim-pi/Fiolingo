import { Globe, Library, Lock, Users } from "lucide-react";
import { cn } from "@/lib/utils";

type Kind = "public" | "private" | "shared" | "friends";

const STYLES: Record<Kind, { label: string; hint: string; className: string; Icon: typeof Globe }> = {
  public: {
    label: "Public",
    hint: "Anyone with the link can view and copy this language.",
    className: "bg-hue-sage/10 text-hue-sage",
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
    className: "bg-hue-lavender/10 text-hue-lavender",
    Icon: Users,
  },
  shared: {
    label: "Shared collection",
    hint: "Read-only. Copy it to your workspace to edit or practice.",
    className: "bg-hue-ocean/10 text-hue-ocean",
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
