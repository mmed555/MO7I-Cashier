"use client";

import { useEffect, useState } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";

export type InventoryActionCode =
  | "inventory_create_transfer"
  | "inventory_approve_transfer"
  | "inventory_create_audit"
  | "inventory_approve_audit"
  | "inventory_zero_audit"
  | "inventory_record_waste"
  | "inventory_manage_batches";

export type InventoryPermissionsMap = Partial<Record<InventoryActionCode, boolean>>;

/**
 * Fetches granular inventory RBAC permissions for the current user.
 * Defaults to permissive when loading or if the endpoint is unavailable so UI never deadlocks.
 */
export function useInventoryPermissions() {
  const [permissions, setPermissions] = useState<InventoryPermissionsMap>({});
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/inventory/my-permissions`, {
      headers: getAuthHeaders(),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.status === "success" && json.data && typeof json.data === "object") {
          setPermissions(json.data as InventoryPermissionsMap);
          if (json.labels && typeof json.labels === "object") {
            setLabels(json.labels as Record<string, string>);
          }
        }
      })
      .catch(() => {
        // Ignore abort or network errors; backend remains authoritative.
      })
      .finally(() => {
        setIsLoaded(true);
      });

    return () => controller.abort();
  }, []);

  const can = (action: InventoryActionCode): boolean => {
    if (!isLoaded) return true;
    if (permissions[action] === undefined) return true;
    return Boolean(permissions[action]);
  };

  const label = (action: InventoryActionCode): string => labels[action] ?? action;

  return { permissions, labels, can, label, isLoaded };
}
