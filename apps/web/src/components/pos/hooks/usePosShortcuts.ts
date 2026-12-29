import { useEffect, useRef } from "react";
import type { PosPaymentMethod } from "@/lib/pos-helpers";

export interface PosShortcutActions {
  cartLength: number;
  hasModalOpen: boolean;
  openPaymentWithMethod: (method: PosPaymentMethod) => void;
  focusBarcodeInput: () => void;
  requestClearCart: () => void;
  handleHoldInvoice: () => void;
  openHeldInvoices: () => void;
  openDrawer: () => void;
  toggleShortcuts: () => void;
  closeAllModals: () => void;
}

export function usePosShortcuts(actions: PosShortcutActions) {
  const shortcutActionsRef = useRef<PosShortcutActions>(actions);

  useEffect(() => {
    shortcutActionsRef.current = actions;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const current = shortcutActionsRef.current;
      if (e.key === "Escape") {
        current.closeAllModals();
        return;
      }
      if (e.key === "F1") {
        e.preventDefault();
        current.toggleShortcuts();
        return;
      }
      if (current.hasModalOpen) return;
      if (e.key === "F2") {
        e.preventDefault();
        if (current.cartLength > 0) current.openPaymentWithMethod("cash");
      } else if (e.key === "F3") {
        e.preventDefault();
        if (current.cartLength > 0) current.openPaymentWithMethod("card");
      } else if (e.key === "F4") {
        e.preventDefault();
        if (current.cartLength > 0) current.openPaymentWithMethod("split");
      } else if (e.key === "F5") {
        e.preventDefault();
        current.focusBarcodeInput();
      } else if (e.key === "F8") {
        e.preventDefault();
        current.requestClearCart();
      } else if (e.key === "F9") {
        e.preventDefault();
        if (current.cartLength > 0) current.handleHoldInvoice();
        else current.openHeldInvoices();
      } else if (e.key === "F10") {
        e.preventDefault();
        current.openDrawer();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
