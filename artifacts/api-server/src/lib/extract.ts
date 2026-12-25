import { extractText, getDocumentProxy } from "unpdf";
import { FetchRefused, htmlToText, safeFetch } from "./safe-fetch";

export const MAX_CONTENT = 150_000;

export class ExtractError extends Error {}

/** Text of a PDF, whitespace tidied. */
export async function pdfToText(buf: Buffer) {
  if (buf.length < 8 || buf.subarray(0, 5).toString() !== "%PDF-") throw new ExtractError("That does not look like a PDF file.");
  let text: string;
  let pages: number;
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const r = await extractText(pdf, { mergePages: true });
    text = String(r.text);
    pages = r.totalPages;
  } catch {
    throw new ExtractError("Could not read that PDF.");
  }
  const clean = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").normalize("NFC").trim();
  if (clean.length < 20) throw new ExtractError("No text found. Scanned PDFs (pictures of pages) are not supported.");
  return { text: clean.slice(0, MAX_CONTENT), truncated: clean.length > MAX_CONTENT, pages };
}

/** Readable text of a public web page (SSRF-safe fetch). */
export async function pageToText(url: string) {
  try {
    const page = await safeFetch(url.trim());
    const type = page.contentType.toLowerCase();
    if (type.includes("pdf")) throw new ExtractError("That link is a PDF. Download it and upload the file instead.");
    if (type && !/text\/|html|xml/.test(type)) throw new ExtractError("That link is not a web page or text file.");
    const raw = page.body.toString("utf8");
    const { title, text } = /html|xml/.test(type) || /^\s*<(!doctype|html)/i.test(raw) ? htmlToText(raw) : { title: "", text: raw.normalize("NFC") };
    if (text.trim().length < 20) throw new ExtractError("No readable text found on that page.");
    return { url: page.finalUrl, title: title || new URL(page.finalUrl).hostname, text: text.slice(0, MAX_CONTENT), truncated: text.length > MAX_CONTENT };
  } catch (e) {
    if (e instanceof ExtractError) throw e;
    if (e instanceof FetchRefused) throw new ExtractError(e.message);
    throw new ExtractError("Could not load that page.");
  }
}
