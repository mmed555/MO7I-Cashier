"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Smartphone,
  Wallet,
  Zap,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  Wifi,
  Gamepad2,
  X,
  History,
  TrendingUp,
  Percent,
  Pencil,
  FileSpreadsheet,
  Truck,
  ShoppingCart,
  ChevronRight,
  ChevronLeft,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatArNumber, formatArDate } from "@/lib/store-currency";
import type {
  DigitalWallet,
  DigitalWalletType,
  DigitalWalletTopup,
  DigitalService,
  DigitalServiceMode,
  DigitalServiceTransaction,
  DigitalWalletStats,
} from "@mo7i/shared-types";

interface SupplierOption {
  id: number;
  code?: string | null;
  name: string;
  phone?: string | null;
  current_balance?: number | string;
}

interface SafeOption {
  id: number;
  name_ar?: string;
  name?: string;
  type?: string;
  current_balance?: number | string;
  status?: string;
}

interface PaginationMeta {
  total: number;
  current_page: number;
  last_page: number;
  per_page: number;
}

const CATEGORIES = [
  { id: "all", name: "جميع الخدمات", icon: Zap },
  { id: "mobile_recharge", name: "شحن رصيد وكروت", icon: Smartphone },
  { id: "utility_bill", name: "فواتير كهرباء ومياه وغاز", icon: Zap },
  { id: "internet", name: "إنترنت منزلي وهاتف أرضي", icon: Wifi },
  { id: "gaming", name: "ألعاب ومنصات إلكترونية", icon: Gamepad2 },
  { id: "gift_card", name: "كروت هدايا وتطبيقات", icon: CreditCard },
];

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "نقدي (من الخزينة)",
  bank_transfer: "تحويل بنكي",
  card: "بطاقة / شبكة",
  check: "شيك",
  credit: "آجل (على حساب المورد)",
};

const TOPUP_STATUS_META: Record<
  DigitalWalletTopup["payment_status"],
  { label: string; badgeClass: string }
