import { useEffect, useState } from "react";
import { Illustration } from "@/components/illustration";
import { useTheme } from "next-themes";
import { Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@workspace/auth-web";
import { getListLanguagesQueryKey, useListLanguages, useUpdateLanguage } from "@workspace/api-client-react";
import { Monitor, Moon, Sun, Download, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { Layout } from "@/components/layout";
import { AiKeyCard } from "@/components/ai-key-card";
import { useConfirm } from "@/components/confirm-dialog";
import { HIDDEN_KEY, readHidden } from "@/components/special-chars-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { downloadBackup } from "@/lib/backup";
import { setWordHints, wordHintsOn } from "@/lib/words";
import { ACCENTS, readAccent, saveAccent, type AccentId } from "@/lib/accent";
import { loadReminder, reminderSupported, saveReminder } from "@/lib/reminder";

interface Privacy {
  profilePublic: boolean;
  allowFriendRequests: boolean;
  shareActivity: boolean;
  friendCode: string;
}

function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current = mounted ? theme ?? "system" : "system";
  const opts = [
    { v: "system", label: "System", Icon: Monitor },
    { v: "light", label: "Light", Icon: Sun },
    { v: "dark", label: "Dark", Icon: Moon },
  ];
  return (
    <div role="radiogroup" aria-label="Theme" className="flex flex-wrap gap-2">
      {opts.map(({ v, label, Icon }) => (
        <Button key={v} type="button" role="radio" aria-checked={current === v} variant={current === v ? "default" : "outline"} size="sm" onClick={() => setTheme(v)} data-testid={`theme-${v}`}>
          <Icon className="w-4 h-4 mr-2" />{label}
        </Button>
      ))}
    </div>
  );
}

function AccentPicker() {
  const [accent, setAccent] = useState<AccentId>(readAccent);
  return (
    <div role="radiogroup" aria-label="Accent colour" className="flex flex-wrap gap-3">
      {ACCENTS.map((a) => (
        <button
          key={a.id}
          type="button"
          role="radio"
          aria-checked={accent === a.id}
          aria-label={a.label}
          title={a.label}
          onClick={() => { setAccent(a.id); saveAccent(a.id); }}
          data-testid={`accent-${a.id}`}
          className={`h-9 w-9 rounded-full border-2 transition-shadow ${accent === a.id ? "ring-2 ring-offset-2 ring-offset-background ring-foreground border-background" : "border-transparent"}`}
          style={{ background: a.swatch }}
        />
      ))}
    </div>
  );
}

function Row({ id, title, children, on, onChange, disabled }: { id: string; title: string; children: React.ReactNode; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-sm font-medium">{title}</Label>
        <p className="mt-1 text-sm text-muted-foreground">{children}</p>
      </div>
      <Switch id={id} checked={on} onCheckedChange={onChange} disabled={disabled} className="mt-0.5 shrink-0" />
    </div>
  );
}

function Section({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-5 sm:p-6">
        <h2 className="font-semibold">{title}</h2>
        {intro && <p className="mt-1 text-sm text-muted-foreground">{intro}</p>}
        <div className="mt-2 divide-y">{children}</div>
      </CardContent>
    </Card>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const [typed, setTyped] = useState("");
  const del = useMutation({
    mutationFn: () => api("/me", { method: "DELETE", body: { confirm: "DELETE" } }),
    onSuccess: () => {
      window.location.assign("/");
    },
    onError: (e) => toast({ title: e instanceof Error ? e.message : "Could not delete the account", variant: "destructive" }),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && !del.isPending && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Delete your account?</DialogTitle>
          <DialogDescription>
            This permanently deletes your languages, questions, progress, badges, friends, library and uploaded files. It cannot be undone. Copies other people made of your public languages stay theirs.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="del-confirm">Type DELETE to confirm</Label>
          <Input id="del-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" />
          <p className="text-xs text-muted-foreground">Tip: download a backup first. It&rsquo;s in &ldquo;Your data&rdquo; above.</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={del.isPending}>Cancel</Button>
          <Button variant="destructive" disabled={typed !== "DELETE" || del.isPending} onClick={() => del.mutate()}>
            {del.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Delete everything
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function SettingsPage() {
  const { user, isAuthenticated, isLoading, login } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [hideChars, setHideChars] = useState(readHidden);
  const [hints, setHints] = useState(wordHintsOn);
  const { data: emailPrefs } = useQuery({ queryKey: ["email-prefs"], queryFn: () => api<{ weeklyEmail: boolean; available: boolean; hasEmail: boolean }>("/me/email"), enabled: isAuthenticated });
  const setWeeklyEmail = useMutation({
    mutationFn: (v: boolean) => api("/me/email", { method: "PUT", body: { weeklyEmail: v, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["email-prefs"] }),
    onError: (e: Error) => toast({ title: "Could not save", description: e.message, variant: "destructive" }),
  });
  const [reminder, setReminder] = useState(loadReminder);
  const updateReminder = async (next: { enabled?: boolean; time?: string }) => {
    const merged = { ...reminder, ...next };
    if (next.enabled && Notification.permission !== "granted") {
      const p = await Notification.requestPermission();
      if (p !== "granted") {
        toast({ title: "Notifications are blocked", description: "Allow notifications for this site in your browser settings, then try again.", variant: "destructive" });
        return;
      }
    }
    setReminder(merged);
    saveReminder(merged);
  };
  const [backingUp, setBackingUp] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const privacyKey = ["privacy", user?.id];
  const { data: privacy } = useQuery({ queryKey: privacyKey, queryFn: () => api<Privacy>("/me/privacy"), enabled: isAuthenticated });
  const { data: languages } = useListLanguages();
  const mine = (languages ?? []).filter((l) => l.ownerId === user?.id);
  const updateLanguage = useUpdateLanguage();

  const fail = (e: unknown) => toast({ title: e instanceof Error ? e.message : "Something went wrong", variant: "destructive" });
  const patchPrivacy = useMutation({
    mutationFn: (body: { profilePublic?: boolean }) => api("/me/privacy", { method: "PUT", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: privacyKey }),
    onError: fail,
  });
  const patchFriends = useMutation({
    mutationFn: (body: { shareActivity?: boolean; allowRequests?: boolean; resetCode?: boolean }) => api("/friends/settings", { method: "PUT", body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: privacyKey });
      qc.invalidateQueries({ queryKey: ["friends"] });
    },
    onError: fail,
  });
  const setLang = (id: number, data: { isPublic?: boolean; shareWithFriends?: boolean; aiEnabled?: boolean }) =>
    updateLanguage.mutate(
      { id, data },
      { onSuccess: () => qc.invalidateQueries({ queryKey: getListLanguagesQueryKey() }), onError: fail },
    );

  const setHidden = (hidden: boolean) => {
    setHideChars(hidden);
    try {
      localStorage.setItem(HIDDEN_KEY, hidden ? "1" : "0");
    } catch {
      // The choice just will not be remembered.
    }
  };

  const backup = async () => {
    if (!user) return;
    setBackingUp(true);
    try {
      const n = await downloadBackup(user.id);
      toast({ title: "Backup downloaded", description: `${n} language${n === 1 ? "" : "s"} saved.` });
    } catch {
      toast({ title: "Backup failed", variant: "destructive" });
    } finally {
      setBackingUp(false);
    }
  };

  if (!isLoading && !isAuthenticated) {
    return (
      <Layout>
        <div className="mx-auto max-w-md space-y-4 py-16 text-center">
          <h1 className="font-serif text-3xl font-bold">Settings</h1>
          <p className="text-muted-foreground">Sign in to manage your privacy, AI help and data.</p>
          <Button onClick={() => login("/settings")}>Sign in</Button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <h1 className="font-serif text-3xl font-bold tracking-tight">Settings</h1>
          <p className="mt-2 text-muted-foreground">Privacy, AI help, your data and preferences. Changes save as you make them.</p>
        </header>

        <Section title="Privacy" intro="You decide what others can see. Your email and progress are never shown to anyone.">
          <Row id="profile-public" title="Public profile page" on={privacy?.profilePublic ?? true} disabled={!privacy} onChange={(v) => patchPrivacy.mutate({ profilePublic: v })}>
            Shows your first name, last initial, photo and public languages at your profile link. <Link href={user ? `/u/${user.id}` : "/"} className="underline">View it</Link>. Turning it off hides the page, but public languages stay reachable by their own links.
          </Row>
          <Row id="friend-requests" title="Allow friend requests" on={privacy?.allowFriendRequests ?? true} disabled={!privacy} onChange={(v) => patchFriends.mutate({ allowRequests: v })}>
            When off, your friend code stops working for new requests. Existing friends stay.
          </Row>
          <Row id="share-activity" title="Share my activity with friends" on={privacy?.shareActivity ?? true} disabled={!privacy} onChange={(v) => patchFriends.mutate({ shareActivity: v })}>
            Friends see your weekly XP, streak and badges. Off means you are listed without numbers and don&rsquo;t appear on the leaderboard.
          </Row>
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="text-sm font-medium">Your friend code</p>
              <p className="mt-1 font-mono text-sm tracking-widest">{privacy?.friendCode ?? "\u2026"}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={!privacy || patchFriends.isPending}
              onClick={async () => {
                if (await confirm({ title: "Make a new friend code?", description: "The old code stops working. Existing friends are not affected.", confirmLabel: "Make new code" })) patchFriends.mutate({ resetCode: true });
              }}
            >
              <RefreshCw className="mr-2 h-3.5 w-3.5" />New code
            </Button>
          </div>
        </Section>

        <Section title="Your languages" intro="Public languages can be viewed and copied by anyone with the link; “Friends” lets only your accepted friends see and copy a private language. AI help sends a language's reference and questions to the AI provider.">
          {mine.length === 0 && <p className="py-3 text-sm text-muted-foreground">You haven&rsquo;t made a language yet.</p>}
          {mine.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
              <Link href={`/languages/${l.id}`} className="min-w-0 flex-1 basis-40 truncate text-sm font-medium hover:underline">{l.name}</Link>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Switch checked={!!l.isPublic} onCheckedChange={(v) => setLang(l.id, { isPublic: v })} aria-label={`${l.name} is public`} />
                {l.isPublic ? "Public" : "Private"}
              </label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Switch checked={!!l.isPublic || !!l.shareWithFriends} disabled={!!l.isPublic} onCheckedChange={(v) => setLang(l.id, { shareWithFriends: v })} aria-label={`Share ${l.name} with friends`} title={l.isPublic ? "Public languages are already visible to friends" : undefined} />
                Friends
              </label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Switch checked={!!l.aiEnabled} onCheckedChange={(v) => setLang(l.id, { aiEnabled: v })} aria-label={`AI help for ${l.name}`} />
                AI help
              </label>
            </div>
          ))}
        </Section>

        <AiKeyCard />

        <Section title="Practice">
          <Row id="hide-chars" title="Hide the special-letter buttons" on={hideChars} onChange={setHidden}>
            Keeps answer screens tidy if you type those letters with your keyboard. You can still show them from the practice screen. Kept in this browser only.
          </Row>
          <Row id="word-hints" title="Word hints in questions" on={hints} onChange={(v) => { setHints(v); setWordHints(v); }}>
            Hover or tap a word from the language&rsquo;s word list to see its meaning, pronunciation and audio. Kept in this browser only.
          </Row>
        </Section>

        <Section title="Appearance" intro="Light, dark or your device's setting, plus an accent colour. Kept in this browser.">
          <div className="space-y-4 py-2">
            <ThemePicker />
            <AccentPicker />
          </div>
        </Section>

        <Section title="Weekly email" intro="A short summary of your week by email, sent on Sundays only if you practised. It goes to the address on your sign-in account, and every email has an unsubscribe link.">
          <Row
            id="weekly-email"
            title="Email me my week"
            on={!!emailPrefs?.weeklyEmail}
            onChange={(v) => setWeeklyEmail.mutate(v)}
            disabled={!emailPrefs?.available || !emailPrefs?.hasEmail || setWeeklyEmail.isPending}
          >
            {!emailPrefs?.available ? "Email is not set up on this server yet." : !emailPrefs?.hasEmail ? "Your sign-in account has no email address." : "Practice totals, accuracy, XP and your trickiest questions."}
          </Row>
        </Section>

        {reminderSupported() && (
          <Section title="Daily reminder" intro="A browser notification if you haven't reached your daily goal by the time you choose. It appears while Fiolingo is open in a tab, and is kept in this browser only.">
            <Illustration name="bell" className="mb-0 mt-1 h-24" />
            <Row id="reminder" title="Remind me to practice" on={reminder.enabled} onChange={(v) => updateReminder({ enabled: v })}>
              Needs your browser's permission to show notifications.
            </Row>
            {reminder.enabled && (
              <div className="flex items-center gap-3 py-3">
                <Label htmlFor="reminder-time" className="text-sm">Remind me after</Label>
                <Input id="reminder-time" type="time" className="w-32" value={reminder.time} onChange={(e) => e.target.value && updateReminder({ time: e.target.value })} />
              </div>
            )}
          </Section>
        )}

        <Section title="Your data" intro="Languages, questions and references as one file. Load it again with Import on the Languages page. Pictures and audio are not included, only links to them.">
          <div className="py-3">
            <Button variant="outline" disabled={backingUp} onClick={backup}>
              {backingUp ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Download backup
            </Button>
          </div>
        </Section>

        <Card className="border-destructive/40">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-3">
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              <div>
                <h2 className="font-semibold">Delete account</h2>
                <p className="mt-1 text-sm text-muted-foreground">Permanently remove your account and everything in it. Download a backup first if you might want your languages later.</p>
              </div>
            </div>
            <Button variant="destructive" className="shrink-0" onClick={() => setDeleting(true)}>Delete account</Button>
          </CardContent>
        </Card>
      </div>
      {deleting && <DeleteAccount onClose={() => setDeleting(false)} />}
      {confirmDialog}
    </Layout>
  );
}
