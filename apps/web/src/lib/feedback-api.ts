import { apiFetch, authFetch, type QueryParamValue } from './api';

// ---------------------------------------------------------------------------
// Unified ProductFeedback DTOs (v2 — ADR-0035)
// ---------------------------------------------------------------------------

export type FeedbackType = 'bug' | 'feature_request' | 'improvement';
export type FeedbackStatus =
  | 'pending'
  | 'triaged'
  | 'planned'
  | 'in_progress'
  | 'shipped'
  | 'rejected'
  | 'duplicate';
export type FeedbackVisibility = 'private' | 'public';
export type FeedbackImpactArea =
  | 'pos'
  | 'inventory'
  | 'accounting'
  | 'storefront'
  | 'reports'
  | 'billing'
  | 'settings'
  | 'other';
export type FeedbackSeverity = 'blocker' | 'major' | 'minor';
export type FeedbackPriority = 'critical' | 'high' | 'medium' | 'low';
export type FeedbackEffort = 'xs' | 's' | 'm' | 'l' | 'xl';
export type FeedbackWebhookStatus = 'pending' | 'sent' | 'failed' | 'skipped';
export type FeedbackUpdateVisibility = 'public' | 'internal_note';
export type FeedbackAuthorType = 'merchant' | 'staff' | 'orca_agent' | 'system';

export interface FeedbackContextInfo {
  source_path?: string;
  browser?: string;
  viewport?: string;
  locale?: string;
  app_version?: string;
}

export interface FeedbackAttachmentItem {
  id: number;
  feedback_id: number;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  width?: number | null;
  height?: number | null;
  created_at?: string;
}

export interface FeedbackUpdateItem {
  id: number;
  feedback_id?: number;
  author_id?: number | null;
  author_type: FeedbackAuthorType;
  visibility?: FeedbackUpdateVisibility;
  body: string;
  status_from?: string | null;
  status_to?: string | null;
  created_at?: string;
  author?: { id: number; name: string } | null;
}

export interface FeedbackWebhookEventItem {
  id: number;
  direction: 'inbound' | 'outbound';
  event_id: string;
  status: string;
  created_at?: string;
}

export interface PublicFeedbackItem {
  id: number;
  type: FeedbackType;
  status: FeedbackStatus;
  impact_area: FeedbackImpactArea;
  priority: FeedbackPriority;
  priority_score: number;
  title: string;
  description_excerpt: string;
  public_resolution_note?: string | null;
  duplicate_of_public_id?: number | null;
  votes_count: number;
  unique_tenants_count: number;
  has_voted: boolean;
  created_at?: string | null;
  public_updates?: FeedbackUpdateItem[];
}

export interface PublicFeedbackMeta {
  current_page: number;
  last_page: number;
  total: number;
  per_page: number;
}

export interface MerchantFeedbackItem {
  id: number;
  tenant_id?: number | null;
  user_id?: number | null;
  type: FeedbackType;
  title: string;
  description: string;
  status: FeedbackStatus;
  visibility: FeedbackVisibility;
  impact_area: FeedbackImpactArea;
  severity?: FeedbackSeverity | null;
  priority: FeedbackPriority;
  effort?: FeedbackEffort | null;
  priority_score: number;
  votes_count: number;
  unique_tenants_count: number;
  has_voted?: boolean;
  context_json?: FeedbackContextInfo | null;
  public_resolution_note?: string | null;
  duplicate_of_id?: number | null;
  admin_reply?: string | null;
  replied_at?: string | null;
  webhook_status?: FeedbackWebhookStatus;
  webhook_attempts?: number;
  public_updates?: FeedbackUpdateItem[];
  attachments?: FeedbackAttachmentItem[];
  created_at?: string;
  updated_at?: string;
}

export interface VoteFeedbackResponse {
  feedback_id: number;
  voted: boolean;
  votes_count: number;
  unique_tenants_count: number;
  priority_score: number;
}

// ---------------------------------------------------------------------------
// Labels (Arabic UI copy — MUQTAREN voice)
// ---------------------------------------------------------------------------

export const FEEDBACK_TYPE_LABELS: Record<FeedbackType, string> = {
  bug: 'بلاغ عطل',
  feature_request: 'طلب ميزة',
  improvement: 'تحسين تجربة',
};

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  pending: 'قيد الانتظار',
  triaged: 'تم الفرز',
  planned: 'مخطط لها',
  in_progress: 'جاري التنفيذ',
  shipped: 'تم الإطلاق',
  rejected: 'مرفوض',
  duplicate: 'مكرر',
};

export const FEEDBACK_IMPACT_AREA_LABELS: Record<FeedbackImpactArea, string> = {
  pos: 'نقطة البيع',
  inventory: 'المخزون والجرد',
  accounting: 'المحاسبة والخزينة',
  storefront: 'واجهة المتجر',
  reports: 'التقارير',
  billing: 'الاشتراك والفوترة',
  settings: 'الإعدادات',
  other: 'أخرى',
};

export const FEEDBACK_SEVERITY_LABELS: Record<FeedbackSeverity, string> = {
  blocker: 'حرج (يوقف العمل)',
  major: 'مرتفع (تأثير واضح)',
  minor: 'منخفض (تفصيل بسيط)',
};

export const FEEDBACK_PRIORITY_LABELS: Record<FeedbackPriority, string> = {
  critical: 'عاجلة',
  high: 'مرتفعة',
  medium: 'متوسطة',
  low: 'منخفضة',
};

