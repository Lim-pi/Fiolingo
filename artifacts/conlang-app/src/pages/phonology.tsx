import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { getGetLanguageQueryKey, useGetLanguage } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Illustration } from "@/components/illustration";

export interface Phonology { canEdit: boolean; consonants: string[]; vowels: string[]; extra: string[] }

const PLACES = ["Bilabial", "Labio-dental", "Dental", "Alveolar", "Post-alveolar", "Retroflex", "Palatal", "Velar", "Uvular", "Pharyngeal", "Glottal"];
// One row per manner; one cell per place, each cell a list of symbols (voiceless first).
const MANNERS: [string, string[][]][] = [
  ["Plosive", [["p", "b"], [], [], ["t", "d"], [], ["ʈ", "ɖ"], ["c", "ɟ"], ["k", "ɡ"], ["q", "ɢ"], [], ["ʔ"]]],
  ["Nasal", [["m"], ["ɱ"], [], ["n"], [], ["ɳ"], ["ɲ"], ["ŋ"], ["ɴ"], [], []]],
  ["Trill", [["ʙ"], [], [], ["r"], [], [], [], [], ["ʀ"], [], []]],
  ["Tap", [[], ["ⱱ"], [], ["ɾ"], [], ["ɽ"], [], [], [], [], []]],
  ["Fricative", [["ɸ", "β"], ["f", "v"], ["θ", "ð"], ["s", "z"], ["ʃ", "ʒ"], ["ʂ", "ʐ"], ["ç", "ʝ"], ["x", "ɣ"], ["χ", "ʁ"], ["ħ", "ʕ"], ["h", "ɦ"]]],
  ["Lateral fricative", [[], [], [], ["ɬ", "ɮ"], [], [], [], [], [], [], []]],
  ["Approximant", [[], ["ʋ"], [], ["ɹ"], [], ["ɻ"], ["j"], ["ɰ"], [], [], []]],
  ["Lateral approximant", [[], [], [], ["l"], [], ["ɭ"], ["ʎ"], ["ʟ"], [], [], []]],
];
const HEIGHTS = ["Close", "Near-close", "Close-mid", "Mid", "Open-mid", "Near-open", "Open"];
const BACKS = ["Front", "Central", "Back"];
const VOWELS: string[][][] = [
  [["i", "y"], ["ɨ", "ʉ"], ["ɯ", "u"]],
  [["ɪ", "ʏ"], [], ["ʊ"]],
  [["e", "ø"], ["ɘ", "ɵ"], ["ɤ", "o"]],
  [[], ["ə"], []],
  [["ɛ", "œ"], ["ɜ", "ɞ"], ["ʌ", "ɔ"]],
  [["æ"], ["ɐ"], []],
  [["a", "ɶ"], [], ["ɑ", "ɒ"]],
];
const EXTRA = ["w", "ʍ", "ɥ", "ɕ", "ʑ", "ɫ", "t͡s", "d͡z", "t͡ʃ", "d͡ʒ", "ʈ͡ʂ", "ɖ͡ʐ", "pʼ", "tʼ", "kʼ", "ɓ", "ɗ", "ʄ", "ɠ", "ʘ", "ǀ", "ǃ", "ǂ", "ǁ", "ː", "ʰ", "ʲ", "ʷ", "\u0303", "ˈ", "ˌ"];

function Sym({ s, on, editable, onClick }: { s: string; on: boolean; editable: boolean; onClick: () => void }) {
  const shown = s === "\u0303" ? "◌\u0303" : s;
  return (
    <button
      type="button"
      disabled={!editable}
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "h-8 min-w-8 rounded-full px-1.5 text-base transition-colors",
        on ? "bg-gradient-to-br from-primary to-grad-2 text-primary-foreground shadow-sm" : "text-muted-foreground/75",
        editable && !on && "hover:bg-accent hover:text-foreground",
        !editable && !on && "opacity-60",
      )}
    >
      {shown}
    </button>
  );
}

export function usePhonology(languageId: number) {
  return useQuery({ queryKey: ["phonology", languageId], queryFn: () => api<Phonology>(`/languages/${languageId}/phonology`), enabled: !isNaN(languageId) });
}

