import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

/** Shown on a copied language when its original has gained questions since the copy. */
export function SyncBanner({ languageId }: { languageId: number }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const key = ["sync-status", languageId];
  const { data } = useQuery({ queryKey: key, queryFn: () => api<{ available: number; sourceName: string | null }>(`/languages/${languageId}/sync-status`) });
  const sync = useMutation({
    mutationFn: () => api<{ added: number }>(`/languages/${languageId}/sync`, { method: "POST" }),
    onSuccess: (r) => {
      toast({ title: `Added ${r.added} new question${r.added === 1 ? "" : "s"}` });
      qc.invalidateQueries();
    },
    onError: (e: Error) => toast({ title: "Could not sync", description: e.message, variant: "destructive" }),
  });
  if (!data || data.available === 0) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
      <RefreshCw className="h-4 w-4 text-primary" aria-hidden />
      <span className="flex-1 basis-56">
        {data.available} new question{data.available === 1 ? "" : "s"} in the original{data.sourceName ? ` (${data.sourceName})` : ""}. Your own questions and progress stay untouched.
      </span>
      <Button size="sm" onClick={() => sync.mutate()} disabled={sync.isPending}>{sync.isPending ? "Adding…" : "Add them"}</Button>
    </div>
  );
}
