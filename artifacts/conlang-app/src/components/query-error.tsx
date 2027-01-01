import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown when loading something failed, with a way to try again. */
export function QueryError({ onRetry, what = "this" }: { onRetry?: () => void; what?: string }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-dashed p-8 text-center">
      <TriangleAlert className="h-7 w-7 text-muted-foreground" />
      <div>
        <p className="font-medium">Couldn&rsquo;t load {what}</p>
        <p className="mt-1 text-sm text-muted-foreground">Check your connection. The server may also be waking up, which can take up to a minute.</p>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
