import type { DamagedGoods, DamagedGoodsReason, DisposalStatus } from "@/lib/domain-types";

export type WasteVoucherStatus =
  | "pending"
  | "disposed"
  | "written_off"
  | "repaired"
  | "mixed"
  | "reversed";

export interface WasteVoucher {
  voucher_number: string;
  warehouse_id: number;
  warehouse?: { id: number; code?: string | null; name: string } | null;
  recorder?: { id: number; name: string } | null;
  source_audit?: { id: number; audit_number: string } | null;
  created_at?: string | null;
  disposed_at?: string | null;
  items_count: number;
  active_items_count: number;
  pending_count: number;
  disposed_count: number;
  written_off_count: number;
  repaired_count: number;
  reversed_count: number;
  has_audit_items: boolean;
  status_summary: WasteVoucherStatus;
  all_reversed: boolean;
  reasons: DamagedGoodsReason[];
  total_quantity: number;
  total_base_quantity: number;
  total_cost: number;
  notes?: string | null;
  items: DamagedGoods[];
}

export interface WasteStatsData {
  total_records: number;
  total_vouchers: number;
  total_financial_loss: number;
  total_units_lost: number;
  pending_count: number;
  disposed_count: number;
  written_off_count: number;
  repaired_count: number;
  reversed_count: number;
  by_reason: Record<
    DamagedGoodsReason,
    {
      count: number;
      loss: number;
      units: number;
    }
  >;
}

export interface WastePaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface WasteProductUnitOption {
  unit_id: number | null;
  name: string;
  factor: number;
  barcode: string | null;
  is_base: boolean;
  purchase_price: number | null;
}

export interface WasteProductLookupItem {
  id: number;
  name: string;
  barcode?: string | null;
  sku?: string | null;
  unit: string;
  purchase_price: number | null;
  available_stock: number;
  matched_unit_id?: number | null;
  units: WasteProductUnitOption[];
}

export const REASON_OPTIONS: Array<{ value: DamagedGoodsReason; label: string; shortLabel: string }> = [
  { value: "damaged", label: "كسر وتلف مادي", shortLabel: "تلف وكسر" },
  { value: "expired", label: "انتهاء الصلاحية", shortLabel: "انتهاء صلاحية" },
  { value: "lost", label: "فقد أو عجز جرد", shortLabel: "فقد وعجز" },
  { value: "other", label: "أسباب أخرى", shortLabel: "أخرى" },
];

export function getReasonLabel(reason: DamagedGoodsReason | string): string {
  switch (reason) {
    case "expired":
      return "منتهي الصلاحية";
    case "damaged":
      return "تالف / مكسور";
    case "lost":
      return "فقد أو عجز";
    case "other":
      return "أسباب أخرى";
    default:
      return reason || "غير محدد";
  }
}

export function getReasonBadgeClass(reason: DamagedGoodsReason | string): string {
  switch (reason) {
    case "expired":
      return "bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800/60";
    case "damaged":
      return "bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60";
    case "lost":
      return "bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60";
    default:
      return "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  }
}

export function getStatusLabel(item: Pick<DamagedGoods, "disposal_status" | "reversed_at">): string {
  if (item.reversed_at) return "ملغى ومسترجع";
  switch (item.disposal_status) {
    case "disposed":
      return "تم الإعدام";
    case "written_off":
      return "شطب دفتري";
    case "repaired":
      return "تم الاسترداد";
    case "pending":
      return "قيد المراجعة";
    default:
      return item.disposal_status || "غير محدد";
  }
}

export function getStatusBadgeClass(item: Pick<DamagedGoods, "disposal_status" | "reversed_at">): string {
  if (item.reversed_at) {
    return "bg-slate-100 text-slate-600 border border-slate-200 line-through dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-700";
  }
  switch (item.disposal_status) {
    case "disposed":
      return "bg-emerald-50 text-[#0F4C3A] border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60";
    case "written_off":
      return "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700";
    case "repaired":
      return "bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60";
    case "pending":
      return "bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60";
    default:
      return "bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  }
}

export function getVoucherStatusLabel(status: WasteVoucherStatus | string): string {
  switch (status) {
    case "reversed":
      return "ملغى ومسترجع";
    case "mixed":
      return "حالات متعددة";
    case "disposed":
      return "تم الإعدام";
    case "written_off":
      return "شطب دفتري";
    case "repaired":
      return "تم الاسترداد";
    case "pending":
      return "قيد المراجعة";
    default:
      return status || "غير محدد";
  }
}

export function getVoucherStatusBadgeClass(status: WasteVoucherStatus | string): string {
  if (status === "reversed") {
    return "bg-slate-100 text-slate-600 border border-slate-200 line-through dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-700";
  }
  if (status === "mixed") {
    return "bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60";
  }
  return getStatusBadgeClass({ disposal_status: status as DisposalStatus, reversed_at: null });
}

export function isRecordDeductedStatus(status: DisposalStatus): boolean {
  return status === "disposed" || status === "written_off";
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export const EMPTY_WASTE_STATS: WasteStatsData = {
  total_records: 0,
  total_vouchers: 0,
  total_financial_loss: 0,
  total_units_lost: 0,
  pending_count: 0,
  disposed_count: 0,
  written_off_count: 0,
  repaired_count: 0,
  reversed_count: 0,
  by_reason: {
    damaged: { count: 0, loss: 0, units: 0 },
    expired: { count: 0, loss: 0, units: 0 },
    lost: { count: 0, loss: 0, units: 0 },
    other: { count: 0, loss: 0, units: 0 },
  },
};
