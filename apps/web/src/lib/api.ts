export const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api';

export const AUTH_TOKEN_KEY = 'casher_token';
export const AUTH_USER_KEY = 'casher_user';
export const AUTH_TENANT_ID_KEY = 'casher_tenant_id';
export const ACTIVE_BRANCH_ID_KEY = 'casher_branch_id';
export const DEVICE_FINGERPRINT_KEY = 'casher_device_fingerprint';
export const IMPERSONATION_STORAGE_KEY = 'casher_impersonation';

export type AuthInvalidCode = 'KILL_SWITCH_ACTIVE' | 'DEVICE_REVOKED' | 'TENANT_INACTIVE' | string;

export interface AuthInvalidContext {
  status: number;
  code?: AuthInvalidCode;
  message: string;
  path: string;
}

export type AuthInvalidCallback = (context: AuthInvalidContext) => void;

export class ApiError extends Error {
  status: number;
  code?: string;
  errors?: Record<string, string[]>;
  data?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    errors?: Record<string, string[]>,
    data?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.data = data;
  }
}

let authInvalidHandler: AuthInvalidCallback | null = null;

export function setAuthInvalidHandler(handler: AuthInvalidCallback | null): () => void {
  authInvalidHandler = handler;
  return () => {
    if (authInvalidHandler === handler) {
      authInvalidHandler = null;
    }
  };
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function getStoredUser<T = Record<string, unknown>>(): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function getDeviceFingerprint(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    localStorage.getItem(DEVICE_FINGERPRINT_KEY) ||
    localStorage.getItem('device_fingerprint') ||
    null
  );
}

export function setDeviceFingerprint(fingerprint: string | null): void {
  if (typeof window === 'undefined') return;
  if (fingerprint) {
    localStorage.setItem(DEVICE_FINGERPRINT_KEY, fingerprint);
  } else {
    localStorage.removeItem(DEVICE_FINGERPRINT_KEY);
  }
}

export const AUTH_CHANGED_EVENT = 'casher:auth-changed';
export const BRANCH_CHANGED_EVENT = 'casher:branch-changed';
export const PERMISSIONS_INVALIDATE_EVENT = 'casher:permissions-invalidate';

export function getActiveBranchId(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(ACTIVE_BRANCH_ID_KEY);
  return raw && /^\d+$/.test(raw) ? raw : null;
}

export function setActiveBranchId(branchId: number | string | null): void {
  if (typeof window === 'undefined') return;
  if (branchId !== null && branchId !== undefined && /^\d+$/.test(String(branchId))) {
    const next = String(branchId);
    localStorage.setItem(ACTIVE_BRANCH_ID_KEY, next);
    window.dispatchEvent(new CustomEvent(BRANCH_CHANGED_EVENT, { detail: { branchId: next } }));
  } else {
    localStorage.removeItem(ACTIVE_BRANCH_ID_KEY);
    window.dispatchEvent(new CustomEvent(BRANCH_CHANGED_EVENT, { detail: { branchId: null } }));
  }
}

