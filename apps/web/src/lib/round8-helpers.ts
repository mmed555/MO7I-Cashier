/**
 * Pure helpers for the QA Round 8 fixes, kept framework-free so they can be unit tested with node:test.
 */

export interface ShiftCloseGateInput {
  submitting: boolean;
  /** Cash physically counted from the denominations. */
  totalActualCash: number;
  /** Cashier explicitly confirmed that the drawer really is empty (0.00). */
  zeroCountConfirmed: boolean;
}

/**
 * R8-3: a 0.00 blind count is a legitimate answer (empty drawer against a negative book balance),
 * but it must be an explicit choice, never the untouched default of the form.
 */
export function canSubmitShiftClose({ submitting, totalActualCash, zeroCountConfirmed }: ShiftCloseGateInput): boolean {
  if (submitting) return false;
  if (!Number.isFinite(totalActualCash) || totalActualCash < 0) return false;
  if (totalActualCash === 0) return zeroCountConfirmed;
  return true;
}

/**
 * R8-6: counters that come from localStorage must not paint a false "0" before the first read.
 */
export function shouldShowCountBadge(storageReady: boolean): boolean {
  return storageReady;
}

/**
 * R8-2: the backend answers with Arabic status words, older clients used English keys.
 */
export function resolveZReportStatusLabel(status: unknown): string {
  const value = String(status ?? "").trim();
  switch (value) {
    case "matched":
    case "متزن":
      return "مطابق دفترياً 100%";
    case "surplus":
    case "زيادة":
      return "زيادة نقدية";
    case "shortage":
    case "عجز":
      return "عجز نقدي";
    default:
      return value || "مغلق";
  }
}
