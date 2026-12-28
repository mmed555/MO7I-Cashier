import { apiFetch, authFetch, buildApiUrl } from "@/lib/api";
import {
  normalizeTemplateConfig,
  type DocumentType,
  type InvoiceTemplate,
  type InvoiceTemplateDraftPayload,
  type ReportPdfPayload,
} from "@/lib/invoice-template-types";

function normalizeTemplate(raw: InvoiceTemplate): InvoiceTemplate {
  return {
    ...raw,
    config_json: normalizeTemplateConfig(raw.config_json, raw.document_type),
    is_system_preset: Boolean(raw.is_system_preset),
    is_default: Boolean(raw.is_default),
    is_active: raw.is_active !== false,
  };
}

function extractTemplateArray(payload: unknown): InvoiceTemplate[] {
  if (Array.isArray(payload)) {
    return (payload as InvoiceTemplate[]).map(normalizeTemplate);
  }
  if (!payload || typeof payload !== "object") return [];

  const obj = payload as Record<string, unknown>;

  // Handle { data: ... }
  if ("data" in obj && obj.data !== undefined) {
    return extractTemplateArray(obj.data);
  }

  // Handle { templates: [...], presets: [...] }
  const combined: InvoiceTemplate[] = [];
  if (Array.isArray(obj.presets)) {
    combined.push(...(obj.presets as InvoiceTemplate[]));
  }
  if (Array.isArray(obj.templates)) {
    combined.push(...(obj.templates as InvoiceTemplate[]));
  }
  if (combined.length > 0) {
    return combined.map(normalizeTemplate);
  }

  // Handle grouped map: { pos_receipt: [...], sales_invoice: [...] }
  const values = Object.values(obj);
  if (values.some((v) => Array.isArray(v))) {
    const flattened: InvoiceTemplate[] = [];
    for (const v of values) {
      if (Array.isArray(v)) {
        for (const item of v) {
          if (item && typeof item === "object" && "document_type" in item) {
            flattened.push(item as InvoiceTemplate);
          }
        }
      }
    }
    return flattened.map(normalizeTemplate);
  }

  return [];
}

function extractSingleTemplate(payload: unknown): InvoiceTemplate {
  if (payload && typeof payload === "object" && "data" in payload) {
    const inner = (payload as { data: unknown }).data;
    if (inner && typeof inner === "object" && "id" in inner) {
      return normalizeTemplate(inner as InvoiceTemplate);
    }
  }
  return normalizeTemplate(payload as InvoiceTemplate);
}

function extractHtmlString(payload: unknown): string {
  if (typeof payload === "string") return payload;
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.html === "string") return obj.html;
    if (obj.data && typeof obj.data === "object") {
      const inner = obj.data as Record<string, unknown>;
      if (typeof inner.html === "string") return inner.html;
    }
    if (typeof obj.data === "string") return obj.data;
  }
  return "";
}

async function isPdfBlob(blob: Blob, contentType: string): Promise<boolean> {
  if (contentType.toLowerCase().includes("application/pdf")) {
    return true;
  }
  try {
    const header = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
    const signature = String.fromCharCode(...header);
    return signature === "%PDF-";
  } catch {
    return false;
  }
}

async function parseErrorMessageFromResponse(res: Response): Promise<string> {
  try {
    const ct = res.headers.get("content-type") || "";
    const text = await res.text();
    if (text && (ct.includes("application/json") || text.trim().startsWith("{"))) {
      const parsed = JSON.parse(text) as { message?: string; error?: string };
      if (parsed.message && parsed.message.trim().length > 0) return parsed.message;
      if (parsed.error && parsed.error.trim().length > 0) return parsed.error;
    }
    if (res.status === 401) return "انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى";
    if (res.status === 403) return "ليس لديك صلاحية للوصول إلى هذا المستند";
    if (res.status === 404) return "المستند أو القالب المطلوب غير موجود";
    if (res.status === 422) return "بيانات إنشاء ملف PDF غير صالحة";
    if (res.status >= 500) {
      return "تعذر توليد ملف PDF على الخادم حالياً، يرجى المحاولة لاحقاً";
    }
  } catch {
    // Fall through to default error message
  }
  return `تعذر تحميل ملف PDF (رمز الحالة: ${res.status})`;
}