export function setAuthSession(
  token: string,
  user: Record<string, unknown>,
  tenantId?: number | string | null,
): void {
  if (typeof window === 'undefined') return;
  const previousRaw = localStorage.getItem(AUTH_USER_KEY);
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));

  const resolvedTenantId =
    tenantId !== undefined ? tenantId : (user.tenant_id as number | string | null | undefined);

  const previousTenantId = localStorage.getItem(AUTH_TENANT_ID_KEY);
  if (resolvedTenantId !== null && resolvedTenantId !== undefined && resolvedTenantId !== '') {
    const nextTenantId = String(resolvedTenantId);
    if (previousTenantId && previousTenantId !== nextTenantId) {
      localStorage.removeItem(ACTIVE_BRANCH_ID_KEY);
      window.dispatchEvent(new CustomEvent(BRANCH_CHANGED_EVENT, { detail: { branchId: null } }));
    }
    localStorage.setItem(AUTH_TENANT_ID_KEY, nextTenantId);
  } else {
    localStorage.removeItem(AUTH_TENANT_ID_KEY);
    localStorage.removeItem(ACTIVE_BRANCH_ID_KEY);
  }

  const userType = typeof user.user_type === 'string' ? user.user_type : '';
  const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `casher_token=${encodeURIComponent(token)}; path=/; max-age=86400; SameSite=Lax${secureAttr}`;
  if (userType) {
    document.cookie = `casher_role=${encodeURIComponent(userType)}; path=/; max-age=86400; SameSite=Lax${secureAttr}`;
  } else {
    document.cookie = `casher_role=; path=/; max-age=0; SameSite=Lax${secureAttr}`;
  }

  // Invalidate cached permissions whenever user identity, role_id, or user_type changes.
  let shouldInvalidatePerms = true;
  if (previousRaw) {
    try {
      const prev = JSON.parse(previousRaw) as Record<string, unknown>;
      shouldInvalidatePerms =
        prev.id !== user.id ||
        prev.role_id !== user.role_id ||
        prev.user_type !== user.user_type ||
        prev.tenant_id !== user.tenant_id;
    } catch {
      shouldInvalidatePerms = true;
    }
  }
  if (shouldInvalidatePerms) {
    window.dispatchEvent(new CustomEvent(PERMISSIONS_INVALIDATE_EVENT));
  }
  window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT, { detail: { user } }));
}

export function clearAuthSession(options?: { preserveImpersonation?: boolean }): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  localStorage.removeItem(AUTH_TENANT_ID_KEY);
  localStorage.removeItem(ACTIVE_BRANCH_ID_KEY);
  if (!options?.preserveImpersonation) {
    localStorage.removeItem(IMPERSONATION_STORAGE_KEY);
  }
  const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `casher_token=; path=/; max-age=0; SameSite=Lax${secureAttr}`;
  document.cookie = `casher_role=; path=/; max-age=0; SameSite=Lax${secureAttr}`;
  window.dispatchEvent(new CustomEvent(PERMISSIONS_INVALIDATE_EVENT));
  window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT, { detail: { user: null } }));
}

export function getAuthHeaders(options?: { omitContentType?: boolean }): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (!options?.omitContentType) {
    headers['Content-Type'] = 'application/json';
  }

  if (typeof window !== 'undefined') {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const tenantId = localStorage.getItem(AUTH_TENANT_ID_KEY);
    if (tenantId) {
      headers['X-Tenant-ID'] = tenantId;
    } else {
      try {
        const userStr = localStorage.getItem(AUTH_USER_KEY);
        if (userStr) {
          const user = JSON.parse(userStr) as { tenant_id?: number | string | null };
          if (user?.tenant_id) {
            headers['X-Tenant-ID'] = String(user.tenant_id);
          }
        }
      } catch {
        // Ignore malformed JSON in localStorage
      }
    }

    const activeBranchId = getActiveBranchId();
    if (activeBranchId) {
      headers['X-Branch-ID'] = activeBranchId;
    }

    const fingerprint = getDeviceFingerprint();
    if (fingerprint) {
      headers['X-Device-Fingerprint'] = fingerprint;
    }
  }

  return headers;
}

export type QueryParamValue = string | number | boolean | null | undefined;

export interface ApiFetchOptions extends Omit<RequestInit, 'headers' | 'body'> {
  headers?: Record<string, string>;
  body?: BodyInit | Record<string, unknown> | unknown[] | object | null;
  params?: Record<string, QueryParamValue>;
  skipAuthClear?: boolean;
  responseType?: 'json' | 'blob' | 'text';
}

export function buildApiUrl(path: string, params?: Record<string, QueryParamValue>): string {
  const isAbsolute = path.startsWith('http://') || path.startsWith('https://');
  const base = API_BASE.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  let resolvedPath = normalizedPath;
  if (!isAbsolute && base.endsWith('/api') && resolvedPath.startsWith('/api/')) {
    resolvedPath = resolvedPath.slice(4);
  }
  const rawUrl = isAbsolute ? path : `${base}${resolvedPath}`;

  if (!params) return rawUrl;

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, String(value));
    }
  }

  const query = searchParams.toString();
  if (!query) return rawUrl;
  return rawUrl.includes('?') ? `${rawUrl}&${query}` : `${rawUrl}?${query}`;
}

