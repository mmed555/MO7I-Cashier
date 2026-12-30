"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useRef, useEffect, useMemo } from "react";
import { Search, MapPin, Heart, ShoppingCart, User, Trash2, X, Store, Menu, Phone, Scale } from "lucide-react";
import Dropdown from "./Dropdown";
import { getStorefrontCartKey, useStorefront } from "@/components/storefront/StorefrontProvider";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { formatBusinessTypeAr } from "@/lib/round7-helpers";
import { shouldShowCountBadge } from "@/lib/round8-helpers";

export default function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const {
    store,
    loading,
    categories,
    products,
    cartItems,
    cartCount,
    cartSubtotal,
    wishlistIds,
    formatPrice,
    removeFromCart,
    storeHref,
    storageReady,
  } = useStorefront();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showMiniCart, setShowMiniCart] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileSearchCollapsed, setMobileSearchCollapsed] = useState(false);
  const [mobileSearchPinnedOpen, setMobileSearchPinnedOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const cartRef = useRef<HTMLDivElement>(null);
  const lastScrollYRef = useRef(0);

  const categoryOptions = useMemo(() => {
    const base = [{ value: "all", label: "كل الأقسام" }];
    const dynamic = categories
      .filter((cat) => cat.name)
      .map((cat) => ({ value: cat.name, label: cat.name }));
    return [...base, ...dynamic];
  }, [categories]);

  const suggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        const unitMatch = (p.units || []).some(
          (u) =>
            (u.name || "").toLowerCase().includes(q) ||
            (u.barcode || "").toLowerCase().includes(q)
        );
        const matchesQuery =
          p.name.toLowerCase().includes(q) ||
          (p.category || "").toLowerCase().includes(q) ||
          (p.brand || "").toLowerCase().includes(q) ||
          (p.barcode || "").toLowerCase().includes(q) ||
          unitMatch;
        const matchesCat = selectedCategory === "all" || p.category === selectedCategory;
        return matchesQuery && matchesCat;
      })
      .slice(0, 6);
  }, [products, searchQuery, selectedCategory]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
      if (cartRef.current && !cartRef.current.contains(event.target as Node)) {
        setShowMiniCart(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Collapse the wrapped mobile search row when scrolling down to give products more vertical space
  useEffect(() => {
    lastScrollYRef.current = window.scrollY;
    const onScroll = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollYRef.current;

      if (currentY < 24) {
        setMobileSearchCollapsed(false);
        setMobileSearchPinnedOpen(false);
      } else if (delta > 12 && currentY > 80 && !searchQuery.trim() && !showSuggestions) {
        setMobileSearchCollapsed(true);
        setMobileSearchPinnedOpen(false);
      } else if (delta < -16) {
        setMobileSearchCollapsed(false);
      }
      lastScrollYRef.current = currentY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [searchQuery, showSuggestions]);

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setMobileDrawerOpen(false);
    setShowSuggestions(false);
    setShowMiniCart(false);
    setMobileSearchCollapsed(false);
    setMobileSearchPinnedOpen(false);
  }

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileDrawerOpen]);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setShowSuggestions(false);
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (selectedCategory !== "all") params.set("category", selectedCategory);
    const qs = params.toString();
    router.push(storeHref(qs ? `/shop?${qs}` : "/shop"));
  };

  const storeDisplayName = store?.name || (loading ? "" : "المتجر الإلكتروني");
  const businessTypeLabel = formatBusinessTypeAr(store?.business_type);
  const storeLogoRaw = store?.logos?.logo_primary || store?.logo_url || null;
  const storeLogoSrc = storeLogoRaw ? resolveMediaPreviewUrl(storeLogoRaw) || storeLogoRaw : null;
  const storeSubtitle = store?.tagline?.trim() || businessTypeLabel || store?.store_name_en?.trim() || "";
  const storeLocation = store?.contact?.city?.trim() || store?.address?.trim() || "";

  const isMobileSearchHidden =
    mobileSearchCollapsed &&
    !mobileSearchPinnedOpen &&
    !searchQuery.trim() &&
    !showSuggestions;

  return (
    <>
    <header
      className={`bg-white/95 backdrop-blur-md border-b border-gray-100 sticky top-0 z-40 shadow-2xs transition-[padding] duration-200 ${
        isMobileSearchHidden ? "py-2 md:py-4" : "py-3 sm:py-4"
      }`}
    >
      <div className="container mx-auto px-3 sm:px-4 flex items-center justify-between gap-2.5 sm:gap-4 flex-wrap md:flex-nowrap">
        {/* Mobile Menu Trigger + Store Brand */}
        <div className="flex items-center gap-2 min-w-0 flex-1 md:flex-initial">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="فتح القائمة"
            aria-expanded={mobileDrawerOpen}
            className="md:hidden inline-flex items-center justify-center size-10 rounded-xl border border-gray-200 text-gray-700 hover:text-[#0F4C3A] hover:bg-gray-50 shrink-0 cursor-pointer"
          >
            <Menu size={20} />
          </button>

          <Link href={storeHref("/")} className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 md:flex-initial">
            {storeLogoSrc ? (
              <Image
                src={storeLogoSrc}
                alt={storeDisplayName || "شعار المتجر"}
                width={44}
                height={44}
                priority
                unoptimized
                className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl object-contain bg-white border border-gray-100 p-0.5 shrink-0"
              />
            ) : (
              <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-[#0F4C3A] text-white flex items-center justify-center shrink-0">
                <Store size={20} />
              </div>
            )}
            <div className="flex flex-col min-w-0 max-w-full sm:max-w-[300px]">
              {storeDisplayName ? (
                <span className="font-black text-sm sm:text-lg text-gray-900 leading-snug truncate">
                  {storeDisplayName}
                </span>
              ) : (
                <span className="h-5 w-28 rounded-md bg-gray-100 animate-pulse" aria-hidden="true" />
              )}
              {storeSubtitle && (
                <span className="text-[11px] text-gray-500 truncate">{storeSubtitle}</span>
              )}
            </div>
          </Link>
        </div>

        {/* Search Bar */}
        <div
          className={`flex-1 max-w-3xl items-center w-full order-last md:order-none mt-1.5 md:mt-0 relative z-30 ${
            isMobileSearchHidden ? "hidden md:flex" : "flex"
          }`}
          ref={searchRef}
        >
          <form
            onSubmit={handleSearchSubmit}
            className="flex w-full border-2 border-[#0F4C3A] rounded-full bg-white relative"
          >
            <div className="border-e border-gray-200 shrink-0 relative z-50 h-full hidden sm:block">
              <Dropdown
                options={categoryOptions}
                value={selectedCategory}
                onChange={(val) => setSelectedCategory(val)}
                className="min-w-[130px] h-full"
                buttonClassName="rounded-s-full bg-gray-50 hover:bg-gray-100"
              />
            </div>
            <input
              ref={searchInputRef}
              type="text"
              placeholder="ابحث عن منتج..."
              className="flex-1 px-4 py-2 sm:py-3 outline-none text-base sm:text-sm text-gray-700 bg-transparent relative z-40 w-full min-w-0"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSuggestions(e.target.value.trim().length > 0);
              }}
              onFocus={() => {
                if (searchQuery.trim().length > 0) setShowSuggestions(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setShowSuggestions(false);
              }}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="مسح البحث"
                onClick={() => {
                  setSearchQuery("");
                  setShowSuggestions(false);
                }}
                className="inline-flex items-center justify-center px-2 text-gray-400 hover:text-gray-700 relative z-40 shrink-0 cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
            <button
              type="submit"
              aria-label="بحث"
              className="bg-[#0F4C3A] text-white px-5 sm:px-8 flex items-center justify-center hover:bg-[#0D3F31] transition-colors rounded-e-full z-40 relative shrink-0 min-h-10 cursor-pointer"
            >
              <Search size={18} />
            </button>
          </form>

          {/* Auto-complete Suggestions Dropdown */}
          {showSuggestions && (
            <div className="absolute top-full mt-2 w-full bg-white border border-gray-100 rounded-2xl shadow-xl z-50 overflow-hidden">
              <div className="p-2">
                {suggestions.length > 0 ? (
                  suggestions.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => {
                        setShowSuggestions(false);
                        router.push(storeHref(`/shop?q=${encodeURIComponent(item.name)}`));
                      }}
                      className="w-full px-4 py-3 hover:bg-gray-50 cursor-pointer rounded-xl flex items-center justify-between gap-3 transition-colors text-start"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Search size={15} className="text-gray-400 shrink-0" />
                        <span className="text-gray-700 text-sm truncate">{item.name}</span>
                      </span>
                      <span className="text-xs font-bold text-[#0F4C3A] shrink-0">
                        {formatPrice(item.price)}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="px-4 py-3 text-gray-500 text-sm text-center">
                    لا توجد منتجات مطابقة لبحثك
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Location & Actions */}
        <div className="flex items-center gap-2 sm:gap-4 shrink-0 z-40">
          {storeLocation && (
            <div className="hidden xl:flex items-center gap-2 text-gray-600" title={store?.address || storeLocation}>
              <MapPin size={18} className="text-gray-400 shrink-0" />
              <div className="flex flex-col">
                <span className="text-[11px] text-gray-500">موقع المتجر</span>
                <span className="text-xs font-medium text-gray-800 max-w-[150px] truncate">
                  {storeLocation}
                </span>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1 sm:gap-2 relative">
            {isMobileSearchHidden && (
              <button
                type="button"
                aria-label="إظهار البحث"
                onClick={() => {
                  setMobileSearchPinnedOpen(true);
                  window.setTimeout(() => searchInputRef.current?.focus(), 60);
                }}
                className="md:hidden inline-flex items-center justify-center size-10 rounded-xl text-gray-700 hover:text-[#0F4C3A] hover:bg-gray-50 transition-colors cursor-pointer"
              >
                <Search size={20} />
              </button>
            )}

            <Link
              href={storeHref("/account")}
              aria-label="حسابي"
              className="hidden sm:inline-flex items-center justify-center size-10 rounded-xl relative text-gray-600 hover:text-[#0F4C3A] hover:bg-gray-50 transition-colors"
            >
              <User size={21} />
            </Link>

            <Link
              href={storeHref("/wishlist")}
              aria-label="المفضلة"
              className="hidden sm:inline-flex items-center justify-center size-10 rounded-xl relative text-gray-600 hover:text-[#0F4C3A] hover:bg-gray-50 transition-colors"
            >
              <Heart size={21} />
              {shouldShowCountBadge(storageReady) && (
                <span className="absolute top-0.5 start-0.5 bg-orange-500 text-white text-[10px] min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center font-bold">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            {/* Cart with Mini Cart Dropdown */}
            <div className="relative" ref={cartRef}>
              <button
                type="button"
                aria-label="سلة المشتريات"
                aria-expanded={showMiniCart}
                onClick={() => setShowMiniCart(!showMiniCart)}
                className="relative inline-flex items-center justify-center size-10 rounded-xl text-gray-700 hover:text-[#0F4C3A] hover:bg-gray-50 transition-colors cursor-pointer"
              >
                <ShoppingCart size={21} />
                {shouldShowCountBadge(storageReady) && (
                  <span className="absolute top-0.5 start-0.5 bg-[#0F4C3A] text-white text-[10px] min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center font-bold">
                    {cartCount}
                  </span>
                )}
              </button>

              {showMiniCart && (
                <div className="absolute top-full end-0 mt-2 w-[min(20rem,calc(100vw-1.5rem))] bg-white border border-gray-100 rounded-2xl shadow-xl z-50 overflow-hidden">
                  <div className="p-3.5 border-b border-gray-100 flex justify-between items-center">
                    <h4 className="font-bold text-gray-800">سلة المشتريات ({cartCount})</h4>
                    <button
                      type="button"
                      aria-label="إغلاق السلة"
                      onClick={() => setShowMiniCart(false)}
                      className="inline-flex items-center justify-center size-9 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {cartItems.length === 0 ? (
                    <div className="p-6 text-center text-sm text-gray-500">
                      سلة المشتريات فارغة حالياً
                    </div>
                  ) : (
                    <>
                      <div className="max-h-60 overflow-y-auto p-4 flex flex-col gap-3">
                        {cartItems.map((item) => {
                          const itemKey = getStorefrontCartKey(item);
                          const imgSrc = resolveMediaPreviewUrl(item.image_url);
                          return (
                            <div key={itemKey} className="flex items-center gap-3">
                              <div className="w-12 h-12 bg-gray-50 rounded-lg flex items-center justify-center text-xl shrink-0 overflow-hidden">
                                {imgSrc ? (
                                  <Image
                                    src={imgSrc}
                                    alt={`${item.name} - ${item.unit}`}
                                    width={48}
                                    height={48}
                                    unoptimized
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  "📦"
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <h5 className="text-sm font-bold text-gray-800 truncate">{item.name}</h5>
                                <p className="text-xs text-gray-500 mt-0.5">
                                  {item.qty} × {formatPrice(item.price)} ({item.unit})
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeFromCart(itemKey)}
                                aria-label="إزالة"
                                className="text-red-400 hover:text-red-600 p-1.5"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      <div className="p-4 bg-gray-50 border-t border-gray-100">
                        <div className="flex justify-between items-center mb-3">
                          <span className="text-sm text-gray-600">المجموع الفرعي:</span>
                          <span className="font-bold text-base text-[#0F4C3A]">
                            {formatPrice(cartSubtotal)}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <Link
                            href={storeHref("/cart")}
                            onClick={() => setShowMiniCart(false)}
                            className="flex-1 text-center bg-white border border-[#0F4C3A] text-[#0F4C3A] py-2 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors"
                          >
                            عرض السلة
                          </Link>
                          <Link
                            href={storeHref("/checkout")}
                            onClick={() => setShowMiniCart(false)}
                            className="flex-1 text-center bg-[#0F4C3A] text-white py-2 rounded-xl text-sm font-bold hover:bg-[#0D3F31] transition-colors"
                          >
                            إتمام الطلب
                          </Link>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>

    {/* Mobile Slide-Over Navigation Drawer */}
    {mobileDrawerOpen && (
      <div
        className="fixed inset-0 z-50 md:hidden flex"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label="قائمة المتجر"
      >
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setMobileDrawerOpen(false)}
        />
        <aside className="relative z-10 w-[18.5rem] max-w-[85vw] h-dvh bg-white shadow-2xl flex flex-col overflow-hidden">
          <div className="p-4 bg-[#0F4C3A] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {storeLogoSrc ? (
                <Image
                  src={storeLogoSrc}
                  alt={storeDisplayName || "شعار المتجر"}
                  width={36}
                  height={36}
                  unoptimized
                  className="size-9 rounded-xl object-contain bg-white p-0.5 shrink-0"
                />
              ) : (
                <div className="size-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Store size={18} />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-black text-sm truncate">{storeDisplayName || "المتجر الإلكتروني"}</p>
                {storeSubtitle && (
                  <p className="text-[11px] text-white/75 truncate">{storeSubtitle}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="إغلاق القائمة"
              className="inline-flex items-center justify-center size-10 rounded-lg text-white/85 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-5">
            <div className="space-y-1">
              <p className="px-3 text-[11px] font-bold text-gray-500">تصفح المتجر</p>
              {[
                { href: "/", label: "الرئيسية" },
                { href: "/shop", label: "جميع المنتجات" },
                { href: "/compare", label: "مقارنة المنتجات", icon: Scale },
                { href: "/wishlist", label: "المفضلة", icon: Heart },
                { href: "/account", label: "حسابي وطلباتي", icon: User },
                { href: "/about", label: "من نحن" },
                { href: "/returns", label: "سياسة الإرجاع" },
                { href: "/contact", label: "اتصل بنا" },
              ].map((item) => {
                const target = storeHref(item.href).replace(/\/+$/, "") || "/";
                const current = (pathname || "/").replace(/\/+$/, "") || "/";
                const isActive =
                  item.href === "/"
                    ? current === target
                    : current === target || current.startsWith(`${target}/`);
                return (
                  <Link
                    key={item.href}
                    href={storeHref(item.href)}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={`flex items-center justify-between px-3 min-h-11 rounded-xl text-sm font-bold transition-colors ${
                      isActive
                        ? "bg-[#ECFDF5] text-[#0F4C3A]"
                        : "text-gray-800 hover:bg-[#ECFDF5] hover:text-[#0F4C3A]"
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.icon && (
                      <item.icon
                        size={16}
                        className={isActive ? "text-[#0F4C3A]" : "text-gray-400"}
                      />
                    )}
                  </Link>
                );
              })}
            </div>

            {categories.length > 0 && (
              <div className="space-y-1 border-t border-gray-100 pt-4">
                <p className="px-3 text-[11px] font-bold text-gray-500">الأقسام</p>
                {categories.filter((c) => c.name).map((cat) => (
                  <Link
                    key={cat.id ?? cat.name}
                    href={storeHref(`/shop?category=${encodeURIComponent(cat.name)}`)}
                    onClick={() => setMobileDrawerOpen(false)}
                    className="flex items-center px-3 min-h-10 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#0F4C3A] transition-colors"
                  >
                    <span className="truncate">{cat.name}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {store?.phone && (
            <div className="p-3 border-t border-gray-100 bg-gray-50 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <a
                href={`tel:${store.phone}`}
                dir="ltr"
                className="flex items-center justify-center gap-2 w-full min-h-11 rounded-xl bg-[#0F4C3A] text-white font-bold text-sm hover:bg-[#0D3F31] transition-colors"
              >
                <Phone size={16} />
                <span>{store.phone}</span>
              </a>
            </div>
          )}
        </aside>
      </div>
    )}
    </>
  );
}
