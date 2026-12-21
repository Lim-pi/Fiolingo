import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetDailyGoalQueryKey, useGetDailyGoal, useSetDailyGoal } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Check, Target } from "lucide-react";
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
        },
      },
    );

  return (
    <Card className={cn("border-l-4 shadow-sm", done ? "border-l-emerald-500" : "border-l-primary")}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">Daily goal</CardTitle>
        <Target className={cn("h-4 w-4", done ? "text-emerald-500" : "text-primary")} />
      </CardHeader>
      <CardContent className="flex items-center gap-4">
        <svg viewBox="0 0 60 60" className="h-16 w-16 shrink-0 -rotate-90" role="img" aria-label={`${today} of ${goal} answers today`}>
          <circle cx="30" cy="30" r={R} fill="none" className="stroke-muted" strokeWidth="6" />
          <circle
            cx="30"
            cy="30"
            r={R}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            className={done ? "stroke-emerald-500" : "stroke-primary"}
            strokeDasharray={C}
            strokeDashoffset={C * (1 - Math.min(1, today / goal))}
            style={{ transition: "stroke-dashoffset 500ms ease" }}
          />
        </svg>
        <div className="min-w-0">
          <div className="text-3xl font-bold tabular-nums">
            {today}
            <span className="text-base font-medium text-muted-foreground"> / {goal}</span>
          </div>
          <p className="text-xs text-muted-foreground">{done ? "Goal reached today!" : "answers today"}</p>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <button type="button" className="mt-1 text-xs text-primary hover:underline">Change goal</button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-56 space-y-2 p-3">
              <p className="text-sm font-medium">Answers per day</p>
              <div className="grid grid-cols-4 gap-2">
                {PRESETS.map((value) => (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={value === goal ? "default" : "outline"}
                    disabled={setGoal.isPending}
                    onClick={() => choose(value)}
                  >
                    {value === goal && <Check className="mr-1 h-3 w-3" />}
                    {value}
                  </Button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </CardContent>
    </Card>
  );
}
