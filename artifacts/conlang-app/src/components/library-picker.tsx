import { useState } from "react";
import { AudioClip } from "@/components/audio-clip";
import { useQuery } from "@tanstack/react-query";
import { AudioLines, LibraryBig } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchLibrary, fileUrl, formatSize, libraryKey } from "@/lib/library";

/** A button that lets the person reuse a picture or recording they already have in their library. */
export function LibraryFilePicker({
  kind,
  onPick,
  disabled,
  size,
  className,
  label = "From library",
}: {
  kind: "image" | "audio";
  onPick: (objectPath: string) => void;
  disabled?: boolean;
  size?: "sm" | "default";
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: libraryKey, queryFn: fetchLibrary, enabled: open, refetchOnMount: "always" });
  const items = (data?.items ?? []).filter((i) => i.kind === kind && i.objectPath);
  return (
    <>
      <Button type="button" variant="outline" size={size} className={className} disabled={disabled} onClick={() => setOpen(true)}>
        <LibraryBig className="mr-2 h-4 w-4" />
        {label}
      </Button>
      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Choose {kind === "image" ? "a picture" : "a recording"} from your library</DialogTitle>
              <DialogDescription>New files are added to your library automatically when you upload them.</DialogDescription>
            </DialogHeader>
            <div className="max-h-96 overflow-y-auto">
              {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Loading&hellip;</p>}
              {!isLoading && items.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nothing here yet. Upload a file first and it will appear here.</p>}
              {kind === "image" ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {items.map((i) => (
                    <button
                      key={i.key}
                      type="button"
                      title={i.title}
                      onClick={() => {
                        onPick(i.objectPath!);
                        setOpen(false);
                      }}
                      className="group cursor-pointer overflow-hidden rounded-lg border text-left hover:border-primary"
                    >
                      <img src={fileUrl(i.objectPath!)} alt={i.title} loading="lazy" className="aspect-square w-full bg-muted object-cover" />
                      <span className="block truncate px-2 py-1 text-xs text-muted-foreground group-hover:text-foreground">{i.title}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <ul className="space-y-1">
                  {items.map((i) => (
                    <li key={i.key} className="flex items-center gap-3 rounded-lg border p-2">
                      <AudioLines className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{i.title}</p>
                        <div className="mt-2"><AudioClip src={fileUrl(i.objectPath!)} label={i.title} compact /></div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          onPick(i.objectPath!);
                          setOpen(false);
                        }}
                      >
                        Use
                      </Button>
                      <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{formatSize(i.size)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
