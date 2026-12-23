import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@workspace/auth-web";
import { useToast } from "@/hooks/use-toast";
import { badgesKey, fetchBadges } from "@/lib/badges";

const announced = new Set<string>();

/** Checks for new badges whenever a page opens and announces each one once. */
export function BadgeToaster() {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const { data } = useQuery({
    queryKey: badgesKey(user?.id),
    queryFn: fetchBadges,
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
  useEffect(() => {
    if (!data) return;
    for (const id of data.newlyEarned) {
      if (announced.has(id)) continue;
      announced.add(id);
      const b = data.badges.find((x) => x.id === id);
      if (b) toast({ title: `Badge earned: ${b.title}`, description: b.description });
    }
  }, [data, toast]);
  return null;
}
