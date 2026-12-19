"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { getStoredToken } from "@/lib/api";
import {
  fetchToursBootstrap,
  findTourTargetElement,
  matchTourForPathname,
  readCachedToursBootstrap,
  recordTourProgress,
  writeCachedToursBootstrap,
  type GuidedTour,
  type GuidedTourStep,
  type OnboardingSummary,
  type TourBootstrapData,
} from "@/lib/tours";
import { TourOverlay } from "./TourOverlay";

export const PENDING_TOUR_SESSION_KEY = "mo7i_pending_tour_key";
export const OPEN_SIDEBAR_FOR_TOUR_EVENT = "casher:open-sidebar-for-tour";

interface ActiveTourState {
  tour: GuidedTour;
  steps: GuidedTourStep[];
  stepIndex: number;
  targetElement: HTMLElement | null;
}

interface TourContextValue {
  loading: boolean;
  tours: GuidedTour[];
  onboardingSummary: OnboardingSummary | null;
  currentPageTour: GuidedTour | null;
  activeTour: GuidedTour | null;
  promptTour: GuidedTour | null;
  startTour: (tourKey: string, options?: { replay?: boolean; navigateIfNeeded?: boolean }) => void;
  startCurrentPageTour: (replay?: boolean) => void;
  nextStep: () => void;
  prevStep: () => void;
  skipTour: () => void;
  completeTour: () => void;
  dismissPromptTour: (persistDismissal?: boolean) => void;
  refreshBootstrap: () => Promise<void>;
}

const TourContext = createContext<TourContextValue | null>(null);

export function useTour(): TourContextValue {
  const ctx = useContext(TourContext);
  if (!ctx) {
    throw new Error("useTour must be used inside a TourProvider");
  }
  return ctx;
}

export function useOptionalTour(): TourContextValue | null {
  return useContext(TourContext);
}

/**
 * Resolve available steps for the current DOM, silently skipping steps whose target is hidden/absent.
 */
