import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { BookText, Compass, Globe, PenLine, Play, Settings as SettingsIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const KEY = "fiolingo.tour.done";
export const TOUR_EVENT = "fiolingo:tour";
const isDone = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return true; } };
const markDone = () => { try { localStorage.setItem(KEY, "1"); } catch { /* not critical */ } };
export const openTour = () => window.dispatchEvent(new Event(TOUR_EVENT));

const STEPS = [
  { icon: Globe, title: "Languages are your workspace", text: "Create your own conlang or copy a public one from Discover. Each language holds its questions, dictionary, lessons and writing system.", href: "/languages", cta: "Open Languages" },
  { icon: PenLine, title: "Questions are the cards", text: "Add them one at a time, many at once, or from a CSV or Anki file. Group them into units to build a course path.", href: "/questions", cta: "Open Questions" },
  { icon: BookText, title: "The dictionary links it together", text: "Words you add show a hint when you hover them in a question, and you can add unknown ones on the spot.", href: null, cta: "" },
  { icon: Play, title: "Practice has one home", text: "Daily review comes first. Below it: mistakes, starred, mixed, unit by unit, by topic, or only some question types.", href: "/practice", cta: "Open Practice" },
  { icon: Compass, title: "Find help and friends later", text: "Search is the magnifier at the top left. Friends, badges and settings are in the menu under your name.", href: null, cta: "" },
  { icon: SettingsIcon, title: "Make it yours", text: "Pick light or dark, an accent colour, a daily goal and a reminder in Settings. You can replay this tour from the account menu.", href: "/settings", cta: "Open Settings" },
];

/** First-run tour. Opens once on the dashboard, and again whenever openTour() is called. */
export function Tour({ enabled }: { enabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [location, setLocation] = useLocation();

  useEffect(() => {
    const h = () => { setI(0); setOpen(true); };
    window.addEventListener(TOUR_EVENT, h);
    return () => window.removeEventListener(TOUR_EVENT, h);
  }, []);
  useEffect(() => {
    if (!enabled || location !== "/" || isDone()) return undefined;
    const t = setTimeout(() => { setI(0); setOpen(true); }, 600);
    return () => clearTimeout(t);
  }, [enabled, location]);

  const close = () => { markDone(); setOpen(false); };
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left sm:text-left">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary"><s.icon className="h-5 w-5" aria-hidden /></div>
          <DialogTitle className="font-serif text-xl">{s.title}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed">{s.text}</DialogDescription>
        </DialogHeader>
        {s.href && (
          <Button variant="outline" className="w-fit justify-self-start" onClick={() => { close(); setLocation(s.href!); }}>{s.cta}</Button>
        )}
        <div className="flex items-center justify-center gap-1.5" aria-hidden>
          {STEPS.map((_, n) => <span key={n} className={cn("h-1.5 rounded-full transition-all", n === i ? "w-5 bg-primary" : "w-1.5 bg-border")} />)}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={close}>{last ? "Close" : "Skip"}</Button>
          <div className="flex gap-2">
            {i > 0 && <Button variant="outline" onClick={() => setI(i - 1)}>Back</Button>}
            <Button onClick={() => (last ? close() : setI(i + 1))}>{last ? "Done" : "Next"}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
