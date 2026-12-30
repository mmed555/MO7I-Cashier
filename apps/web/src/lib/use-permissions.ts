"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { MyPermissionsResponse } from "@mo7i/shared-types";

interface PermissionsState {
  loading: boolean;
  isFullAdmin: boolean;
  permissions: Record<string, boolean>;
  can: (actionCode: string) => boolean;
}

let cachedPermissions: MyPermissionsResponse | null = null;
let inflightRequest: Promise<MyPermissionsResponse | null> | null = null;

async function fetchMyPermissions(): Promise<MyPermissionsResponse | null> {
  if (cachedPermissions) return cachedPermissions;
  if (inflightRequest) return inflightRequest;

  inflightRequest = apiFetch<{ success: boolean; data?: MyPermissionsResponse }>(
    "/rbac/my-permissions",
    { skipAuthClear: true }
  )
    .then((json) => {
      const payload = json?.data;
      if (payload) {
        cachedPermissions = payload;
        return payload;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightRequest = null;
    });

  return inflightRequest;
}

export function clearPermissionsCache(): void {
  cachedPermissions = null;
  inflightRequest = null;
}

export function usePermissions(): PermissionsState {
  const [data, setData] = useState<MyPermissionsResponse | null>(cachedPermissions);
  const [loading, setLoading] = useState<boolean>(!cachedPermissions);

  useEffect(() => {
    let active = true;
    if (cachedPermissions) {
      setData(cachedPermissions);
      setLoading(false);
      return;
    }

    fetchMyPermissions().then((res) => {
      if (!active) return;
      setData(res);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const isFullAdmin = Boolean(data?.is_full_admin);
  const permissions = data?.permissions ?? {};

  const can = (actionCode: string): boolean => {
    if (!data) return true; // Avoid flashing/hiding tabs before response resolves
    if (isFullAdmin) return true;
    return Boolean(permissions[actionCode]);
  };

  return { loading, isFullAdmin, permissions, can };
}
