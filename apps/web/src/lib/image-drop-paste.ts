import { apiFetch } from "@/lib/api";

export type MediaFolder = "products" | "categories" | "logos" | "general";

export function isLocalMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith("/api/media/") ||
    trimmed.startsWith("/storage/") ||
    trimmed.startsWith("data:image/")
  );
}

export function isRemoteHttpUrl(url: string): boolean {
  return /^https?:\/\/\S+/i.test(url.trim());
}

/**
 * Extracts an image File from a ClipboardEvent or DragEvent DataTransfer.
 */
export function extractImageFileFromTransfer(
  data: DataTransfer | null | undefined,
): File | null {
  if (!data) return null;

  if (data.items && data.items.length > 0) {
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) return file;
      }
    }
  }

  if (data.files && data.files.length > 0) {
    for (let i = 0; i < data.files.length; i++) {
      const file = data.files[i];
      if (file.type.startsWith("image/")) return file;
    }
  }

  return null;
}

/**
 * Extracts an image URL from a DragEvent DataTransfer (e.g. dragging an image from another tab).
 */
export function extractImageUrlFromTransfer(
  data: DataTransfer | null | undefined,
): string | null {
  if (!data) return null;

  const uriList = data.getData("text/uri-list");
  if (uriList) {
    const first = uriList
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith("#"));
    if (first && isRemoteHttpUrl(first)) return first;
  }

  const html = data.getData("text/html");
  if (html) {
    const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (match?.[1] && isRemoteHttpUrl(match[1])) {
      return match[1].replace(/&amp;/g, "&");
    }
  }

  const text = data.getData("text/plain")?.trim();
  if (text && isRemoteHttpUrl(text)) {
    return text;
  }

  return null;
}

/**
 * Downloads a remote image URL onto the backend media storage via POST /api/media/import-from-url.
 */
export async function importImageFromRemoteUrl(
  url: string,
  folder: MediaFolder,
  productName?: string,
): Promise<string> {
  const res = await apiFetch<{
    status?: string;
    message?: string;
    data?: { url?: string };
  }>("/api/media/import-from-url", {
    method: "POST",
    body: {
      url: url.trim(),
      folder,
      product_name: productName?.trim() || undefined,
    },
  });

  const savedUrl = res?.data?.url?.trim();
  if (!savedUrl) {
    throw new Error(res?.message || "تعذر تنزيل الصورة وحفظها على السيرفر.");
  }
  return savedUrl;
}
