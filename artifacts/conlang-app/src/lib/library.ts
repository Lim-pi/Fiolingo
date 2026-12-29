import { api } from "@/lib/api";
import { uploadToStorage } from "@/lib/upload";

const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");

export type LibraryKind = "note" | "link" | "pdf" | "image" | "audio" | "font" | "file";
export interface LibraryItem {
  key: string;
  id: number | null;
  kind: LibraryKind;
  title: string;
  url: string | null;
  objectPath: string | null;
  contentType: string | null;
  size: number | null;
  chars: number;
  saved: boolean;
  folderId: number | null;
  createdAt: string;
}
export interface LibraryFolder { id: number; name: string }
export interface LibraryResponse {
  items: LibraryItem[];
  folders: LibraryFolder[];
  usedBytes: number;
  quotaBytes: number;
}
export const libraryKey = ["library"];
export const fetchLibrary = () => api<LibraryResponse>("/library");
export const fileUrl = (objectPath: string) => `${base}/api/storage${objectPath}`;

const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  avif: "image/avif", svg: "image/svg+xml", mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg",
  opus: "audio/ogg", wav: "audio/wav", flac: "audio/flac", webm: "audio/webm",
};
export const guessType = (f: File) => (f.type || FILE_TYPES[f.name.split(".").pop()?.toLowerCase() ?? ""] || "").toLowerCase();

export const formatSize = (n: number | null) =>
  n == null ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

/** Read a text file whatever its encoding: UTF-8/16, else Windows-1252. */
export async function readTextFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const b = new Uint8Array(buf);
  let text: string;
  if (b[0] === 0xff && b[1] === 0xfe) text = new TextDecoder("utf-16le").decode(buf);
  else if (b[0] === 0xfe && b[1] === 0xff) text = new TextDecoder("utf-16be").decode(buf);
  else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder("windows-1252").decode(buf);
    }
  }
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").normalize("NFC");
}

/** Add one local file to the library. Returns a short note for the person if something was skipped. */
export async function addFileToLibrary(file: File): Promise<string | null> {
  const type = guessType(file);
  if (/^text\//.test(type) || /\.(txt|md)$/i.test(file.name)) {
    if (file.size > 600_000) throw new Error(`${file.name} is too large for a note (about 150,000 characters at most).`);
    const content = (await readTextFile(file)).slice(0, 150000);
    await api("/library", { method: "POST", body: { kind: "note", title: file.name.replace(/\.[^.]+$/, ""), content } });
    return null;
  }
  if (!type || type.startsWith("font/")) throw new Error(`${file.name}: this file type is not supported.`);
  let content: string | undefined;
  let note: string | null = null;
  if (type === "application/pdf") {
    const res = await fetch(`${base}/api/library/extract-pdf`, { method: "POST", credentials: "same-origin", headers: { "content-type": type }, body: file });
    const data = await res.json().catch(() => ({}));
    if (res.ok) content = data.text;
    else note = `${file.name}: saved, but no text could be read from it (${(data as { error?: string }).error ?? "unknown"}).`;
  }
  const objectPath = await uploadToStorage(file, type);
  await api("/library/files", { method: "POST", body: { objectPath, title: file.name.replace(/\.[^.]+$/, ""), content } });
  return note;
}
