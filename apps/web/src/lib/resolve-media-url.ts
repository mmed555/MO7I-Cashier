import { API_BASE } from "@/lib/api";

function backendOrigin(): string {
  const base = API_BASE.replace(/\/$/, "");
  if (base.endsWith("/api")) {
    return base.slice(0, -4);
  }
  try {
    if (base.startsWith("http://") || base.startsWith("https://")) {
      return new URL(base).origin;
    }
  } catch {
  }
  return "";
}

/**
 * Resolves logo/favicon setting values to a browser-loadable preview URL.
 * Handles data URLs, absolute paths, and Laravel storage-relative paths.
 */
export function resolveMediaPreviewUrl(value?: string | null): string | null {
  if (!value || value.trim() === "") {
    return null;
  }

  const trimmed = value.trim();

  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://")
  ) {
    return trimmed;
  }

  if (trimmed.startsWith("/")) {
    return trimmed;
  }

  const origin = backendOrigin();
  if (trimmed.startsWith("storage/")) {
    return origin ? `${origin}/${trimmed}` : `/${trimmed}`;
  }

  return `/${trimmed.replace(/^\//, "")}`;
}