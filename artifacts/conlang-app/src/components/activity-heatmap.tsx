import { cn } from "@/lib/utils";

type Day = { date: string; reviews: number };

const WEEKS = 26;
const LEVELS = ["bg-muted", "bg-primary/25", "bg-primary/45", "bg-primary/70", "bg-primary"];

/** GitHub-style grid of answers per day over the last half year (weeks run left to right). */
export function ActivityHeatmap({ history, today }: { history: Day[]; today: string }) {
  const counts = new Map(history.map((d) => [d.date, d.reviews]));
  const peak = Math.max(1, ...history.map((d) => d.reviews));
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / peak) * 4)));

  // Columns are Monday-first weeks, the last one containing today.
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const end = new Date(Date.UTC(y, m - 1, d));
  const weekday = (end.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - weekday - (WEEKS - 1) * 7);

  const weeks = Array.from({ length: WEEKS }, (_, w) =>
    Array.from({ length: 7 }, (_, r) => {
      const day = new Date(start);
      day.setUTCDate(start.getUTCDate() + w * 7 + r);
      const key = day.toISOString().slice(0, 10);
      return { key, future: day > end, count: counts.get(key) ?? 0 };
    }),
  );

  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex w-max gap-[3px]" role="img" aria-label="Answers per day over the last 26 weeks">
        {weeks.map((week, w) => (
          <div key={w} className="flex flex-col gap-[3px]">
            {week.map((cell) => (
              <div
                key={cell.key}
                title={cell.future ? undefined : `${cell.key}: ${cell.count} answers`}
                className={cn("h-3 w-3 rounded-[3px]", cell.future ? "opacity-0" : LEVELS[level(cell.count)])}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
        Less
        {LEVELS.map((c) => (
          <span key={c} className={cn("h-2.5 w-2.5 rounded-[2px]", c)} />
        ))}
        More
      </div>
    </div>
  );
}
