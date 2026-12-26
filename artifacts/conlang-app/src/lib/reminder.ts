const KEY = "fiolingo.reminder";
const SENT = "fiolingo.reminder.sent";

export type Reminder = { enabled: boolean; time: string };

export function loadReminder(): Reminder {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && typeof v.time === "string") return { enabled: !!v.enabled, time: v.time };
  } catch { /* ignore */ }
  return { enabled: false, time: "19:00" };
}
export function saveReminder(r: Reminder) {
  try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* ignore */ }
}
export const reminderSupported = () => typeof Notification !== "undefined";
export function sentToday(): boolean {
  try { return localStorage.getItem(SENT) === new Date().toDateString(); } catch { return true; }
}
export function markSent() {
  try { localStorage.setItem(SENT, new Date().toDateString()); } catch { /* ignore */ }
}