export async function fetchInvoiceTemplates(
  documentType?: DocumentType,
): Promise<InvoiceTemplate[]> {
  const path = documentType
    ? buildApiUrl("/invoice-templates", { document_type: documentType })
    : "/invoice-templates";
  const res = await apiFetch<unknown>(path, { method: "GET" });
  const list = extractTemplateArray(res);
  // Deduplicate by id just in case server returns both flat & preset copies
  const seen = new Set<number>();
  return list.filter((tpl) => {
    if (seen.has(tpl.id)) return false;
    seen.add(tpl.id);
    if (documentType && tpl.document_type !== documentType) return false;
    return true;
  });
}

export async function createInvoiceTemplate(
  payload: InvoiceTemplateDraftPayload,
): Promise<InvoiceTemplate> {
  const res = await apiFetch<unknown>("/invoice-templates", {
    method: "POST",
    body: payload,
  });
  return extractSingleTemplate(res);
}

export async function updateInvoiceTemplate(
  id: number,
  payload: Partial<InvoiceTemplateDraftPayload>,
): Promise<InvoiceTemplate> {
  const res = await apiFetch<unknown>(`/invoice-templates/${id}`, {
    method: "PATCH",
    body: payload,
  });
  return extractSingleTemplate(res);
}

export async function cloneInvoiceTemplate(
  id: number,
  overrides?: { name?: string; description?: string | null },
): Promise<InvoiceTemplate> {
  const res = await apiFetch<unknown>(`/invoice-templates/${id}/clone`, {
    method: "POST",
    body: overrides ?? {},
  });
  return extractSingleTemplate(res);
}

export async function setDefaultInvoiceTemplate(
  id: number,
): Promise<InvoiceTemplate> {
  const res = await apiFetch<unknown>(`/invoice-templates/${id}/set-default`, {
    method: "POST",
  });
  return extractSingleTemplate(res);
}

export async function deleteInvoiceTemplate(id: number): Promise<void> {
  await apiFetch<unknown>(`/invoice-templates/${id}`, {
    method: "DELETE",
  });
}

export async function previewTemplateHtml(
  payload: InvoiceTemplateDraftPayload,
  signal?: AbortSignal,
): Promise<string> {
  const res = await apiFetch<unknown>("/invoice-templates/preview-html", {
    method: "POST",
    body: payload,
    signal,
  });
  return extractHtmlString(res);
}

export async function previewTemplatePdfBlob(
  payload: InvoiceTemplateDraftPayload,
  signal?: AbortSignal,
): Promise<Blob> {
  return fetchPdfBlob("/invoice-templates/preview-pdf", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export async function fetchPdfBlob(
  url: string,
  init: RequestInit = {},
): Promise<Blob> {
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: "application/pdf, application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (!isFormData && init.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await authFetch(url, {
    ...init,
    headers,
  });

  if (!res.ok) {
    throw new Error(await parseErrorMessageFromResponse(res));
  }

  const contentType = res.headers.get("content-type") || "";
  const rawBlob = await res.blob();

  if (rawBlob.size === 0) {
    throw new Error("أعاد الخادم ملف PDF فارغاً، يرجى التحقق من بيانات المستند");
  }

  const valid = await isPdfBlob(rawBlob, contentType);
  if (!valid) {
    try {
      const text = await rawBlob.text();
      if (text.trim().startsWith("{")) {
        const parsed = JSON.parse(text) as { message?: string };
        if (parsed.message) throw new Error(parsed.message);
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes("JSON")) {
        throw err;
      }
    }
    throw new Error("الملف المستلم من الخادم ليس ملف PDF صالحاً");
  }

  return rawBlob.type === "application/pdf"
    ? rawBlob
    : new Blob([rawBlob], { type: "application/pdf" });
}

export function downloadPdfBlob(blob: Blob, filename: string): void {
  if (typeof window === "undefined") return;
  const safeName = filename.trim() || "document.pdf";
  const finalName = safeName.toLowerCase().endsWith(".pdf")
    ? safeName
    : `${safeName}.pdf`;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = finalName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 5_000);
}