export default function PhonologyPage() {
  const params = useParams<{ id: string }>();
  const languageId = Number(params.id);
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: language } = useGetLanguage(languageId, { query: { enabled: !isNaN(languageId), queryKey: getGetLanguageQueryKey(languageId) } });
  const { data, isLoading } = usePhonology(languageId);
  const [cons, setCons] = useState<string[]>([]);
  const [vow, setVow] = useState<string[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (data && !dirty) { setCons(data.consonants); setVow(data.vowels); setExtra(data.extra); } }, [data, dirty]);

  const save = useMutation({
    mutationFn: () => api<Phonology>(`/languages/${languageId}/phonology`, { method: "PUT", body: { consonants: cons, vowels: vow, extra } }),
    onSuccess: (r) => { qc.setQueryData(["phonology", languageId], r); setDirty(false); toast({ title: "Sounds saved" }); },
    onError: (e) => toast({ title: e instanceof Error ? e.message : "Could not save", variant: "destructive" }),
  });

  if (isLoading || !language || !data) return <Layout><Skeleton className="h-40 w-full rounded-2xl" /></Layout>;
  const edit = data.canEdit;
  const toggle = (list: string[], set: (v: string[]) => void, s: string) => { set(list.includes(s) ? list.filter((x) => x !== s) : [...list, s]); setDirty(true); };
  const addCustom = () => {
    const items = custom.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
    if (items.length) { setExtra([...new Set([...extra, ...items])]); setDirty(true); }
    setCustom("");
  };
  const extraShown = [...EXTRA, ...extra.filter((x) => !EXTRA.includes(x))];
  const empty = cons.length + vow.length + extra.length === 0;

  return (
    <Layout>
      <div className="mx-auto max-w-4xl space-y-6">
        <Link href={`/languages/${language.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> {language.name}
        </Link>
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl font-bold tracking-tight">{language.name} sounds</h1>
            <p className="mt-2 text-muted-foreground">
              {edit ? "Tap the sounds your language uses. They become quick-insert buttons when you add pronunciations." : "The sounds this language uses."}
              {!empty && ` ${cons.length} consonants, ${vow.length} vowels.`}
            </p>
          </div>
          <Illustration name="wave" compact className="hidden h-16 w-16 sm:block" />
          {edit && <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending}>{save.isPending ? "Saving…" : "Save sounds"}</Button>}
        </header>

        <Card>
          <CardHeader><CardTitle className="text-lg">Consonants</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[46rem] border-separate border-spacing-y-1 text-center text-xs">
              <thead>
                <tr><th />{PLACES.map((p) => <th key={p} className="px-1 pb-1 font-normal text-muted-foreground">{p}</th>)}</tr>
              </thead>
              <tbody>
                {MANNERS.map(([manner, cells]) => (
                  <tr key={manner}>
                    <th className="whitespace-nowrap pr-2 text-left font-normal text-muted-foreground">{manner}</th>
                    {cells.map((syms, i) => (
                      <td key={i} className="border-l border-border/40 px-0.5">
                        <div className="flex flex-wrap justify-center">
                          {syms.map((s) => <Sym key={s} s={s} on={cons.includes(s)} editable={edit} onClick={() => toggle(cons, setCons, s)} />)}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">Vowels</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[24rem] border-separate border-spacing-y-1 text-center text-xs">
              <thead><tr><th />{BACKS.map((b) => <th key={b} className="px-1 pb-1 font-normal text-muted-foreground">{b}</th>)}</tr></thead>
              <tbody>
                {VOWELS.map((row, r) => (
                  <tr key={HEIGHTS[r]}>
                    <th className="whitespace-nowrap pr-2 text-left font-normal text-muted-foreground">{HEIGHTS[r]}</th>
                    {row.map((syms, i) => (
                      <td key={i} className="border-l border-border/40 px-0.5">
                        <div className="flex flex-wrap justify-center">
                          {syms.map((s) => <Sym key={s} s={s} on={vow.includes(s)} editable={edit} onClick={() => toggle(vow, setVow, s)} />)}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">Other sounds and marks</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap">
              {extraShown.map((s) => <Sym key={s} s={s} on={extra.includes(s)} editable={edit} onClick={() => toggle(extra, setExtra, s)} />)}
            </div>
            {edit && (
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addCustom(); }}>
                <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Add your own symbols, separated by spaces" aria-label="Add your own symbols" maxLength={80} />
                <Button type="submit" variant="outline">Add</Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
