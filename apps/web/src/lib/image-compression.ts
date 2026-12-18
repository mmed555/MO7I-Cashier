import { apiFetch } from "@/lib/api";

export interface UploadedGalleryImage {
  id?: number;
  disk?: string;
  path?: string | null;
  thumbnail_path?: string | null;
  url: string;
  thumbnail_url?: string | null;
  alt_text?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
  is_primary?: boolean;
  sort_order?: number;
}

export interface CompressedImageResult {
  mainBlob: Blob;
  thumbBlob: Blob;
  mainFilename: string;
  thumbFilename: string;
  mimeType: string;
  sizeBytes: number;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("تعذر قراءة ملف الصورة."));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function renderResizedBlob(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): Promise<{ blob: Blob; mimeType: string; ext: string }> {
  const srcWidth = img.naturalWidth || img.width || 1;
  const srcHeight = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("المتصفح لا يدعم معالجة الصور.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const webpBlob = await canvasToBlob(canvas, "image/webp", quality);
  if (webpBlob && webpBlob.size > 0) {
    return { blob: webpBlob, mimeType: "image/webp", ext: "webp" };
  }

  const jpegBlob = await canvasToBlob(canvas, "image/jpeg", quality);
  if (jpegBlob && jpegBlob.size > 0) {
    return { blob: jpegBlob, mimeType: "image/jpeg", ext: "jpg" };
  }

  const pngBlob = await canvasToBlob(canvas, "image/png", 1);
  if (pngBlob && pngBlob.size > 0) {
    return { blob: pngBlob, mimeType: "image/png", ext: "png" };
  }

  throw new Error("تعذر ضغط الصورة.");
}

export async function compressProductImage(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("الملف المختار ليس صورة صالحة.");
  }

  const baseName = (file.name || "product-image")
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .slice(0, 48) || "product-image";

  // SVG or animated GIF shouldn't be flattened if user explicitly picks SVG/GIF under 2MB
  if (file.type === "image/svg+xml") {
    return {
      mainBlob: file,
      thumbBlob: file,
      mainFilename: `${baseName}.svg`,
      thumbFilename: `${baseName}-thumb.svg`,
      mimeType: file.type,
      sizeBytes: file.size,
    };
  }

  const img = await loadImageElement(file);
  const main = await renderResizedBlob(img, 1200, 0.84);
  const thumb = await renderResizedBlob(img, 320, 0.78);

  return {
    mainBlob: main.blob,
    thumbBlob: thumb.blob,
    mainFilename: `${baseName}.${main.ext}`,
    thumbFilename: `${baseName}-thumb.${thumb.ext}`,
    mimeType: main.mimeType,
    sizeBytes: main.blob.size,
  };
}

export async function uploadProductImageFile(
  file: File,
  folder: "products" | "categories" | "logos" | "general" = "products"
): Promise<UploadedGalleryImage> {
  const compressed = await compressProductImage(file);
  const formData = new FormData();
  formData.append("file", compressed.mainBlob, compressed.mainFilename);
  formData.append("thumbnail", compressed.thumbBlob, compressed.thumbFilename);
  formData.append("folder", folder);

  const response = await apiFetch<{
    status: string;
    data: {
      disk: string;
      path: string;
      thumbnail_path: string;
      url: string;
      thumbnail_url: string;
      mime_type: string;
      size_bytes: number;
    };
  }>("/api/media/upload", {
    method: "POST",
    body: formData,
  });

  const payload = response?.data;
  if (!payload?.url) {
    throw new Error("استجابة رفع الصورة غير مكتملة.");
  }

  return {
    disk: payload.disk,
    path: payload.path,
    thumbnail_path: payload.thumbnail_path,
    url: payload.url,
    thumbnail_url: payload.thumbnail_url || payload.url,
    mime_type: payload.mime_type || compressed.mimeType,
    size_bytes: payload.size_bytes || compressed.sizeBytes,
    alt_text: file.name ? file.name.replace(/\.[^.]+$/, "") : null,
  };
}