export async function printPdfBlob(blob: Blob): Promise<void> {
  if (typeof window === "undefined") return;
  const objectUrl = URL.createObjectURL(blob);

  const openFallbackTab = () => {
    const tab = window.open(objectUrl, "_blank", "noopener,noreferrer");
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 60_000);
    if (!tab) {
      throw new Error(
        "تعذر فتح نافذة الطباعة تلقائياً، يرجى السماح بالنوافذ المنبثقة أو استخدام زر تحميل PDF",
      );
    }
  };

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.left = "-9999px";
    iframe.style.top = "-9999px";
    iframe.style.width = "1px";
    iframe.style.height = "1px";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";

    const cleanup = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
        URL.revokeObjectURL(objectUrl);
      }, 60_000);
    };

    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        cleanup();
        resolve();
      } catch {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        try {
          openFallbackTab();
          resolve();
        } catch (err) {
          reject(err);
        }
      }
    }, 2500);

    iframe.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      // Small tick allows Chrome's built-in PDF viewer plugin to initialize
      window.setTimeout(() => {
        try {
          const win = iframe.contentWindow;
          if (!win) throw new Error("iframe window unavailable");
          win.focus();
          win.print();
          cleanup();
          resolve();
        } catch {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
          try {
            openFallbackTab();
            resolve();
          } catch (err) {
            reject(err);
          }
        }
      }, 150);
    };

    iframe.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      try {
        openFallbackTab();
        resolve();
      } catch (err) {
        reject(err);
      }
    };

    iframe.src = objectUrl;
    document.body.appendChild(iframe);
  });
}

export async function fetchDocumentPdfBlob(
  documentType: DocumentType,
  id: number | string,
  opts?: { templateId?: number | null; download?: boolean; copies?: number },
  signal?: AbortSignal,
): Promise<Blob> {
  const path = buildApiUrl(`/print/${documentType}/${id}/pdf`, {
    template_id: opts?.templateId ?? undefined,
    download: opts?.download ? 1 : undefined,
    copies: opts?.copies && opts.copies > 1 ? opts.copies : undefined,
  });
  return fetchPdfBlob(path, { method: "GET", signal });
}

export async function printPdfDocument(
  documentType: DocumentType,
  id: number | string,
  opts?: { templateId?: number | null; copies?: number },
): Promise<void> {
  const blob = await fetchDocumentPdfBlob(documentType, id, {
    templateId: opts?.templateId,
    copies: opts?.copies,
  });
  await printPdfBlob(blob);
}

export async function downloadPdfDocument(
  documentType: DocumentType,
  id: number | string,
  opts?: { templateId?: number | null; filename?: string },
): Promise<void> {
  const blob = await fetchDocumentPdfBlob(documentType, id, {
    templateId: opts?.templateId,
    download: true,
  });
  const defaultName = `${documentType}-${id}.pdf`;
  downloadPdfBlob(blob, opts?.filename || defaultName);
}

export async function fetchReportPdfBlob(
  payload: ReportPdfPayload,
  signal?: AbortSignal,
): Promise<Blob> {
  const normalizedDocumentType: "z_report" | "financial_report" =
    payload.document_type === "z_report" || payload.report_type === "z_report"
      ? "z_report"
      : "financial_report";

  const body: Record<string, unknown> = {
    document_type: normalizedDocumentType,
    title:
      payload.title ||
      (normalizedDocumentType === "z_report"
        ? "تقرير إقفال الوردية"
        : "تقرير مالي"),
    ...(payload.report_number ? { report_number: payload.report_number } : {}),
    ...(payload.title_en ? { title_en: payload.title_en } : {}),
    ...(payload.subtitle ? { subtitle: payload.subtitle } : {}),
    ...(payload.period ? { period: payload.period } : {}),
    ...(payload.branch ? { branch: payload.branch } : {}),
    ...(payload.shift_number ? { shift_number: payload.shift_number } : {}),
    ...(payload.notes ? { notes: payload.notes } : {}),
    ...(payload.kpis ? { kpis: payload.kpis } : {}),
    ...(payload.columns ? { columns: payload.columns } : {}),
    ...(payload.rows ? { rows: payload.rows } : {}),
    ...(payload.sections ? { sections: payload.sections } : {}),
    ...(payload.template_id ? { template_id: payload.template_id } : {}),
    ...(payload.download !== undefined ? { download: payload.download } : {}),
  };

  return fetchPdfBlob("/print/report/pdf", {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  });
}

export async function printReportPdf(payload: ReportPdfPayload): Promise<void> {
  const blob = await fetchReportPdfBlob(payload);
  await printPdfBlob(blob);
}

export async function downloadReportPdf(
  payload: ReportPdfPayload,
  filename?: string,
): Promise<void> {
  const blob = await fetchReportPdfBlob(payload);
  const defaultName = `${payload.report_type || payload.suite || "report"}-${new Date()
    .toISOString()
    .slice(0, 10)}.pdf`;
  downloadPdfBlob(blob, filename || defaultName);
}
