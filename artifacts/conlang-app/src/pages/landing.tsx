import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/brand-mark";
import { Illustration, type IllustrationName } from "@/components/illustration";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return (
    <Button variant="ghost" size="icon" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={() => setTheme(dark ? "light" : "dark")}>
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}

const FEATURES: { art: IllustrationName; title: string; text: string }[] = [
  { art: "cards", title: "Spaced repetition", text: "Type the answer, fill the blank, order words, complete paradigm tables. Cards you miss come back sooner." },
  { art: "blocks", title: "A real dictionary", text: "Words with senses, parts of speech, IPA and variants. Import and export CSV or FLEx (LIFT) files." },
  { art: "pen", title: "Writing systems", text: "Teach your own script: glyphs, readings, custom fonts and drawn characters, with drills for each." },
  { art: "wave", title: "Sounds and speaking", text: "Map out your consonants and vowels, attach audio to words and practise saying them out loud." },
  { art: "globe", title: "Share and discover", text: "Keep a language private, publish it, or copy someone else’s course to learn from." },
  { art: "medal", title: "Progress you can see", text: "Streaks, XP, badges, a daily goal and a heatmap of every day you practised." },
];

const STEPS = [
  { n: "1", title: "Add your language", text: "Start from scratch, paste a word list or import from Anki, CSV or FLEx." },
  { n: "2", title: "Practise a little each day", text: "Short sessions choose what you are about to forget." },
  { n: "3", title: "Watch it stick", text: "Units, badges and stats show how much of the language you know." },
];

export default function LandingPage() {
  return (
    <div className="practice-bg rings-deco rings-bl min-h-screen text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark className="h-9 w-9" />
          <span className="font-serif text-2xl font-bold tracking-tight">Fiolingo</span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="outline"><Link href="/login">Sign in</Link></Button>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-8 sm:px-6 md:grid-cols-[1.1fr_0.9fr] md:pt-16">
          <div className="text-center md:text-left">
            <h1 className="font-serif text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              Practise any language you can imagine
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground md:mx-0">
              Fiolingo is a spaced-repetition trainer made for constructed languages. Build a course for your own conlang, or learn one that someone else has shared.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3 md:justify-start">
              <Button asChild size="lg" className="btn-glow"><Link href="/login">Get started, it’s free</Link></Button>
              <Button asChild size="lg" variant="outline"><a href="#how">How it works</a></Button>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-sm">
            <div className="rings-corner rounded-[2rem] border bg-card/70 p-6 shadow-lg sm:p-8">
              <Illustration name="globe" className="mb-2 h-44 sm:h-52" />
              <div className="mt-2 space-y-2 text-center">
                <p className="font-serif text-xl font-semibold">Fiolingo</p>
                <p className="text-sm text-muted-foreground">Questions, dictionary, script and sounds in one place.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6" aria-labelledby="features-h">
          <h2 id="features-h" className="text-center font-serif text-3xl font-bold tracking-tight">Made for conlangers</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">Everything a language needs, not just flashcards.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rings-corner rounded-2xl border bg-card/80 p-5 shadow-sm transition-shadow hover:shadow-md">
                <Illustration name={f.art} compact className="h-16 w-16" />
                <h3 className="mt-3 text-lg font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="how" className="mx-auto max-w-4xl scroll-mt-8 px-4 py-14 sm:px-6" aria-labelledby="how-h">
          <h2 id="how-h" className="text-center font-serif text-3xl font-bold tracking-tight">How it works</h2>
          <ol className="mt-10 grid gap-4 sm:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-2xl border bg-card/70 p-5 text-center">
                <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-primary to-grad-2 font-semibold text-primary-foreground shadow-sm">{s.n}</span>
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-4xl px-4 pb-20 pt-6 sm:px-6">
          <div className="rings-corner overflow-hidden rounded-[2rem] border bg-gradient-to-br from-primary/10 to-grad-2/10 p-8 text-center sm:p-12">
            <Illustration name="sprout" className="mb-2 h-28" />
            <h2 className="font-serif text-3xl font-bold tracking-tight">Ready to start?</h2>
            <p className="mx-auto mt-2 max-w-md text-muted-foreground">Sign in with GitHub or Google and your first language is a minute away.</p>
            <Button asChild size="lg" className="btn-glow mt-6"><Link href="/login">Get started</Link></Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60 px-4 py-6 text-center text-xs text-muted-foreground">
        <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
        <span className="mx-3">·</span>
        <Link href="/terms" className="hover:text-foreground">Terms</Link>
      </footer>
    </div>
  );
}
