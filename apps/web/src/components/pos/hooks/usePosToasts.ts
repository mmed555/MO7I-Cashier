import { useCallback, useState } from "react";
import type { PosToastItem } from "@/lib/pos-helpers";

export function usePosToasts() {
  const [toasts, setToasts] = useState<PosToastItem[]>([]);

  const pushToast = useCallback(
    (toast: Omit<PosToastItem, "id">, durationMs = 3600) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { toasts, pushToast, dismissToast };
}
