"use client";

import { useEffect, useState } from "react";
import { API_BASE, getAuthHeaders, getStoredUser, PERMISSIONS_INVALIDATE_EVENT } from "@/lib/api";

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
 * Fails closed when unavailable or denied so unauthorized controls stay hidden.
 */
export function useInventoryPermissions() {
  const [permissions, setPermissions] = useState<InventoryPermissionsMap>({});
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [isLoaded, setIsLoaded] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const onInvalidate = () => {
      setPermissions({});
      setIsLoaded(false);
      setVersion((v) => v + 1);
    };
    window.addEventListener(PERMISSIONS_INVALIDATE_EVENT, onInvalidate);
    return () => window.removeEventListener(PERMISSIONS_INVALIDATE_EVENT, onInvalidate);
  }, []);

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
        } else {
          setPermissions({});
        }
      })
      .catch(() => {
        // Fail closed; backend remains authoritative.
        setPermissions({});
      })
      .finally(() => {
        setIsLoaded(true);
      });

    return () => controller.abort();
  }, [version]);

  const can = (action: InventoryActionCode): boolean => {
    if (!isLoaded) return false;
    if (permissions[action] !== undefined) {
      return Boolean(permissions[action]);
    }
    const stored = getStoredUser<{ user_type?: string; role_id?: number | null }>();
    return (
      !stored?.role_id &&
      (stored?.user_type === "super_admin" || stored?.user_type === "owner" || stored?.user_type === "admin")
    );
  };

  const label = (action: InventoryActionCode): string => labels[action] ?? action;

  return { permissions, labels, can, label, isLoaded };
}
