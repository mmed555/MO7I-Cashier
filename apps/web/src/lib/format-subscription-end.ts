/**
 * Arabic-friendly subscription end date (YYYY-MM-DD) or «غير محدد».
 */
export function formatSubscriptionEnd(iso: string | null | undefined): string {
  if (iso == null || String(iso).trim() === "") {
    return "غير محدد";
  }

  const normalized = String(iso).trim();
  const datePart = normalized.includes("T")
    ? normalized.split("T")[0]!
    : normalized.slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return "غير محدد";
  }

  return datePart;
}