function resolveVisibleSteps(steps: GuidedTourStep[]): Array<{ step: GuidedTourStep; el: HTMLElement }> {
  const resolved: Array<{ step: GuidedTourStep; el: HTMLElement }> = [];
  for (const step of steps) {
    const el = findTourTargetElement(step.target_selector);
    if (el) {
      resolved.push({ step, el });
    }
  }
  return resolved;
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [bootstrap, setBootstrap] = useState<TourBootstrapData | null>(() =>
    readCachedToursBootstrap(),
  );
  const [active, setActive] = useState<ActiveTourState | null>(null);
  const [promptTour, setPromptTour] = useState<GuidedTour | null>(null);

  const [dismissedPromptsThisSession, setDismissedPromptsThisSession] = useState<string[]>([]);
  const autoCheckedPathRef = useRef<string | null>(null);
  const lastPathnameRef = useRef<string | null>(pathname);

  const refreshBootstrap = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const fresh = await fetchToursBootstrap();
      if (fresh) {
        setBootstrap(fresh);
      }
    } catch {
      // Keep cached bootstrap if network is transiently unavailable
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let activeEffect = true;
    (async () => {
      const token = getStoredToken();
      if (!token) {
        if (activeEffect) setLoading(false);
        return;
      }
      try {
        const fresh = await fetchToursBootstrap();
        if (activeEffect && fresh) {
          setBootstrap(fresh);
        }
      } catch {
        // Keep cached bootstrap if network is transiently unavailable
      } finally {
        if (activeEffect) setLoading(false);
      }
    })();
    return () => {
      activeEffect = false;
    };
  }, []);

  const tours = useMemo(() => bootstrap?.tours ?? [], [bootstrap]);
  const onboardingSummary = bootstrap?.onboarding ?? null;
  const currentPageTour = useMemo(
    () => matchTourForPathname(tours, pathname),
    [tours, pathname],
  );

  const updateLocalTourProgress = useCallback(
    (tourKey: string, status: "in_progress" | "completed" | "skipped" | "dismissed", version: number, stepIndex: number) => {
      setBootstrap((prev) => {
        if (!prev) return prev;
        const next: TourBootstrapData = {
          ...prev,
          tours: prev.tours.map((t) => {
            if (t.tour_key !== tourKey) return t;
            return {
              ...t,
              is_new: false,
              needs_update: false,
              should_auto_launch: false,
              progress: {
                status,
                last_step_index: stepIndex,
                seen_version: Math.max(t.progress?.seen_version ?? 0, version),
                views_count: (t.progress?.views_count ?? 0) + 1,
                replayed_count: t.progress?.replayed_count ?? 0,
                started_at: t.progress?.started_at ?? new Date().toISOString(),
                completed_at: status === "completed" ? new Date().toISOString() : t.progress?.completed_at ?? null,
                skipped_at: status === "skipped" || status === "dismissed" ? new Date().toISOString() : null,
              },
            };
          }),
        };
        writeCachedToursBootstrap(next);
        return next;
      });
    },
    [],
  );

  // Cleanly tear down active tour & prompt whenever route changes (no leaked overlays/listeners)
  useEffect(() => {
    if (lastPathnameRef.current !== pathname) {
      lastPathnameRef.current = pathname;
      setActive(null);
      setPromptTour(null);
      autoCheckedPathRef.current = null;
    }
  }, [pathname]);

  const launchResolvedTour = useCallback(
    (tour: GuidedTour, isReplay: boolean) => {
      if (typeof window === "undefined") return;

      // If any step lives in the mobile sidebar, request sidebar open before scanning
      const needsSidebar = tour.steps.some((s) => s.mobile_container_hint === "sidebar");
      const tryStart = (attempt: number) => {
        const visible = resolveVisibleSteps(tour.steps);

        if (visible.length === 0) {
          if (attempt === 0 && needsSidebar && window.innerWidth < 768) {
            window.dispatchEvent(new CustomEvent(OPEN_SIDEBAR_FOR_TOUR_EVENT));
          }
          if (attempt < 4) {
            window.setTimeout(() => tryStart(attempt + 1), 220);
          }
          return;
        }

        setPromptTour(null);
        setActive({
          tour,
          steps: visible.map((v) => v.step),
          stepIndex: 0,
          targetElement: visible[0].el,
        });

        void recordTourProgress(tour.tour_key, isReplay ? "replayed" : "started", 0);
        updateLocalTourProgress(
          tour.tour_key,
          isReplay && tour.progress?.status === "completed" ? "completed" : "in_progress",
          tour.version,
          0,
        );
      };

      tryStart(0);
    },
    [updateLocalTourProgress],
  );

  const startTour = useCallback(
    (tourKey: string, options?: { replay?: boolean; navigateIfNeeded?: boolean }) => {
      const target = tours.find((t) => t.tour_key === tourKey);
      if (!target) return;

      const isReplay = options?.replay ?? Boolean(target.progress);
      const matchedHere = matchTourForPathname([target], pathname);

      if (!matchedHere && options?.navigateIfNeeded !== false) {
        try {
          sessionStorage.setItem(PENDING_TOUR_SESSION_KEY, tourKey);
        } catch {
          // ignore
        }
        router.push(target.route_pattern);
        return;
      }

      launchResolvedTour(target, isReplay);
    },
    [tours, pathname, router, launchResolvedTour],
  );

  const startCurrentPageTour = useCallback(
    (replay = true) => {
      if (!currentPageTour) return;
      launchResolvedTour(currentPageTour, replay);
    },
    [currentPageTour, launchResolvedTour],
  );

  const goToStep = useCallback(
    (nextIndex: number) => {
      setActive((prev) => {
        if (!prev) return null;
        if (nextIndex < 0 || nextIndex >= prev.steps.length) return prev;

        // Walk forward/backward to find next visible element safely (silent skip if disappeared)
        const direction = nextIndex >= prev.stepIndex ? 1 : -1;
        let cursor = nextIndex;
        while (cursor >= 0 && cursor < prev.steps.length) {
          const candidateStep = prev.steps[cursor];
          if (candidateStep.mobile_container_hint === "sidebar" && window.innerWidth < 768) {
            window.dispatchEvent(new CustomEvent(OPEN_SIDEBAR_FOR_TOUR_EVENT));
          }
          const el = findTourTargetElement(candidateStep.target_selector);
          if (el) {
            void recordTourProgress(prev.tour.tour_key, "step", cursor);
            return {
              ...prev,
              stepIndex: cursor,
              targetElement: el,
            };
          }
          cursor += direction;
        }

        // If no further steps remain visible, cleanly finish
        if (direction > 0) {
          void recordTourProgress(prev.tour.tour_key, "completed", prev.steps.length - 1);
          updateLocalTourProgress(
            prev.tour.tour_key,
            "completed",
            prev.tour.version,
            prev.steps.length - 1,
          );
          return null;
        }

        return prev;
      });
    },
    [updateLocalTourProgress],
  );

  const nextStep = useCallback(() => {
    if (!active) return;
    if (active.stepIndex + 1 >= active.steps.length) {
      const finished = active;
      setActive(null);
      void recordTourProgress(finished.tour.tour_key, "completed", finished.steps.length - 1);
      updateLocalTourProgress(
        finished.tour.tour_key,
        "completed",
        finished.tour.version,
        finished.steps.length - 1,
      );
      return;
    }
    goToStep(active.stepIndex + 1);
  }, [active, goToStep, updateLocalTourProgress]);

  const prevStep = useCallback(() => {
    if (!active || active.stepIndex <= 0) return;
    goToStep(active.stepIndex - 1);
  }, [active, goToStep]);

  const skipTour = useCallback(() => {
    if (!active) return;
    const current = active;
    setActive(null);
    void recordTourProgress(current.tour.tour_key, "skipped", current.stepIndex);
    updateLocalTourProgress(
      current.tour.tour_key,
      "skipped",
      current.tour.version,
      current.stepIndex,
    );
  }, [active, updateLocalTourProgress]);

  const completeTour = useCallback(() => {
    if (!active) return;
    const current = active;
    setActive(null);
    void recordTourProgress(current.tour.tour_key, "completed", current.steps.length - 1);
    updateLocalTourProgress(
      current.tour.tour_key,
      "completed",
      current.tour.version,
      current.steps.length - 1,
    );
  }, [active, updateLocalTourProgress]);

  const dismissPromptTour = useCallback(
    (persistDismissal = false) => {
      if (!promptTour) return;
      setDismissedPromptsThisSession((prev) =>
        prev.includes(promptTour.tour_key) ? prev : [...prev, promptTour.tour_key],
      );
      if (persistDismissal) {
        void recordTourProgress(promptTour.tour_key, "dismissed", 0);
        updateLocalTourProgress(promptTour.tour_key, "dismissed", promptTour.version, 0);
      }
      setPromptTour(null);
    },
    [promptTour, updateLocalTourProgress],
  );

  // Keyboard navigation while active (Escape closes, ArrowLeft/ArrowRight RTL-aware)
  useEffect(() => {
    if (!active) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isTyping = targetTag === "input" || targetTag === "textarea" || targetTag === "select";

      if (e.key === "Escape") {
        e.preventDefault();
        skipTour();
        return;
      }

      if (isTyping) return;

      const isRtl =
        document.documentElement.dir === "rtl" ||
        getComputedStyle(document.documentElement).direction === "rtl";

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (isRtl) nextStep();
        else prevStep();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (isRtl) prevStep();
        else nextStep();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active, nextStep, prevStep, skipTour]);

  // Handle pending tour (cross-page launch or ?startTour=...) + auto-launch / gentle prompt on first visit
  useEffect(() => {
    if (loading || !bootstrap || active) return;

    // 1. Check ?startTour=<key> query param or cross-page sessionStorage trigger
    let requestedTourKey: string | null = null;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get("startTour");
      if (fromUrl) {
        requestedTourKey = fromUrl;
        params.delete("startTour");
        const cleanQuery = params.toString();
        const nextUrl = cleanQuery ? `${pathname}?${cleanQuery}` : pathname;
        window.history.replaceState({}, "", nextUrl);
      } else {
        try {
          const pending = sessionStorage.getItem(PENDING_TOUR_SESSION_KEY);
          if (pending) {
            requestedTourKey = pending;
            sessionStorage.removeItem(PENDING_TOUR_SESSION_KEY);
          }
        } catch {
          // ignore
        }
      }
    }

    if (requestedTourKey) {
      const requested = tours.find((t) => t.tour_key === requestedTourKey);
      if (requested && matchTourForPathname([requested], pathname)) {
        const timer = window.setTimeout(() => {
          launchResolvedTour(requested, Boolean(requested.progress));
        }, 420);
        return () => window.clearTimeout(timer);
      }
    }

    // 2. Check automatic first-visit or version-update tour for current route
    if (!currentPageTour || autoCheckedPathRef.current === `${pathname}:${currentPageTour.tour_key}:${currentPageTour.version}`) {
      return;
    }

    autoCheckedPathRef.current = `${pathname}:${currentPageTour.tour_key}:${currentPageTour.version}`;

    if (currentPageTour.should_auto_launch) {
      const timer = window.setTimeout(() => {
        // Avoid colliding with an already open Radix modal
        if (document.querySelector('[role="dialog"][data-state="open"]')) return;
        launchResolvedTour(currentPageTour, false);
      }, 650);
      return () => window.clearTimeout(timer);
    }

    const isUnseenSecondary = currentPageTour.is_new && !currentPageTour.auto_launch;
    const isUpdated = currentPageTour.needs_update;

    if (
      (isUnseenSecondary || isUpdated) &&
      !dismissedPromptsThisSession.includes(currentPageTour.tour_key)
    ) {
      const timer = window.setTimeout(() => {
        setPromptTour(currentPageTour);
      }, 750);
      return () => window.clearTimeout(timer);
    }
  }, [
    loading,
    bootstrap,
    active,
    tours,
    currentPageTour,
    pathname,
    launchResolvedTour,
    dismissedPromptsThisSession,
  ]);

  const value = useMemo<TourContextValue>(
    () => ({
      loading,
      tours,
      onboardingSummary,
      currentPageTour,
      activeTour: active?.tour ?? null,
      promptTour,
      startTour,
      startCurrentPageTour,
      nextStep,
      prevStep,
      skipTour,
      completeTour,
      dismissPromptTour,
      refreshBootstrap,
    }),
    [
      loading,
      tours,
      onboardingSummary,
      currentPageTour,
      active?.tour,
      promptTour,
      startTour,
      startCurrentPageTour,
      nextStep,
      prevStep,
      skipTour,
      completeTour,
      dismissPromptTour,
      refreshBootstrap,
    ],
  );

  return (
    <TourContext.Provider value={value}>
      {children}
      {active && (
        <TourOverlay
          tour={active.tour}
          step={active.steps[active.stepIndex]}
          stepIndex={active.stepIndex}
          totalSteps={active.steps.length}
          targetElement={active.targetElement}
          onNext={nextStep}
          onPrev={prevStep}
          onSkip={skipTour}
          onComplete={completeTour}
        />
      )}
    </TourContext.Provider>
  );
}
