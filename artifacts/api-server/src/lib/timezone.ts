/** Accepts an IANA time zone from a query string, falling back to UTC. */
export function parseTimeZone(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 64) return "UTC";
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

/** Calendar date (YYYY-MM-DD) of `date` in the given time zone. */
export function localDate(timeZone: string, date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** The last `count` calendar dates in the time zone, oldest first, ending today. */
export function lastLocalDates(timeZone: string, count: number): string[] {
  const [y, m, d] = localDate(timeZone).split("-").map(Number) as [number, number, number];
  return Array.from({ length: count }, (_, i) => {
    const day = new Date(Date.UTC(y, m - 1, d - (count - 1 - i)));
    return day.toISOString().slice(0, 10);
  });
}
