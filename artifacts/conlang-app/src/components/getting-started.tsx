import { useState } from "react";
import { Link } from "wouter";
import { Compass, PencilLine, PlayCircle, X } from "lucide-react";
import { Illustration } from "@/components/illustration";
import { Button } from "@/components/ui/button";

const KEY = "fiolingo.gettingStarted.dismissed";
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

/** A short first-run guide, shown while the user has no questions yet. */
export function GettingStarted() {
  const [hidden, setHidden] = useState(read);
  if (hidden) return null;
  const steps = [
    { icon: Compass, title: "Get a language", text: "Browse public languages and add one to your workspace, or create your own.", href: "/discover", cta: "Discover" },
    { icon: PencilLine, title: "Add questions", text: "Write flashcards, fill-in-the-blank, tables and more. You can bulk-add many at once, or draft them with AI.", href: "/questions/new", cta: "New question" },
    { icon: PlayCircle, title: "Practise a little each day", text: "Questions come back when you are about to forget them. Set a daily goal and a reminder in Settings.", href: "/practice", cta: "Practise" },
  ];
  return (
    <section aria-labelledby="gs-title" className="relative rounded-xl border border-primary/30 bg-primary/5 p-5">
      <button
        type="button"
        aria-label="Hide the getting started guide"
        className="absolute right-3 top-3 cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-background hover:text-foreground"
        onClick={() => { setHidden(true); try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ } }}
      >
        <X className="h-4 w-4" />
      </button>
      <Illustration name="sprout" className="absolute right-12 top-3 hidden h-20 md:block" />
      <h2 id="gs-title" className="font-serif text-xl font-semibold">Welcome to Fiolingo</h2>
      <p className="mt-1 text-sm text-muted-foreground">Three steps to get going:</p>
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-col rounded-lg border bg-background p-4">
            <span className="flex items-center gap-2 font-medium"><s.icon className="h-4 w-4 text-primary" aria-hidden /> {i + 1}. {s.title}</span>
            <p className="mt-1.5 flex-1 text-sm text-muted-foreground">{s.text}</p>
            <Button asChild size="sm" variant="outline" className="mt-3 self-start"><Link href={s.href}>{s.cta}</Link></Button>
          </li>
        ))}
      </ol>
    </section>
  );
}
