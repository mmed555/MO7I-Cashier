"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber, formatArDate } from "@/lib/store-currency";
import {
  History,
  ArrowRight,
  Search,
  Printer,
  Package,
  RefreshCw,
} from "lucide-react";

interface ProductOption {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  stockQuantity: number;
  unit: string;
  costPrice: number;
  salePrice: number;
}

interface StockMovementRow {
  id: number;
  type: string;
  quantity: number;
  balanceAfter: number;
  referenceType: string;
  warehouseName: string;
  userName: string;
  notes: string;
  createdAt: string;
}

function movementTypeLabel(type: string, refType: string): string {
  if (refType === "opening_stock") return "رصيد افتتاحي";
  if (refType === "sale_invoice" || refType === "sales_invoice") return "بيع نقطة بيع";
  if (refType === "sale_return" || refType === "sales_return") return "مرتجع مبيعات";
  if (refType === "purchase_invoice") return "فاتورة مشتريات";
  if (refType === "purchase_return") return "مرتجع مشتريات";
  if (refType === "stock_transfer") return "تحويل مخزني";
  if (refType === "stock_audit") return "تسوية جرد";
  if (refType === "damaged_goods" || refType === "waste") return "تالف وهالك";
  if (type === "in") return "وارد للمخزن";
  if (type === "out") return "صادر من المخزن";
  return "حركة مخزنية";
}

