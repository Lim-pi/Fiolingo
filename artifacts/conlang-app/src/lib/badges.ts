import { browserTimeZone } from "@/components/daily-goal";
import { api } from "@/lib/api";

export interface BadgeInfo {
  id: string;
  title: string;
  description: string;
  group: string;
  target: number;
  progress: number;
  earnedAt: string | null;
}
export interface BadgesResponse {
  newlyEarned: string[];
  badges: BadgeInfo[];
}

export const badgesKey = (userId?: string) => ["badges", userId ?? "anon"];
export const fetchBadges = () => api<BadgesResponse>(`/me/badges?tz=${encodeURIComponent(browserTimeZone())}`);

