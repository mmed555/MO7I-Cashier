"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Inbox,
  MessageSquare,
  Pencil,
  RefreshCw,
  Search,
  Send,
  User,
  X,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate } from "@/lib/store-currency";
import type { WhatsAppConversation, WhatsAppMessage } from "@mo7i/shared-types";

const STATUS_FILTERS = [
  { key: "all", label: "الكل" },
  { key: "open", label: "مفتوحة" },
  { key: "bot", label: "رد ذكي (AI)" },
  { key: "resolved", label: "مغلقة" },
] as const;

export default function WhatsAppInboxPage() {
  const [conversations, setConversations] = useState<WhatsAppConversation[]>([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeConv, setActiveConv] = useState<WhatsAppConversation | null>(null);
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [replyText, setReplyText] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState("");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const fetchConversations = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`${API_BASE}/whatsapp/inbox/conversations?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setConversations(json.data || []);
        setUnreadTotal(Number(json.unread_total || 0));
      }
    } catch {
      setNotice({ type: "error", text: "تعذر تحميل المحادثات." });
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter, search]);

  const fetchThread = useCallback(async (id: number) => {
    setLoadingThread(true);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/inbox/conversations/${id}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setActiveConv(json.data?.conversation || null);
        setMessages(json.data?.messages || []);
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, unread_count: 0 } : c)),
        );
      }
    } catch {
      setNotice({ type: "error", text: "تعذر تحميل رسائل المحادثة." });
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    setEditingPhone(false);
    if (selectedId !== null) {
      fetchThread(selectedId);
    }
  }, [selectedId, fetchThread]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    setSending(true);
    setNotice(null);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/inbox/conversations/${selectedId}/reply`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ body: replyText.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setMessages((prev) => [...prev, json.data]);
        setReplyText("");
        if (json.conversation) {
          setActiveConv(json.conversation);
          if (json.conversation.id !== selectedId) {
            setSelectedId(json.conversation.id);
          }
        }
        fetchConversations();
      } else {
        setNotice({ type: "error", text: json.message || "فشل إرسال الرد." });
      }
    } catch {
      setNotice({ type: "error", text: "تعذر الاتصال بالخادم لإرسال الرد." });
    } finally {
      setSending(false);
    }
  };

  const handlePatchConversation = async (patch: {
    status?: "open" | "resolved";
    ai_auto_reply_enabled?: boolean;
    contact_phone?: string;
  }) => {
    if (!activeConv) return;
    setNotice(null);
    try {
      const res = await fetch(`${API_BASE}/whatsapp/inbox/conversations/${activeConv.id}`, {
        method: "PATCH",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        const updated = json.data;
        setActiveConv(updated);
        if (updated && updated.id !== activeConv.id) {
          setSelectedId(updated.id);
        } else if (updated) {
          setConversations((prev) => prev.map((c) => (c.id === activeConv.id ? { ...c, ...updated } : c)));
        }
        if (patch.contact_phone) {
          setEditingPhone(false);
          fetchConversations();
        }
        setNotice({ type: "success", text: patch.contact_phone ? "تم تحديث رقم الهاتف بنجاح." : "تم تحديث حالة المحادثة." });
      } else {
        setNotice({ type: "error", text: json.message || "تعذر تحديث المحادثة." });
      }
    } catch {
      setNotice({ type: "error", text: "تعذر الاتصال بالخادم." });
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-6 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/whatsapp"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            title="العودة لمركز الواتساب"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Inbox className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
              صندوق وارد الواتساب الذكي
              {unreadTotal > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500 text-white">
                  {unreadTotal} غير مقروءة
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              محادثات العملاء ثنائية الاتجاه مع دعم الرد الذكي التلقائي عبر NOVA AI
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoadingList(true);
            fetchConversations();
            if (selectedId) fetchThread(selectedId);
          }}
          className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-2"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? "animate-spin" : ""}`} />
          تحديث
        </button>
      </div>

      {notice && (
        <div
          dir="auto"
          className={`px-4 py-2.5 rounded-xl text-xs font-bold border ${
            notice.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800"
              : "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Split Inbox Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-200px)] min-h-[520px]">
        {/* Sidebar Conversations */}
        <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col overflow-hidden shadow-sm">
          <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث بالاسم أو الرقم أو آخر رسالة..."
                className="w-full pr-9 pl-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    statusFilter === f.key
                      ? "bg-[#0F4C3A] text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {loadingList ? (
              <div className="p-6 text-center text-xs text-slate-400">جاري تحميل المحادثات...</div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <MessageSquare className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-bold text-slate-500">لا توجد محادثات واردة بعد</p>
                <p className="text-[11px] text-slate-400">ستظهر رسائل العملاء تلقائياً عبر Webhook عند وصولها</p>
              </div>
            ) : (
              conversations.map((conv) => {
                const active = selectedId === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    className={`w-full text-right p-3.5 transition flex items-start justify-between gap-2 ${
                      active
                        ? "bg-[#0F4C3A]/10 dark:bg-emerald-950/40"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {conv.contact_name || conv.customer?.name || conv.contact_phone}
                        </span>
                        {conv.ai_auto_reply_enabled && (
                          <Bot className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-400 mt-0.5 text-right" dir="ltr">{conv.contact_phone}</p>
                      <p dir="auto" className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-1">
                        {conv.last_message_preview || "—"}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {conv.last_message_at && (
                        <span className="text-[10px] text-slate-400">
                          {formatArDate(conv.last_message_at)}
                        </span>
                      )}
                      {conv.unread_count > 0 && (
                        <span className="px-1.5 py-0.5 min-w-[20px] text-center rounded-full bg-rose-500 text-white text-[10px] font-bold">
                          {conv.unread_count}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Thread Pane */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col overflow-hidden shadow-sm">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-2 p-8">
              <MessageSquare className="w-10 h-10 opacity-40" />
              <p className="text-sm font-bold">اختر محادثة لعرض الرسائل والرد عليها</p>
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <User className="w-4 h-4 text-[#0F4C3A]" />
                    {activeConv.contact_name || activeConv.customer?.name || activeConv.contact_phone}
                  </h2>
                  {editingPhone ? (
                    <div className="flex items-center gap-1.5 mt-1">
                      <input
                        type="text"
                        dir="ltr"
                        value={phoneDraft}
                        onChange={(e) => setPhoneDraft(e.target.value)}
                        placeholder="+2010XXXXXXXX"
                        className="px-2 py-1 text-[11px] font-mono rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 w-40"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (phoneDraft.trim()) {
                            handlePatchConversation({ contact_phone: phoneDraft.trim() });
                          }
                        }}
                        className="p-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                        title="حفظ الرقم"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPhone(false)}
                        className="p-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                        title="إلغاء"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <p className="text-[11px] font-mono text-slate-500" dir="ltr">{activeConv.contact_phone}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneDraft(activeConv.contact_phone);
                          setEditingPhone(true);
                        }}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="تعديل رقم الهاتف"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handlePatchConversation({
                        ai_auto_reply_enabled: !activeConv.ai_auto_reply_enabled,
                      })
                    }
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border ${
                      activeConv.ai_auto_reply_enabled
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800"
                        : "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    {activeConv.ai_auto_reply_enabled ? "إيقاف الرد الذكي" : "تفعيل رد NOVA AI"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePatchConversation({
                        status: activeConv.status === "resolved" ? "open" : "resolved",
                      })
                    }
                    className="px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {activeConv.status === "resolved" ? "إعادة فتح" : "إغلاق المحادثة"}
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/70 dark:bg-slate-950/40">
                {loadingThread ? (
                  <div className="text-center text-xs text-slate-400 py-8">جاري تحميل الرسائل...</div>
                ) : messages.length === 0 ? (
                  <div className="text-center text-xs text-slate-400 py-8">لا توجد رسائل في هذه المحادثة</div>
                ) : (
                  messages.map((msg) => {
                    const isOutbound = msg.direction === "outbound";
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isOutbound ? "justify-start" : "justify-end"}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs shadow-sm whitespace-pre-wrap ${
                            isOutbound
                              ? msg.sender_type === "ai"
                                ? "bg-indigo-600 text-white"
                                : "bg-[#0F4C3A] text-white"
                              : "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {msg.sender_type === "ai" && (
                            <div className="text-[10px] font-bold text-indigo-100 mb-1 flex items-center gap-1">
                              <Bot className="w-3 h-3" />
                              رد ذكي (NOVA AI)
                            </div>
                          )}
                          <p dir="auto">{msg.body}</p>
                          <div
                            className={`text-[10px] mt-1 ${
                              isOutbound ? "text-white/75" : "text-slate-400"
                            }`}
                          >
                            {msg.created_at ? formatArDate(msg.created_at) : ""} · {msg.status}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={threadEndRef} />
              </div>

              <form
                onSubmit={handleSendReply}
                className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-white dark:bg-slate-900"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="اكتب ردك للعميل..."
                  className="flex-1 px-3.5 py-2.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                />
                <button
                  type="submit"
                  disabled={sending || !replyText.trim()}
                  className="px-4 py-2.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending ? "جاري الإرسال..." : "إرسال"}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