export const apiUrl = buildApiUrl;

export async function authFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const authHeaders = getAuthHeaders({ omitContentType: isFormData });
  const mergedHeaders = {
    ...authHeaders,
    ...(init.headers as Record<string, string> | undefined),
  };
  if (isFormData && mergedHeaders['Content-Type']) {
    delete mergedHeaders['Content-Type'];
  }
  return fetch(buildApiUrl(path), {
    ...init,
    headers: mergedHeaders,
  });
}

function isBodyInitLike(body: unknown): body is BodyInit {
  if (typeof body === 'string') return true;
  if (typeof FormData !== 'undefined' && body instanceof FormData) return true;
  if (typeof Blob !== 'undefined' && body instanceof Blob) return true;
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return true;
  if (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer) return true;
  if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(body)) return true;
  return false;
}

function getDefaultErrorMessage(status: number): string {
  if (status === 401) return 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى';
  if (status === 403) return 'ليس لديك صلاحية تنفيذ هذا الإجراء';
  if (status === 404) return 'المورد المطلوب غير موجود';
  if (status === 422) return 'البيانات المدخلة غير صالحة';
  if (status === 429) return 'تجاوزت الحد المسموح للطلبات، يرجى الانتظار قليلاً ثم المحاولة مرة أخرى';
  if (status >= 500) return 'خطأ في خادم النظام أو تعذر الاتصال، يرجى المحاولة لاحقاً';
  return `فشل الطلب برمز حالة (${status})`;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const {
    headers: customHeaders,
    body,
    params,
    skipAuthClear = false,
    responseType = 'json',
    ...restInit
  } = options;

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const serializedBody: BodyInit | undefined =
    body === undefined || body === null
      ? undefined
      : isBodyInitLike(body)
        ? body
        : JSON.stringify(body);

  const mergedHeaders: Record<string, string> = {
    ...getAuthHeaders({ omitContentType: isFormData }),
    ...(customHeaders ?? {}),
  };

  if (isFormData && mergedHeaders['Content-Type']) {
    delete mergedHeaders['Content-Type'];
  }

  const url = buildApiUrl(path, params);
  const res = await fetch(url, {
    ...restInit,
    headers: mergedHeaders,
    body: serializedBody,
  });

  if (res.ok && responseType === 'blob') {
    return (await res.blob()) as unknown as T;
  }

  if (res.ok && responseType === 'text') {
    return (await res.text()) as unknown as T;
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get('content-type') || '';
  const rawText = await res.text();
  let parsed: Record<string, unknown> | unknown = null;

  if (rawText) {
    if (contentType.includes('application/json') || rawText.trim().startsWith('{') || rawText.trim().startsWith('[')) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }
  }

  if (!res.ok) {
    const errPayload =
      parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const code =
      typeof errPayload?.code === 'string'
        ? errPayload.code
        : typeof errPayload?.error_code === 'string'
          ? errPayload.error_code
          : undefined;
    const message =
      typeof errPayload?.message === 'string' && errPayload.message.trim().length > 0
        ? errPayload.message
        : getDefaultErrorMessage(res.status);
    const errors =
      errPayload?.errors && typeof errPayload.errors === 'object'
        ? (errPayload.errors as Record<string, string[]>)
        : undefined;

    const shouldClearAuth =
      !skipAuthClear &&
      (res.status === 401 || code === 'KILL_SWITCH_ACTIVE' || code === 'DEVICE_REVOKED');

    if (shouldClearAuth) {
      clearAuthSession();
      authInvalidHandler?.({
        status: res.status,
        code,
        message,
        path,
      });
    }

    throw new ApiError(message, res.status, code, errors, parsed ?? rawText);
  }

  return (parsed ?? (rawText as unknown)) as T;
}

export {
  listMerchantFeedbacks,
  getMerchantFeedback,
  submitMerchantFeedback,
  toggleFeedbackVote,
  listPublicFeedbacks,
  getPublicFeedback,
  fetchFeedbackAttachmentObjectUrl,
} from './feedback-api';
