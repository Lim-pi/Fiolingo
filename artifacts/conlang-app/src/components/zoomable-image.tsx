import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type ZoomableImageProps = {
  src: string;
  alt: string;
  className?: string;
  imageClassName?: string;
};

export function ZoomableImage({
  src,
  alt,
  className,
  imageClassName,
}: ZoomableImageProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`Enlarge image: ${alt || "question image"}`}
          className={cn(
            "group block cursor-zoom-in rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            className,
          )}
        >
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            className={cn("transition-opacity group-hover:opacity-90", imageClassName)}
          />
        </button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-6xl border-0 bg-transparent p-0 shadow-none [&>button]:right-2 [&>button]:top-2 [&>button]:z-10 [&>button]:rounded-full [&>button]:bg-black/65 [&>button]:p-2 [&>button]:text-white [&>button]:opacity-100 [&>button]:hover:bg-black/80">
        <DialogTitle className="sr-only">{alt || "Enlarged question image"}</DialogTitle>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          className="mx-auto max-h-[85vh] max-w-full rounded-lg object-contain"
        />
      </DialogContent>
    </Dialog>
  );
}
