import { useEffect } from "react";
import { getGetDailyGoalQueryKey, useGetDailyGoal } from "@workspace/api-client-react";
import { browserTimeZone } from "@/components/daily-goal";
import { loadReminder, markSent, reminderSupported, sentToday } from "@/lib/reminder";

/**
 * Shows a browser notification once a day, after the chosen time, if the daily goal is not met.
 * Works while Fiolingo is open in a tab; browsers can't wake a closed page without a push service.
 */
export function ReminderNotifier({ userId }: { userId: string }) {
  const params = { tz: browserTimeZone() };
  const { data } = useGetDailyGoal(params, {
    query: { queryKey: [...getGetDailyGoalQueryKey(params), userId], refetchInterval: 5 * 60_000 },
  });
  const goal = data?.dailyGoal ?? 20;
  const today = data?.today ?? 0;

  useEffect(() => {
    if (!data || !reminderSupported()) return;
    const check = () => {
      const r = loadReminder();
      if (!r.enabled || Notification.permission !== "granted" || sentToday() || today >= goal) return;
      const [h, m] = r.time.split(":").map(Number);
      const now = new Date();
      if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return;
      markSent();
      try {
        new Notification("Time for your daily practice", {
          body: `${goal - today} more answer${goal - today === 1 ? "" : "s"} to reach today's goal.`,
          icon: `${import.meta.env.BASE_URL}favicon.svg`,
        });
      } catch { /* ignore */ }
    };
    check();
    const t = setInterval(check, 60_000);
    return () => clearInterval(t);
  }, [data, goal, today]);

  return null;
}
