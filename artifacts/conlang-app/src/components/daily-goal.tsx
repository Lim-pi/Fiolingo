import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetDailyGoalQueryKey, useGetDailyGoal, useSetDailyGoal } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Pencil, Target } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const PRESETS = [10, 20, 40, 80];
export const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

/** Ring showing today's answers against a goal the learner can change. */
export function DailyGoalCard({ userId }: { userId: string }) {
  const tz = browserTimeZone();
  const queryClient = useQueryClient();
  const params = { tz };
  const { data } = useGetDailyGoal(params, {
    query: { queryKey: [...getGetDailyGoalQueryKey(params), userId], refetchOnMount: "always" },
  });
  const setGoal = useSetDailyGoal();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState("");

  const goal = data?.dailyGoal ?? 20;
  const today = data?.today ?? 0;
  const done = today >= goal;
  const R = 26;
  const C = 2 * Math.PI * R;

  const choose = (value: number) =>
    setGoal.mutate(
      { data: { dailyGoal: value } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetDailyGoalQueryKey() });
          setOpen(false);
          setCustom("");
        },
      },
    );

  return (
    <Card className={cn("group rings-corner [--rc:hsl(var(--hue-coral)/0.32)] border-l-4 shadow-sm", done ? "border-l-hue-sage" : "border-l-hue-coral")}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">Daily goal</CardTitle>
        <Target className={cn("h-4 w-4", done ? "text-hue-sage" : "text-hue-coral")} />
      </CardHeader>
      <CardContent className="flex items-center gap-3">
        <svg viewBox="0 0 60 60" className="h-14 w-14 shrink-0 -rotate-90" role="img" aria-label={`${today} of ${goal} answers today`}>
          <circle cx="30" cy="30" r={R} fill="none" className="stroke-muted" strokeWidth="6" />
          <circle
            cx="30"
            cy="30"
            r={R}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            className={done ? "stroke-hue-sage" : "stroke-hue-coral"}
            strokeDasharray={C}
            strokeDashoffset={C * (1 - Math.min(1, today / goal))}
            style={{ transition: "stroke-dashoffset 500ms ease" }}
          />
        </svg>
        <div className="min-w-0">
          <div className="text-3xl font-bold">
            {today}
            <span className="text-base font-medium text-muted-foreground"> / {goal}</span>
          </div>
          <p className="text-xs text-muted-foreground">{done ? "Goal reached today!" : "answers today"}</p>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Change daily goal"
                title="Change daily goal"
                className="absolute bottom-2 right-2 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition hover:bg-primary/10 hover:text-primary focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:opacity-0 sm:group-hover:opacity-100 data-[state=open]:opacity-100"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 space-y-3 p-3">
              <p className="text-sm font-medium">Answers per day</p>
              <div className="grid grid-cols-4 gap-2">
                {PRESETS.map((value) => (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={value === goal ? "default" : "outline"}
                    className="cursor-pointer px-0"
                    disabled={setGoal.isPending}
                    onClick={() => choose(value)}
                  >
                    {value}
                  </Button>
                ))}
              </div>
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const value = Math.round(Number(custom));
                  if (value >= 1 && value <= 500) choose(value);
                }}
              >
                <Input
                  type="number"
                  min={1}
                  max={500}
                  inputMode="numeric"
                  value={custom}
                  onChange={(event) => setCustom(event.target.value)}
                  placeholder="Custom (1–500)"
                  className="h-8"
                />
                <Button type="submit" size="sm" variant="secondary" className="cursor-pointer" disabled={setGoal.isPending || !custom}>
                  Set
                </Button>
              </form>
            </PopoverContent>
          </Popover>
        </div>
      </CardContent>
    </Card>
  );
}
