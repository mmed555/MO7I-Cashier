"use client";

import { useCallback, useEffect, useState } from "react";
import {
  apiFetch,
  getStoredToken,
  getStoredUser,
  PERMISSIONS_INVALIDATE_EVENT,
} from "@/lib/api";
import type { MyPermissionsResponse } from "@mo7i/shared-types";

interface PermissionsState {
  loading: boolean;
  loaded: boolean;
  error: boolean;
  isFullAdmin: boolean;
  role: MyPermissionsResponse["role"];
  permissions: Record<string, boolean>;
  can: (actionCode: string) => boolean;
  refresh: () => void;
}

let cachedKey: string | null = null;
let cachedPermissions: MyPermissionsResponse | null = null;
let inflightKey: string | null = null;
let inflightRequest: Promise<MyPermissionsResponse | null> | null = null;

function buildCacheKey(): string {
  if (typeof window === "undefined") return "ssr";
  const token = getStoredToken();
  const user = getStoredUser<{
    id?: number | string | null;
    role_id?: number | string | null;
    user_type?: string | null;
    tenant_id?: number | string | null;
  }>();
  const tokenSuffix = token ? token.slice(-12) : "anon";
  return `${user?.id ?? "none"}:${user?.tenant_id ?? "none"}:${user?.role_id ?? "none"}:${user?.user_type ?? "none"}:${tokenSuffix}`;
}

async function fetchMyPermissions(force = false): Promise<MyPermissionsResponse | null> {
  const key = buildCacheKey();
  if (!force && cachedPermissions && cachedKey === key) {
    return cachedPermissions;
  }
  if (!force && inflightRequest && inflightKey === key) {
    return inflightRequest;
  }

  inflightKey = key;
  inflightRequest = apiFetch<{ success: boolean; data?: MyPermissionsResponse }>(
    "/rbac/my-permissions",
    { skipAuthClear: true }
  )
    .then((json) => {
      const payload = json?.data;
      if (payload) {
        // Ignore stale response if user switched mid-flight.
        if (buildCacheKey() === key) {
          cachedKey = key;
          cachedPermissions = payload;
        }
        return payload;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      if (inflightKey === key) {
        inflightRequest = null;
        inflightKey = null;
      }
    });

  return inflightRequest;
}

export function clearPermissionsCache(): void {
  cachedKey = null;
  cachedPermissions = null;
  inflightKey = null;
  inflightRequest = null;
}

export function usePermissions(): PermissionsState {
  const initialMatches = cachedPermissions && cachedKey === buildCacheKey();
  const [data, setData] = useState<MyPermissionsResponse | null>(
    initialMatches ? cachedPermissions : null
  );
  const [loading, setLoading] = useState<boolean>(!initialMatches);
  const [loaded, setLoaded] = useState<boolean>(Boolean(initialMatches));
  const [error, setError] = useState<boolean>(false);
  const [version, setVersion] = useState<number>(0);

  const refresh = useCallback(() => {
    clearPermissionsCache();
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    const onInvalidate = () => {
      clearPermissionsCache();
      setData(null);
      setLoaded(false);
      setLoading(true);
      setError(false);
      setVersion((v) => v + 1);
    };

    window.addEventListener(PERMISSIONS_INVALIDATE_EVENT, onInvalidate);
    return () => {
      window.removeEventListener(PERMISSIONS_INVALIDATE_EVENT, onInvalidate);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const key = buildCacheKey();
    if (version === 0 && cachedPermissions && cachedKey === key) {
      setData(cachedPermissions);
      setLoading(false);
      setLoaded(true);
      setError(false);
      return;
    }

    setLoading(true);
    fetchMyPermissions(version > 0).then((res) => {
      if (!active) return;
      if (res) {
        setData(res);
        setError(false);
      } else {
        setData(null);
        setError(true);
      }
      setLoaded(true);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [version]);

  const isFullAdmin = Boolean(data?.is_full_admin);
  const role = data?.role ?? null;
  const permissions = data?.permissions ?? {};

  // Fail-closed: never grant actions if permissions failed to load or are explicitly false.
  const can = useCallback(
    (actionCode: string): boolean => {
      if (!data) return false;
      if (data.is_full_admin) return true;
      return Boolean(data.permissions?.[actionCode]);
    },
    [data]
  );

  return { loading, loaded, error, isFullAdmin, role, permissions, can, refresh };
}
