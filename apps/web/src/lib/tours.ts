import { API_BASE, getAuthHeaders, getStoredUser } from "@/lib/api";

export type TourPlacement = "auto" | "top" | "bottom" | "start" | "end" | "left" | "right";

export type TourProgressStatus = "in_progress" | "completed" | "skipped" | "dismissed";

export type TourProgressEvent =
  | "started"
  | "step"
  | "completed"
  | "skipped"
  | "dismissed"
  | "replayed";

export interface GuidedTourStep {
  id?: number;
  step_key: string;
  step_order: number;
  title: string;
  description: string;
  why_it_matters?: string | null;
  action_hint?: string | null;
  target_selector: string;
  placement: TourPlacement;
  is_interactive: boolean;
  required_action?: string | null;
  mobile_container_hint?: string | null;
  audio_url?: string | null;
}

export interface GuidedTourProgress {
  status: TourProgressStatus;
  last_step_index: number;
  seen_version: number;
  views_count: number;
  replayed_count: number;
  started_at?: string | null;
  completed_at?: string | null;
  skipped_at?: string | null;
}

export interface GuidedTour {
  id?: number;
  tour_key: string;
  title: string;
  description?: string | null;
  route_pattern: string;
  version: number;
  auto_launch: boolean;
  target_roles: string[];
  required_action?: string | null;
  sort_order: number;
  steps: GuidedTourStep[];
  progress: GuidedTourProgress | null;
  needs_update: boolean;
  is_new: boolean;
  should_auto_launch: boolean;
}

export interface OnboardingSummary {
  completed: boolean;
  status: "not_started" | "in_progress" | "deferred" | "completed";
  current_step: number;
  deferred: boolean;
  welcome_tour_seen: boolean;
}

export interface TourBootstrapData {
  user_role: string;
  onboarding: OnboardingSummary;
  tours: GuidedTour[];
}

export interface SuperAdminTourAnalytics {
  unique_users: number;
  total_views: number;
  total_replays: number;
  completed_count: number;
  skipped_count: number;
  completion_rate: number;
  skip_rate: number;
}

export interface SuperAdminGuidedTour {
  id: number;
  tour_key: string;
  title: string;
  description: string | null;
  route_pattern: string;
  version: number;
  is_active: boolean;
  auto_launch: boolean;
  target_roles: string[];
  required_action: string | null;
  sort_order: number;
  updated_at?: string | null;
  steps: GuidedTourStep[];
  analytics: SuperAdminTourAnalytics;
}

function getCacheKey(): string {
  const user = getStoredUser<{ id?: number | string }>();
  const uid = user?.id ? String(user.id) : "anon";
  return `mo7i_tours_bootstrap_v2_${uid}`;
}

export function readCachedToursBootstrap(): TourBootstrapData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(getCacheKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: TourBootstrapData };
    if (!parsed?.data || !Array.isArray(parsed.data.tours)) return null;
    // Soft cache TTL of 15 minutes; live DB bootstrap always refreshes on mount
    if (parsed.savedAt && Date.now() - parsed.savedAt > 15 * 60 * 1000) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function writeCachedToursBootstrap(data: TourBootstrapData): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getCacheKey(), JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchToursBootstrap(): Promise<TourBootstrapData | null> {
  const res = await fetch(`${API_BASE}/tours/bootstrap`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => null)) as {
    status?: string;
    data?: TourBootstrapData;
  } | null;
  if (!json?.data) return null;
  writeCachedToursBootstrap(json.data);
  return json.data;
}

export async function recordTourProgress(
  tourKey: string,
  event: TourProgressEvent,
  stepIndex = 0,
): Promise<GuidedTourProgress | null> {
  const res = await fetch(`${API_BASE}/tours/${encodeURIComponent(tourKey)}/progress`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ event, step_index: stepIndex }),
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => null)) as {
    data?: GuidedTourProgress;
  } | null;
  return json?.data ?? null;
}

export async function markWelcomeTourSeen(): Promise<void> {
  await fetch(`${API_BASE}/tours/welcome-seen`, {
    method: "POST",
    headers: getAuthHeaders(),
  }).catch(() => {});
}

export function normalizePathname(pathname: string | null | undefined): string {
  if (!pathname) return "/";
  const clean = pathname.split("?")[0]?.split("#")[0] || "/";
  return clean.length > 1 && clean.endsWith("/") ? clean.slice(0, -1) : clean;
}

/**
 * Matches the most specific tour for a given pathname.
 * Exact matches win first, then longest route_pattern prefix (e.g. /admin/treasury/shift-closing over /admin/treasury).
 */
export function matchTourForPathname(
  tours: GuidedTour[],
  pathname: string | null | undefined,
): GuidedTour | null {
  const current = normalizePathname(pathname);

  let bestMatch: { tour: GuidedTour; score: number } | null = null;

  for (const tour of tours) {
    const pattern = normalizePathname(tour.route_pattern);
    if (pattern === current) {
      return tour;
    }

    // Do not let "/admin" swallow every "/admin/*" subpage
    if (pattern === "/admin" || pattern === "/") {
      continue;
    }

    if (current.startsWith(`${pattern}/`)) {
      const score = pattern.length;
      if (!bestMatch || score > bestMatch.score) {
        bestMatch = { tour, score };
      }
    }
  }

  return bestMatch?.tour ?? null;
}

/**
 * Resolve a DOM element from a stable data-tour key (never fragile CSS selectors).
 */
export function findTourTargetElement(targetKey: string): HTMLElement | null {
  if (typeof document === "undefined" || !targetKey) return null;
  const escaped =
    typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(targetKey)
      : targetKey.replace(/["\\]/g, "\\$&");
  const candidates = document.querySelectorAll<HTMLElement>(`[data-tour="${escaped}"]`);
  for (const el of Array.from(candidates)) {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    if (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      Number(style.opacity) > 0 &&
      (rect.width > 0 || rect.height > 0)
    ) {
      return el;
    }
  }
  return null;
}

export function tourAttr(key: string): { "data-tour": string } {
  return { "data-tour": key };
}
