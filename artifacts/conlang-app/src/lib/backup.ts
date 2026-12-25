/** Downloads every language the user owns (questions and reference) as one backup file. */
export async function downloadBackup(userId: string): Promise<number> {
  const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const list = await (await fetch(`${base}/api/languages`)).json();
  const mine = (list as { id: number; ownerId: string | null }[]).filter(l => l.ownerId === userId);
  const languages = [];
  for (const l of mine) {
    const res = await fetch(`${base}/api/languages/${l.id}/export`);
    if (!res.ok) throw new Error("export failed");
    languages.push(await res.json());
  }
  const file = new File(
    [JSON.stringify({ app: "fiolingo", version: 1, exportedAt: new Date().toISOString(), languages }, null, 2)],
    `fiolingo-backup-${new Date().toISOString().slice(0, 10)}.json`,
    { type: "application/json" },
  );
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return mine.length;
}
