import type { VatMode } from "@/lib/store-currency";

export type InvoiceQrMode = "auto" | "zatca_tlv" | "public_url" | "none";

export interface StoreLogos {
  logo_primary: string | null;
  logo_dark: string | null;
  logo_thermal: string | null;
  favicon: string | null;
  official_stamp: string | null;
  signature_image: string | null;
  storefront_cover: string | null;
}

export interface StoreSocialLinks {
  instagram: string | null;
  tiktok: string | null;
  x: string | null;
  facebook: string | null;
  snapchat: string | null;
  youtube: string | null;
}

export interface StoreContact {
  support_email: string | null;
  whatsapp_number: string | null;
  secondary_phone: string | null;
  city: string | null;
  postal_code: string | null;
  map_url: string | null;
  working_hours: string | null;
  social: StoreSocialLinks;
}

export interface StorePolicies {
  privacy_policy: string | null;
  terms_conditions: string | null;
  return_policy: string | null;
  return_policy_summary: string | null;
  shipping_policy: string | null;
  warranty_policy: string | null;
}

export interface StoreInvoicePrefs {
  invoice_prefix: string | null;
  quotation_prefix: string | null;
  return_prefix: string | null;
  default_qr_mode: InvoiceQrMode;
  auto_open_pdf_after_pos_sale: boolean;
  default_copies: number;
}

export interface StoreProfile {
  store_name_en: string | null;
  tagline: string | null;
  about_us: string | null;
  primary_color: string | null;
  secondary_color: string | null;
  logos: StoreLogos;
  contact: StoreContact;
  policies: StorePolicies;
  invoice_prefs: StoreInvoicePrefs;
}

export interface MediaSearchQuota {
  used: number;
  limit: number | null;
  remaining: number | null;
  limit_reached: boolean;
}

export interface ExtendedStoreSettings {
  currency: string;
  currency_symbol?: string;
  vat_rate: number;
  vat_mode: VatMode;
  store_name?: string | null;
  slug?: string | null;
  subdomain?: string | null;
  business_type?: string | null;
  phone?: string | null;
  address?: string | null;
  tax_number?: string | null;
  commercial_register?: string | null;
  receipt_footer?: string | null;
  is_demo?: boolean;
  store_profile?: Partial<StoreProfile> | null;
  nova_provider?: {
    base_url?: string | null;
    model?: string | null;
    api_key_configured?: boolean;
  };
  media_search?: {
    serper_api_key_configured?: boolean;
    platform_configured?: boolean;
    quota?: MediaSearchQuota | null;
  };
}

export const DEFAULT_RECEIPT_FOOTER =
  "شكراً لزيارتكم - البضاعة المباعة ترد وتستبدل خلال 14 يوماً";

export function createEmptyStoreProfile(): StoreProfile {
  return {
    store_name_en: "",
    tagline: "",
    about_us: "",
    primary_color: "#0F4C3A",
    secondary_color: "#F6C667",
    logos: {
      logo_primary: null,
      logo_dark: null,
      logo_thermal: null,
      favicon: null,
      official_stamp: null,
      signature_image: null,
      storefront_cover: null,
    },
    contact: {
      support_email: "",
      whatsapp_number: "",
      secondary_phone: "",
      city: "",
      postal_code: "",
      map_url: "",
      working_hours: "",
      social: {
        instagram: "",
        tiktok: "",
        x: "",
        facebook: "",
        snapchat: "",
        youtube: "",
      },
    },
    policies: {
      privacy_policy: "",
      terms_conditions: "",
      return_policy: "",
      return_policy_summary: "",
      shipping_policy: "",
      warranty_policy: "",
    },
    invoice_prefs: {
      invoice_prefix: "INV-",
      quotation_prefix: "QT-",
      return_prefix: "RET-",
      default_qr_mode: "auto",
      auto_open_pdf_after_pos_sale: false,
      default_copies: 1,
    },
  };
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function normalizeQrMode(value: unknown): InvoiceQrMode {
  if (
    value === "auto" ||
    value === "zatca_tlv" ||
    value === "public_url" ||
    value === "none"
  ) {
    return value;
  }
  return "auto";
}

export function normalizeStoreProfile(
  data?: Partial<ExtendedStoreSettings> | null,
): StoreProfile {
  const base = createEmptyStoreProfile();
  const profile = data?.store_profile ?? {};
  const logos = (profile.logos ?? {}) as Partial<StoreLogos>;
  const contact = (profile.contact ?? {}) as Partial<StoreContact>;
  const social = (contact.social ?? {}) as Partial<StoreSocialLinks>;
  const policies = (profile.policies ?? {}) as Partial<StorePolicies>;
  const invoicePrefs = (profile.invoice_prefs ?? {}) as Partial<StoreInvoicePrefs>;

  const rawCopies = Number(
    invoicePrefs.default_copies ?? base.invoice_prefs.default_copies,
  );
  const safeCopies = Number.isFinite(rawCopies)
    ? Math.min(10, Math.max(1, Math.round(rawCopies)))
    : 1;

  return {
    store_name_en: asString(profile.store_name_en, ""),
    tagline: asString(profile.tagline, ""),
    about_us: asString(profile.about_us, ""),
    primary_color: asString(profile.primary_color, "#0F4C3A") || "#0F4C3A",
    secondary_color: asString(profile.secondary_color, "#F6C667") || "#F6C667",
    logos: {
      logo_primary: asNullableString(logos.logo_primary),
      logo_dark: asNullableString(logos.logo_dark),
      logo_thermal: asNullableString(logos.logo_thermal),
      favicon: asNullableString(logos.favicon),
      official_stamp: asNullableString(logos.official_stamp),
      signature_image: asNullableString(logos.signature_image),
      storefront_cover: asNullableString(logos.storefront_cover),
    },
    contact: {
      support_email: asString(contact.support_email, ""),
      whatsapp_number: asString(contact.whatsapp_number, ""),
      secondary_phone: asString(contact.secondary_phone, ""),
      city: asString(contact.city, ""),
      postal_code: asString(contact.postal_code, ""),
      map_url: asString(contact.map_url, ""),
      working_hours: asString(contact.working_hours, ""),
      social: {
        instagram: asString(social.instagram, ""),
        tiktok: asString(social.tiktok, ""),
        x: asString(social.x, ""),
        facebook: asString(social.facebook, ""),
        snapchat: asString(social.snapchat, ""),
        youtube: asString(social.youtube, ""),
      },
    },
    policies: {
      privacy_policy: asString(policies.privacy_policy, ""),
      terms_conditions: asString(policies.terms_conditions, ""),
      return_policy: asString(policies.return_policy, ""),
      return_policy_summary: asString(policies.return_policy_summary, ""),
      shipping_policy: asString(policies.shipping_policy, ""),
      warranty_policy: asString(policies.warranty_policy, ""),
    },
    invoice_prefs: {
      invoice_prefix: asString(invoicePrefs.invoice_prefix, "INV-"),
      quotation_prefix: asString(invoicePrefs.quotation_prefix, "QT-"),
      return_prefix: asString(invoicePrefs.return_prefix, "RET-"),
      default_qr_mode: normalizeQrMode(invoicePrefs.default_qr_mode),
      auto_open_pdf_after_pos_sale: Boolean(
        invoicePrefs.auto_open_pdf_after_pos_sale,
      ),
      default_copies: safeCopies,
    },
  };
}
