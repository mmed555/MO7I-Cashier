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
  Trash2,
  Target,
  CalendarClock,
  MinusCircle,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatArNumber, formatArDate } from "@/lib/store-currency";
import type {
  DigitalWallet,
  DigitalWalletType,
  DigitalWalletPlanType,
  DigitalInstallmentMode,
  DigitalInstallmentFrequency,
  DigitalWalletDeduction,
  DigitalWalletTopup,
  DigitalService,
  DigitalServiceMode,
  DigitalFeeMode,
  DigitalCardPreset,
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
    label: "إيداع / تحويل",
    hint: "خصم من المحفظة وتحصيل نقدي + ربح",
    badgeClass: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  wallet_receive: {
    label: "سحب / استقبال",
    hint: "وارد للمحفظة وصرف نقدي للعميل",
    badgeClass: "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]",
  },
};

const EXAMPLE_RECHARGE_CARD_PRESETS: DigitalCardPreset[] = [
  { label: "كرت فكة 35 ج", customer_price: 35, wallet_cost: 30, profit: 5 },
  { label: "كرت فكة 25 ج", customer_price: 25, wallet_cost: 22.5, profit: 2.5 },
  { label: "كرت فكة 20 ج", customer_price: 20, wallet_cost: 19, profit: 1 },
  { label: "كرت فكة 17 ج", customer_price: 17, wallet_cost: 15, profit: 2 },
];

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
  const [walletTypeFilter, setWalletTypeFilter] = useState<"all" | "machine" | "ewallet">("all");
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
    plan_type: "owned" as DigitalWalletPlanType,
    installment_mode: "rent" as DigitalInstallmentMode,
    installment_frequency: "monthly" as DigitalInstallmentFrequency,
    installment_amount: "",
    installment_start_date: new Date().toISOString().slice(0, 10),
    installment_total_count: "",
    installments_paid_count: "0",
    monthly_target_amount: "",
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

  // Machine Installment / Target Penalty Deduction modal state
  const [isDeductionModalOpen, setIsDeductionModalOpen] = useState(false);
  const [deductionWallet, setDeductionWallet] = useState<DigitalWallet | null>(null);
  const [deductionHistory, setDeductionHistory] = useState<DigitalWalletDeduction[]>([]);
  const [deductionHistoryLoading, setDeductionHistoryLoading] = useState(false);
  const [deductionForm, setDeductionForm] = useState({
    deduction_type: "target_penalty" as "installment" | "target_penalty",
    period_key: "",
    amount: "",
    deducted_at: new Date().toISOString().slice(0, 10),
    notes: "",
  });
  const [deductionSubmitting, setDeductionSubmitting] = useState(false);
  const [deductionError, setDeductionError] = useState<string | null>(null);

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
    fee_mode: "exclusive" as DigitalFeeMode,
    provider_name: "مزود الخدمة",
    commission_type: "fixed" as "percentage" | "fixed",
    commission_rate: "0",
    customer_fee: "0",
    allow_variable_fee: true,
    fixed_amounts_text: "10, 20, 50, 100, 200",
    card_presets: [] as DigitalCardPreset[],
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
    wallet_id: "",
    customer_identifier: "",
    customer_name: "",
    wallet_cost: "50",
    customer_paid: "50",
    customer_fee: "0",
    selected_preset_label: null as string | null,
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
  const openTopUpModal = (wallet?: DigitalWallet) => {
    const targetWallet =
      wallet ??
      wallets.find((w) => w.is_active && (w.wallet_type ?? "machine") === "machine") ??
      wallets.find((w) => w.is_active) ??
      wallets[0] ??
      null;
    if (!targetWallet) {
      showBanner("error", "أضف محفظة أو ماكينة دفع أولاً قبل تسجيل فاتورة شحن من المورد.");
      setEditingWallet(null);
      setWalletError(null);
      setIsWalletModalOpen(true);
      return;
    }
    const defaultSafe =
      safes.find((s) => s.type === "main_safe") ?? safes[0] ?? null;
    setSelectedWalletForTopUp(targetWallet);
    setTopUpForm({
      supplier_id: targetWallet.supplier_id ? String(targetWallet.supplier_id) : "",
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
      plan_type: "owned",
      installment_mode: "rent",
      installment_frequency: "monthly",
      installment_amount: "",
      installment_start_date: new Date().toISOString().slice(0, 10),
      installment_total_count: "",
      installments_paid_count: "0",
      monthly_target_amount: "",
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
      plan_type: (wallet.plan_type as DigitalWalletPlanType) || "owned",
      installment_mode:
        (wallet.installment_mode as DigitalInstallmentMode) || "rent",
      installment_frequency:
        (wallet.installment_frequency as DigitalInstallmentFrequency) || "monthly",
      installment_amount:
        wallet.installment_amount !== null && wallet.installment_amount !== undefined
          ? String(wallet.installment_amount)
          : "",
      installment_start_date:
        wallet.installment_start_date?.slice(0, 10) ||
        new Date().toISOString().slice(0, 10),
      installment_total_count:
        wallet.installment_total_count !== null &&
        wallet.installment_total_count !== undefined
          ? String(wallet.installment_total_count)
          : "",
      installments_paid_count: String(wallet.installments_paid_count ?? 0),
      monthly_target_amount:
        wallet.monthly_target_amount !== null &&
        wallet.monthly_target_amount !== undefined
          ? String(wallet.monthly_target_amount)
          : "",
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
      const isEWallet = walletForm.wallet_type === "ewallet";
      const planType: DigitalWalletPlanType = isEWallet
        ? "owned"
        : walletForm.plan_type;

      const payload: Record<string, unknown> = {
        name: walletForm.name.trim(),
        wallet_type: walletForm.wallet_type,
        plan_type: planType,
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

      if (planType === "installment") {
        payload.installment_mode = walletForm.installment_mode;
        payload.installment_frequency = walletForm.installment_frequency;
        payload.installment_amount =
          Number.parseFloat(walletForm.installment_amount) || 0;
        payload.installment_start_date =
          walletForm.installment_start_date || new Date().toISOString().slice(0, 10);
        payload.installment_total_count =
          walletForm.installment_mode === "ownership" &&
          walletForm.installment_total_count.trim() !== ""
            ? Math.max(1, Number.parseInt(walletForm.installment_total_count, 10) || 1)
            : null;
        payload.installments_paid_count = Math.max(
          0,
          Number.parseInt(walletForm.installments_paid_count, 10) || 0,
        );
        payload.monthly_target_amount = null;
      } else if (planType === "target") {
        payload.monthly_target_amount =
          Number.parseFloat(walletForm.monthly_target_amount) || 0;
        payload.installment_mode = null;
        payload.installment_frequency = null;
        payload.installment_amount = null;
        payload.installment_start_date = null;
        payload.installment_total_count = null;
        payload.installments_paid_count = 0;
      } else {
        payload.installment_mode = null;
        payload.installment_frequency = null;
        payload.installment_amount = null;
        payload.installment_start_date = null;
        payload.installment_total_count = null;
        payload.installments_paid_count = 0;
        payload.monthly_target_amount = null;
      }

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

  // Open Installment / Target Penalty Deduction Modal
  const openDeductionModal = async (
    wallet: DigitalWallet,
    deductionType: "installment" | "target_penalty",
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    const defaultPeriod =
      deductionType === "target_penalty"
        ? wallet.pending_target_review?.period_key ||
          (() => {
            const d = new Date();
            d.setDate(1);
            d.setMonth(d.getMonth() - 1);
            return d.toISOString().slice(0, 7);
          })()
        : (wallet.installment_frequency ?? "monthly") === "daily"
          ? wallet.next_installment_date || today
          : (wallet.next_installment_date || today).slice(0, 7);

    const defaultAmount =
      deductionType === "installment" && wallet.installment_amount
        ? String(wallet.installment_amount)
        : "";

    setDeductionWallet(wallet);
    setDeductionForm({
      deduction_type: deductionType,
      period_key: defaultPeriod,
      amount: defaultAmount,
      deducted_at: today,
      notes: "",
    });
    setDeductionError(null);
    setDeductionHistory([]);
    setIsDeductionModalOpen(true);
    setDeductionHistoryLoading(true);
    try {
      const res = await fetch(`${API_BASE}/digital-wallets/${wallet.id}/deductions`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && Array.isArray(json.data)) {
        setDeductionHistory(json.data);
      }
    } catch {
      // Keep modal usable even if history fetch fails
    } finally {
      setDeductionHistoryLoading(false);
    }
  };

  const handleDeductionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deductionWallet) return;

    const parsedAmount = Number.parseFloat(deductionForm.amount);
    if (Number.isNaN(parsedAmount) || parsedAmount < 0) {
      setDeductionError("يرجى إدخال مبلغ صحيح (0 أو أكثر).");
      return;
    }
    if (deductionForm.deduction_type === "installment" && parsedAmount <= 0) {
      setDeductionError("قيمة القسط يجب أن تكون أكبر من صفر.");
      return;
    }

    setDeductionSubmitting(true);
    setDeductionError(null);
    try {
      const res = await fetch(
        `${API_BASE}/digital-wallets/${deductionWallet.id}/deductions`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            deduction_type: deductionForm.deduction_type,
            period_key: deductionForm.period_key.trim() || null,
            amount: parsedAmount,
            deducted_at: deductionForm.deducted_at || undefined,
            notes: deductionForm.notes.trim() || null,
          }),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setDeductionError(json?.message || "تعذر تسجيل الخصم.");
        return;
      }

      setIsDeductionModalOpen(false);
      showBanner(
        "success",
        json.message ||
          (deductionForm.deduction_type === "target_penalty" && parsedAmount === 0
            ? "تم إعفاء الماكينة وإغلاق مراجعة التارجت."
            : "تم تسجيل الخصم وتحديث رصيد الماكينة بنجاح."),
      );
      await fetchData();
    } catch {
      setDeductionError("حدث خطأ في الاتصال بالخادم.");
    } finally {
      setDeductionSubmitting(false);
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
    setEditingService(null);
    setServiceForm({
      wallet_id: "",
      name: "",
      code: "",
      category: "utility_bill",
      service_mode: "bill_payment",
      fee_mode: "exclusive",
      provider_name: "مزود الخدمة",
      commission_type: "fixed",
      commission_rate: "0",
      customer_fee: "0",
      allow_variable_fee: true,
      fixed_amounts_text: "10, 20, 50, 100, 200",
      card_presets: [],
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
      wallet_id: service.wallet_id ? String(service.wallet_id) : "",
      name: service.name,
      code: service.code || "",
      category: service.category || "utility_bill",
      service_mode: mode,
      fee_mode: (service.fee_mode as DigitalFeeMode) || "exclusive",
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
      card_presets: Array.isArray(service.card_presets)
        ? service.card_presets.map((p) => ({
            label: p.label,
            customer_price: Number(p.customer_price),
            wallet_cost: Number(p.wallet_cost),
            profit: Number((Number(p.customer_price) - Number(p.wallet_cost)).toFixed(2)),
          }))
        : [],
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

    const rawPresets =
      serviceForm.service_mode === "recharge_card"
        ? serviceForm.card_presets.map((p) => ({
            label: (p.label || "").trim(),
            customer_price: Number(p.customer_price) || 0,
            wallet_cost: Number(p.wallet_cost) || 0,
          }))
        : [];

    const invalidPresetIdx = rawPresets.findIndex(
      (p) => p.customer_price <= 0 || p.wallet_cost <= 0,
    );
    if (invalidPresetIdx !== -1) {
      setServiceError(
        `في فئة الكارت رقم ${invalidPresetIdx + 1}، يجب إدخال سعر بيع وتكلفة ماكينة أكبر من صفر.`,
      );
      return;
    }

    const cleanedPresets = rawPresets;

    if (
      cleanedPresets.some((p) => p.customer_price < p.wallet_cost)
    ) {
      setServiceError(
        "في فئات الكروت، يجب أن يكون سعر البيع للعميل أكبر من أو يساوي المبلغ المخصوم من الماكينة.",
      );
      return;
    }

    setServiceSubmitting(true);
    setServiceError(null);

    try {
      const fixedAmounts =
        cleanedPresets.length > 0
          ? Array.from(new Set(cleanedPresets.map((p) => p.customer_price)))
          : serviceForm.service_mode === "recharge_card" ||
              serviceForm.fixed_amounts_text.trim().length > 0
            ? parseFixedAmountsInput(serviceForm.fixed_amounts_text)
            : null;
      const minVal = Number.parseFloat(serviceForm.min_amount) || 1;
      const maxVal = Math.max(
        minVal,
        Number.parseFloat(serviceForm.max_amount) || minVal,
      );
      const payload = {
        wallet_id: serviceForm.wallet_id ? Number(serviceForm.wallet_id) : null,
        name: serviceForm.name.trim(),
        code: serviceForm.code.trim() || null,
        category: serviceForm.category,
        service_mode: serviceForm.service_mode,
        fee_mode: serviceForm.fee_mode,
        provider_name: serviceForm.provider_name.trim() || "مزود الخدمة",
        commission_type: serviceForm.commission_type,
        commission_rate: Number.parseFloat(serviceForm.commission_rate) || 0,
        customer_fee: Number.parseFloat(serviceForm.customer_fee) || 0,
        allow_variable_fee: serviceForm.allow_variable_fee,
        fixed_amounts: fixedAmounts,
        card_presets: cleanedPresets.length > 0 ? cleanedPresets : null,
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
    const activeMachines = wallets.filter(
      (w) => w.is_active && (w.wallet_type ?? "machine") === "machine",
    );
    const preferredWallet =
      (service.wallet_id
        ? wallets.find((w) => w.id === service.wallet_id && w.is_active)
        : null) ??
      activeMachines[0] ??
      wallets.find((w) => w.is_active) ??
      null;
    const firstPreset =
      Array.isArray(service.card_presets) && service.card_presets.length > 0
        ? service.card_presets[0]
        : null;

    setSelectedServiceForExec(service);
    if (firstPreset) {
      const wCost = Number(firstPreset.wallet_cost);
      const cPaid = Number(firstPreset.customer_price);
      setExecForm({
        wallet_id: preferredWallet ? String(preferredWallet.id) : "",
        customer_identifier: "",
        customer_name: "",
        wallet_cost: String(wCost),
        customer_paid: String(cPaid),
        customer_fee: String(Number((cPaid - wCost).toFixed(2))),
        selected_preset_label: firstPreset.label,
        safe_id: defaultSafe ? String(defaultSafe.id) : "",
        notes: "",
      });
    } else {
      const baseAmt =
        service.fixed_amounts && service.fixed_amounts.length > 0
          ? Number(service.fixed_amounts[0])
          : Math.max(Number(service.min_amount ?? 1), 50);
      const defaultFee = Number(service.customer_fee ?? 0);
      const isInclusive = service.fee_mode === "inclusive";
      const initCost = isInclusive
        ? Number(Math.max(0, baseAmt - defaultFee).toFixed(2))
        : baseAmt;
      const initPaid = isInclusive
        ? baseAmt
        : Number((baseAmt + defaultFee).toFixed(2));
      setExecForm({
        wallet_id: preferredWallet ? String(preferredWallet.id) : "",
        customer_identifier: "",
        customer_name: "",
        wallet_cost: String(initCost),
        customer_paid: String(initPaid),
        customer_fee: String(Number((initPaid - initCost).toFixed(2))),
        selected_preset_label: null,
        safe_id: defaultSafe ? String(defaultSafe.id) : "",
        notes: "",
      });
    }
    setExecSuccessData(null);
    setExecError(null);
    setIsExecuteModalOpen(true);
  };

  const handleExecuteTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedServiceForExec) return;

    const walletCost = Number.parseFloat(execForm.wallet_cost) || 0;
    const customerPaid = Number.parseFloat(execForm.customer_paid) || 0;
    const targetWalletId = execForm.wallet_id
      ? Number(execForm.wallet_id)
      : selectedServiceForExec.wallet_id ?? null;

    if (!targetWalletId) {
      setExecError("يرجى اختيار ماكينة دفع / محفظة مفعلة لتنفيذ العملية.");
      return;
    }
    if (walletCost <= 0 || customerPaid <= 0) {
      setExecError("يرجى إدخال قيم صحيحة للمبلغ المخصوم والمبلغ المدفوع.");
      return;
    }
    if (customerPaid < walletCost) {
      setExecError("المبلغ المدفوع من العميل لا يمكن أن يكون أقل من المخصوم من الماكينة.");
      return;
    }

    setIsExecuting(true);
    setExecError(null);

    try {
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
            wallet_id: targetWalletId,
            customer_identifier: execForm.customer_identifier,
            customer_name: execForm.customer_name,
            amount: walletCost,
            customer_paid: customerPaid,
            customer_fee: Number((customerPaid - walletCost).toFixed(2)),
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

  const filteredWallets = wallets.filter((w) => {
    if (walletTypeFilter === "all") return true;
    return (w.wallet_type ?? "machine") === walletTypeFilter;
  });

  const handleDeleteWallet = async (wallet: DigitalWallet) => {
    if (
      !window.confirm(
        `هل تريد حذف الحساب "${wallet.name}"؟ ملاحظة: يرفض النظام الحذف إذا كان هناك رصيد أو حركات مرتبطة ويمكنك إيقافه بدلاً من ذلك.`,
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/digital-wallets/${wallet.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showBanner("error", json?.message || "تعذر حذف الحساب.");
        return;
      }
      showBanner("success", json.message || "تم حذف الحساب بنجاح.");
      await fetchData();
    } catch {
      showBanner("error", "حدث خطأ في الاتصال بالخادم.");
    }
  };

  const handleDeleteService = async (service: DigitalService) => {
    if (
      !window.confirm(
        `هل تريد حذف الخدمة "${service.name}"؟ ملاحظة: يرفض النظام الحذف إذا كانت هناك معاملات مسجلة ويمكنك إيقافها بدلاً من ذلك.`,
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/digital-services/${service.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        showBanner("error", json?.message || "تعذر حذف الخدمة.");
        return;
      }
      showBanner("success", json.message || "تم حذف الخدمة بنجاح.");
      await fetchData();
    } catch {
      showBanner("error", "حدث خطأ في الاتصال بالخادم.");
    }
  };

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
          <button
            type="button"
            onClick={() => void fetchData()}
            disabled={isLoading}
            title="تحديث البيانات"
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => openTopUpModal()}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Truck className="w-4 h-4" />
            شراء / شحن رصيد من مورد
          </button>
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
                const isShared = !service.wallet_id;
                const activeMachines = wallets.filter(
                  (w) => w.is_active && (w.wallet_type ?? "machine") === "machine",
                );
                const poolWallets = activeMachines.length > 0 ? activeMachines : wallets.filter((w) => w.is_active);
                const maxPoolBalance = poolWallets.reduce(
                  (max, w) => Math.max(max, Number.parseFloat(String(w.current_balance)) || 0),
                  0,
                );
                const walletBalance = wallet
                  ? Number.parseFloat(String(wallet.current_balance))
                  : maxPoolBalance;
                const minAmt = Number.parseFloat(String(service.min_amount));
                const presets = Array.isArray(service.card_presets) ? service.card_presets : [];
                const minRequired =
                  presets.length > 0
                    ? Math.min(...presets.map((p) => Number(p.wallet_cost) || minAmt))
                    : minAmt;
                const hasBalance = isShared
                  ? poolWallets.length > 0 && maxPoolBalance >= minRequired
                  : Boolean(wallet?.is_active) && walletBalance >= minRequired;
                const isInclusive = service.fee_mode === "inclusive";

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
                          <button
                            type="button"
                            onClick={() => void handleDeleteService(service)}
                            title="حذف الخدمة"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            isInclusive
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                          }`}
                        >
                          {isInclusive ? "الربح داخل المبلغ" : "الربح فوق المبلغ"}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                        <div className="flex items-center justify-between">
                          <span>الماكينة المنفّذة:</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {isShared ? "كل الماكينات" : wallet?.name ?? "غير محددة"}
                          </span>
                        </div>
                        {!isShared && wallet?.supplier && (
                          <div className="flex items-center justify-between">
                            <span>المورد:</span>
                            <Link
                              href={`/admin/suppliers/${wallet.supplier.id}`}
                              className="font-bold text-sky-700 dark:text-sky-400 hover:underline"
                            >
                              {wallet.supplier.name}
                            </Link>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span>{isShared ? "أعلى رصيد ماكينة:" : "رصيد المحفظة المتاح:"}</span>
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
                            {presets.length > 0
                              ? `${presets.length} فئات كروت مخصصة`
                              : service.allow_variable_fee || service.service_mode === "bill_payment"
                                ? "متغير (يُحسب لكل عملية)"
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
                        {presets.length > 0 ? (
                          <div className="flex items-center flex-wrap gap-1 pt-0.5">
                            {presets.slice(0, 4).map((p) => {
                              const pProfit = Number((Number(p.customer_price) - Number(p.wallet_cost)).toFixed(2));
                              return (
                                <span
                                  key={p.label}
                                  className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-900/60 text-[10px] font-mono font-bold text-violet-700 dark:text-violet-300"
                                >
                                  {p.label} (م:{formatArNumber(p.wallet_cost)} | ر:+{formatArNumber(pProfit)})
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          Array.isArray(service.fixed_amounts) &&
                          service.fixed_amounts.length > 0 && (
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
                          )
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

                    {!service.is_active ? (
                      <button
                        type="button"
                        disabled
                        className="mt-4 w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                      >
                        <Zap className="w-4 h-4" />
                        الخدمة موقفة
                      </button>
                    ) : hasBalance ? (
                      <button
                        type="button"
                        onClick={() => openExecuteModal(service)}
                        className="mt-4 w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/20 cursor-pointer"
                      >
                        <Zap className="w-4 h-4" />
                        تنفيذ شحن / دفع فوري
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openTopUpModal(wallet ?? poolWallets[0])}
                        className="mt-4 w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        {isShared
                          ? "شحن رصيد ماكينة"
                          : "شحن رصيد المحفظة"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Wallets & Machines */}
      {activeTab === "wallets" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(
                [
                  { id: "all", label: `الكل (${wallets.length})` },
                  {
                    id: "machine",
                    label: `ماكينات الدفع (${wallets.filter((w) => (w.wallet_type ?? "machine") === "machine").length})`,
                  },
                  {
                    id: "ewallet",
                    label: `المحافظ الإلكترونية (${wallets.filter((w) => (w.wallet_type ?? "machine") === "ewallet").length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWalletTypeFilter(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    walletTypeFilter === tab.id
                      ? "bg-sky-600 text-white shadow-sm"
                      : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={openCreateWalletModal}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              إضافة محفظة / ماكينة
            </button>
          </div>

          {/* Pending Monthly Target Shortfall Review Alert */}
          {(() => {
            const pendingReviews = wallets.filter(
              (w) =>
                (w.wallet_type ?? "machine") === "machine" &&
                w.plan_type === "target" &&
                w.pending_target_review,
            );
            if (pendingReviews.length === 0) return null;
            return (
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/80 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                  <Target className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <h4 className="text-xs font-black">
                    مراجعة تارجت شهري معلّقة ({pendingReviews.length} ماكينة)
                  </h4>
                </div>
                <div className="space-y-2">
                  {pendingReviews.map((wallet) => {
                    const review = wallet.pending_target_review!;
                    return (
                      <div
                        key={wallet.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-white/80 dark:bg-slate-900/70 border border-amber-200 dark:border-amber-900/60 rounded-xl px-3 py-2"
                      >
                        <div className="text-[11px] text-slate-700 dark:text-slate-200">
                          <span className="font-black text-slate-900 dark:text-white">
                            {wallet.name}
                          </span>{" "}
                          • شهر{" "}
                          <span className="font-mono font-bold">
                            {review.period_key}
                          </span>
                          : تم تنفيذ{" "}
                          <span className="font-mono font-bold">
                            {formatArNumber(review.achieved_amount)}
                          </span>{" "}
                          من{" "}
                          <span className="font-mono font-bold">
                            {formatArNumber(review.target_amount)}
                          </span>{" "}
                          {currencySymbol} (عجز{" "}
                          <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                            {formatArNumber(review.shortfall_amount)}
                          </span>{" "}
                          {currencySymbol})
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void openDeductionModal(wallet, "target_penalty")
                          }
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <MinusCircle className="w-3.5 h-3.5" />
                          تسجيل غرامة التارجت
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {filteredWallets.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                لا توجد محافظ أو ماكينات مطابقة لهذا التصنيف.
              </p>
            </div>
          ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredWallets.map((wallet) => {
            const balanceNum = Number.parseFloat(String(wallet.current_balance)) || 0;
            const isNegative = balanceNum < 0;
            const isLow =
              balanceNum <= Number.parseFloat(String(wallet.alert_threshold));
            const isEWallet = (wallet.wallet_type ?? "machine") === "ewallet";
            const planType: DigitalWalletPlanType = isEWallet
              ? "owned"
              : (wallet.plan_type ?? "owned");
            const isInstallment = !isEWallet && planType === "installment";
            const isTarget = !isEWallet && planType === "target";
            const targetAmount =
              Number.parseFloat(String(wallet.monthly_target_amount ?? 0)) || 0;
            const targetAchieved = Number(wallet.current_month_achieved ?? 0);
            const targetRemaining = Number(
              wallet.current_month_remaining ??
                Math.max(0, targetAmount - targetAchieved),
            );
            const targetPct = Math.min(
              100,
              Math.max(0, Number(wallet.current_month_progress_pct ?? 0)),
            );
            const targetMet =
              Boolean(wallet.current_month_target_met) ||
              (targetAmount > 0 && targetAchieved >= targetAmount);

            const planBadgeLabel = isInstallment
              ? wallet.installment_mode === "ownership"
                ? `تمليك ${wallet.installments_paid_count ?? 0}${
                    wallet.installment_total_count
                      ? `/${wallet.installment_total_count}`
                      : ""
                  }`
                : wallet.installment_frequency === "daily"
                  ? "قسط يومي"
                  : "قسط شهري"
              : isTarget
                ? "تارجت شهري"
                : "ملكي";

            return (
              <div
                key={wallet.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 shadow-sm transition-all flex flex-col justify-between ${
                  isNegative
                    ? "border-rose-500 dark:border-rose-700 ring-2 ring-rose-500/20"
                    : isLow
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
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              isEWallet
                                ? "bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]"
                                : "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                            }`}
                          >
                            {isEWallet ? "محفظة إلكترونية (خزنة)" : "ماكينة دفع"}
                          </span>
                          {!isEWallet && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 ${
                                isInstallment
                                  ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                                  : isTarget
                                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {isInstallment && (
                                <CalendarClock className="w-2.5 h-2.5" />
                              )}
                              {isTarget && <Target className="w-2.5 h-2.5" />}
                              {planBadgeLabel}
                            </span>
                          )}
                          <span className="text-[11px] font-mono text-slate-400 uppercase">
                            {wallet.provider_code}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isNegative ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white border border-rose-700 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          رصيد سالب
                        </span>
                      ) : isLow ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400 border border-rose-300 dark:border-rose-800 flex items-center gap-1 animate-pulse">
                          <AlertTriangle className="w-3 h-3" />
                          رصيد منخفض
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openEditWalletModal(wallet)}
                        title="تعديل الحساب"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteWallet(wallet)}
                        title="حذف الحساب"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    className={`my-4 rounded-xl p-3 border ${
                      isNegative
                        ? "bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/60"
                        : "bg-slate-50 dark:bg-slate-950/60 border-slate-100 dark:border-slate-800/80"
                    }`}
                  >
                    <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                      الرصيد الفعلي الحالي:
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span
                        className={`text-2xl font-mono font-black ${
                          isNegative
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-slate-900 dark:text-white"
                        }`}
                        dir="ltr"
                      >
                        {formatArNumber(wallet.current_balance)}
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          isNegative
                            ? "text-rose-500 dark:text-rose-400"
                            : "text-slate-500"
                        }`}
                      >
                        {currencySymbol}
                      </span>
                    </div>

                    {/* Machine Plan Progress / Installment Details */}
                    {isInstallment && (
                      <div className="mt-2.5 pt-2.5 border-t border-indigo-200/60 dark:border-indigo-900/50 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between text-indigo-700 dark:text-indigo-300">
                          <span className="flex items-center gap-1 font-bold">
                            <CalendarClock className="w-3 h-3" />
                            قيمة القسط (
                            {wallet.installment_frequency === "daily"
                              ? "يومي"
                              : "شهري"}
                            ):
                          </span>
                          <span className="font-mono font-black">
                            {formatArNumber(wallet.installment_amount ?? 0)}{" "}
                            {currencySymbol}
                          </span>
                        </div>
                        {wallet.installment_mode === "ownership" &&
                          wallet.installment_total_count && (
                            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                              <span>التقدم نحو التمليك:</span>
                              <span className="font-mono font-bold">
                                {wallet.installments_paid_count ?? 0} /{" "}
                                {wallet.installment_total_count} (متبقي{" "}
                                {wallet.installments_remaining_count ??
                                  Math.max(
                                    0,
                                    wallet.installment_total_count -
                                      (wallet.installments_paid_count ?? 0),
                                  )}
                                )
                              </span>
                            </div>
                          )}
                        {wallet.next_installment_date && (
                          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                            <span>الاستحقاق القادم:</span>
                            <span className="font-mono">
                              {wallet.next_installment_date}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {isTarget && targetAmount > 0 && (
                      <div className="mt-2.5 pt-2.5 border-t border-amber-200/60 dark:border-amber-900/50 space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1 font-bold text-amber-800 dark:text-amber-300">
                            <Target className="w-3 h-3" />
                            تارجت الشهر الحالي:
                          </span>
                          <span
                            className={`font-bold ${
                              targetMet
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {targetMet
                              ? "✓ تم التارجت"
                              : `باقي ${formatArNumber(targetRemaining)} ${currencySymbol}`}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              targetMet ? "bg-emerald-500" : "bg-amber-500"
                            }`}
                            style={{ width: `${targetPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                          <span>
                            {formatArNumber(targetAchieved)} /{" "}
                            {formatArNumber(targetAmount)} {currencySymbol}
                          </span>
                          <span>{Math.round(targetPct)}%</span>
                        </div>
                      </div>
                    )}

                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 space-y-1 text-[11px]">
                      {isEWallet && (
                        <>
                          <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                            <span>ربح السحب / الاستقبال:</span>
                            <span className="font-mono font-bold">
                              {wallet.receive_fee_rate ?? 0}
                              {(wallet.receive_fee_type ?? "percentage") === "percentage"
                                ? `% (${formatArNumber(computeFee(wallet.receive_fee_type, wallet.receive_fee_rate, 1000))}/1000)`
                                : ` ${currencySymbol}`}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-rose-700 dark:text-rose-400">
                            <span>ربح الإيداع / التحويل:</span>
                            <span className="font-mono font-bold">
                              {wallet.send_fee_rate ?? 0}
                              {(wallet.send_fee_type ?? "percentage") === "percentage"
                                ? `% (${formatArNumber(computeFee(wallet.send_fee_type, wallet.send_fee_rate, 1000))}/1000)`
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
                          {wallet.supplier ? (
                            <Link
                              href={`/admin/suppliers/${wallet.supplier.id}`}
                              className="text-sky-700 dark:text-sky-400 hover:underline"
                            >
                              {wallet.supplier.name}
                            </Link>
                          ) : (
                            "غير مرتبط بمورد"
                          )}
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
                        سحب / استقبال
                      </button>
                      <button
                        type="button"
                        onClick={() => openTransferModal(wallet, "out")}
                        className="py-2 px-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-1 transition-all cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        إيداع / تحويل
                      </button>
                    </div>
                  )}
                  {isInstallment && (
                    <button
                      type="button"
                      onClick={() => void openDeductionModal(wallet, "installment")}
                      className="w-full py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <MinusCircle className="w-3.5 h-3.5" />
                      خصم قسط
                    </button>
                  )}
                  {isTarget && (
                    <button
                      type="button"
                      onClick={() =>
                        void openDeductionModal(wallet, "target_penalty")
                      }
                      className={`w-full py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                        wallet.pending_target_review
                          ? "bg-amber-600 hover:bg-amber-500 text-white border-amber-700 shadow-sm"
                          : "bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                      }`}
                    >
                      <MinusCircle className="w-3.5 h-3.5" />
                      تسجيل غرامة التارجت
                    </button>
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
        </div>
      )}

      {/* TAB 3: Wallet Top-Up Invoices */}
      {activeTab === "topups" && (
        <div className="space-y-4">
          <div className="bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/60 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <h4 className="text-xs font-black text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                كيف تشتري أو تشحن رصيد من مورد؟
              </h4>
              <p className="text-[11px] text-sky-800/90 dark:text-sky-300/90 leading-relaxed">
                1) أضف المورد من{" "}
                <Link
                  href="/admin/suppliers"
                  className="font-bold underline hover:text-sky-950 dark:hover:text-white"
                >
                  صفحة الموردين
                </Link>{" "}
                • 2) اضغط <strong>فاتورة شحن / شراء من مورد</strong> واختر الماكينة/المحفظة والمورد وقيمة الرصيد والخصم • 3) اختر الدفع (نقدي/تحويل من الخزينة أو آجل يُسجَّل تلقائياً في كشف حساب المورد).
              </p>
            </div>
            <button
              type="button"
              onClick={() => openTopUpModal()}
              className="shrink-0 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              فاتورة شحن / شراء من مورد
            </button>
          </div>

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
                        <p>لا توجد فواتير شحن محافظ مسجلة حتى الآن.</p>
                        <button
                          type="button"
                          onClick={() => openTopUpModal()}
                          className="mt-3 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          تسجيل أول فاتورة شحن من مورد
                        </button>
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
                            {t.supplier ? (
                              <Link
                                href={`/admin/suppliers/${t.supplier.id}`}
                                className="text-sky-700 dark:text-sky-400 hover:underline"
                              >
                                {t.supplier.name}
                              </Link>
                            ) : (
                              "شحن مباشر"
                            )}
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
                            {tx.customer_identifier ? (
                              <span dir="ltr" className="inline-block">
                                {tx.customer_identifier}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-sans text-[11px]">بدون رقم</span>
                            )}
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
                  {execSuccessData.customer_identifier && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">رقم المشترك / الهاتف:</span>
                      <span dir="ltr" className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {execSuccessData.customer_identifier}
                      </span>
                    </div>
                  )}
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
                    رقم الهاتف / كود المشترك (اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    autoComplete="off"
                    placeholder="01012345678"
                    value={execForm.customer_identifier}
                    onChange={(e) =>
                      setExecForm({
                        ...execForm,
                        customer_identifier: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 text-left"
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
                    ماكينة الدفع / المحفظة المنفّذة *
                  </label>
                  <select
                    required
                    value={execForm.wallet_id}
                    onChange={(e) =>
                      setExecForm({ ...execForm, wallet_id: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">اختر ماكينة دفع...</option>
                    {(() => {
                      const machines = wallets.filter(
                        (w) => w.is_active && (w.wallet_type ?? "machine") === "machine",
                      );
                      const list = machines.length > 0 ? machines : wallets.filter((w) => w.is_active);
                      return list.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({formatArNumber(w.current_balance)} {currencySymbol})
                        </option>
                      ));
                    })()}
                  </select>
                </div>

                {Array.isArray(selectedServiceForExec.card_presets) &&
                  selectedServiceForExec.card_presets.length > 0 && (
                    <div>
                      <label className="block text-xs font-bold text-violet-700 dark:text-violet-300 mb-1.5">
                        اختر فئة الكارت (تعبئة تلقائية للسعر والخصم والربح)
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {selectedServiceForExec.card_presets.map((preset) => {
                          const pPrice = Number(preset.customer_price);
                          const pCost = Number(preset.wallet_cost);
                          const pProfit = Number((pPrice - pCost).toFixed(2));
                          const isSelected = execForm.selected_preset_label === preset.label;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                setExecForm({
                                  ...execForm,
                                  wallet_cost: String(pCost),
                                  customer_paid: String(pPrice),
                                  customer_fee: String(pProfit),
                                  selected_preset_label: preset.label,
                                })
                              }
                              className={`p-2 rounded-xl border text-right transition cursor-pointer ${
                                isSelected
                                  ? "bg-violet-600 text-white border-violet-600 shadow-sm"
                                  : "bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-violet-400"
                              }`}
                            >
                              <div className="text-[11px] font-bold">{preset.label}</div>
                              <div
                                className={`text-[10px] font-mono mt-0.5 ${
                                  isSelected ? "text-violet-100" : "text-slate-500"
                                }`}
                              >
                                يدفع {formatArNumber(pPrice)} • ماكينة {formatArNumber(pCost)} • ربح +{formatArNumber(pProfit)}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {!(
                  Array.isArray(selectedServiceForExec.card_presets) &&
                  selectedServiceForExec.card_presets.length > 0
                ) &&
                  Array.isArray(selectedServiceForExec.fixed_amounts) &&
                  selectedServiceForExec.fixed_amounts.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        مبالغ سريعة ({currencySymbol})
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedServiceForExec.fixed_amounts.map((den) => {
                          const amt = Number(den);
                          const isInclusive = selectedServiceForExec.fee_mode === "inclusive";
                          const defaultFee = Math.max(0, Number(selectedServiceForExec.customer_fee) || 0);
                          const currentProfit = Math.max(0, Number.parseFloat(execForm.customer_fee) || 0);
                          return (
                            <button
                              key={den}
                              type="button"
                              onClick={() => {
                                if (isInclusive) {
                                  const safeProfit =
                                    currentProfit > 0 && currentProfit < amt
                                      ? currentProfit
                                      : defaultFee < amt
                                        ? defaultFee
                                        : 0;
                                  const nextCost = Math.max(0, Number((amt - safeProfit).toFixed(2)));
                                  setExecForm({
                                    ...execForm,
                                    customer_paid: String(amt),
                                    wallet_cost: String(nextCost),
                                    customer_fee: String(safeProfit),
                                    selected_preset_label: null,
                                  });
                                } else {
                                  const safeProfit = currentProfit > 0 ? currentProfit : defaultFee;
                                  const nextPaid = Number((amt + safeProfit).toFixed(2));
                                  setExecForm({
                                    ...execForm,
                                    wallet_cost: String(amt),
                                    customer_paid: String(nextPaid),
                                    customer_fee: String(safeProfit),
                                    selected_preset_label: null,
                                  });
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-sky-400 cursor-pointer"
                            >
                              {formatArNumber(den)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      المخصوم من الماكينة
                    </label>
                    <input
                      type="number"
                      required
                      min="0.01"
                      step="0.01"
                      value={execForm.wallet_cost}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const wCost = Number.parseFloat(raw) || 0;
                        const isInclusive = selectedServiceForExec.fee_mode === "inclusive";
                        if (isInclusive) {
                          const cPaid = Number.parseFloat(execForm.customer_paid) || 0;
                          const nextProfit = Number((cPaid - wCost).toFixed(2));
                          setExecForm({
                            ...execForm,
                            wallet_cost: raw,
                            customer_fee: String(nextProfit),
                            selected_preset_label: null,
                          });
                        } else {
                          const profit = Math.max(0, Number.parseFloat(execForm.customer_fee) || 0);
                          setExecForm({
                            ...execForm,
                            wallet_cost: raw,
                            customer_paid: String(Number((wCost + profit).toFixed(2))),
                            selected_preset_label: null,
                          });
                        }
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-mono font-bold text-rose-700 dark:text-rose-300 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      المدفوع من العميل
                    </label>
                    <input
                      type="number"
                      required
                      min="0.01"
                      step="0.01"
                      value={execForm.customer_paid}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const cPaid = Number.parseFloat(raw) || 0;
                        const wCost = Number.parseFloat(execForm.wallet_cost) || 0;
                        const nextProfit = Number((cPaid - wCost).toFixed(2));
                        setExecForm({
                          ...execForm,
                          customer_paid: raw,
                          customer_fee: String(nextProfit),
                          selected_preset_label: null,
                        });
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      ربح المحل
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={execForm.customer_fee}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const profit = Math.max(0, Number.parseFloat(raw) || 0);
                        const isInclusive = selectedServiceForExec.fee_mode === "inclusive";
                        if (isInclusive) {
                          const cPaid = Number.parseFloat(execForm.customer_paid) || 0;
                          setExecForm({
                            ...execForm,
                            customer_fee: raw,
                            wallet_cost: String(Math.max(0, Number((cPaid - profit).toFixed(2)))),
                            selected_preset_label: null,
                          });
                        } else {
                          const wCost = Number.parseFloat(execForm.wallet_cost) || 0;
                          setExecForm({
                            ...execForm,
                            customer_fee: raw,
                            customer_paid: String(Number((wCost + profit).toFixed(2))),
                            selected_preset_label: null,
                          });
                        }
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-mono font-bold text-indigo-700 dark:text-indigo-300 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 -mt-2">
                  {selectedServiceForExec.fee_mode === "inclusive"
                    ? "وضع «الربح داخل المبلغ»: أدخل ما دفعه العميل وما خصمته الماكينة وسيُحسب الربح تلقائياً."
                    : "وضع «الربح فوق المبلغ»: أدخل المخصوم من الماكينة والربح وسيُحسب الإجمالي على العميل."}
                </p>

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
                  const wCost = Number.parseFloat(execForm.wallet_cost) || 0;
                  const cPaid = Number.parseFloat(execForm.customer_paid) || 0;
                  const spreadProfit = Number((cPaid - wCost).toFixed(2));
                  const extraCommission = computeFee(
                    selectedServiceForExec.commission_type,
                    selectedServiceForExec.commission_rate,
                    wCost,
                  );
                  const selectedExecWallet = wallets.find(
                    (w) => String(w.id) === execForm.wallet_id,
                  );
                  const walletBalanceBefore = selectedExecWallet
                    ? Number.parseFloat(String(selectedExecWallet.current_balance)) || 0
                    : null;
                  const walletBalanceAfter =
                    walletBalanceBefore !== null
                      ? Number((walletBalanceBefore - wCost).toFixed(2))
                      : null;
                  const hasNegativeProfit = spreadProfit < 0;
                  const hasInsufficientBalance =
                    walletBalanceAfter !== null && walletBalanceAfter < -0.001;
                  return (
                    <>
                      <div className="bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-slate-500">يُخصم من الماكينة:</span>
                          <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                            -{formatArNumber(wCost)} {currencySymbol}
                          </span>
                        </div>
                        {walletBalanceAfter !== null && (
                          <div className="flex justify-between text-[11px]">
                            <span className="text-slate-500">
                              الرصيد المتبقي في {selectedExecWallet?.name}:
                            </span>
                            <span
                              className={`font-mono font-bold ${
                                hasInsufficientBalance
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-slate-700 dark:text-slate-200"
                              }`}
                            >
                              {formatArNumber(walletBalanceAfter)} {currencySymbol}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                          <span>يُحصّل نقداً من العميل:</span>
                          <span className="font-mono text-primary dark:text-[#22C55E]">
                            +{formatArNumber(cPaid)} {currencySymbol}
                          </span>
                        </div>
                        <div className="flex justify-between text-[11px] pt-1 border-t border-slate-200 dark:border-slate-800">
                          <span className="text-slate-500">صافي ربح المحل:</span>
                          <span
                            className={`font-mono font-bold ${
                              hasNegativeProfit
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-indigo-600 dark:text-indigo-400"
                            }`}
                          >
                            {hasNegativeProfit ? "" : "+"}
                            {formatArNumber(
                              hasNegativeProfit
                                ? spreadProfit
                                : spreadProfit + extraCommission,
                            )}{" "}
                            {currencySymbol}
                          </span>
                        </div>
                        {(hasNegativeProfit || hasInsufficientBalance) && (
                          <div className="pt-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {hasNegativeProfit
                                ? "المبلغ المدفوع من العميل أقل من المخصوم من الماكينة."
                                : "رصيد الماكينة المختارة غير كافٍ لتنفيذ هذه العملية."}
                            </span>
                          </div>
                        )}
                      </div>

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
                          disabled={
                            isExecuting ||
                            hasNegativeProfit ||
                            hasInsufficientBalance
                          }
                          className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-sky-600/20 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                        >
                          {isExecuting ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            <Zap className="w-4 h-4" />
                          )}
                          تأكيد وتنفيذ العملية
                        </button>
                      </div>
                    </>
                  );
                })()}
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

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المحفظة / الماكينة المستهدفة للشحن *
                  </label>
                  <select
                    required
                    value={selectedWalletForTopUp.id}
                    onChange={(e) => {
                      const nextWallet = wallets.find(
                        (w) => String(w.id) === e.target.value,
                      );
                      if (nextWallet) {
                        setSelectedWalletForTopUp(nextWallet);
                        setTopUpForm((prev) => ({
                          ...prev,
                          supplier_id: nextWallet.supplier_id
                            ? String(nextWallet.supplier_id)
                            : prev.supplier_id,
                        }));
                        if (topUpError) setTopUpError(null);
                      }
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({(w.wallet_type ?? "machine") === "ewallet" ? "محفظة" : "ماكينة"} — رصيد: {formatArNumber(w.current_balance)} {currencySymbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      المورد / وكيل الشحن
                    </label>
                    <Link
                      href="/admin/suppliers"
                      className="text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      إدارة الموردين ↗
                    </Link>
                  </div>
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
                            ? "vodafone_cash"
                            : walletForm.provider_code,
                        receive_fee_type:
                          !editingWallet &&
                          (walletForm.receive_fee_rate === "0" || !walletForm.receive_fee_rate)
                            ? "percentage"
                            : walletForm.receive_fee_type,
                        receive_fee_rate:
                          !editingWallet &&
                          (walletForm.receive_fee_rate === "0" || !walletForm.receive_fee_rate)
                            ? "1.5"
                            : walletForm.receive_fee_rate,
                        send_fee_type:
                          !editingWallet &&
                          (walletForm.send_fee_rate === "0" || !walletForm.send_fee_rate)
                            ? "percentage"
                            : walletForm.send_fee_type,
                        send_fee_rate:
                          !editingWallet &&
                          (walletForm.send_fee_rate === "0" || !walletForm.send_fee_rate)
                            ? "1"
                            : walletForm.send_fee_rate,
                      })
                    }
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      walletForm.wallet_type === "ewallet"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    محفظة إلكترونية (سحب / إيداع)
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  {walletForm.wallet_type === "ewallet"
                    ? "تعمل كخزنة ثنائية الاتجاه: سحب/استقبال (يزيد المحفظة ويُصرف نقداً) وإيداع/تحويل (يُخصم من المحفظة ويُحصّل نقداً)."
                    : "تُستخدم لتنفيذ خدمات الكتالوج المشتركة مثل كروت الشحن ودفع الفواتير."}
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

              {walletForm.wallet_type === "machine" && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-black text-slate-800 dark:text-slate-100">
                      نظام الماكينة / التعاقد
                    </p>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      نظام واحد لكل ماكينة
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: "owned",
                          label: "ملكي",
                          desc: "بدون قسط أو تارجت",
                        },
                        {
                          id: "installment",
                          label: "بقسط",
                          desc: "يومي أو شهري",
                        },
                        {
                          id: "target",
                          label: "تارجت شهري",
                          desc: "مراجعة عند العجز",
                        },
                      ] as const
                    ).map((opt) => {
                      const active = walletForm.plan_type === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setWalletForm({
                              ...walletForm,
                              plan_type: opt.id,
                            })
                          }
                          className={`p-2 rounded-xl border text-right transition-all cursor-pointer ${
                            active
                              ? opt.id === "installment"
                                ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                                : opt.id === "target"
                                  ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                                  : "bg-sky-600 text-white border-sky-600 shadow-sm"
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          <div className="text-xs font-black">{opt.label}</div>
                          <div
                            className={`text-[9px] mt-0.5 ${
                              active
                                ? "text-white/85"
                                : "text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {walletForm.plan_type === "installment" && (
                    <div className="space-y-2.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            نوع القسط
                          </label>
                          <select
                            value={walletForm.installment_mode}
                            onChange={(e) =>
                              setWalletForm({
                                ...walletForm,
                                installment_mode: e.target.value as DigitalInstallmentMode,
                              })
                            }
                            className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="rent">إيجار مستمر</option>
                            <option value="ownership">تمليك بعد عدد أقساط</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            دورية الخصم
                          </label>
                          <select
                            value={walletForm.installment_frequency}
                            onChange={(e) =>
                              setWalletForm({
                                ...walletForm,
                                installment_frequency: e.target.value as DigitalInstallmentFrequency,
                              })
                            }
                            className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="daily">يومي</option>
                            <option value="monthly">شهري</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            قيمة القسط ({currencySymbol}) *
                          </label>
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            required={walletForm.plan_type === "installment"}
                            value={walletForm.installment_amount}
                            onChange={(e) =>
                              setWalletForm({
                                ...walletForm,
                                installment_amount: e.target.value,
                              })
                            }
                            placeholder="مثال: 150"
                            className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            تاريخ البداية
                          </label>
                          <input
                            type="date"
                            value={walletForm.installment_start_date}
                            onChange={(e) =>
                              setWalletForm({
                                ...walletForm,
                                installment_start_date: e.target.value,
                              })
                            }
                            className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {walletForm.installment_mode === "ownership" && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                              إجمالي عدد الأقساط للتمليك *
                            </label>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              required={
                                walletForm.plan_type === "installment" &&
                                walletForm.installment_mode === "ownership"
                              }
                              value={walletForm.installment_total_count}
                              onChange={(e) =>
                                setWalletForm({
                                  ...walletForm,
                                  installment_total_count: e.target.value,
                                })
                              }
                              placeholder="مثال: 12"
                              className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                              الأقساط المدفوعة مسبقاً
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={walletForm.installments_paid_count}
                              onChange={(e) =>
                                setWalletForm({
                                  ...walletForm,
                                  installments_paid_count: e.target.value,
                                })
                              }
                              className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      )}

                      <p className="text-[10px] text-indigo-700 dark:text-indigo-300 leading-relaxed">
                        يُخصم القسط تلقائياً في موعده من رصيد الماكينة (يُسمح بالرصيد السالب)، ويمكنك أيضاً تسجيله يدوياً. عند اكتمال أقساط التمليك تتحول الماكينة تلقائياً إلى «ملكي».
                      </p>
                    </div>
                  )}

                  {walletForm.plan_type === "target" && (
                    <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          التارجت الشهري المطلوب ({currencySymbol}) *
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          required={walletForm.plan_type === "target"}
                          value={walletForm.monthly_target_amount}
                          onChange={(e) =>
                            setWalletForm({
                              ...walletForm,
                              monthly_target_amount: e.target.value,
                            })
                          }
                          placeholder="مثال: 50000"
                          className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                      <p className="text-[10px] text-amber-800 dark:text-amber-300 leading-relaxed">
                        يُحسب التارجت عن الشهر الميلادي (1 إلى نهاية الشهر) من إجمالي العمليات المنفذة. إذا لم يتحقق التارجت سيظهر تنبيه لتحديد مبلغ الغرامة المتغير يدوياً (أو 0 للإعفاء).
                      </p>
                    </div>
                  )}
                </div>
              )}

              {walletForm.wallet_type === "ewallet" && (
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-2.5">
                  <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                    إعدادات ربح المحفظة الافتراضي (قابلة للتعديل في كل عملية)
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        نوع ربح السحب / الاستقبال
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
                        ربح السحب (مثال: 1.5% = 15/1000)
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
                        نوع ربح الإيداع / التحويل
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
                        ربح الإيداع (مثال: 1% = 10/1000)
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
                  <p className="text-[10px] text-emerald-700 dark:text-emerald-300">
                    سحب 1,000 {currencySymbol} ={" "}
                    {formatArNumber(
                      computeFee(walletForm.receive_fee_type, walletForm.receive_fee_rate, 1000),
                    )}{" "}
                    {currencySymbol} ربح • إيداع 1,000 {currencySymbol} ={" "}
                    {formatArNumber(
                      computeFee(walletForm.send_fee_type, walletForm.send_fee_rate, 1000),
                    )}{" "}
                    {currencySymbol} ربح
                  </p>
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
                    الماكينة الافتراضية (اختياري)
                  </label>
                  <select
                    value={serviceForm.wallet_id}
                    onChange={(e) =>
                      setServiceForm({
                        ...serviceForm,
                        wallet_id: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">متاح على كل ماكينات الدفع (تُختار وقت التنفيذ)</option>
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
                        fee_mode:
                          nextMode === "recharge_card"
                            ? "inclusive"
                            : serviceForm.fee_mode,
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
                        commission_type:
                          nextMode === "recharge_card"
                            ? "fixed"
                            : serviceForm.commission_type,
                        commission_rate:
                          nextMode === "recharge_card"
                            ? "0"
                            : serviceForm.commission_rate,
                      });
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="bill_payment">دفع فواتير / شحن كروت مرافق (ربح متغير)</option>
                    <option value="recharge_card">كروت شحن (فئات محددة بسعر بيع وتكلفة ماكينة)</option>
                    <option value="airtime">شحن على الهواء (مبلغ مرن + عمولة)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  طريقة احتساب الربح
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setServiceForm({ ...serviceForm, fee_mode: "exclusive" })
                    }
                    className={`py-2 px-3 rounded-xl border text-[11px] font-bold text-right transition cursor-pointer ${
                      serviceForm.fee_mode === "exclusive"
                        ? "bg-sky-600 text-white border-sky-600"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <div>الربح فوق المبلغ</div>
                    <div
                      className={`text-[10px] font-normal mt-0.5 ${
                        serviceForm.fee_mode === "exclusive"
                          ? "text-sky-100"
                          : "text-slate-400"
                      }`}
                    >
                      مثال نت: ماكينة 437 + ربح 8 = 445
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setServiceForm({ ...serviceForm, fee_mode: "inclusive" })
                    }
                    className={`py-2 px-3 rounded-xl border text-[11px] font-bold text-right transition cursor-pointer ${
                      serviceForm.fee_mode === "inclusive"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <div>الربح داخل المبلغ</div>
                    <div
                      className={`text-[10px] font-normal mt-0.5 ${
                        serviceForm.fee_mode === "inclusive"
                          ? "text-emerald-100"
                          : "text-slate-400"
                      }`}
                    >
                      مثال كهرباء: العميل 100، ماكينة 95.2، ربح 4.8
                    </div>
                  </button>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-900/60 text-[11px] text-sky-900 dark:text-sky-200">
                {serviceForm.service_mode === "bill_payment" && (
                  <span>
                    مناسبة لفواتير الكهرباء والمياه والغاز والإنترنت: عند اختيار «الربح داخل المبلغ» تدخل المبلغ الذي دفعه العميل وما خصمته الماكينة ويُحسب الربح تلقائياً، وعند «فوق المبلغ» تدخل المخصوم + الربح ويُحسب الإجمالي.
                  </span>
                )}
                {serviceForm.service_mode === "recharge_card" && (
                  <span>
                    مشتركة على كل ماكينات الدفع: أضف كل كارت باسمه وسعر البيع للعميل والمبلغ المخصوم من الماكينة، وسيحسب النظام الربح الصافي تلقائياً لكل كارت.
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
                    placeholder="مثال: فودافون / WE / أورنج / كهرباء"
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

              {serviceForm.service_mode === "recharge_card" && (
                <div className="p-3 rounded-xl bg-violet-50/70 dark:bg-violet-950/20 border border-violet-200 dark:border-violet-900/60 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-violet-900 dark:text-violet-200">
                      فئات الكروت (سعر العميل مقابل المخصوم من الماكينة)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setServiceForm({
                            ...serviceForm,
                            card_presets: EXAMPLE_RECHARGE_CARD_PRESETS.map((p) => ({ ...p })),
                            min_amount: "10",
                            max_amount: "500",
                            commission_type: "fixed",
                            commission_rate: "0",
                          })
                        }
                        className="px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[10px] font-bold cursor-pointer"
                      >
                        تعبئة أمثلة كروت فكة (35 / 25 / 20 / 17)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setServiceForm({
                            ...serviceForm,
                            card_presets: [
                              ...serviceForm.card_presets,
                              { label: "", customer_price: 0, wallet_cost: 0, profit: 0 },
                            ],
                          })
                        }
                        className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-violet-300 dark:border-violet-700 text-violet-700 dark:text-violet-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        إضافة كارت
                      </button>
                    </div>
                  </div>

                  {serviceForm.card_presets.length === 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      لم تُضف كروت بعد. اضغط «تعبئة أمثلة كروت فكة» أو «إضافة كارت» لتحديد سعر البيع للعميل والمخصوم من الماكينة لكل فئة.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                      <div className="grid grid-cols-12 gap-1.5 text-[10px] font-bold text-slate-500 px-1">
                        <span className="col-span-4">اسم الكارت</span>
                        <span className="col-span-3">يدفع العميل</span>
                        <span className="col-span-3">يُخصم ماكينة</span>
                        <span className="col-span-2 text-center">الربح</span>
                      </div>
                      {serviceForm.card_presets.map((preset, idx) => {
                        const profit = Number(
                          ((Number(preset.customer_price) || 0) - (Number(preset.wallet_cost) || 0)).toFixed(2),
                        );
                        return (
                          <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                            <input
                              type="text"
                              placeholder="كرت فكة 35 ج"
                              value={preset.label}
                              onChange={(e) => {
                                const next = [...serviceForm.card_presets];
                                next[idx] = { ...next[idx], label: e.target.value };
                                setServiceForm({ ...serviceForm, card_presets: next });
                              }}
                              className="col-span-4 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-slate-900 dark:text-white"
                            />
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              placeholder="35"
                              value={preset.customer_price || ""}
                              onChange={(e) => {
                                const cPrice = Number.parseFloat(e.target.value) || 0;
                                const next = [...serviceForm.card_presets];
                                next[idx] = {
                                  ...next[idx],
                                  customer_price: cPrice,
                                  profit: Number((cPrice - (Number(next[idx].wallet_cost) || 0)).toFixed(2)),
                                };
                                setServiceForm({ ...serviceForm, card_presets: next });
                              }}
                              className="col-span-3 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-mono text-slate-900 dark:text-white"
                            />
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              placeholder="30"
                              value={preset.wallet_cost || ""}
                              onChange={(e) => {
                                const wCost = Number.parseFloat(e.target.value) || 0;
                                const next = [...serviceForm.card_presets];
                                next[idx] = {
                                  ...next[idx],
                                  wallet_cost: wCost,
                                  profit: Number(((Number(next[idx].customer_price) || 0) - wCost).toFixed(2)),
                                };
                                setServiceForm({ ...serviceForm, card_presets: next });
                              }}
                              className="col-span-3 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-mono text-slate-900 dark:text-white"
                            />
                            <div className="col-span-2 flex items-center justify-between gap-1">
                              <span
                                className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  profit >= 0
                                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                }`}
                              >
                                {profit >= 0 ? `+${profit}` : profit}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setServiceForm({
                                    ...serviceForm,
                                    card_presets: serviceForm.card_presets.filter((_, i) => i !== idx),
                                  })
                                }
                                title="حذف الكارت"
                                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <p className="text-[10px] text-violet-700 dark:text-violet-300">
                    ملاحظة: عند استخدام الكروت المحددة يُحسب الربح تلقائياً من الفرق (يدفع العميل − يخصم من الماكينة)، لذا اترك عمولة المحل الإضافية صفراً لتجنب التكرار.
                  </p>
                </div>
              )}

              {serviceForm.service_mode === "recharge_card" ? (
                <details className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-3 py-2.5">
                  <summary className="text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                    إعدادات عمولة مزود إضافية (اختياري — اتركها صفراً للكروت المحددة)
                  </summary>
                  <div className="grid grid-cols-3 gap-3 mt-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        نوع عمولة إضافية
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
                        className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="fixed">مبلغ ثابت ({currencySymbol})</option>
                        <option value="percentage">نسبة مئوية (%)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        {serviceForm.commission_type === "percentage"
                          ? "نسبة العمولة (%)"
                          : `عمولة ثابتة (${currencySymbol})`}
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
                        className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        رسوم افتراضية ({currencySymbol})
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
                        className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </details>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      نوع عمولة إضافية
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
                      <option value="fixed">مبلغ ثابت ({currencySymbol})</option>
                      <option value="percentage">نسبة مئوية (%)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {serviceForm.commission_type === "percentage"
                        ? "نسبة العمولة (%)"
                        : `عمولة ثابتة (${currencySymbol})`}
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
              )}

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
                  السماح للكاشير بإدخال/تعديل المبلغ المخصوم والربح يدوياً في كل عملية
                </span>
              </label>

              {serviceForm.service_mode !== "recharge_card" && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    مبالغ سريعة مقترحة ({currencySymbol}) (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="مثال: 50, 100, 200, 500"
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
                    افصل بين المبالغ بفاصلة. تظهر كأزرار اختيار سريعة للكاشير عند التنفيذ.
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
                    min="0.01"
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
                    min="0.01"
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
                    ? `سحب / استقبال على: ${selectedWalletForTransfer.name}`
                    : `إيداع / تحويل من: ${selectedWalletForTransfer.name}`}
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
                        ? "سحب / استقبال (وارد محفظة / صرف نقدي)"
                        : "إيداع / تحويل (صادر محفظة / تحصيل نقدي)"}
                    </span>
                  </div>
                  {transferSuccessData.customer_identifier && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">رقم العميل:</span>
                      <span dir="ltr" className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {transferSuccessData.customer_identifier}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">قيمة العملية:</span>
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
                    سحب / استقبال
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
                    إيداع / تحويل
                  </button>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
                  <span>
                    {transferForm.direction === "in"
                      ? "ربح السحب / الاستقبال الافتراضي:"
                      : "ربح الإيداع / التحويل الافتراضي:"}
                  </span>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {(() => {
                      const feeType =
                        transferForm.direction === "in"
                          ? selectedWalletForTransfer.receive_fee_type
                          : selectedWalletForTransfer.send_fee_type;
                      const feeRate =
                        transferForm.direction === "in"
                          ? selectedWalletForTransfer.receive_fee_rate
                          : selectedWalletForTransfer.send_fee_rate;
                      const per1000 = computeFee(feeType, feeRate, 1000);
                      return `${formatArNumber(per1000)} ${currencySymbol} لكل 1,000 ${currencySymbol}`;
                    })()}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    رقم المحفظة / الهاتف{" "}
                    <span className="font-normal text-slate-400">(اختياري)</span>
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    autoComplete="off"
                    placeholder="01012345678"
                    value={transferForm.customer_identifier}
                    onChange={(e) =>
                      setTransferForm({
                        ...transferForm,
                        customer_identifier: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-left text-slate-900 dark:text-white"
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
                      placeholder="مثال: 1000"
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
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      يمكن تعديل الربح لهذه العملية يدوياً
                    </p>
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
                      ? "تأكيد السحب والصرف النقدي"
                      : "تأكيد الإيداع والتحصيل النقدي"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal: Manual Machine Installment / Target Penalty Deduction */}
      {isDeductionModalOpen && deductionWallet && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          dir="rtl"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <MinusCircle
                    className={`w-5 h-5 ${
                      deductionForm.deduction_type === "target_penalty"
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-indigo-600 dark:text-indigo-400"
                    }`}
                  />
                  {deductionForm.deduction_type === "target_penalty"
                    ? "تسجيل غرامة التارجت الشهري"
                    : "خصم قسط ماكينة"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {deductionWallet.name} • الرصيد الحالي:{" "}
                  <span
                    className={`font-mono font-bold ${
                      Number.parseFloat(String(deductionWallet.current_balance)) < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-slate-800 dark:text-slate-200"
                    }`}
                    dir="ltr"
                  >
                    {formatArNumber(deductionWallet.current_balance)}
                  </span>{" "}
                  {currencySymbol}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDeductionModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deductionForm.deduction_type === "target_penalty" &&
              deductionWallet.pending_target_review && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 p-3 text-xs space-y-1">
                  <div className="font-bold text-amber-900 dark:text-amber-200">
                    ملخص التارجت لشهر{" "}
                    <span className="font-mono">
                      {deductionWallet.pending_target_review.period_key}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-amber-800 dark:text-amber-300">
                    <span>
                      المطلوب:{" "}
                      <strong className="font-mono">
                        {formatArNumber(
                          deductionWallet.pending_target_review.target_amount,
                        )}{" "}
                        {currencySymbol}
                      </strong>
                    </span>
                    <span>
                      المنفذ:{" "}
                      <strong className="font-mono">
                        {formatArNumber(
                          deductionWallet.pending_target_review.achieved_amount,
                        )}{" "}
                        {currencySymbol}
                      </strong>
                    </span>
                    <span>
                      العجز:{" "}
                      <strong className="font-mono text-rose-600 dark:text-rose-400">
                        {formatArNumber(
                          deductionWallet.pending_target_review.shortfall_amount,
                        )}{" "}
                        {currencySymbol}
                      </strong>
                    </span>
                  </div>
                </div>
              )}

            {deductionError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                {deductionError}
              </div>
            )}

            <form onSubmit={handleDeductionSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {deductionForm.deduction_type === "target_penalty"
                      ? "شهر التارجت (YYYY-MM)"
                      : "الفترة (YYYY-MM أو YYYY-MM-DD)"}
                  </label>
                  <input
                    type="text"
                    required
                    value={deductionForm.period_key}
                    onChange={(e) =>
                      setDeductionForm({
                        ...deductionForm,
                        period_key: e.target.value,
                      })
                    }
                    placeholder={
                      deductionForm.deduction_type === "target_penalty"
                        ? "2026-11"
                        : "2026-12"
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    تاريخ الخصم
                  </label>
                  <input
                    type="date"
                    required
                    value={deductionForm.deducted_at}
                    onChange={(e) =>
                      setDeductionForm({
                        ...deductionForm,
                        deducted_at: e.target.value,
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {deductionForm.deduction_type === "target_penalty"
                    ? `مبلغ الغرامة المخصوم (${currencySymbol}) — أدخل 0 للإعفاء`
                    : `قيمة القسط المخصوم (${currencySymbol}) *`}
                </label>
                <input
                  type="number"
                  min={deductionForm.deduction_type === "target_penalty" ? "0" : "0.01"}
                  step="0.01"
                  required
                  value={deductionForm.amount}
                  onChange={(e) =>
                    setDeductionForm({
                      ...deductionForm,
                      amount: e.target.value,
                    })
                  }
                  placeholder={
                    deductionForm.deduction_type === "target_penalty"
                      ? "مثال: 150 أو 0 للإعفاء"
                      : "مثال: 200"
                  }
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm font-mono font-bold text-slate-900 dark:text-white"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                  يُخصم المبلغ مباشرة من رصيد الماكينة (يُسمح بتحويل الرصيد إلى سالب) ويُسجَّل قيد مصروف أقساط/رسوم ماكينات الدفع (5199) مقابل رصيد المحافظ (1125) عند كون المبلغ أكبر من صفر.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات (اختياري)
                </label>
                <input
                  type="text"
                  value={deductionForm.notes}
                  onChange={(e) =>
                    setDeductionForm({
                      ...deductionForm,
                      notes: e.target.value,
                    })
                  }
                  placeholder="مثال: خصم من كشف حساب الشركة"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {deductionForm.deduction_type === "target_penalty" ? (
                  <button
                    type="button"
                    disabled={deductionSubmitting}
                    onClick={() =>
                      setDeductionForm({
                        ...deductionForm,
                        amount: "0",
                        notes: deductionForm.notes || "إعفاء من غرامة التارجت",
                      })
                    }
                    className="px-3 py-2 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    تعيين 0 (إعفاء وإغلاق المراجعة)
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsDeductionModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={deductionSubmitting}
                    className={`px-5 py-2.5 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 shadow-md disabled:opacity-50 cursor-pointer ${
                      deductionForm.deduction_type === "target_penalty"
                        ? "bg-amber-600 hover:bg-amber-500 shadow-amber-600/20"
                        : "bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/20"
                    }`}
                  >
                    {deductionSubmitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <MinusCircle className="w-4 h-4" />
                    )}
                    {deductionForm.deduction_type === "target_penalty" &&
                    Number.parseFloat(deductionForm.amount || "") === 0
                      ? "تأكيد الإعفاء والإغلاق"
                      : "تأكيد الخصم"}
                  </button>
                </div>
              </div>
            </form>

            {/* Recent Deduction History */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200">
                <History className="w-3.5 h-3.5 text-slate-400" />
                سجل الخصومات الأخيرة
              </div>
              {deductionHistoryLoading ? (
                <p className="text-[11px] text-slate-400 py-2">
                  جاري تحميل السجل...
                </p>
              ) : deductionHistory.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-2">
                  لا توجد خصومات مسجلة لهذه الماكينة بعد.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                  {deductionHistory.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] bg-slate-50/50 dark:bg-slate-950/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                          <span>
                            {item.deduction_type === "target_penalty"
                              ? "غرامة تارجت"
                              : "قسط ماكينة"}
                          </span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {item.period_key}
                          </span>
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded ${
                              item.source === "auto"
                                ? "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300"
                                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                            }`}
                          >
                            {item.source === "auto" ? "تلقائي" : "يدوي"}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 truncate mt-0.5">
                          {formatArDate(item.deducted_at)}
                          {item.notes ? ` • ${item.notes}` : ""}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-black shrink-0 ${
                          Number.parseFloat(String(item.amount)) === 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                        dir="ltr"
                      >
                        {Number.parseFloat(String(item.amount)) === 0
                          ? "إعفاء (0)"
                          : `-${formatArNumber(item.amount)} ${currencySymbol}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