export default function ProductMovementMasterPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingMovements, setLoadingMovements] = useState(false);
  const [searchDoc, setSearchDoc] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "in" | "out">("all");

  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const res = await authFetch("/api/products?per_page=500");
      const data = await res.json().catch(() => null);
      const rows = (data?.data?.data ?? data?.data ?? []) as Array<Record<string, unknown>>;
      const mapped = rows.map((p) => {
        const id = Number(p.id ?? 0);
        return {
          id,
          name: String(p.name ?? ""),
          sku: String(p.sku ?? `PRD-${String(id).padStart(4, "0")}`),
          barcode: String(p.barcode ?? "—"),
          category: String(p.category ?? "عام"),
          stockQuantity: Number(p.stock_quantity ?? 0),
          unit: String(p.unit ?? "قطعة"),
          costPrice: Number(p.purchase_price ?? 0),
          salePrice: Number(p.selling_price ?? p.sale_price ?? p.price ?? 0),
        };
      });
      setProducts(mapped);
      if (mapped.length > 0) {
        setSelectedId((prev) => (prev && mapped.some((p) => p.id === prev) ? prev : mapped[0].id));
      } else {
        setSelectedId(null);
      }
    } catch {
      setProducts([]);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const loadMovements = useCallback(async (id: number) => {
    setLoadingMovements(true);
    try {
      const res = await authFetch(`/api/products/${id}/movements`);
      const data = await res.json().catch(() => null);
      const txList = (data?.data?.data ?? data?.data ?? []) as Array<Record<string, unknown>>;
      setMovements(
        txList.map((tx) => {
          const wh = tx.warehouse as Record<string, unknown> | undefined;
          const creator = tx.creator as Record<string, unknown> | undefined;
          return {
            id: Number(tx.id ?? 0),
            type: String(tx.type ?? "in"),
            quantity: Number(tx.quantity ?? 0),
            balanceAfter: Number(tx.balance_after ?? 0),
            referenceType: String(tx.reference_type ?? ""),
            warehouseName: String(wh?.name ?? "المستودع الرئيسي"),
            userName: String(creator?.name ?? "النظام"),
            notes: String(tx.notes ?? ""),
            createdAt: String(tx.created_at ?? ""),
          };
        }),
      );
    } catch {
      setMovements([]);
    } finally {
      setLoadingMovements(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (selectedId) {
      loadMovements(selectedId);
    } else {
      setMovements([]);
    }
  }, [selectedId, loadMovements]);

  const selectedProduct = products.find((p) => p.id === selectedId) ?? null;

  const filtered = movements.filter((m) => {
    const matchesType = typeFilter === "all" || m.type === typeFilter;
    const q = searchDoc.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.notes.toLowerCase().includes(q) ||
      m.warehouseName.toLowerCase().includes(q) ||
      m.userName.toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 rounded-xl transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="text-xl font-black text-slate-900">سجل حركات الأصناف التفصيلي</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              اختر صنفاً من كتالوج متجرك لعرض حركات الوارد والصادر والمرتجعات والجرد
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            value={selectedId ?? ""}
            onChange={(e) => setSelectedId(e.target.value ? Number(e.target.value) : null)}
            disabled={loadingProducts || products.length === 0}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-900 min-w-[220px]"
          >
            {products.length === 0 ? (
              <option value="">لا توجد أصناف مسجلة</option>
            ) : (
              products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))
            )}
          </select>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة</span>
          </button>
        </div>
      </div>

      {!loadingProducts && !selectedProduct ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">لا توجد أصناف مسجلة في المتجر بعد</p>
          <Link
            href="/admin/products/new"
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-xs font-bold"
          >
            إضافة أول صنف
          </Link>
        </div>
      ) : selectedProduct ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <span className="text-xs font-bold text-slate-500 block">الرصيد الحالي</span>
              <span className="text-2xl font-black text-slate-900 mt-1 block">
                {formatArNumber(selectedProduct.stockQuantity, { maximumFractionDigits: 2 })} {selectedProduct.unit}
              </span>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <span className="text-xs font-bold text-slate-500 block">التكلفة / البيع</span>
              <span className="text-lg font-black text-primary mt-1 block">
                {formatArNumber(selectedProduct.costPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / {formatArNumber(selectedProduct.salePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
              </span>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <span className="text-xs font-bold text-slate-500 block">كود الصنف والباركود</span>
              <span className="text-sm font-mono font-bold text-slate-800 mt-1 block">
                {selectedProduct.sku} • {selectedProduct.barcode}
              </span>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <span className="text-xs font-bold text-slate-500 block">القسم</span>
              <span className="text-sm font-bold text-slate-800 mt-1 block">{selectedProduct.category}</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchDoc}
                onChange={(e) => setSearchDoc(e.target.value)}
                placeholder="بحث بالملاحظات، المستودع، أو الموظف..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-9 pl-3 py-2 text-xs font-semibold outline-none focus:border-primary"
              />
            </div>
            <div className="flex items-center gap-2">
              {[
                { id: "all", label: "كل الحركات" },
                { id: "in", label: "الوارد فقط" },
                { id: "out", label: "الصادر فقط" },
              ].map((btn) => (
                <button
                  key={btn.id}
                  onClick={() => setTypeFilter(btn.id as typeof typeFilter)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold ${
                    typeFilter === btn.id ? "bg-primary text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
              <button
                onClick={() => selectedId && loadMovements(selectedId)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600"
              >
                <RefreshCw className={`w-4 h-4 ${loadingMovements ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3.5 px-4">التاريخ</th>
                    <th className="py-3.5 px-4">نوع الحركة</th>
                    <th className="py-3.5 px-4">الكمية</th>
                    <th className="py-3.5 px-4">الرصيد بعد الحركة</th>
                    <th className="py-3.5 px-4">المستودع</th>
                    <th className="py-3.5 px-4">المسؤول</th>
                    <th className="py-3.5 px-4">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {loadingMovements ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400 font-bold">
                        جاري تحميل الحركات...
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <History className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        <p className="font-bold">لا توجد حركات مسجلة لهذا الصنف</p>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-slate-600" dir="ltr">
                          {formatArDate(m.createdAt)}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {movementTypeLabel(m.type, m.referenceType)}
                        </td>
                        <td className="py-3 px-4 font-black">
                          <span className={m.type === "in" ? "text-emerald-700" : "text-red-600"}>
                            {m.type === "in" ? "+" : "-"}
                            {formatArNumber(Math.abs(m.quantity), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {selectedProduct.unit}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-800">
                          {formatArNumber(m.balanceAfter, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {selectedProduct.unit}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{m.warehouseName}</td>
                        <td className="py-3 px-4 text-slate-600">{m.userName}</td>
                        <td className="py-3 px-4 text-slate-500">{m.notes || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
