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
  Flame,
  ArrowRightLeft,
  ExternalLink,
  CreditCard,
  Building2,
  Wifi,
  Gamepad2,
  Tv,
  Check,
  X,
  History,
  TrendingUp,
  Percent,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatArNumber, formatArDate } from "@/lib/store-currency";
import {
  DigitalWallet,
  DigitalService,
  DigitalServiceTransaction,
  DigitalWalletStats,
} from "@mo7i/shared-types";

// Category config with icons and colors
const CATEGORIES = [
  { id: "all", name: "جميع الخدمات", icon: Zap },
  { id: "mobile_recharge", name: "شحن رصيد وكروت", icon: Smartphone },
  { id: "utility_bill", name: "فواتير كهرباء ومياه وغاز", icon: Zap },
  { id: "internet", name: "إنترنت منزلي وهاتف أرضي", icon: Wifi },
  { id: "gaming", name: "ألعاب ومنصات إلكترونية", icon: Gamepad2 },
  { id: "gift_card", name: "كروت هدايا وتطبيقات", icon: CreditCard },
];

export default function DigitalServicesPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [stats, setStats] = useState<DigitalWalletStats | null>(null);
  const [wallets, setWallets] = useState<DigitalWallet[]>([]);
  const [services, setServices] = useState<DigitalService[]>([]);
  const [transactions, setTransactions] = useState<DigitalServiceTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"catalog" | "wallets" | "transactions">("catalog");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals
  const [isTopUpWalletModalOpen, setIsTopUpWalletModalOpen] = useState(false);
  const [selectedWalletForTopUp, setSelectedWalletForTopUp] = useState<DigitalWallet | null>(null);
  const [topUpAmount, setTopUpAmount] = useState<number | string>("");

  const [isNewWalletModalOpen, setIsNewWalletModalOpen] = useState(false);
  const [newWalletForm, setNewWalletForm] = useState({
    name: "",
    provider_code: "general",
    current_balance: 1000,
    account_number: "",
    alert_threshold: 500,
    notes: "",
  });

  const [isNewServiceModalOpen, setIsNewServiceModalOpen] = useState(false);
  const [newServiceForm, setNewServiceForm] = useState({
    wallet_id: "" as any,
    name: "",
    code: "",
    category: "mobile_recharge",
    provider_name: "مزود الخدمة",
    commission_type: "percentage" as "percentage" | "fixed",
    commission_rate: 2.5,
    customer_fee: 1.0,
    min_amount: 10,
    max_amount: 500,
    instructions: "",
  });

  // Fast POS Recharge modal
  const [isExecuteModalOpen, setIsExecuteModalOpen] = useState(false);
  const [selectedServiceForExec, setSelectedServiceForExec] = useState<DigitalService | null>(null);
  const [execForm, setExecForm] = useState({
    customer_identifier: "",
    customer_name: "",
    amount: 50,
    notes: "",
  });
  const [isExecuting, setIsExecuting] = useState(false);
  const [execSuccessData, setExecSuccessData] = useState<DigitalServiceTransaction | null>(null);
  const [execError, setExecError] = useState<string | null>(null);

  // Fetch all data
  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [statsRes, walletsRes, servicesRes, txRes] = await Promise.all([
        fetch(`${API_BASE}/digital-wallets/stats`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/digital-wallets`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/digital-services`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/digital-services/transactions`, { headers: getAuthHeaders() }),
      ]);

      if (statsRes.ok) {
        const statsJson = await statsRes.json();
        setStats(statsJson.data || null);
      }
      if (walletsRes.ok) {
        const walletsJson = await walletsRes.json();
        setWallets(walletsJson.data || []);
      }
      if (servicesRes.ok) {
        const servicesJson = await servicesRes.json();
        setServices(servicesJson.data || []);
      }
      if (txRes.ok) {
        const txJson = await txRes.json();
        setTransactions(txJson.data || []);
      }
    } catch (err) {
      console.error("Failed to fetch digital services data:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handle Wallet Top-Up
  const handleTopUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWalletForTopUp) return;
    try {
      const res = await fetch(`${API_BASE}/digital-wallets/${selectedWalletForTopUp.id}/topup`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ amount: parseFloat(topUpAmount as string) }),
      });
      if (res.ok) {
        setIsTopUpWalletModalOpen(false);
        setTopUpAmount("");
        fetchData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Handle New Wallet Create
  const handleCreateWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/digital-wallets`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newWalletForm),
      });
      if (res.ok) {
        setIsNewWalletModalOpen(false);
        fetchData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Handle New Service Create
  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/digital-services`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newServiceForm),
      });
      if (res.ok) {
        setIsNewServiceModalOpen(false);
        fetchData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Open Quick Execute Modal
  const openExecuteModal = (service: DigitalService) => {
    setSelectedServiceForExec(service);
    setExecForm({
      customer_identifier: "",
      customer_name: "",
      amount: service.fixed_amounts && service.fixed_amounts.length > 0 ? service.fixed_amounts[0] : 50,
      notes: "",
    });
    setExecSuccessData(null);
    setExecError(null);
    setIsExecuteModalOpen(true);
  };

  // Handle Quick Recharge / Bill Payment Execution
  const handleExecuteTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedServiceForExec) return;
    setIsExecuting(true);
    setExecError(null);

    try {
      const res = await fetch(`${API_BASE}/digital-services/transactions/execute`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          service_id: selectedServiceForExec.id,
          customer_identifier: execForm.customer_identifier,
          customer_name: execForm.customer_name,
          amount: parseFloat(execForm.amount as any),
          notes: execForm.notes,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setExecSuccessData(json.data);
        fetchData();
      } else {
        setExecError(json.message || "فشلت عملية الشحن، يرجى مراجعة الرصيد والمشغل");
      }
    } catch (err: any) {
      setExecError(err.message || "حدث خطأ في الاتصال بالشبكة");
    } finally {
      setIsExecuting(false);
    }
  };

  // Filtered Services
  const filteredServices = services.filter((srv) => {
    const matchesCategory = selectedCategory === "all" || srv.category === selectedCategory;
    const matchesSearch =
      !searchQuery ||
      srv.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      srv.provider_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (srv.code && srv.code.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20">
            <Zap className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 dark:text-white">
                الخدمات الرقمية والشحن ودفع الفواتير
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              إدارة محافظ المشغلين والدفع الإلكتروني، شحن الرصيد الهوائي، تحصيل الفواتير، وحساب هوامش الربح
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => setIsNewWalletModalOpen(true)}
            className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-300 dark:border-slate-700 flex items-center justify-center gap-2 transition-all"
          >
            <Wallet className="w-4 h-4 text-sky-500" />
            إضافة محفظة جديدة
          </button>
          <button
            onClick={() => {
              if (wallets.length > 0) {
                setNewServiceForm({ ...newServiceForm, wallet_id: wallets[0].id });
              }
              setIsNewServiceModalOpen(true);
            }}
            className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-sky-500/20 flex items-center justify-center gap-2 transition-all"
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
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي أرصدة المحافظ</span>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {stats.total_balance.toLocaleString()} <span className="text-xs font-medium text-slate-400">{currencySymbol}</span>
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
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">تحصيلات اليوم الرقمية</span>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {stats.today_total_collected.toLocaleString()} <span className="text-xs font-medium text-slate-400">{currencySymbol}</span>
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
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">عمولات وأرباح المتجر اليوم</span>
              <h3 className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                {stats.today_commission_earned.toLocaleString()} <span className="text-xs font-medium text-slate-400">{currencySymbol}</span>
              </h3>
              <span className="text-[11px] text-slate-400 mt-1 inline-block">صافي هامش الربح المكتسب</span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Percent className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">تنبيهات انخفاض الرصيد</span>
              <h3 className={`text-2xl font-black mt-1 ${stats.low_balance_wallets_count > 0 ? "text-rose-600 dark:text-rose-400 animate-pulse" : "text-slate-900 dark:text-white"}`}>
                {stats.low_balance_wallets_count}
              </h3>
              <span className="text-[11px] text-slate-400 mt-1 inline-block">
                {stats.low_balance_wallets_count > 0 ? "محافظ بحاجة لتغذية رصيد فورية" : "جميع المحافظ ضمن الحدود الآمنة"}
              </span>
            </div>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
              stats.low_balance_wallets_count > 0
                ? "bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400"
                : "bg-slate-100 dark:bg-slate-800 text-slate-400"
            }`}>
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setActiveTab("catalog")}
          className={`py-3 px-6 font-bold text-xs border-b-2 transition-all flex items-center gap-2 ${
            activeTab === "catalog"
              ? "border-sky-500 text-sky-600 dark:text-sky-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Zap className="w-4 h-4" />
          كتالوج الخدمات وشحن الرصيد ({services.length})
        </button>
        <button
          onClick={() => setActiveTab("wallets")}
          className={`py-3 px-6 font-bold text-xs border-b-2 transition-all flex items-center gap-2 ${
            activeTab === "wallets"
              ? "border-sky-500 text-sky-600 dark:text-sky-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Wallet className="w-4 h-4" />
          محافظ وماكينات المشغلين ({wallets.length})
        </button>
        <button
          onClick={() => setActiveTab("transactions")}
          className={`py-3 px-6 font-bold text-xs border-b-2 transition-all flex items-center gap-2 ${
            activeTab === "transactions"
              ? "border-sky-500 text-sky-600 dark:text-sky-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <History className="w-4 h-4" />
          سجل المعاملات والعمليات ({transactions.length})
        </button>
      </div>

      {/* TAB 1: Services Catalog & Quick Top-Up */}
      {activeTab === "catalog" && (
        <div className="space-y-4">
          {/* Categories & Search */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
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

          {/* Services Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredServices.map((service) => {
              const wallet = service.wallet;
              const hasBalance = wallet ? parseFloat(wallet.current_balance as any) >= parseFloat(service.min_amount as any) : false;

              return (
                <div
                  key={service.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm hover:border-sky-400 dark:hover:border-sky-700 transition-all flex flex-col justify-between"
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
                      <div className="flex flex-col items-end">
                        {service.code && (
                          <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            كود: {service.code}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400 mt-1">{service.provider_name}</span>
                      </div>
                    </div>

                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                      {service.name}
                    </h3>

                    <div className="mt-3 space-y-1.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                      <div className="flex items-center justify-between">
                        <span>محفظة الصرف:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {wallet?.name ?? "غير محددة"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>رصيد المحفظة المتاح:</span>
                        <span className={`font-mono font-bold ${hasBalance ? "text-primary dark:text-[#22C55E]" : "text-rose-600 dark:text-rose-400"}`}>
                          {wallet ? parseFloat(wallet.current_balance as any).toLocaleString() : 0} {currencySymbol}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>عمولة المتجر:</span>
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          {service.commission_type === "percentage" ? `${service.commission_rate}%` : `${service.commission_rate} ${currencySymbol}`}
                          {parseFloat(service.customer_fee as any) > 0 && ` (+${service.customer_fee} ${currencySymbol} رسوم)`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span>الحدود:</span>
                        <span>{service.min_amount} - {service.max_amount} {currencySymbol}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => openExecuteModal(service)}
                    disabled={!hasBalance}
                    className={`mt-4 w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all ${
                      hasBalance
                        ? "bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/20"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    <Zap className="w-4 h-4" />
                    {hasBalance ? "تنفيذ شحن / دفع فوري" : "رصيد المحفظة غير كافٍ"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Wallets & Machines Management */}
      {activeTab === "wallets" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {wallets.map((wallet) => {
            const isLow = parseFloat(wallet.current_balance as any) <= parseFloat(wallet.alert_threshold as any);

            return (
              <div
                key={wallet.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 shadow-sm transition-all ${
                  isLow ? "border-rose-400 dark:border-rose-800 ring-2 ring-rose-500/10" : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-100 dark:border-sky-900 flex items-center justify-center text-sky-600 dark:text-sky-400">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-900 dark:text-white">{wallet.name}</h4>
                      <span className="text-[11px] font-mono text-slate-400 uppercase">{wallet.provider_code}</span>
                    </div>
                  </div>
                  {isLow && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400 border border-rose-300 dark:border-rose-800 flex items-center gap-1 animate-pulse">
                      <AlertTriangle className="w-3 h-3" />
                      رصيد منخفض
                    </span>
                  )}
                </div>

                <div className="my-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl p-3 border border-slate-100 dark:border-slate-800/80">
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">الرصيد الفعلي الحالي:</span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-mono font-black text-slate-900 dark:text-white">
                      {parseFloat(wallet.current_balance as any).toLocaleString()}
                    </span>
                    <span className="text-xs font-bold text-slate-500">{wallet.currency}</span>
                  </div>
                  {wallet.account_number && (
                    <span className="text-[11px] font-mono text-slate-400 block mt-2">
                      رقم الحساب / التاجر: {wallet.account_number}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSelectedWalletForTopUp(wallet);
                      setIsTopUpWalletModalOpen(true);
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    تغذية / شحن رصيد المحفظة
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: Transactions History */}
      {activeTab === "transactions" && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-bold">رقم المعاملة</th>
                  <th className="py-3 px-4 font-bold">الخدمة</th>
                  <th className="py-3 px-4 font-bold">رقم المشترك / الهاتف</th>
                  <th className="py-3 px-4 font-bold">قيمة الشحن</th>
                  <th className="py-3 px-4 font-bold">المحصل من العميل</th>
                  <th className="py-3 px-4 font-bold">عمولة المتجر</th>
                  <th className="py-3 px-4 font-bold">المحفظة</th>
                  <th className="py-3 px-4 font-bold">الحالة</th>
                  <th className="py-3 px-4 font-bold">التوقيت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                      {tx.transaction_ref}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                      {tx.service?.name ?? "خدمة رقمية"}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {tx.customer_identifier}
                      {tx.customer_name && <span className="block text-[10px] text-slate-400">{tx.customer_name}</span>}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                      {tx.service_amount} {currencySymbol}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-800 dark:text-slate-200">
                      {tx.customer_charged} {currencySymbol}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      +{tx.commission_earned} {currencySymbol}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      {tx.wallet?.name ?? "-"}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#DCFCE7] text-[#0F4C3A] dark:bg-[#052E1C] dark:text-[#22C55E]">
                        ناجحة
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[11px] text-slate-400 font-mono">
                      {formatArDate(tx.created_at, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: Fast POS Recharge & Execution */}
      {isExecuteModalOpen && selectedServiceForExec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-sky-500" />
                تنفيذ شحن / دفع: {selectedServiceForExec.name}
              </h3>
              <button
                onClick={() => setIsExecuteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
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
                  <h4 className="text-base font-black text-slate-900 dark:text-white">تمت العملية بنجاح!</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono">
                    مرجع: {execSuccessData.transaction_ref}
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/60 p-4 rounded-xl text-xs space-y-2 text-right border border-slate-200 dark:border-slate-800">
                  <div className="flex justify-between">
                    <span className="text-slate-500">رقم المشترك / الهاتف:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{execSuccessData.customer_identifier}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">قيمة الشحن:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{execSuccessData.service_amount} {currencySymbol}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">الإجمالي المحصل من العميل:</span>
                    <span className="font-mono font-black text-primary dark:text-[#22C55E]">{execSuccessData.customer_charged} {currencySymbol}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">عمولة المتجر المحققة:</span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">+{execSuccessData.commission_earned} {currencySymbol}</span>
                  </div>
                </div>

                <button
                  onClick={() => setIsExecuteModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs"
                >
                  إغلاق وطباعة الإيصال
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
                    onChange={(e) => setExecForm({ ...execForm, customer_identifier: e.target.value })}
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
                    onChange={(e) => setExecForm({ ...execForm, customer_name: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    قيمة الشحن المطلوبة ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    required
                    min={parseFloat(selectedServiceForExec.min_amount as any)}
                    max={parseFloat(selectedServiceForExec.max_amount as any)}
                    value={execForm.amount}
                    onChange={(e) => setExecForm({ ...execForm, amount: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Pre-calculation Summary */}
                <div className="bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">رسوم الخدمة:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">{selectedServiceForExec.customer_fee} {currencySymbol}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                    <span>المبلغ المطلوب تحصيله:</span>
                    <span className="font-mono text-primary dark:text-[#22C55E]">
                      {((execForm.amount || 0) + parseFloat(selectedServiceForExec.customer_fee as any)).toFixed(2)} {currencySymbol}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-indigo-600 dark:text-indigo-400 font-bold">
                    <span>ربح المتجر التقريبي:</span>
                    <span>
                      {(
                        (selectedServiceForExec.commission_type === "percentage"
                          ? ((execForm.amount || 0) * parseFloat(selectedServiceForExec.commission_rate as any)) / 100
                          : parseFloat(selectedServiceForExec.commission_rate as any)) + parseFloat(selectedServiceForExec.customer_fee as any)
                      ).toFixed(2)}{" "}
                      {currencySymbol}
                    </span>
                  </div>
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
                    disabled={isExecuting}
                    className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-sky-600/20 disabled:opacity-50"
                  >
                    {isExecuting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                    تأكيد وتنفيذ العملية
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 2: Top-Up Wallet */}
      {isTopUpWalletModalOpen && selectedWalletForTopUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm shadow-2xl p-6">
            <h3 className="font-black text-sm text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <Wallet className="w-5 h-5 text-sky-500" />
              تغذية رصيد: {selectedWalletForTopUp.name}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              الرصيد الحالي: {formatArNumber(selectedWalletForTopUp.current_balance)} {selectedWalletForTopUp.currency || currencySymbol}
            </p>

            <form onSubmit={handleTopUpSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  مبلغ التغذية ({selectedWalletForTopUp.currency || currencySymbol})
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  placeholder="مثال: 2000"
                  value={topUpAmount}
                  onChange={(e) => setTopUpAmount(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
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
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md"
                >
                  تأكيد الشحن
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: New Wallet */}
      {isNewWalletModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <h3 className="font-black text-sm text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Wallet className="w-5 h-5 text-sky-500" />
              إضافة محفظة مشغل جديدة
            </h3>

            <form onSubmit={handleCreateWallet} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المحفظة</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: محفظة الدفع الإلكتروني الرئيسية"
                  value={newWalletForm.name}
                  onChange={(e) => setNewWalletForm({ ...newWalletForm, name: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">كود المشغل</label>
                  <select
                    value={newWalletForm.provider_code}
                    onChange={(e) => setNewWalletForm({ ...newWalletForm, provider_code: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="general">محفظة خدمات عامة</option>
                    <option value="telecom">مشغل اتصالات</option>
                    <option value="sadad">سداد الفواتير</option>
                    <option value="fawry">فوري</option>
                    <option value="aman">أمان</option>
                    <option value="opay">OPay</option>
                    <option value="stc_pay">STC Pay</option>
                    <option value="wallet">محفظة إلكترونية</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الرصيد الافتتاحي</label>
                  <input
                    type="number"
                    value={newWalletForm.current_balance}
                    onChange={(e) => setNewWalletForm({ ...newWalletForm, current_balance: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الحساب / التاجر لدى المشغل</label>
                <input
                  type="text"
                  placeholder="مثال: POS-12345"
                  value={newWalletForm.account_number}
                  onChange={(e) => setNewWalletForm({ ...newWalletForm, account_number: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewWalletModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs"
                >
                  إنشاء المحفظة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: New Service */}
      {isNewServiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <h3 className="font-black text-sm text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Zap className="w-5 h-5 text-sky-500" />
              إضافة خدمة جديدة للكتالوج
            </h3>

            <form onSubmit={handleCreateService} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم الخدمة</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: شحن رصيد على الهواء"
                  value={newServiceForm.name}
                  onChange={(e) => setNewServiceForm({ ...newServiceForm, name: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">المحفظة المرتبطة</label>
                  <select
                    required
                    value={newServiceForm.wallet_id}
                    onChange={(e) => setNewServiceForm({ ...newServiceForm, wallet_id: parseInt(e.target.value) })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">التصنيف</label>
                  <select
                    value={newServiceForm.category}
                    onChange={(e) => setNewServiceForm({ ...newServiceForm, category: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="mobile_recharge">شحن رصيد هوائي</option>
                    <option value="utility_bill">فاتورة مرافق (كهرباء/مياه/غاز)</option>
                    <option value="internet">اشتراك إنترنت</option>
                    <option value="gaming">ألعاب إلكترونية</option>
                    <option value="gift_card">كروت هدايا</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">نوع العمولة</label>
                  <select
                    value={newServiceForm.commission_type}
                    onChange={(e) => setNewServiceForm({ ...newServiceForm, commission_type: e.target.value as any })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="percentage">نسبة مئوية (%)</option>
                    <option value="fixed">مبلغ ثابت ({currencySymbol})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">قيمة العمولة</label>
                  <input
                    type="number"
                    step="0.1"
                    value={newServiceForm.commission_rate}
                    onChange={(e) => setNewServiceForm({ ...newServiceForm, commission_rate: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رسوم العميل</label>
                  <input
                    type="number"
                    step="0.5"
                    value={newServiceForm.customer_fee}
                    onChange={(e) => setNewServiceForm({ ...newServiceForm, customer_fee: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewServiceModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs"
                >
                  إضافة الخدمة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