export const FEEDBACK_EFFORT_LABELS: Record<FeedbackEffort, string> = {
  xs: 'XS (صغير جداً)',
  s: 'S (صغير)',
  m: 'M (متوسط)',
  l: 'L (كبير)',
  xl: 'XL (ضخم)',
};

export const FEEDBACK_WEBHOOK_STATUS_LABELS: Record<FeedbackWebhookStatus, string> = {
  pending: 'قيد الإرسال',
  sent: 'تم الإرسال',
  failed: 'فشل الإرسال',
  skipped: 'غير مفعّل',
};

export const FEEDBACK_AUTHOR_TYPE_LABELS: Record<FeedbackAuthorType, string> = {
  merchant: 'التاجر',
  staff: 'فريق المنصة',
  orca_agent: 'مساعد الفرز',
  system: 'النظام',
};

export const MAX_FEEDBACK_ATTACHMENTS = 3;
export const MAX_FEEDBACK_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const ALLOWED_FEEDBACK_IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp'];

// ---------------------------------------------------------------------------
// Sanitized Diagnostic Context Builder (Client-side mirror of server allowlist)
// ---------------------------------------------------------------------------

export function buildSanitizedClientContext(): FeedbackContextInfo {
  if (typeof window === 'undefined') {
    return {};
  }

  const rawPath = window.location.pathname || '/';
  const sourcePath = rawPath.split('?')[0]?.split('#')[0] || '/';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const browser = simplifyBrowserLabel(ua);
  const viewport = `${window.innerWidth}x${window.innerHeight}`;
  const locale = typeof navigator !== 'undefined' ? navigator.language || 'ar' : 'ar';

  return {
    source_path: sourcePath,
    browser,
    viewport,
    locale,
  };
}

function simplifyBrowserLabel(ua: string): string {
  if (!ua) return 'Unknown';
  const match = ua.match(/(Edg|Chrome|Firefox|Safari|OPR)\/([\d.]+)/);
  if (match) {
    const name = match[1] === 'Edg' ? 'Edge' : match[1] === 'OPR' ? 'Opera' : match[1];
    return `${name} ${match[2].split('.')[0]}`;
  }
  return ua.slice(0, 60);
}

// ---------------------------------------------------------------------------
// Client API helpers
// ---------------------------------------------------------------------------

export function listPublicFeedbacks(params?: {
  type?: string;
  status?: string;
  impact_area?: string;
  q?: string;
  sort?: 'impact' | 'tenants' | 'newest';
  page?: number;
  per_page?: number;
}) {
  return apiFetch<{ data: PublicFeedbackItem[]; meta: PublicFeedbackMeta }>('/public/feedbacks', {
    method: 'GET',
    params: params as Record<string, QueryParamValue> | undefined,
    skipAuthClear: true,
  });
}

export function getPublicFeedback(id: number) {
  return apiFetch<{ data: PublicFeedbackItem }>(`/public/feedbacks/${id}`, {
    method: 'GET',
    skipAuthClear: true,
  });
}

export function listMerchantFeedbacks(params?: { status?: string; type?: string }) {
  return apiFetch<MerchantFeedbackItem[]>('/feedbacks', {
    method: 'GET',
    params: params as Record<string, QueryParamValue> | undefined,
  });
}

export function getMerchantFeedback(id: number) {
  return apiFetch<MerchantFeedbackItem>(`/feedbacks/${id}`, {
    method: 'GET',
  });
}

export function submitMerchantFeedback(input: {
  type: FeedbackType;
  title: string;
  description: string;
  impact_area: FeedbackImpactArea;
  severity?: FeedbackSeverity | null;
  context_json?: FeedbackContextInfo | null;
  attachments?: File[];
}) {
  if (input.attachments && input.attachments.length > 0) {
    const form = new FormData();
    form.append('type', input.type);
    form.append('title', input.title);
    form.append('description', input.description);
    form.append('impact_area', input.impact_area);
    if (input.type === 'bug' && input.severity) {
      form.append('severity', input.severity);
    }
    if (input.context_json) {
      form.append('context_json', JSON.stringify(input.context_json));
    }
    for (const file of input.attachments) {
      form.append('attachments[]', file);
    }
    return apiFetch<MerchantFeedbackItem>('/feedbacks', {
      method: 'POST',
      body: form,
    });
  }

  return apiFetch<MerchantFeedbackItem>('/feedbacks', {
    method: 'POST',
    body: {
      type: input.type,
      title: input.title,
      description: input.description,
      impact_area: input.impact_area,
      ...(input.type === 'bug' && input.severity ? { severity: input.severity } : {}),
      ...(input.context_json ? { context_json: input.context_json } : {}),
    },
  });
}

export function toggleFeedbackVote(id: number) {
  return apiFetch<VoteFeedbackResponse>(`/feedbacks/${id}/vote`, {
    method: 'POST',
  });
}

/**
 * Fetch a private attachment via Authorization header and return a temporary Blob URL.
 * Caller must revoke the URL with URL.revokeObjectURL() on cleanup.
 */
export async function fetchFeedbackAttachmentObjectUrl(
  feedbackId: number,
  attachmentId: number,
): Promise<string> {
  const res = await authFetch(`/feedbacks/${feedbackId}/attachments/${attachmentId}`, {
    method: 'GET',
  });
  if (!res.ok) {
    throw new Error('تعذر تحميل المرفق');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
