/** Upload a file to object storage (request URL, PUT the bytes, finalize); returns its storage path. */
export async function uploadToStorage(file: File, contentType: string): Promise<string> {
  const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const request = await fetch(`${base}/api/storage/uploads/request-url`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: file.name, size: file.size, contentType }),
  });
  if (!request.ok) {
    throw new Error(request.status === 401 ? "Sign-in expired. Please sign in and try again." : "Could not prepare the upload.");
  }
  const { uploadURL, objectPath } = (await request.json()) as { uploadURL: string; objectPath: string };
  const uploaded = await fetch(uploadURL, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!uploaded.ok) throw new Error("The file could not be uploaded.");
  const finalized = await fetch(`${base}/api/storage/uploads/finalize`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ objectPath }),
  });
  if (!finalized.ok) throw new Error("The upload could not be finalized.");
  return ((await finalized.json()) as { imagePath: string }).imagePath;
}

export const IMAGE_TYPES = new Set(["image/avif", "image/gif", "image/jpeg", "image/png", "image/svg+xml", "image/webp"]);