> = {
  paid: {
    label: "مسددة بالكامل",
    badgeClass:
      "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]",
  },
  partial: {
    label: "سداد جزئي",
    badgeClass:
      "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  credit: {
    label: "آجل على المورد",
    badgeClass:
      "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
};

const TX_STATUS_META: Record<string, { label: string; badgeClass: string }> = {
  completed: {
    label: "ناجحة",
    badgeClass:
      "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]",
  },
  refunded: {
    label: "مستردة / ملغاة",
    badgeClass:
      "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  failed: {
    label: "فشلت",
    badgeClass:
      "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  pending: {
    label: "قيد الانتظار",
    badgeClass:
      "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

const SERVICE_MODE_LABELS: Record<DigitalServiceMode, { label: string; hint: string; badgeClass: string }> = {
  bill_payment: {
    label: "دفع فواتير",
    hint: "مبلغ متغير + ربح يُكتب لكل فاتورة",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  recharge_card: {
    label: "كارت شحن ثابت",
    hint: "فئات ومبالغ ثابتة + ربح ثابت",
    badgeClass: "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
  },
  airtime: {
    label: "شحن على الهواء",
    hint: "مبلغ مرن + عمولة / رسوم",
    badgeClass: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  },
  wallet_transfer: {
    label: "تحويل محفظة",
    hint: "إرسال من المحفظة للعميل",
    badgeClass: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  wallet_receive: {
    label: "استقبال محفظة",
    hint: "استقبال بالمحفظة وصرف نقدي",
    badgeClass: "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]",
  },
};

function computeFee(type: "percentage" | "fixed" | undefined, rate: number | string | undefined, amount: number): number {
  const numericRate = Number.parseFloat(String(rate ?? 0)) || 0;
  if ((type ?? "percentage") === "percentage") {
    return Number(((amount * numericRate) / 100).toFixed(2));
  }
  return Number(numericRate.toFixed(2));
}

function parseFixedAmountsInput(raw: string): number[] | null {
  const vals = raw
    .split(/[,،\s]+/)
    .map((s) => Number.parseFloat(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (vals.length === 0) return null;
  return Array.from(new Set(vals)).sort((a, b) => a - b);
}

export default function DigitalServicesPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [stats, setStats] = useState<DigitalWalletStats | null>(null);
  const [wallets, setWallets] = useState<DigitalWallet[]>([]);
  const [services, setServices] = useState<DigitalService[]>([]);
  const [transactions, setTransactions] = useState<DigitalServiceTransaction[]>([]);
  const [txPagination, setTxPagination] = useState<PaginationMeta>({
    total: 0,
    current_page: 1,
    last_page: 1,
    per_page: 25,
  });
  const [topups, setTopups] = useState<DigitalWalletTopup[]>([]);
  const [topupsPagination, setTopupsPagination] = useState<PaginationMeta>({
    total: 0,
    current_page: 1,
    last_page: 1,
    per_page: 25,
  });
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [safes, setSafes] = useState<SafeOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "catalog" | "wallets" | "topups" | "transactions"
  >("catalog");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [topupSearch, setTopupSearch] = useState("");
  const [topupStatusFilter, setTopupStatusFilter] = useState<string>("all");
  const [txSearch, setTxSearch] = useState("");

  const [bannerMessage, setBannerMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Top-up invoice modal state
  const [isTopUpWalletModalOpen, setIsTopUpWalletModalOpen] = useState(false);
  const [selectedWalletForTopUp, setSelectedWalletForTopUp] =
    useState<DigitalWallet | null>(null);
  const [topUpForm, setTopUpForm] = useState({
    supplier_id: "",
    safe_id: "",
    invoice_date: new Date().toISOString().slice(0, 10),
    amount: "",
    commission_discount: "0",
    payment_method: "cash",
    paid_amount: "",
    paidManuallyEdited: false,
    reference_number: "",
    notes: "",
  });
  const [topUpSubmitting, setTopUpSubmitting] = useState(false);
  const [topUpError, setTopUpError] = useState<string | null>(null);

  // Create / Edit Wallet modal state
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<DigitalWallet | null>(null);
  const [walletForm, setWalletForm] = useState({
    name: "",
    wallet_type: "machine" as DigitalWalletType,
    provider_code: "fawry",
    supplier_id: "",
    current_balance: "0",
    account_number: "",
    alert_threshold: "500",
    receive_fee_type: "percentage" as "percentage" | "fixed",
    receive_fee_rate: "0",
    send_fee_type: "percentage" as "percentage" | "fixed",
    send_fee_rate: "0",
    is_active: true,
    notes: "",
  });
  const [walletSubmitting, setWalletSubmitting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  // E-Wallet Receive / Send modal state
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [selectedWalletForTransfer, setSelectedWalletForTransfer] =
    useState<DigitalWallet | null>(null);
  const [transferForm, setTransferForm] = useState({
    direction: "out" as "in" | "out",
    customer_identifier: "",
    customer_name: "",
    amount: "",
    customer_fee: "0",
    feeManuallyEdited: false,
    safe_id: "",
    notes: "",
  });
  const [transferSubmitting, setTransferSubmitting] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferSuccessData, setTransferSuccessData] =
    useState<DigitalServiceTransaction | null>(null);

  // Create / Edit Service modal state
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<DigitalService | null>(null);
  const [serviceForm, setServiceForm] = useState({
    wallet_id: "",
    name: "",
    code: "",
    category: "utility_bill",
    service_mode: "bill_payment" as DigitalServiceMode,
    provider_name: "مزود الخدمة",
    commission_type: "fixed" as "percentage" | "fixed",
    commission_rate: "0",
    customer_fee: "0",
    allow_variable_fee: true,
    fixed_amounts_text: "10, 20, 50, 100, 200",
    min_amount: "10",
    max_amount: "5000",
    is_active: true,
    instructions: "",
  });
  const [serviceSubmitting, setServiceSubmitting] = useState(false);
  const [serviceError, setServiceError] = useState<string | null>(null);

  // Quick execute modal
  const [isExecuteModalOpen, setIsExecuteModalOpen] = useState(false);
  const [selectedServiceForExec, setSelectedServiceForExec] =
    useState<DigitalService | null>(null);
  const [execForm, setExecForm] = useState({
    customer_identifier: "",
    customer_name: "",
    amount: 50,
    customer_fee: "0",
    safe_id: "",
    notes: "",
  });
  const [isExecuting, setIsExecuting] = useState(false);
  const [execSuccessData, setExecSuccessData] =
    useState<DigitalServiceTransaction | null>(null);
  const [execError, setExecError] = useState<string | null>(null);

  const showBanner = useCallback((type: "success" | "error", text: string) => {
    setBannerMessage({ type, text });
    window.setTimeout(() => {
      setBannerMessage((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  const fetchTransactionsPage = useCallback(
    async (page = 1, identifier = txSearch) => {
      const params = new URLSearchParams({
        page: String(page),
        per_page: "25",
      });
      if (identifier.trim()) {
        params.set("customer_identifier", identifier.trim());
      }
      const res = await fetch(
        `${API_BASE}/digital-services/transactions?${params.toString()}`,
        { headers: getAuthHeaders() },
      );
      if (res.ok) {
        const json = await res.json();
        setTransactions(Array.isArray(json.data) ? json.data : []);
        if (json.pagination) {
          setTxPagination(json.pagination);
        }
      }
    },
    [txSearch],
  );

  const fetchTopupsPage = useCallback(
    async (
      page = 1,
      search = topupSearch,
      paymentStatus = topupStatusFilter,
    ) => {
      const params = new URLSearchParams({
        page: String(page),
        per_page: "25",
      });
      if (search.trim()) params.set("search", search.trim());
      if (paymentStatus && paymentStatus !== "all") {
        params.set("payment_status", paymentStatus);
      }
      const res = await fetch(
        `${API_BASE}/digital-wallets/topups?${params.toString()}`,
        { headers: getAuthHeaders() },
      );
      if (res.ok) {
        const json = await res.json();
        setTopups(Array.isArray(json.data) ? json.data : []);
        if (json.pagination) {
          setTopupsPagination(json.pagination);
        }
      }
    },
    [topupSearch, topupStatusFilter],
  );

  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [
        statsRes,
        walletsRes,
        servicesRes,
        safesRes,
        suppliersRes,
      ] = await Promise.all([
        fetch(`${API_BASE}/digital-wallets/stats`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/digital-wallets`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/digital-services`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/treasury/safes`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/suppliers`, { headers: getAuthHeaders() }),
      ]);

      if (statsRes.ok) {
        const statsJson = await statsRes.json();
        setStats(statsJson.data || null);
      }
      if (walletsRes.ok) {
        const walletsJson = await walletsRes.json();
        setWallets(Array.isArray(walletsJson.data) ? walletsJson.data : []);
      }
      if (servicesRes.ok) {
        const servicesJson = await servicesRes.json();
        setServices(Array.isArray(servicesJson.data) ? servicesJson.data : []);
      }
      if (safesRes.ok) {
        const safesJson = await safesRes.json();
        const safeList = Array.isArray(safesJson.data) ? safesJson.data : [];
        setSafes(safeList.filter((s: SafeOption) => s.status !== "closed"));
      }
      if (suppliersRes.ok) {
        const suppliersJson = await suppliersRes.json();
        const list = Array.isArray(suppliersJson.data)
          ? suppliersJson.data
          : Array.isArray(suppliersJson.data?.data)
            ? suppliersJson.data.data
            : [];
        setSuppliers(list);
      }

      await Promise.all([
        fetchTransactionsPage(1, ""),
        fetchTopupsPage(1, "", "all"),
      ]);
    } catch (err) {
      console.error("Failed to fetch digital services data:", err);
      showBanner("error", "تعذر تحميل بيانات الخدمات الرقمية والمحافظ.");
    } finally {
      setIsLoading(false);
    }
  }, [fetchTopupsPage, fetchTransactionsPage, showBanner]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void fetchData();
    });
  }, [fetchData]);

  // Open Formal Top-Up Invoice Modal
  const openTopUpModal = (wallet: DigitalWallet) => {
    const defaultSafe =
      safes.find((s) => s.type === "main_safe") ?? safes[0] ?? null;
    setSelectedWalletForTopUp(wallet);
    setTopUpForm({
      supplier_id: wallet.supplier_id ? String(wallet.supplier_id) : "",
      safe_id: defaultSafe ? String(defaultSafe.id) : "",
      invoice_date: new Date().toISOString().slice(0, 10),
      amount: "",
      commission_discount: "0",
      payment_method: "cash",
      paid_amount: "",
      paidManuallyEdited: false,
      reference_number: "",
      notes: "",
    });
    setTopUpError(null);
    setIsTopUpWalletModalOpen(true);
  };

  const parsedTopUpAmount = Math.max(
    0,
    Number.parseFloat(topUpForm.amount) || 0,
  );
  const parsedTopUpDiscount = Math.max(
    0,
    Number.parseFloat(topUpForm.commission_discount) || 0,
  );
  const topUpNetCost = Math.max(
    0,
    Number((parsedTopUpAmount - parsedTopUpDiscount).toFixed(2)),
  );
  const effectivePaidAmount =
    topUpForm.payment_method === "credit"
      ? 0
      : topUpForm.paidManuallyEdited
        ? Math.min(
            topUpNetCost,
            Math.max(0, Number.parseFloat(topUpForm.paid_amount) || 0),
          )
        : topUpNetCost;
  const topUpRemainingAmount = Math.max(
    0,
    Number((topUpNetCost - effectivePaidAmount).toFixed(2)),
  );

  const handleTopUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWalletForTopUp) return;

    if (parsedTopUpAmount < 1) {
      setTopUpError("يرجى إدخال مبلغ شحن صحيح (1 على الأقل).");
      return;
    }
    if (parsedTopUpDiscount > parsedTopUpAmount) {
      setTopUpError("خصم / عمولة الشراء لا يمكن أن يتجاوز مبلغ الشحن.");
      return;
    }
    if (topUpRemainingAmount > 0 && !topUpForm.supplier_id) {
      setTopUpError(
        "يجب تحديد المورد عند تسجيل فاتورة شحن آجلة أو مسددة جزئياً.",
      );
      return;
    }
    if (effectivePaidAmount > 0 && !topUpForm.safe_id) {
      setTopUpError("يجب تحديد الخزينة أو الحساب الذي تم السداد منه.");
      return;
    }

    setTopUpSubmitting(true);
    setTopUpError(null);
    try {
      const payload: Record<string, unknown> = {
        amount: parsedTopUpAmount,
        commission_discount: parsedTopUpDiscount,
        invoice_date: topUpForm.invoice_date,
        payment_method: topUpForm.payment_method,
        paid_amount: effectivePaidAmount,
        supplier_id: topUpForm.supplier_id
          ? Number(topUpForm.supplier_id)
          : null,
        safe_id:
          effectivePaidAmount > 0 && topUpForm.safe_id
            ? Number(topUpForm.safe_id)
            : null,
        reference_number: topUpForm.reference_number.trim() || null,
        notes: topUpForm.notes.trim() || null,
      };

      const res = await fetch(
        `${API_BASE}/digital-wallets/${selectedWalletForTopUp.id}/topup`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setTopUpError(json?.message || "تعذر تسجيل فاتورة شحن المحفظة.");
        return;
      }

      setIsTopUpWalletModalOpen(false);
      showBanner(
        "success",
        json.message ||
          `تم تسجيل فاتورة شحن المحفظة (${json.topup?.invoice_number ?? ""}) بنجاح.`,
      );
      await fetchData();
    } catch {
      setTopUpError("حدث خطأ في الاتصال بالخادم.");
    } finally {
      setTopUpSubmitting(false);
    }
  };

  // Open New / Edit Wallet Modal
  const openCreateWalletModal = () => {
    setEditingWallet(null);
    setWalletForm({
      name: "",
      wallet_type: "machine",
      provider_code: "fawry",
      supplier_id: "",
      current_balance: "0",
      account_number: "",
      alert_threshold: "500",
      receive_fee_type: "percentage",
      receive_fee_rate: "0",
      send_fee_type: "percentage",
      send_fee_rate: "0",
      is_active: true,
      notes: "",
    });
    setWalletError(null);
    setIsWalletModalOpen(true);
  };

  const openEditWalletModal = (wallet: DigitalWallet) => {
    setEditingWallet(wallet);
    setWalletForm({
      name: wallet.name,
      wallet_type: (wallet.wallet_type as DigitalWalletType) || "machine",
      provider_code: wallet.provider_code || "general",
      supplier_id: wallet.supplier_id ? String(wallet.supplier_id) : "",
      current_balance: String(wallet.current_balance ?? 0),
      account_number: wallet.account_number || "",
      alert_threshold: String(wallet.alert_threshold ?? 500),
      receive_fee_type: wallet.receive_fee_type || "percentage",
      receive_fee_rate: String(wallet.receive_fee_rate ?? 0),
      send_fee_type: wallet.send_fee_type || "percentage",
      send_fee_rate: String(wallet.send_fee_rate ?? 0),
      is_active: Boolean(wallet.is_active),
      notes: wallet.notes || "",
    });
    setWalletError(null);
    setIsWalletModalOpen(true);
  };

  const handleSaveWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    setWalletSubmitting(true);
    setWalletError(null);

    try {
      const payload: Record<string, unknown> = {
        name: walletForm.name.trim(),
        wallet_type: walletForm.wallet_type,
        provider_code: walletForm.provider_code,
        supplier_id: walletForm.supplier_id
          ? Number(walletForm.supplier_id)
          : null,
        account_number: walletForm.account_number.trim() || null,
        alert_threshold: Number.parseFloat(walletForm.alert_threshold) || 0,
        receive_fee_type: walletForm.receive_fee_type,
        receive_fee_rate: Number.parseFloat(walletForm.receive_fee_rate) || 0,
        send_fee_type: walletForm.send_fee_type,
        send_fee_rate: Number.parseFloat(walletForm.send_fee_rate) || 0,
        is_active: walletForm.is_active,
        notes: walletForm.notes.trim() || null,
      };
      if (!editingWallet) {
        payload.current_balance =
          Number.parseFloat(walletForm.current_balance) || 0;
      }

      const url = editingWallet
        ? `${API_BASE}/digital-wallets/${editingWallet.id}`
        : `${API_BASE}/digital-wallets`;
      const method = editingWallet ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setWalletError(json?.message || "تعذر حفظ بيانات المحفظة.");
        return;
      }

      setIsWalletModalOpen(false);
      showBanner(
        "success",
        editingWallet
          ? "تم تحديث بيانات الحساب بنجاح."
          : "تم إنشاء الحساب بنجاح.",
      );
      await fetchData();
    } catch {
      setWalletError("حدث خطأ في الاتصال بالخادم.");
    } finally {
      setWalletSubmitting(false);
    }
  };

  // Open E-Wallet Receive / Send Modal
  const openTransferModal = (wallet: DigitalWallet, direction: "in" | "out") => {
    const defaultSafe =
      safes.find((s) => s.type === "pos_drawer") ??
      safes.find((s) => s.type === "main_safe") ??
      safes[0] ??
      null;
    setSelectedWalletForTransfer(wallet);
    setTransferForm({
      direction,
      customer_identifier: "",
      customer_name: "",
      amount: "",
      customer_fee: "0",
      feeManuallyEdited: false,
      safe_id: defaultSafe ? String(defaultSafe.id) : "",
      notes: "",
    });
    setTransferError(null);
    setTransferSuccessData(null);
    setIsTransferModalOpen(true);
  };

  const parsedTransferAmount = Math.max(
    0,
    Number.parseFloat(transferForm.amount) || 0,
  );
  const autoTransferFee = selectedWalletForTransfer
    ? computeFee(
        transferForm.direction === "in"
          ? selectedWalletForTransfer.receive_fee_type
          : selectedWalletForTransfer.send_fee_type,
        transferForm.direction === "in"
          ? selectedWalletForTransfer.receive_fee_rate
          : selectedWalletForTransfer.send_fee_rate,
        parsedTransferAmount,
      )
    : 0;
  const effectiveTransferFee = transferForm.feeManuallyEdited
    ? Math.max(0, Number.parseFloat(transferForm.customer_fee) || 0)
    : autoTransferFee;
  const transferCashAmount =
    transferForm.direction === "in"
      ? Math.max(0, Number((parsedTransferAmount - effectiveTransferFee).toFixed(2)))
      : Number((parsedTransferAmount + effectiveTransferFee).toFixed(2));

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWalletForTransfer) return;

    if (parsedTransferAmount < 1) {
      setTransferError("يرجى إدخال مبلغ صحيح (1 على الأقل).");
      return;
    }
    if (transferForm.direction === "in" && effectiveTransferFee > parsedTransferAmount) {
      setTransferError("رسوم الاستقبال لا يمكن أن تتجاوز قيمة المبلغ المستلم.");
      return;
    }

    setTransferSubmitting(true);
    setTransferError(null);
    try {
      const res = await fetch(
        `${API_BASE}/digital-wallets/${selectedWalletForTransfer.id}/transfer`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            direction: transferForm.direction,
            amount: parsedTransferAmount,
            customer_fee: effectiveTransferFee,
            customer_identifier: transferForm.customer_identifier.trim(),
            customer_name: transferForm.customer_name.trim() || null,
            safe_id: transferForm.safe_id ? Number(transferForm.safe_id) : null,
            notes: transferForm.notes.trim() || null,
          }),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setTransferError(json?.message || "تعذر تنفيذ حركة المحفظة.");
        return;
      }

      setTransferSuccessData(json.data);
      await fetchData();
    } catch {
      setTransferError("حدث خطأ في الاتصال بالخادم.");
    } finally {
      setTransferSubmitting(false);
    }
  };

  // Open Create / Edit Service Modal
  const openCreateServiceModal = () => {
    const preferredWallet =
      wallets.find((w) => (w.wallet_type ?? "machine") === "machine") ?? wallets[0];
    setEditingService(null);
    setServiceForm({
      wallet_id: preferredWallet?.id ? String(preferredWallet.id) : "",
      name: "",
      code: "",
      category: "utility_bill",
      service_mode: "bill_payment",
      provider_name: "مزود الخدمة",
      commission_type: "fixed",
      commission_rate: "0",
      customer_fee: "0",
      allow_variable_fee: true,
      fixed_amounts_text: "10, 20, 50, 100, 200",
      min_amount: "10",
      max_amount: "5000",
      is_active: true,
      instructions: "",
    });
    setServiceError(null);
    setIsServiceModalOpen(true);
  };

  const openEditServiceModal = (service: DigitalService) => {
    setEditingService(service);
    const mode: DigitalServiceMode =
      service.service_mode ||
      (service.category === "utility_bill" ? "bill_payment" : "airtime");
    setServiceForm({
      wallet_id: String(service.wallet_id),
      name: service.name,
      code: service.code || "",
      category: service.category || "utility_bill",
      service_mode: mode,
      provider_name: service.provider_name || "",
      commission_type: service.commission_type || "percentage",
      commission_rate: String(service.commission_rate ?? 0),
      customer_fee: String(service.customer_fee ?? 0),
      allow_variable_fee: Boolean(
        service.allow_variable_fee ?? mode === "bill_payment",
      ),
      fixed_amounts_text: Array.isArray(service.fixed_amounts)
        ? service.fixed_amounts.join(", ")
        : "",
      min_amount: String(service.min_amount ?? 5),
      max_amount: String(service.max_amount ?? 5000),
      is_active: Boolean(service.is_active),
      instructions: service.instructions || "",
    });
    setServiceError(null);
    setIsServiceModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceForm.wallet_id) {
      setServiceError("يرجى إنشاء واختيار ماكينة / محفظة صرف أولاً.");
      return;
    }

    setServiceSubmitting(true);
    setServiceError(null);

    try {
      const fixedAmounts =
        serviceForm.service_mode === "recharge_card" ||
        serviceForm.fixed_amounts_text.trim().length > 0
          ? parseFixedAmountsInput(serviceForm.fixed_amounts_text)
          : null;
      const minVal = Number.parseFloat(serviceForm.min_amount) || 1;
      const maxVal = Math.max(
        minVal,
        Number.parseFloat(serviceForm.max_amount) || minVal,
      );
      const payload = {
        wallet_id: Number(serviceForm.wallet_id),
        name: serviceForm.name.trim(),
        code: serviceForm.code.trim() || null,
        category: serviceForm.category,
        service_mode: serviceForm.service_mode,
        provider_name: serviceForm.provider_name.trim() || "مزود الخدمة",
        commission_type: serviceForm.commission_type,
        commission_rate: Number.parseFloat(serviceForm.commission_rate) || 0,
        customer_fee: Number.parseFloat(serviceForm.customer_fee) || 0,
        allow_variable_fee: serviceForm.allow_variable_fee,
        fixed_amounts: fixedAmounts,
        min_amount: minVal,
        max_amount: maxVal,
        is_active: serviceForm.is_active,
        instructions: serviceForm.instructions.trim() || null,
      };

      const url = editingService
        ? `${API_BASE}/digital-services/${editingService.id}`
        : `${API_BASE}/digital-services`;
      const method = editingService ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setServiceError(json?.message || "تعذر حفظ بيانات الخدمة.");
        return;
      }

      setIsServiceModalOpen(false);
      showBanner(
        "success",
        editingService
          ? "تم تحديث الخدمة الرقمية بنجاح."
          : "تمت إضافة الخدمة الرقمية بنجاح.",
      );
      await fetchData();
    } catch {
      setServiceError("حدث خطأ في الاتصال بالخادم.");
    } finally {
      setServiceSubmitting(false);
    }
  };

  // Open Quick Execute Modal
  const openExecuteModal = (service: DigitalService) => {
    const defaultSafe =
      safes.find((s) => s.type === "pos_drawer") ??
      safes.find((s) => s.type === "main_safe") ??
      safes[0] ??
      null;
    setSelectedServiceForExec(service);
    setExecForm({
      customer_identifier: "",
      customer_name: "",
      amount:
        service.fixed_amounts && service.fixed_amounts.length > 0
          ? service.fixed_amounts[0]
          : Math.max(Number(service.min_amount ?? 1), 50),
      customer_fee: String(Number(service.customer_fee ?? 0)),
      safe_id: defaultSafe ? String(defaultSafe.id) : "",
      notes: "",
    });
    setExecSuccessData(null);
    setExecError(null);
    setIsExecuteModalOpen(true);
  };

  const handleExecuteTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedServiceForExec) return;
    setIsExecuting(true);
    setExecError(null);

    try {
      const allowsVariableFee = Boolean(
        selectedServiceForExec.allow_variable_fee ||
          selectedServiceForExec.service_mode === "bill_payment",
      );
      const res = await fetch(
        `${API_BASE}/digital-services/transactions/execute`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            service_id: selectedServiceForExec.id,
            customer_identifier: execForm.customer_identifier,
            customer_name: execForm.customer_name,
            amount: Number.parseFloat(String(execForm.amount)) || 0,
            customer_fee: allowsVariableFee
              ? Math.max(0, Number.parseFloat(execForm.customer_fee) || 0)
              : undefined,
            safe_id: execForm.safe_id ? Number(execForm.safe_id) : null,
            notes: execForm.notes,
          }),
        },
      );

      const json = await res.json();
      if (res.ok && json.success) {
        setExecSuccessData(json.data);
        await fetchData();
      } else {
        setExecError(
          json.message || "فشلت عملية الشحن، يرجى مراجعة الرصيد والمشغل",
        );
      }
    } catch (err) {
      setExecError(
        err instanceof Error ? err.message : "حدث خطأ في الاتصال بالشبكة",
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const filteredServices = services.filter((srv) => {
    const matchesCategory =
      selectedCategory === "all" || srv.category === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !searchQuery ||
      srv.name.toLowerCase().includes(q) ||
      srv.provider_name.toLowerCase().includes(q) ||
      Boolean(srv.code && srv.code.toLowerCase().includes(q));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Feedback Banner */}
      {bannerMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            bannerMessage.type === "success"
              ? "bg-[#DCFCE7] border-[#BBF7D0] text-[#0F4C3A] dark:bg-[#052E1C] dark:border-[#166534] dark:text-[#22C55E]"
              : "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300"
          }`}
        >
          <span className="flex items-center gap-2">
            {bannerMessage.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {bannerMessage.text}
          </span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20">
            <Zap className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 dark:text-white">
              الخدمات الرقمية والشحن ودفع الفواتير
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              إدارة ماكينات الشحن والموردين، فواتير التغذية، تنفيذ الشحن المباشر أو عبر فاتورة الكاشير
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <Link
            href="/admin/pos"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-2 transition-all"
          >
            <ShoppingCart className="w-4 h-4" />
            البيع من الكاشير (POS)
          </Link>
          <button
            type="button"
            onClick={openCreateWalletModal}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-300 dark:border-slate-700 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-sky-500" />
            إضافة محفظة جديدة
          </button>
          <button
            type="button"
            onClick={openCreateServiceModal}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-sky-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            إضافة خدمة للكتالوج
          </button>
        </div>
      </div>

      {/* Stats Summary Cards */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                إجمالي أرصدة المحافظ
              </span>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                {formatArNumber(stats.total_balance)}{" "}
                <span className="text-xs font-medium text-slate-400">
                  {currencySymbol}
                </span>
              </h3>
              <span className="text-[11px] text-sky-600 dark:text-sky-400 font-bold mt-1 inline-block">
                موزعة على {stats.total_wallets_count} محافظ مشغلين
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <Wallet className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                تحصيلات اليوم الرقمية
              </span>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                {formatArNumber(stats.today_total_collected)}{" "}
                <span className="text-xs font-medium text-slate-400">
                  {currencySymbol}
                </span>
              </h3>
              <span className="text-[11px] text-primary dark:text-[#22C55E] font-bold mt-1 inline-block">
                {stats.today_transactions_count} معاملة منفذة اليوم
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-[#ECFDF5] dark:bg-[#052E1C]/40 border border-[#BBF7D0] dark:border-[#166534]/60 flex items-center justify-center text-primary dark:text-[#22C55E]">
              <TrendingUp className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                عمولات وأرباح المتجر اليوم
              </span>
              <h3 className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
                {formatArNumber(stats.today_commission_earned)}{" "}
                <span className="text-xs font-medium text-slate-400">
                  {currencySymbol}
                </span>
              </h3>
              <span className="text-[11px] text-slate-400 mt-1 inline-block">
                صافي هامش الربح المكتسب
              </span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Percent className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                تنبيهات انخفاض الرصيد
              </span>
              <h3
                className={`text-2xl font-black mt-1 tabular-nums ${
                  stats.low_balance_wallets_count > 0
                    ? "text-rose-600 dark:text-rose-400 animate-pulse"
                    : "text-slate-900 dark:text-white"
                }`}
              >
                {stats.low_balance_wallets_count}
              </h3>
              <span className="text-[11px] text-slate-400 mt-1 inline-block">
                {stats.low_balance_wallets_count > 0
                  ? "محافظ بحاجة لتغذية رصيد فورية"
                  : "جميع المحافظ ضمن الحدود الآمنة"}
              </span>
            </div>
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                stats.low_balance_wallets_count > 0
                  ? "bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-400"
              }`}
            >
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab("catalog")}
          className={`py-3 px-5 font-bold text-xs border-b-2 transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            activeTab === "catalog"
              ? "border-sky-500 text-sky-600 dark:text-sky-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Zap className="w-4 h-4" />
          كتالوج الخدمات ({services.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("wallets")}
          className={`py-3 px-5 font-bold text-xs border-b-2 transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            activeTab === "wallets"
              ? "border-sky-500 text-sky-600 dark:text-sky-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Wallet className="w-4 h-4" />
          محافظ وماكينات المشغلين ({wallets.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("topups")}
          className={`py-3 px-5 font-bold text-xs border-b-2 transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            activeTab === "topups"
              ? "border-sky-500 text-sky-600 dark:text-sky-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          فواتير شحن المحافظ ({topupsPagination.total})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("transactions")}
          className={`py-3 px-5 font-bold text-xs border-b-2 transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            activeTab === "transactions"
              ? "border-sky-500 text-sky-600 dark:text-sky-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <History className="w-4 h-4" />
          سجل المعاملات ({txPagination.total})
        </button>
      </div>

      {/* TAB 1: Services Catalog */}
      {activeTab === "catalog" && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? "bg-sky-600 text-white shadow-md shadow-sky-600/20"
                        : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {cat.name}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="بحث عن خدمة أو كود..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pr-9 pl-4 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="p-10 text-center text-xs font-bold text-slate-400">
              جاري تحميل الخدمات...
            </div>
          ) : filteredServices.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                لا توجد خدمات رقمية مطابقة حالياً
              </p>
              <button
                type="button"
                onClick={openCreateServiceModal}
                className="mt-3 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                إضافة خدمة جديدة
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredServices.map((service) => {
                const wallet = service.wallet;
                const walletBalance = wallet
                  ? Number.parseFloat(String(wallet.current_balance))
                  : 0;
                const minAmt = Number.parseFloat(String(service.min_amount));
                const hasBalance =
                  Boolean(wallet?.is_active) && walletBalance >= minAmt;

                return (
                  <div
                    key={service.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 shadow-sm transition-all flex flex-col justify-between ${
                      service.is_active
                        ? "border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-700"
                        : "border-slate-200/70 dark:border-slate-800/70 opacity-75"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-100 dark:border-sky-900 flex items-center justify-center text-sky-600 dark:text-sky-400">
                          {service.category === "mobile_recharge" ? (
                            <Smartphone className="w-5 h-5" />
                          ) : service.category === "utility_bill" ? (
                            <Zap className="w-5 h-5" />
                          ) : service.category === "gaming" ? (
                            <Gamepad2 className="w-5 h-5" />
                          ) : (
                            <CreditCard className="w-5 h-5" />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {service.code && (
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {service.code}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditServiceModal(service)}
                            title="تعديل الخدمة"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                          {service.name}
                        </h3>
                        {!service.is_active && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">
                            موقفة
                          </span>
                        )}
                      </div>
                      <div className="flex items-center flex-wrap gap-1.5 mt-1">
                        <p className="text-[11px] text-slate-400">
                          {service.provider_name}
                        </p>
                        {(() => {
                          const modeKey: DigitalServiceMode =
                            service.service_mode ||
                            (service.category === "utility_bill" ? "bill_payment" : "airtime");
                          const modeMeta = SERVICE_MODE_LABELS[modeKey] ?? SERVICE_MODE_LABELS.airtime;
                          return (
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${modeMeta.badgeClass}`}>
                              {modeMeta.label}
                            </span>
                          );
                        })()}
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                        <div className="flex items-center justify-between">
                          <span>الماكينة / المحفظة:</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {wallet?.name ?? "غير محددة"}
                          </span>
                        </div>
                        {wallet?.supplier && (
                          <div className="flex items-center justify-between">
                            <span>المورد:</span>
                            <span className="font-bold text-slate-700 dark:text-slate-300">
                              {wallet.supplier.name}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span>رصيد المحفظة المتاح:</span>
                          <span
                            className={`font-mono font-bold ${
                              hasBalance
                                ? "text-primary dark:text-[#22C55E]"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {formatArNumber(walletBalance)} {currencySymbol}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>الربح / الرسوم:</span>
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">
                            {service.allow_variable_fee || service.service_mode === "bill_payment"
                              ? "متغير (يُكتب لكل فاتورة)"
                              : `${
                                  service.commission_type === "percentage"
                                    ? `${service.commission_rate}%`
                                    : `${service.commission_rate} ${currencySymbol}`
                                }${
                                  Number.parseFloat(String(service.customer_fee)) > 0
                                    ? ` (+${service.customer_fee} ${currencySymbol} رسوم)`
                                    : ""
                                }`}
                          </span>
                        </div>
                        {Array.isArray(service.fixed_amounts) && service.fixed_amounts.length > 0 && (
                          <div className="flex items-center flex-wrap gap-1 pt-0.5">
                            {service.fixed_amounts.slice(0, 6).map((amt) => (
                              <span
                                key={amt}
                                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300"
                              >
                                {amt}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center justify-between text-[11px]">
                          <span>الحدود:</span>
                          <span>
                            {service.min_amount} - {service.max_amount}{" "}
                            {currencySymbol}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openExecuteModal(service)}
                      disabled={!hasBalance || !service.is_active}
                      className={`mt-4 w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all ${
                        hasBalance && service.is_active
                          ? "bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/20 cursor-pointer"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      <Zap className="w-4 h-4" />
                      {!service.is_active
                        ? "الخدمة موقفة"
                        : hasBalance
                          ? "تنفيذ شحن / دفع فوري"
                          : "رصيد المحفظة غير كافٍ"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Wallets & Machines */}
      {activeTab === "wallets" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {wallets.map((wallet) => {
            const isLow =
              Number.parseFloat(String(wallet.current_balance)) <=
              Number.parseFloat(String(wallet.alert_threshold));
            const isEWallet = (wallet.wallet_type ?? "machine") === "ewallet";

            return (
              <div
                key={wallet.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 shadow-sm transition-all flex flex-col justify-between ${
                  isLow
                    ? "border-rose-400 dark:border-rose-800 ring-2 ring-rose-500/10"
                    : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center ${
                          isEWallet
                            ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-900 text-emerald-600 dark:text-emerald-400"
                            : "bg-sky-50 dark:bg-sky-950/60 border-sky-100 dark:border-sky-900 text-sky-600 dark:text-sky-400"
                        }`}
                      >
                        <Wallet className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">
                          {wallet.name}
                        </h4>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              isEWallet
                                ? "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]"
                                : "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                            }`}
                          >
                            {isEWallet ? "محفظة إلكترونية (خزنة)" : "ماكينة دفع"}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400 uppercase">
                            {wallet.provider_code}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isLow && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400 border border-rose-300 dark:border-rose-800 flex items-center gap-1 animate-pulse">
                          <AlertTriangle className="w-3 h-3" />
                          رصيد منخفض
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditWalletModal(wallet)}
                        title="تعديل الحساب"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="my-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl p-3 border border-slate-100 dark:border-slate-800/80">
                    <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                      الرصيد الفعلي الحالي:
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-mono font-black text-slate-900 dark:text-white">
                        {formatArNumber(wallet.current_balance)}
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        {currencySymbol}
                      </span>
                    </div>

                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 space-y-1 text-[11px]">
                      {isEWallet && (
                        <>
                          <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                            <span>رسوم الاستقبال / السحب:</span>
                            <span className="font-mono font-bold">
                              {wallet.receive_fee_rate ?? 0}
                              {(wallet.receive_fee_type ?? "percentage") === "percentage"
                                ? "%"
                                : ` ${currencySymbol}`}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-rose-700 dark:text-rose-400">
                            <span>رسوم التحويل / الإرسال:</span>
                            <span className="font-mono font-bold">
                              {wallet.send_fee_rate ?? 0}
                              {(wallet.send_fee_type ?? "percentage") === "percentage"
                                ? "%"
                                : ` ${currencySymbol}`}
                            </span>
                          </div>
                        </>
                      )}
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                        <span className="flex items-center gap-1 text-slate-400">
                          <Truck className="w-3 h-3" />
                          المورد المرتبط:
                        </span>
                        <span className="font-bold">
                          {wallet.supplier ? wallet.supplier.name : "غير مرتبط بمورد"}
                        </span>
                      </div>
                      {wallet.account_number && (
                        <div className="flex items-center justify-between text-slate-500">
                          <span>رقم التاجر / المحفظة:</span>
                          <span className="font-mono">{wallet.account_number}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-slate-400">
                        <span>الخدمات / فواتير الشحن:</span>
                        <span className="font-mono">
                          {wallet.services_count ?? 0} خدمة •{" "}
                          {wallet.topups_count ?? 0} فاتورة
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {isEWallet && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openTransferModal(wallet, "in")}
                        className="py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1 transition-all cursor-pointer"
                      >
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        استقبال / سحب
                      </button>
                      <button
                        type="button"
                        onClick={() => openTransferModal(wallet, "out")}
                        className="py-2 px-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-1 transition-all cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        تحويل / إرسال
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => openTopUpModal(wallet)}
                    className="w-full py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    فاتورة شحن / تغذية من مورد
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: Wallet Top-Up Invoices */}
      {activeTab === "topups" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-72">
                <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="بحث برقم الفاتورة، المرجع، أو المورد..."
                  value={topupSearch}
                  onChange={(e) => setTopupSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      void fetchTopupsPage(1, topupSearch, topupStatusFilter);
                    }
                  }}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
              </div>
              <select
                value={topupStatusFilter}
                onChange={(e) => {
                  const nextStatus = e.target.value;
                  setTopupStatusFilter(nextStatus);
                  void fetchTopupsPage(1, topupSearch, nextStatus);
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <option value="all">كل حالات السداد</option>
                <option value="paid">مسددة بالكامل</option>
                <option value="partial">سداد جزئي</option>
                <option value="credit">آجل على المورد</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  void fetchTopupsPage(1, topupSearch, topupStatusFilter)
                }
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                بحث
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-bold">رقم الفاتورة</th>
                    <th className="py-3 px-4 font-bold">التاريخ</th>
                    <th className="py-3 px-4 font-bold">المحفظة / الماكينة</th>
                    <th className="py-3 px-4 font-bold">المورد</th>
                    <th className="py-3 px-4 font-bold">قيمة الرصيد</th>
                    <th className="py-3 px-4 font-bold">خصم / عمولة</th>
                    <th className="py-3 px-4 font-bold">صافي التكلفة</th>
                    <th className="py-3 px-4 font-bold">المدفوع</th>
                    <th className="py-3 px-4 font-bold">المتبقي (آجل)</th>
                    <th className="py-3 px-4 font-bold">الدفع / الخزينة</th>
                    <th className="py-3 px-4 font-bold">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topups.length === 0 ? (
                    <tr>
                      <td
                        colSpan={11}
                        className="py-10 text-center text-slate-400 font-bold"
                      >
                        لا توجد فواتير شحن محافظ مسجلة حتى الآن.
                      </td>
                    </tr>
                  ) : (
                    topups.map((t) => {
                      const statusMeta = TOPUP_STATUS_META[t.payment_status];
                      return (
                        <tr
                          key={t.id}
                          className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                            {t.invoice_number}
                            {t.reference_number && (
                              <span className="block text-[10px] text-slate-400">
                                مرجع: {t.reference_number}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                            {t.invoice_date}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                            {t.wallet?.name ?? "-"}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-semibold">
                            {t.supplier?.name ?? "شحن مباشر"}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                            {formatArNumber(t.amount)} {currencySymbol}
                          </td>
                          <td className="py-3 px-4 font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                            {formatArNumber(t.commission_discount)}{" "}
                            {currencySymbol}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                            {formatArNumber(t.net_cost)} {currencySymbol}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {formatArNumber(t.paid_amount)} {currencySymbol}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-rose-600 dark:text-rose-400">
                            {formatArNumber(t.remaining_amount)} {currencySymbol}
                          </td>
                          <td className="py-3 px-4 text-[11px] text-slate-600 dark:text-slate-300">
                            {PAYMENT_METHOD_LABELS[t.payment_method] ??
                              t.payment_method}
                            {(t.safe?.name_ar || t.safe?.name) && (
                              <span className="block text-[10px] text-slate-400">
                                {t.safe.name_ar || t.safe.name}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {topupsPagination.last_page > 1 && (
              <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  صفحة {topupsPagination.current_page} من{" "}
                  {topupsPagination.last_page} (إجمالي {topupsPagination.total})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={topupsPagination.current_page <= 1}
                    onClick={() =>
                      void fetchTopupsPage(
                        topupsPagination.current_page - 1,
                        topupSearch,
                        topupStatusFilter,
                      )
                    }
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      topupsPagination.current_page >=
                      topupsPagination.last_page
                    }
                    onClick={() =>
                      void fetchTopupsPage(
                        topupsPagination.current_page + 1,
                        topupSearch,
                        topupStatusFilter,
                      )
                    }
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Transactions History */}
      {activeTab === "transactions" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="بحث برقم المشترك / الهاتف..."
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void fetchTransactionsPage(1, txSearch);
                  }
                }}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>
            <button
              type="button"
              onClick={() => void fetchTransactionsPage(1, txSearch)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              بحث
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-bold">رقم المعاملة</th>
                    <th className="py-3 px-4 font-bold">الخدمة / الحركة</th>
                    <th className="py-3 px-4 font-bold">الاتجاه</th>
                    <th className="py-3 px-4 font-bold">رقم المشترك / الهاتف</th>
                    <th className="py-3 px-4 font-bold">المبلغ</th>
                    <th className="py-3 px-4 font-bold">النقدية (تحصيل / صرف)</th>
                    <th className="py-3 px-4 font-bold">ربح / عمولة</th>
                    <th className="py-3 px-4 font-bold">المحفظة / الخزينة</th>
                    <th className="py-3 px-4 font-bold">المصدر</th>
                    <th className="py-3 px-4 font-bold">الحالة</th>
                    <th className="py-3 px-4 font-bold">التوقيت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {transactions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={11}
                        className="py-10 text-center text-slate-400 font-bold"
                      >
                        لا توجد معاملات مسجلة.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((tx) => {
                      const statusMeta =
                        TX_STATUS_META[tx.status] ?? TX_STATUS_META.pending;
                      const isInbound = tx.direction === "in";
                      return (
                        <tr
                          key={tx.id}
                          className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                            {tx.transaction_ref}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                            {tx.service?.name ?? "حركة محفظة مباشرة"}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${
                                isInbound
                                  ? "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]"
                                  : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              }`}
                            >
                              {isInbound ? (
                                <>
                                  <ArrowDownLeft className="w-3 h-3" />
                                  وارد محفظة
                                </>
                              ) : (
                                <>
                                  <ArrowUpRight className="w-3 h-3" />
                                  صرف محفظة
                                </>
                              )}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                            {tx.customer_identifier}
                            {tx.customer_name && (
                              <span className="block text-[10px] text-slate-400">
                                {tx.customer_name}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                            {formatArNumber(tx.service_amount)} {currencySymbol}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-800 dark:text-slate-200">
                            <span className="block">
                              {formatArNumber(tx.customer_charged)}{" "}
                              {currencySymbol}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {isInbound ? "صُرف للعميل" : "حُصل من العميل"}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            +{formatArNumber(tx.commission_earned)}{" "}
                            {currencySymbol}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                            <span className="block font-bold text-slate-700 dark:text-slate-300">
                              {tx.wallet?.name ?? "-"}
                            </span>
                            {tx.safe && (
                              <span className="block text-[10px] text-slate-400">
                                {tx.safe.name_ar || tx.safe.name || `خزينة #${tx.safe.id}`}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {tx.sales_invoice ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                                كاشير: {tx.sales_invoice.invoice_no}
                              </span>
                            ) : !tx.service ? (
                              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                محفظة مباشرة
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                تنفيذ مباشر
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[11px] text-slate-400 font-mono">
                            {formatArDate(tx.created_at, true)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {txPagination.last_page > 1 && (
              <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  صفحة {txPagination.current_page} من {txPagination.last_page}{" "}
                  (إجمالي {txPagination.total})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={txPagination.current_page <= 1}
                    onClick={() =>
                      void fetchTransactionsPage(
                        txPagination.current_page - 1,
                        txSearch,
                      )
                    }
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      txPagination.current_page >= txPagination.last_page
                    }
                    onClick={() =>
                      void fetchTransactionsPage(
                        txPagination.current_page + 1,
                        txSearch,
                      )
                    }
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 1: Fast Recharge & Execution */}
      {isExecuteModalOpen && selectedServiceForExec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-sky-500" />
                تنفيذ شحن / دفع: {selectedServiceForExec.name}
              </h3>
              <button
                type="button"
                onClick={() => setIsExecuteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {execSuccessData ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-[#DCFCE7] text-primary dark:bg-[#052E1C]/60 dark:text-[#22C55E] mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div>
                  <h4 className="text-base font-black text-slate-900 dark:text-white">
                    تمت العملية بنجاح!
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono">
                    مرجع: {execSuccessData.transaction_ref}
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/60 p-4 rounded-xl text-xs space-y-2 text-right border border-slate-200 dark:border-slate-800">
                  <div className="flex justify-between">
                    <span className="text-slate-500">رقم المشترك / الهاتف:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {execSuccessData.customer_identifier}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">قيمة الشحن:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {formatArNumber(execSuccessData.service_amount)}{" "}
                      {currencySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      الإجمالي المحصل من العميل:
                    </span>
                    <span className="font-mono font-black text-primary dark:text-[#22C55E]">
                      {formatArNumber(execSuccessData.customer_charged)}{" "}
                      {currencySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">عمولة المتجر المحققة:</span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      +{formatArNumber(execSuccessData.commission_earned)}{" "}
                      {currencySymbol}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsExecuteModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            ) : (
              <form onSubmit={handleExecuteTransaction} className="p-6 space-y-4">
                {execError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{execError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الهاتف / كود المشترك / رقم الفاتورة
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: 05XXXXXXXX أو رقم الاشتراك"
                    value={execForm.customer_identifier}
                    onChange={(e) =>
                      setExecForm({
                        ...execForm,
                        customer_identifier: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    اسم العميل (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="اسم العميل"
                    value={execForm.customer_name}
                    onChange={(e) =>
                      setExecForm({ ...execForm, customer_name: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {selectedServiceForExec.service_mode === "recharge_card"
                      ? `فئة الكارت / القيمة (${currencySymbol})`
                      : selectedServiceForExec.service_mode === "bill_payment"
                        ? `قيمة الفاتورة (${currencySymbol})`
                        : `قيمة الشحن المطلوبة (${currencySymbol})`}
                  </label>
                  {Array.isArray(selectedServiceForExec.fixed_amounts) &&
                    selectedServiceForExec.fixed_amounts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {selectedServiceForExec.fixed_amounts.map((den) => (
                          <button
                            key={den}
                            type="button"
                            onClick={() =>
                              setExecForm({ ...execForm, amount: Number(den) })
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition cursor-pointer ${
                              Number(execForm.amount) === Number(den)
                                ? "bg-violet-600 text-white border-violet-600"
                                : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-violet-400"
                            }`}
                          >
                            {formatArNumber(den)}
                          </button>
                        ))}
                      </div>
                    )}
                  <input
                    type="number"
                    required
                    min={Number.parseFloat(String(selectedServiceForExec.min_amount))}
                    max={Number.parseFloat(String(selectedServiceForExec.max_amount))}
                    step="0.01"
                    value={execForm.amount}
                    onChange={(e) =>
                      setExecForm({
                        ...execForm,
                        amount: Number.parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                {(selectedServiceForExec.allow_variable_fee ||
                  selectedServiceForExec.service_mode === "bill_payment") && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      ربح / رسوم الخدمة لهذه العملية ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={execForm.customer_fee}
                      onChange={(e) =>
                        setExecForm({
                          ...execForm,
                          customer_fee: e.target.value,
                        })
                      }
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-indigo-700 dark:text-indigo-300 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الخزينة / الدرج النقدي
                  </label>
                  <select
                    value={execForm.safe_id}
                    onChange={(e) =>
                      setExecForm({
                        ...execForm,
                        safe_id: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">الخزينة الافتراضية</option>
                    {safes.map((safe) => (
                      <option key={safe.id} value={safe.id}>
                        {safe.name_ar || safe.name || `خزينة #${safe.id}`} (
                        {formatArNumber(safe.current_balance ?? 0)}{" "}
                        {currencySymbol})
                      </option>
                    ))}
                  </select>
                </div>

                {(() => {
                  const allowsVar = Boolean(
                    selectedServiceForExec.allow_variable_fee ||
                      selectedServiceForExec.service_mode === "bill_payment",
                  );
                  const activeFee = allowsVar
                    ? Math.max(0, Number.parseFloat(execForm.customer_fee) || 0)
                    : Number.parseFloat(String(selectedServiceForExec.customer_fee ?? 0)) || 0;
                  const amt = Number(execForm.amount) || 0;
                  const commission =
                    computeFee(
                      selectedServiceForExec.commission_type,
                      selectedServiceForExec.commission_rate,
                      amt,
                    ) + activeFee;
                  return (
                    <div className="bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-500">رسوم الخدمة:</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {formatArNumber(activeFee)} {currencySymbol}
                        </span>
                      </div>
                      <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                        <span>المبلغ المطلوب تحصيله:</span>
                        <span className="font-mono text-primary dark:text-[#22C55E]">
                          {formatArNumber(amt + activeFee)} {currencySymbol}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] pt-1 border-t border-slate-200 dark:border-slate-800">
                        <span className="text-slate-500">إجمالي ربح المحل المتوقع:</span>
                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          +{formatArNumber(commission)} {currencySymbol}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsExecuteModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={isExecuting}
                    className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-sky-600/20 disabled:opacity-50 cursor-pointer"
                  >
                    {isExecuting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Zap className="w-4 h-4" />
                    )}
                    تأكيد وتنفيذ العملية
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 2: Formal Wallet Top-Up Invoice from Supplier */}
      {isTopUpWalletModalOpen && selectedWalletForTopUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div>
                <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-sky-500" />
                  فاتورة شحن / تغذية محفظة: {selectedWalletForTopUp.name}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  الرصيد الحالي:{" "}
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                    {formatArNumber(selectedWalletForTopUp.current_balance)}{" "}
                    {currencySymbol}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsTopUpWalletModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleTopUpSubmit} className="p-6 space-y-3.5">
              {topUpError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{topUpError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المورد / وكيل الشحن
                  </label>
                  <select
                    value={topUpForm.supplier_id}
                    onChange={(e) => {
                      setTopUpForm({ ...topUpForm, supplier_id: e.target.value });
                      if (topUpError) setTopUpError(null);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">بدون مورد (تغذية مباشرة)</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.code ? ` (${s.code})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    تاريخ الفاتورة
                  </label>
                  <input
                    type="date"
                    required
                    value={topUpForm.invoice_date}
                    onChange={(e) =>
                      setTopUpForm({ ...topUpForm, invoice_date: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    مبلغ الرصيد المشحون ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    placeholder="مثال: 5000"
                    value={topUpForm.amount}
                    onChange={(e) => {
                      setTopUpForm({ ...topUpForm, amount: e.target.value });
                      if (topUpError) setTopUpError(null);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    خصم / عمولة الشراء ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={topUpForm.commission_discount}
                    onChange={(e) => {
                      setTopUpForm({
                        ...topUpForm,
                        commission_discount: e.target.value,
                      });
                      if (topUpError) setTopUpError(null);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    طريقة السداد
                  </label>
                  <select
                    value={topUpForm.payment_method}
                    onChange={(e) => {
                      const nextMethod = e.target.value;
                      setTopUpForm({
                        ...topUpForm,
                        payment_method: nextMethod,
                        paidManuallyEdited: false,
                        paid_amount: nextMethod === "credit" ? "0" : "",
                      });
                      if (topUpError) setTopUpError(null);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="cash">نقدي من الخزينة</option>
                    <option value="bank_transfer">تحويل بنكي</option>
                    <option value="card">بطاقة / شبكة</option>
                    <option value="check">شيك</option>
                    <option value="credit">آجل (على حساب المورد)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المبلغ المدفوع الآن ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={topUpNetCost}
                    step="0.01"
                    disabled={topUpForm.payment_method === "credit"}
                    value={
                      topUpForm.payment_method === "credit"
                        ? "0"
                        : topUpForm.paidManuallyEdited
                          ? topUpForm.paid_amount
                          : String(topUpNetCost || "")
                    }
                    onChange={(e) =>
                      setTopUpForm({
                        ...topUpForm,
                        paid_amount: e.target.value,
                        paidManuallyEdited: true,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white disabled:opacity-50"
                  />
                </div>
              </div>

              {effectivePaidAmount > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الخزينة / الحساب البنكي المسحوب منه *
                  </label>
                  <select
                    required
                    value={topUpForm.safe_id}
                    onChange={(e) => {
                      setTopUpForm({ ...topUpForm, safe_id: e.target.value });
                      if (topUpError) setTopUpError(null);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">اختر الخزينة...</option>
                    {safes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name_ar || s.name} — الرصيد:{" "}
                        {formatArNumber(s.current_balance ?? 0)}{" "}
                        {currencySymbol}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    مرجع إيصال المورد (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="رقم إيصال الإيداع / التحويل"
                    value={topUpForm.reference_number}
                    onChange={(e) =>
                      setTopUpForm({
                        ...topUpForm,
                        reference_number: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    ملاحظات (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="ملاحظة محاسبية..."
                    value={topUpForm.notes}
                    onChange={(e) =>
                      setTopUpForm({ ...topUpForm, notes: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Financial Summary */}
              <div className="bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">صافي تكلفة الفاتورة:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {formatArNumber(topUpNetCost)} {currencySymbol}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">المخصوم من الخزينة:</span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {formatArNumber(effectivePaidAmount)} {currencySymbol}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-1.5">
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    المتبقي (مديونية آجل للمورد):
                  </span>
                  <span className="font-mono font-black text-rose-600 dark:text-rose-400">
                    {formatArNumber(topUpRemainingAmount)} {currencySymbol}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTopUpWalletModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={topUpSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {topUpSubmitting
                    ? "جاري الحفظ..."
                    : "اعتماد فاتورة الشحن"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Create / Edit Wallet */}
      {isWalletModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Wallet className="w-5 h-5 text-sky-500" />
                {editingWallet
                  ? `تعديل المحفظة: ${editingWallet.name}`
                  : "إضافة محفظة مشغل جديدة"}
              </h3>
              <button
                type="button"
                onClick={() => setIsWalletModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWallet} className="space-y-3">
              {walletError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {walletError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم المحفظة / الماكينة *
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: ماكينة فوري الرئيسية"
                  value={walletForm.name}
                  onChange={(e) =>
                    setWalletForm({ ...walletForm, name: e.target.value })
                  }
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  نوع الحساب *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setWalletForm({
                        ...walletForm,
                        wallet_type: "machine",
                      })
                    }
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      walletForm.wallet_type === "machine"
                        ? "bg-sky-600 text-white border-sky-600"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    ماكينة دفع (فوري / أمان)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setWalletForm({
                        ...walletForm,
                        wallet_type: "ewallet",
                        provider_code:
                          walletForm.provider_code === "fawry" ||
                          walletForm.provider_code === "aman" ||
                          walletForm.provider_code === "opay"
                            ? "wallet"
                            : walletForm.provider_code,
                      })
                    }
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      walletForm.wallet_type === "ewallet"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    محفظة إلكترونية (استقبال / تحويل)
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  {walletForm.wallet_type === "ewallet"
                    ? "تعمل كخزنة ثنائية الاتجاه: استقبال/سحب (يزيد المحفظة ويُصرف نقداً) وتحويل/إرسال (يُخصم من المحفظة ويُحصّل نقداً)."
                    : "تُربط بخدمات الكتالوج مثل دفع الفواتير (ربح متغير)، كروت الشحن الثابتة، والشحن على الهواء."}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    كود المشغل
                  </label>
                  <select
                    value={walletForm.provider_code}
                    onChange={(e) =>
                      setWalletForm({
                        ...walletForm,
                        provider_code: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="general">محفظة خدمات عامة</option>
                    <option value="telecom">مشغل اتصالات</option>
                    <option value="sadad">سداد الفواتير</option>
                    <option value="fawry">فوري</option>
                    <option value="aman">أمان</option>
                    <option value="opay">OPay</option>
                    <option value="vodafone_cash">فودافون كاش</option>
                    <option value="orange_cash">أورنج كاش</option>
                    <option value="instapay">إنستاباي</option>
                    <option value="we_pay">WE Pay</option>
                    <option value="stc_pay">STC Pay</option>
                    <option value="wallet">محفظة إلكترونية</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المورد الافتراضي
                  </label>
                  <select
                    value={walletForm.supplier_id}
                    onChange={(e) =>
                      setWalletForm({
                        ...walletForm,
                        supplier_id: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">بدون مورد محدد</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {walletForm.wallet_type === "ewallet" && (
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-2.5">
                  <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                    إعدادات رسوم المحفظة الافتراضية (قابلة للتعديل في كل حركة)
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        نوع رسوم الاستقبال / السحب
                      </label>
                      <select
                        value={walletForm.receive_fee_type}
                        onChange={(e) =>
                          setWalletForm({
                            ...walletForm,
                            receive_fee_type: e.target.value as "percentage" | "fixed",
                          })
                        }
                        className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="percentage">نسبة (%)</option>
                        <option value="fixed">مبلغ ثابت ({currencySymbol})</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        قيمة رسوم الاستقبال
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={walletForm.receive_fee_rate}
                        onChange={(e) =>
                          setWalletForm({
                            ...walletForm,
                            receive_fee_rate: e.target.value,
                          })
                        }
                        className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        نوع رسوم التحويل / الإرسال
                      </label>
                      <select
                        value={walletForm.send_fee_type}
                        onChange={(e) =>
                          setWalletForm({
                            ...walletForm,
                            send_fee_type: e.target.value as "percentage" | "fixed",
                          })
                        }
                        className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="percentage">نسبة (%)</option>
                        <option value="fixed">مبلغ ثابت ({currencySymbol})</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        قيمة رسوم التحويل
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={walletForm.send_fee_rate}
                        onChange={(e) =>
                          setWalletForm({
                            ...walletForm,
                            send_fee_rate: e.target.value,
                          })
                        }
                        className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                {!editingWallet && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      الرصيد الافتتاحي ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={walletForm.current_balance}
                      onChange={(e) =>
                        setWalletForm({
                          ...walletForm,
                          current_balance: e.target.value,
                        })
                      }
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                )}
                <div className={editingWallet ? "col-span-2" : ""}>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    حد التنبيه لانخفاض الرصيد ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={walletForm.alert_threshold}
                    onChange={(e) =>
                      setWalletForm({
                        ...walletForm,
                        alert_threshold: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  رقم الحساب / المحفظة / التاجر
                </label>
                <input
                  type="text"
                  placeholder="مثال: POS-12345 أو 010XXXXXXXX"
                  value={walletForm.account_number}
                  onChange={(e) =>
                    setWalletForm({
                      ...walletForm,
                      account_number: e.target.value,
                    })
                  }
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>

              {editingWallet && (
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={walletForm.is_active}
                    onChange={(e) =>
                      setWalletForm({
                        ...walletForm,
                        is_active: e.target.checked,
                      })
                    }
                  />
                  المحفظة مفعلة وتقبل العمليات
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsWalletModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={walletSubmitting}
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
                >
                  {walletSubmitting
                    ? "جاري الحفظ..."
                    : editingWallet
                      ? "حفظ التعديلات"
                      : "إنشاء المحفظة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Create / Edit Service */}
      {isServiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 my-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-sky-500" />
                {editingService
                  ? `تعديل الخدمة: ${editingService.name}`
                  : "إضافة خدمة جديدة للكتالوج"}
              </h3>
              <button
                type="button"
                onClick={() => setIsServiceModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-3">
              {serviceError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {serviceError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    اسم الخدمة *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: شحن رصيد فودافون على الهواء"
                    value={serviceForm.name}
                    onChange={(e) =>
                      setServiceForm({ ...serviceForm, name: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الكود (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="VF-AIR"
                    value={serviceForm.code}
                    onChange={(e) =>
                      setServiceForm({ ...serviceForm, code: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المحفظة / الماكينة المرتبطة *
                  </label>
                  <select
                    required
                    value={serviceForm.wallet_id}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        wallet_id: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">اختر ماكينة / محفظة...</option>
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({(w.wallet_type ?? "machine") === "ewallet" ? "محفظة إلكترونية" : "ماكينة دفع"})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    نوع تشغيل الخدمة (طريقة التسعير) *
                  </label>
                  <select
                    value={serviceForm.service_mode}
                    onChange={(e) => {
                      const nextMode = e.target.value as DigitalServiceMode;
                      setServiceForm({
                        ...serviceForm,
                        service_mode: nextMode,
                        allow_variable_fee:
                          nextMode === "bill_payment"
                            ? true
                            : nextMode === "recharge_card"
                              ? false
                              : serviceForm.allow_variable_fee,
                        category:
                          nextMode === "bill_payment"
                            ? "utility_bill"
                            : nextMode === "recharge_card" || nextMode === "airtime"
                              ? "mobile_recharge"
                              : serviceForm.category,
                      });
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="bill_payment">دفع فواتير (مبلغ متغير + ربح لكل فاتورة)</option>
                    <option value="recharge_card">طباعة كروت شحن (فئات ثابتة + ربح ثابت)</option>
                    <option value="airtime">شحن على الهواء (مبلغ مرن + عمولة)</option>
                  </select>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-900/60 text-[11px] text-sky-900 dark:text-sky-200">
                {serviceForm.service_mode === "bill_payment" && (
                  <span>
                    مناسبة لفواتير الكهرباء والمياه والغاز والإنترنت: الكاشير يكتب قيمة الفاتورة والربح/الرسوم يدوياً في كل عملية.
                  </span>
                )}
                {serviceForm.service_mode === "recharge_card" && (
                  <span>
                    مناسبة لطباعة كروت الشحن بفئات ثابتة (مثل 10، 20، 50، 100): حدد الفئات الثابتة والربح الثابت على الكارت.
                  </span>
                )}
                {serviceForm.service_mode === "airtime" && (
                  <span>
                    مناسبة للشحن على الهواء بمبلغ مرن بين الحد الأدنى والأقصى مع عمولة نسبة أو مبلغ ثابت.
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    التصنيف
                  </label>
                  <select
                    value={serviceForm.category}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        category: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="mobile_recharge">شحن رصيد وكروت</option>
                    <option value="utility_bill">
                      فاتورة مرافق (كهرباء/مياه/غاز)
                    </option>
                    <option value="internet">اشتراك إنترنت</option>
                    <option value="gaming">ألعاب إلكترونية</option>
                    <option value="gift_card">كروت هدايا</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    اسم المزود / الشركة *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: فوري / فودافون / كهرباء"
                    value={serviceForm.provider_name}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        provider_name: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    نوع عمولة المحل
                  </label>
                  <select
                    value={serviceForm.commission_type}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        commission_type: e.target.value as
                          | "percentage"
                          | "fixed",
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="percentage">نسبة مئوية (%)</option>
                    <option value="fixed">مبلغ ثابت ({currencySymbol})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {serviceForm.commission_type === "percentage"
                      ? "نسبة العمولة (%)"
                      : `ربح ثابت (${currencySymbol})`}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={serviceForm.commission_rate}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        commission_rate: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {serviceForm.allow_variable_fee
                      ? `رسوم افتراضية (${currencySymbol})`
                      : `رسوم العميل (${currencySymbol})`}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={serviceForm.customer_fee}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        customer_fee: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={serviceForm.allow_variable_fee}
                  onChange={(e) =>
                    setServiceForm({
                      ...serviceForm,
                      allow_variable_fee: e.target.checked,
                    })
                  }
                />
                <span>
                  السماح للكاشير بإدخال/تعديل الربح والرسوم يدوياً في كل عملية (مهم لدفع الفواتير)
                </span>
              </label>

              {(serviceForm.service_mode === "recharge_card" ||
                serviceForm.fixed_amounts_text.trim().length > 0) && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    فئات الكروت / المبالغ الثابتة ({currencySymbol})
                    {serviceForm.service_mode === "recharge_card" ? " *" : " (اختياري)"}
                  </label>
                  <input
                    type="text"
                    placeholder="مثال: 10, 20, 50, 100, 200"
                    value={serviceForm.fixed_amounts_text}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        fixed_amounts_text: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    افصل بين الفئات بفاصلة. تظهر كأزرار اختيار سريعة للكاشير عند التنفيذ.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الحد الأدنى ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={serviceForm.min_amount}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        min_amount: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الحد الأقصى ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={serviceForm.max_amount}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        max_amount: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {editingService && (
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={serviceForm.is_active}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        is_active: e.target.checked,
                      })
                    }
                  />
                  الخدمة متاحة للبيع في الكتالوج والكاشير
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsServiceModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={serviceSubmitting}
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
                >
                  {serviceSubmitting
                    ? "جاري الحفظ..."
                    : editingService
                      ? "حفظ التعديلات"
                      : "إضافة الخدمة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: E-Wallet Receive (In) / Send (Out) */}
      {isTransferModalOpen && selectedWalletForTransfer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div>
                <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  {transferForm.direction === "in" ? (
                    <ArrowDownLeft className="w-5 h-5 text-emerald-500" />
                  ) : (
                    <ArrowUpRight className="w-5 h-5 text-rose-500" />
                  )}
                  {transferForm.direction === "in"
                    ? `استقبال / سحب على: ${selectedWalletForTransfer.name}`
                    : `تحويل / إرسال من: ${selectedWalletForTransfer.name}`}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  رصيد المحفظة الحالي:{" "}
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                    {formatArNumber(selectedWalletForTransfer.current_balance)}{" "}
                    {currencySymbol}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsTransferModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {transferSuccessData ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-[#DCFCE7] text-primary dark:bg-[#052E1C]/60 dark:text-[#22C55E] mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div>
                  <h4 className="text-base font-black text-slate-900 dark:text-white">
                    تم تسجيل حركة المحفظة بنجاح!
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono">
                    مرجع: {transferSuccessData.transaction_ref}
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/60 p-4 rounded-xl text-xs space-y-2 text-right border border-slate-200 dark:border-slate-800">
                  <div className="flex justify-between">
                    <span className="text-slate-500">نوع الحركة:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {transferSuccessData.direction === "in"
                        ? "استقبال (وارد محفظة / صرف نقدي)"
                        : "تحويل (صادر محفظة / تحصيل نقدي)"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">رقم العميل:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {transferSuccessData.customer_identifier}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">قيمة التحويل:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {formatArNumber(transferSuccessData.service_amount)}{" "}
                      {currencySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {transferSuccessData.direction === "in"
                        ? "المدفوع نقداً للعميل:"
                        : "المحصل نقداً من العميل:"}
                    </span>
                    <span className="font-mono font-black text-primary dark:text-[#22C55E]">
                      {formatArNumber(transferSuccessData.customer_charged)}{" "}
                      {currencySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">صافي الربح / الرسوم:</span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      +{formatArNumber(transferSuccessData.commission_earned)}{" "}
                      {currencySymbol}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            ) : (
              <form onSubmit={handleTransferSubmit} className="p-6 space-y-3.5">
                {transferError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{transferError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      setTransferForm({
                        ...transferForm,
                        direction: "in",
                        feeManuallyEdited: false,
                      })
                    }
                    className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      transferForm.direction === "in"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    استقبال / سحب
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTransferForm({
                        ...transferForm,
                        direction: "out",
                        feeManuallyEdited: false,
                      })
                    }
                    className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      transferForm.direction === "out"
                        ? "bg-rose-600 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    تحويل / إرسال
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    رقم المحفظة / الهاتف *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: 010XXXXXXXX"
                    value={transferForm.customer_identifier}
                    onChange={(e) =>
                      setTransferForm({
                        ...transferForm,
                        customer_identifier: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    اسم العميل (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="اسم العميل"
                    value={transferForm.customer_name}
                    onChange={(e) =>
                      setTransferForm({
                        ...transferForm,
                        customer_name: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      المبلغ ({currencySymbol}) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="0.01"
                      placeholder="مثال: 500"
                      value={transferForm.amount}
                      onChange={(e) =>
                        setTransferForm({
                          ...transferForm,
                          amount: e.target.value,
                        })
                      }
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      الربح / الرسوم ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={
                        transferForm.feeManuallyEdited
                          ? transferForm.customer_fee
                          : String(autoTransferFee)
                      }
                      onChange={(e) =>
                        setTransferForm({
                          ...transferForm,
                          customer_fee: e.target.value,
                          feeManuallyEdited: true,
                        })
                      }
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-indigo-700 dark:text-indigo-300"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الخزينة / الدرج النقدي
                  </label>
                  <select
                    value={transferForm.safe_id}
                    onChange={(e) =>
                      setTransferForm({
                        ...transferForm,
                        safe_id: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">الخزينة الافتراضية</option>
                    {safes.map((safe) => (
                      <option key={safe.id} value={safe.id}>
                        {safe.name_ar || safe.name || `خزينة #${safe.id}`} (
                        {formatArNumber(safe.current_balance ?? 0)}{" "}
                        {currencySymbol})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    ملاحظات (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="تفاصيل إضافية للحركة..."
                    value={transferForm.notes}
                    onChange={(e) =>
                      setTransferForm({
                        ...transferForm,
                        notes: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">أثر الحركة على المحفظة:</span>
                    <span
                      className={`font-mono font-bold ${
                        transferForm.direction === "in"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {transferForm.direction === "in" ? "+" : "-"}
                      {formatArNumber(parsedTransferAmount)} {currencySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {transferForm.direction === "in"
                        ? "نقدية تُصرف من الدرج للعميل:"
                        : "نقدية تُودع بالدرج من العميل:"}
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        transferForm.direction === "in"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {transferForm.direction === "in" ? "-" : "+"}
                      {formatArNumber(transferCashAmount)} {currencySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-800 font-bold">
                    <span className="text-slate-700 dark:text-slate-300">
                      ربح المحل:
                    </span>
                    <span className="font-mono text-indigo-600 dark:text-indigo-400">
                      +{formatArNumber(effectiveTransferFee)} {currencySymbol}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsTransferModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={transferSubmitting}
                    className={`px-5 py-2.5 rounded-xl text-white font-bold text-xs flex items-center gap-2 shadow-md disabled:opacity-50 cursor-pointer ${
                      transferForm.direction === "in"
                        ? "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20"
                        : "bg-rose-600 hover:bg-rose-500 shadow-rose-600/20"
                    }`}
                  >
                    {transferSubmitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : transferForm.direction === "in" ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                    {transferForm.direction === "in"
                      ? "تأكيد الاستقبال والصرف النقدي"
                      : "تأكيد التحويل والتحصيل النقدي"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
