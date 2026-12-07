"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber, formatArDate } from "@/lib/store-currency";
import {
  History,
  ArrowRight,
  Search,
  Printer,
  Download,
  AlertCircle,
  Package,
  RefreshCw,
} from "lucide-react";

interface ProductSummary {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  brand: string;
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
  referenceId: number | null;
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

export default function ProductMovementDetailPage() {
  const params = useParams();
  const productId = String(params.id ?? "");
  const { symbol: currencySymbol } = useStoreCurrency();

  const [product, setProduct] = useState<ProductSummary | null>(null);
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "in" | "out">("all");
  const [searchDoc, setSearchDoc] = useState("");

  const loadMovements = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await authFetch(`/api/products/${productId}/movements`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.product) {
        setErrorMsg("تعذر العثور على الصنف المطلوب في نطاق متجرك.");
        setProduct(null);
        setMovements([]);
        return;
      }

      const p = data.product as Record<string, unknown>;
      setProduct({
        id: Number(p.id ?? productId),
        name: String(p.name ?? ""),
        sku: String(p.sku ?? `PRD-${String(p.id ?? productId).padStart(4, "0")}`),
        barcode: String(p.barcode ?? "—"),
        category: String(p.category ?? "عام"),
        brand: String(p.brand ?? ""),
        stockQuantity: Number(p.stock_quantity ?? 0),
        unit: String(p.unit ?? "قطعة"),
        costPrice: Number(p.purchase_price ?? 0),
        salePrice: Number(p.selling_price ?? p.sale_price ?? p.price ?? 0),
      });

      const txList = (data.data?.data ?? data.data ?? []) as Array<Record<string, unknown>>;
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
            referenceId: tx.reference_id ? Number(tx.reference_id) : null,
            warehouseName: String(wh?.name ?? "المستودع الرئيسي"),
            userName: String(creator?.name ?? "النظام"),
            notes: String(tx.notes ?? ""),
            createdAt: String(tx.created_at ?? ""),
          };
        }),
      );
    } catch {
      setErrorMsg("تعذر تحميل سجل حركة الصنف من الخادم.");
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    if (productId) loadMovements();
  }, [productId, loadMovements]);

  const filtered = movements.filter((m) => {
    const matchesType = typeFilter === "all" || m.type === typeFilter;
    const q = searchDoc.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.notes.toLowerCase().includes(q) ||
      m.warehouseName.toLowerCase().includes(q) ||
      m.userName.toLowerCase().includes(q) ||
      String(m.referenceId ?? "").includes(q);
    return matchesType && matchesSearch;
  });

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 animate-pulse h-24" />
        <div className="bg-white p-6 rounded-2xl border border-slate-200 animate-pulse h-72" />
      </div>
    );
  }

  if (errorMsg || !product) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
        <h2 className="text-lg font-black text-slate-900">{errorMsg || "الصنف غير موجود"}</h2>
        <Link
          href="/admin/products"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-xl text-xs font-bold"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى قائمة الأصناف</span>
        </Link>
      </div>
    );
  }

  const totalIn = movements.filter((m) => m.type === "in").reduce((s, m) => s + Math.abs(m.quantity), 0);
  const totalOut = movements.filter((m) => m.type === "out").reduce((s, m) => s + Math.abs(m.quantity), 0);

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
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black text-slate-900">{product.name}</h2>
              <span className="text-xs font-mono font-bold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md border border-slate-200">
                {product.sku}
              </span>
              <span className="text-xs font-mono text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                {product.barcode}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
              <span>{product.category}</span>
              {product.brand && (
                <>
                  <span>•</span>
                  <span>
                    العلامة: <strong className="text-slate-700">{product.brand}</strong>
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={loadMovements}
            className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold transition-all"
          >
            <RefreshCw className="w-4 h-4" />
            <span>تحديث</span>
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الكشف</span>
          </button>
          <Link
            href={`/admin/products/${product.id}/edit`}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm hover:bg-primary/90 transition-all"
          >
            <Package className="w-4 h-4" />
            <span>تعديل الصنف</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <span className="text-xs font-bold text-slate-500 block">الرصيد الحالي</span>
          <span className="text-2xl font-black text-slate-900 mt-1 block">
            {formatArNumber(product.stockQuantity, { maximumFractionDigits: 2 })} {product.unit}
          </span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <span className="text-xs font-bold text-slate-500 block">التكلفة / سعر البيع</span>
          <span className="text-lg font-black text-primary mt-1 block">
            {formatArNumber(product.costPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / {formatArNumber(product.salePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
          </span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <span className="text-xs font-bold text-slate-500 block">إجمالي الوارد</span>
          <span className="text-2xl font-black text-emerald-700 mt-1 block">
            +{formatArNumber(totalIn, { maximumFractionDigits: 2 })} {product.unit}
          </span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <span className="text-xs font-bold text-slate-500 block">إجمالي الصادر</span>
          <span className="text-2xl font-black text-amber-700 mt-1 block">
            -{formatArNumber(totalOut, { maximumFractionDigits: 2 })} {product.unit}
          </span>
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
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <History className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <p className="font-bold">لا توجد حركات مخزنية مسجلة لهذا الصنف حتى الآن</p>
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
                        {formatArNumber(Math.abs(m.quantity), { maximumFractionDigits: 2 })} {product.unit}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">
                      {formatArNumber(m.balanceAfter, { maximumFractionDigits: 2 })} {product.unit}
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
    </div>
  );
}
