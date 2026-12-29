export type DocumentType =
  | "pos_receipt"
  | "sales_invoice"
  | "sales_return"
  | "purchase_invoice"
  | "purchase_return"
  | "quotation"
  | "maintenance_receipt"
  | "z_report"
  | "financial_report";

export type PaperSize = "58mm" | "80mm" | "A5" | "A4";
export type Orientation = "portrait" | "landscape";
export type LayoutKey =
  | "classic"
  | "modern"
  | "compact"
  | "zatca_standard"
  | "custom_html";
export type LanguageMode = "ar" | "en" | "bilingual";
export type QrMode = "auto" | "zatca_tlv" | "public_url" | "none";
export type LogoVariant = "auto" | "primary" | "dark" | "thermal" | "none";
export type LogoPosition = "right" | "center" | "left";
export type FontFamily =
  | "cairo"
  | "ibm_plex_sans_arabic"
  | "tajawal"
  | "inter";

export interface InvoiceTemplateConfig {
  branding: {
    show_logo: boolean;
    logo_variant: LogoVariant;
    logo_height_px: number;
    logo_position: LogoPosition;
    accent_color: string;
    text_color: string;
    muted_color: string;
    font_family: FontFamily;
    base_font_size_px: number;
  };
  page: {
    margin_top_mm: number;
    margin_right_mm: number;
    margin_bottom_mm: number;
    margin_left_mm: number;
    show_watermark: boolean;
    watermark_text: string;
  };
  header: {
    title_ar: string;
    title_en: string;
    show_store_name: boolean;
    show_branch: boolean;
    show_tax_number: boolean;
    show_commercial_register: boolean;
    show_address: boolean;
    show_phone: boolean;
    show_email: boolean;
  };
  meta: {
    show_document_number: boolean;
    show_date_time: boolean;
    show_cashier: boolean;
    show_party_name: boolean;
    show_party_phone: boolean;
    show_party_address: boolean;
    show_party_tax_number: boolean;
    show_payment_method: boolean;
    show_source: boolean;
  };
  items_table: {
    show_index: boolean;
    show_sku_barcode: boolean;
    show_unit: boolean;
    show_quantity: boolean;
    show_unit_price: boolean;
    show_discount: boolean;
    show_tax_column: boolean;
    show_line_total: boolean;
    show_item_notes: boolean;
  };
  totals: {
    show_subtotal: boolean;
    show_discount: boolean;
    show_delivery_fee: boolean;
    show_tax_breakdown: boolean;
    show_grand_total: boolean;
    show_amount_in_words: boolean;
    show_paid_and_change: boolean;
    show_remaining_credit: boolean;
  };
  codes: {
    qr_mode: QrMode;
    qr_size_px: number;
    show_document_barcode: boolean;
  };
  footer: {
    show_receipt_footer: boolean;
    custom_footer_note: string;
    show_return_policy_summary: boolean;
    show_terms: boolean;
    show_stamp: boolean;
    show_signatures: boolean;
    signature_left_label: string;
    signature_right_label: string;
  };
}

export interface InvoiceTemplate {
  id: number;
  tenant_id: number | null;
  document_type: DocumentType;
  name: string;
  description: string | null;
  paper_size: PaperSize;
  orientation: Orientation;
  layout_key: LayoutKey;
  language_mode: LanguageMode;
  config_json: InvoiceTemplateConfig;
  custom_html: string | null;
  custom_css: string | null;
  is_system_preset: boolean;
  is_default: boolean;
  is_active: boolean;
  created_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface InvoiceTemplateDraftPayload {
  document_type: DocumentType;
  name?: string;
  description?: string | null;
  paper_size: PaperSize;
  orientation: Orientation;
  layout_key: LayoutKey;
  language_mode: LanguageMode;
  config_json: InvoiceTemplateConfig;
  custom_html?: string | null;
  custom_css?: string | null;
  is_active?: boolean;
  preset_id?: number | null;
  document_id?: number | string | null;
}

export type ReportPdfColumn =
  | string
  | { key: string; label: string; align?: "right" | "center" | "left" };

export type ReportPdfRow =
  | Array<string | number | null>
  | Record<string, string | number | null | undefined>;

export interface ReportPdfPayload {
  document_type?: "z_report" | "financial_report";
  report_number?: string;
  title: string;
  title_en?: string;
  subtitle?: string;
  period?: string;
  branch?: string;
  shift_number?: string;
  notes?: string;
  kpis?: Array<{ label: string; value: string | number; unit?: string }>;
  columns?: ReportPdfColumn[];
  rows?: ReportPdfRow[];
  sections?: Array<{
    title: string;
    columns?: ReportPdfColumn[];
    rows?: ReportPdfRow[];
  }>;
  template_id?: number | null;
  download?: boolean;
  suite?: string;
  report_type?: "z_report" | "financial_report" | string;
}

export interface DocumentTypeMeta {
  value: DocumentType;
  labelAr: string;
  shortLabelAr: string;
  descriptionAr: string;
  defaultPaperSize: PaperSize;
  defaultTitleAr: string;
  defaultTitleEn: string;
}

export const DOCUMENT_TYPES: DocumentTypeMeta[] = [
  {
    value: "pos_receipt",
    labelAr: "إيصال الكاشير (POS)",
    shortLabelAr: "الكاشير",
    descriptionAr: "إيصالات نقاط البيع الحرارية 58mm و 80mm",
    defaultPaperSize: "80mm",
    defaultTitleAr: "فاتورة ضريبية مبسطة",
    defaultTitleEn: "Simplified Tax Invoice",
  },
  {
    value: "sales_invoice",
    labelAr: "فاتورة المبيعات",
    shortLabelAr: "المبيعات",
    descriptionAr: "فواتير المبيعات الضريبية A4 و A5 للعملاء والشركات",
    defaultPaperSize: "A4",
    defaultTitleAr: "فاتورة مبيعات ضريبية",
    defaultTitleEn: "Tax Sales Invoice",
  },
  {
    value: "sales_return",
    labelAr: "مرتجع المبيعات",
    shortLabelAr: "مرتجع مبيعات",
    descriptionAr: "إشعار دائن ومرتجعات فواتير العملاء",
    defaultPaperSize: "80mm",
    defaultTitleAr: "إشعار دائن / مرتجع مبيعات",
    defaultTitleEn: "Sales Return / Credit Note",
  },
  {
    value: "purchase_invoice",
    labelAr: "فاتورة المشتريات",
    shortLabelAr: "المشتريات",
    descriptionAr: "فواتير التوريد والمشتريات من الموردين",
    defaultPaperSize: "A4",
    defaultTitleAr: "فاتورة مشتريات",
    defaultTitleEn: "Purchase Invoice",
  },
  {
    value: "purchase_return",
    labelAr: "مرتجع المشتريات",
    shortLabelAr: "مرتجع مشتريات",
    descriptionAr: "إشعارات إرجاع الأصناف للموردين",
    defaultPaperSize: "A4",
    defaultTitleAr: "مرتجع مشتريات",
    defaultTitleEn: "Purchase Return",
  },
  {
    value: "quotation",
    labelAr: "عرض السعر",
    shortLabelAr: "عروض الأسعار",
    descriptionAr: "عروض الأسعار للعملاء مع مدة الصلاحية والشروط",
    defaultPaperSize: "A4",
    defaultTitleAr: "عرض سعر",
    defaultTitleEn: "Price Quotation",
  },
  {
    value: "maintenance_receipt",
    labelAr: "إيصال الصيانة",
    shortLabelAr: "الصيانة",
    descriptionAr: "تذاكر استلام وتسليم أجهزة الصيانة والضمان",
    defaultPaperSize: "80mm",
    defaultTitleAr: "إيصال استلام صيانة",
    defaultTitleEn: "Maintenance Receipt",
  },
  {
    value: "z_report",
    labelAr: "تقرير إقفال الوردية (Z)",
    shortLabelAr: "تقرير Z",
    descriptionAr: "ملخص مبيعات ومدفوعات وعهدة الوردية",
    defaultPaperSize: "80mm",
    defaultTitleAr: "تقرير إقفال الوردية",
    defaultTitleEn: "Z-Report Shift Summary",
  },
  {
    value: "financial_report",
    labelAr: "التقارير المالية",
    shortLabelAr: "التقارير",
    descriptionAr: "تقارير الأرباح والمصروفات والضريبة والحسابات",
    defaultPaperSize: "A4",
    defaultTitleAr: "تقرير مالي",
    defaultTitleEn: "Financial Report",
  },
];

export const DOCUMENT_TYPE_MAP: Record<DocumentType, DocumentTypeMeta> =
  DOCUMENT_TYPES.reduce(
    (acc, item) => {
      acc[item.value] = item;
      return acc;
    },
    {} as Record<DocumentType, DocumentTypeMeta>,
  );

export const PAPER_SIZES: Array<{
  value: PaperSize;
  label: string;
  sublabel: string;
  widthMm: number;
  heightMm: number | null;
  previewWidthPx: number;
  previewMinHeightPx: number;
}> = [
  {
    value: "58mm",
    label: "58mm",
    sublabel: "حراري صغير",
    widthMm: 58,
    heightMm: null,
    previewWidthPx: 250,
    previewMinHeightPx: 420,
  },
  {
    value: "80mm",
    label: "80mm",
    sublabel: "حراري قياسي",
    widthMm: 80,
    heightMm: null,
    previewWidthPx: 330,
    previewMinHeightPx: 500,
  },
  {
    value: "A5",
    label: "A5",
    sublabel: "148 × 210 mm",
    widthMm: 148,
    heightMm: 210,
    previewWidthPx: 520,
    previewMinHeightPx: 738,
  },
  {
    value: "A4",
    label: "A4",
    sublabel: "210 × 297 mm",
    widthMm: 210,
    heightMm: 297,
    previewWidthPx: 720,
    previewMinHeightPx: 1018,
  },
];

export const PAPER_SIZE_MAP = PAPER_SIZES.reduce(
  (acc, item) => {
    acc[item.value] = item;
    return acc;
  },
  {} as Record<PaperSize, (typeof PAPER_SIZES)[number]>,
);

export const ORIENTATION_OPTIONS: Array<{ value: Orientation; labelAr: string }> = [
  { value: "portrait", labelAr: "عمودي (Portrait)" },
  { value: "landscape", labelAr: "أفقي (Landscape)" },
];

export const LANGUAGE_MODE_OPTIONS: Array<{ value: LanguageMode; labelAr: string }> = [
  { value: "ar", labelAr: "عربي فقط" },
  { value: "en", labelAr: "إنجليزي فقط" },
  { value: "bilingual", labelAr: "ثنائي اللغة (عربي / EN)" },
];

export const LAYOUT_KEY_OPTIONS: Array<{
  value: LayoutKey;
  labelAr: string;
  descriptionAr: string;
}> = [
  { value: "classic", labelAr: "كلاسيكي", descriptionAr: "متوازن وواضح لجميع النشاطات" },
  { value: "modern", labelAr: "عصري", descriptionAr: "بطاقات وترويسة لونية حديثة" },
  { value: "compact", labelAr: "مضغوط", descriptionAr: "يوفر الورق للأصناف الكثيرة" },
  { value: "zatca_standard", labelAr: "ضريبي ZATCA", descriptionAr: "متوافق مع متطلبات الفوترة الضريبية" },
  { value: "custom_html", labelAr: "HTML/CSS مخصص", descriptionAr: "تحكم كامل بالتصميم عبر الكود" },
];

export const QR_MODE_OPTIONS: Array<{
  value: QrMode;
  labelAr: string;
  descriptionAr: string;
}> = [
  {
    value: "auto",
    labelAr: "تلقائي ذكي",
    descriptionAr: "ZATCA TLV للضريبية ورابط عام لغيرها",
  },
  {
    value: "zatca_tlv",
    labelAr: "رمز ZATCA TLV",
    descriptionAr: "بيانات الضريبة بصيغة Base64",
  },
  {
    value: "public_url",
    labelAr: "رابط عام للفاتورة",
    descriptionAr: "يفتح نسخة PDF أو صفحة التتبع",
  },
  { value: "none", labelAr: "إخفاء الرمز", descriptionAr: "لا يعرض رمز QR" },
];

export const LOGO_VARIANT_OPTIONS: Array<{ value: LogoVariant; labelAr: string }> = [
  { value: "auto", labelAr: "تلقائي" },
  { value: "primary", labelAr: "الشعار الأساسي" },
  { value: "dark", labelAr: "نسخة داكنة" },
  { value: "thermal", labelAr: "نسخة حرارية (أبيض وأسود)" },
  { value: "none", labelAr: "بدون شعار" },
];

export const LOGO_POSITION_OPTIONS: Array<{ value: LogoPosition; labelAr: string }> = [
  { value: "right", labelAr: "يمين" },
  { value: "center", labelAr: "وسط" },
  { value: "left", labelAr: "يسار" },
];

export const FONT_FAMILY_OPTIONS: Array<{ value: FontFamily; labelAr: string }> = [
  { value: "cairo", labelAr: "Cairo (واضح ومتوازن)" },
  { value: "ibm_plex_sans_arabic", labelAr: "IBM Plex Sans Arabic" },
  { value: "tajawal", labelAr: "Tajawal (مقترن)" },
  { value: "inter", labelAr: "Inter (إنجليزي / أرقام)" },
];

export interface TemplateTokenChip {
  group: "store" | "document" | "party" | "items" | "totals" | "codes";
  label: string;
  token: string;
}

export const CUSTOM_HTML_TOKENS: TemplateTokenChip[] = [
  { group: "store", label: "اسم المتجر", token: "{{store.name}}" },
  { group: "store", label: "الاسم الإنجليزي", token: "{{store.name_en}}" },
  { group: "store", label: "الرقم الضريبي", token: "{{store.tax_number}}" },
  { group: "store", label: "السجل التجاري", token: "{{store.commercial_register}}" },
  { group: "store", label: "العنوان", token: "{{store.address}}" },
  { group: "store", label: "الهاتف", token: "{{store.phone}}" },
  { group: "store", label: "شعار المتجر (img)", token: "{{store.logo_data_uri}}" },
  { group: "document", label: "رقم المستند", token: "{{document.number}}" },
  { group: "document", label: "عنوان المستند", token: "{{document.title}}" },
  { group: "document", label: "التاريخ والوقت", token: "{{document.issued_at}}" },
  { group: "document", label: "الكاشير / الموظف", token: "{{document.cashier_name}}" },
  { group: "document", label: "طريقة الدفع", token: "{{document.payment_method}}" },
  { group: "document", label: "ملاحظات", token: "{{document.notes}}" },
  { group: "party", label: "اسم العميل/المورد", token: "{{party.name}}" },
  { group: "party", label: "هاتف الطرف", token: "{{party.phone}}" },
  { group: "party", label: "عنوان الطرف", token: "{{party.address}}" },
  { group: "party", label: "الضريبي للطرف", token: "{{party.tax_number}}" },
  {
    group: "items",
    label: "حلقة الأصناف",
    token: "{{#items}}\n  <tr>\n    <td>{{name}}</td>\n    <td>{{quantity}}</td>\n    <td>{{unit_price}}</td>\n    <td>{{total}}</td>\n  </tr>\n{{/items}}",
  },
  { group: "totals", label: "المجموع الفرعي", token: "{{totals.subtotal}}" },
  { group: "totals", label: "الخصم", token: "{{totals.discount}}" },
  { group: "totals", label: "الضريبة", token: "{{totals.tax_amount}}" },
  { group: "totals", label: "الإجمالي النهائي", token: "{{totals.grand_total}}" },
  { group: "totals", label: "المدفوع", token: "{{totals.paid}}" },
  { group: "totals", label: "الباقي", token: "{{totals.change}}" },
  { group: "totals", label: "المتبقي آجل", token: "{{totals.remaining}}" },
  { group: "codes", label: "رمز QR (SVG)", token: "{{codes.qr_svg}}" },
  { group: "codes", label: "باركود المستند", token: "{{codes.barcode_svg}}" },
];

export const DEFAULT_CUSTOM_HTML_STARTER = `<div class="invoice-sheet" dir="rtl">
  <header class="header">
    <div>
      <h1>{{store.name}}</h1>
      <p>{{store.address}} • {{store.phone}}</p>
      <p>الرقم الضريبي: {{store.tax_number}}</p>
    </div>
    <div class="doc-meta">
      <h2>{{document.title}}</h2>
      <p>رقم: {{document.number}}</p>
      <p>التاريخ: {{document.issued_at}}</p>
    </div>
  </header>

  <section class="party">
    <strong>العميل:</strong> {{party.name}} — {{party.phone}}
  </section>

  <table class="items">
    <thead>
      <tr>
        <th>الصنف</th>
        <th>الكمية</th>
        <th>السعر</th>
        <th>الإجمالي</th>
      </tr>
    </thead>
    <tbody>
      {{#items}}
      <tr>
        <td>{{name}}</td>
        <td>{{quantity}}</td>
        <td>{{unit_price}}</td>
        <td>{{total}}</td>
      </tr>
      {{/items}}
    </tbody>
  </table>

  <section class="totals">
    <div><span>المجموع:</span><strong>{{totals.subtotal}}</strong></div>
    <div><span>الضريبة:</span><strong>{{totals.tax_amount}}</strong></div>
    <div class="grand"><span>الإجمالي النهائي:</span><strong>{{totals.grand_total}}</strong></div>
  </section>

  <footer class="footer">
    <div>{{codes.qr_svg}}</div>
    <p>شكراً لتعاملكم معنا</p>
  </footer>
</div>`;

export const DEFAULT_CUSTOM_CSS_STARTER = `.invoice-sheet {
  font-family: "Cairo", "Tajawal", sans-serif;
  color: #0f172a;
  font-size: 12px;
  line-height: 1.5;
}
.header {
  display: flex;
  justify-content: space-between;
  border-bottom: 2px solid #0f4c3a;
  padding-bottom: 10px;
  margin-bottom: 12px;
}
.header h1 {
  margin: 0 0 4px;
  color: #0f4c3a;
  font-size: 18px;
}
.doc-meta {
  text-align: left;
}
.party {
  background: #f8fafc;
  padding: 8px 10px;
  border-radius: 6px;
  margin-bottom: 12px;
}
.items {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 12px;
}
.items th {
  background: #0f4c3a;
  color: #fff;
  padding: 6px 8px;
  text-align: right;
}
.items td {
  border-bottom: 1px solid #e2e8f0;
  padding: 6px 8px;
}
.totals {
  max-width: 240px;
  margin-right: auto;
  display: grid;
  gap: 4px;
}
.totals > div {
  display: flex;
  justify-content: space-between;
}
.totals .grand {
  border-top: 2px solid #0f4c3a;
  padding-top: 6px;
  font-size: 14px;
  color: #0f4c3a;
}
.footer {
  margin-top: 16px;
  text-align: center;
  border-top: 1px dashed #cbd5e1;
  padding-top: 10px;
}`;

export function defaultTemplateConfig(
  documentType: DocumentType = "pos_receipt",
): InvoiceTemplateConfig {
  const meta = DOCUMENT_TYPE_MAP[documentType] ?? DOCUMENT_TYPE_MAP.pos_receipt;
  const isThermal =
    meta.defaultPaperSize === "58mm" || meta.defaultPaperSize === "80mm";
  const isB2BDoc =
    documentType === "sales_invoice" ||
    documentType === "purchase_invoice" ||
    documentType === "purchase_return" ||
    documentType === "quotation";

  return {
    branding: {
      show_logo: true,
      logo_variant: isThermal ? "thermal" : "auto",
      logo_height_px: isThermal ? 48 : 64,
      logo_position: isThermal ? "center" : "right",
      accent_color: "#0F4C3A",
      text_color: "#0F172A",
      muted_color: "#475569",
      font_family: "cairo",
      base_font_size_px: isThermal ? 11 : 12,
    },
    page: {
      margin_top_mm: isThermal ? 3 : 10,
      margin_right_mm: isThermal ? 3 : 10,
      margin_bottom_mm: isThermal ? 4 : 10,
      margin_left_mm: isThermal ? 3 : 10,
      show_watermark: false,
      watermark_text: "",
    },
    header: {
      title_ar: meta.defaultTitleAr,
      title_en: meta.defaultTitleEn,
      show_store_name: true,
      show_branch: true,
      show_tax_number: true,
      show_commercial_register: !isThermal,
      show_address: true,
      show_phone: true,
      show_email: !isThermal,
    },
    meta: {
      show_document_number: true,
      show_date_time: true,
      show_cashier: documentType !== "quotation",
      show_party_name: true,
      show_party_phone: true,
      show_party_address: isB2BDoc,
      show_party_tax_number: isB2BDoc,
      show_payment_method: documentType !== "quotation" && documentType !== "financial_report",
      show_source: false,
    },
    items_table: {
      show_index: !isThermal,
      show_sku_barcode: isB2BDoc,
      show_unit: true,
      show_quantity: true,
      show_unit_price: true,
      show_discount: !isThermal,
      show_tax_column: isB2BDoc,
      show_line_total: true,
      show_item_notes: true,
    },
    totals: {
      show_subtotal: true,
      show_discount: true,
      show_delivery_fee:
        documentType === "pos_receipt" || documentType === "sales_invoice",
      show_tax_breakdown: true,
      show_grand_total: true,
      show_amount_in_words: isB2BDoc,
      show_paid_and_change:
        documentType === "pos_receipt" ||
        documentType === "sales_invoice" ||
        documentType === "maintenance_receipt",
      show_remaining_credit:
        documentType === "pos_receipt" ||
        documentType === "sales_invoice" ||
        documentType === "purchase_invoice",
    },
    codes: {
      qr_mode: "auto",
      qr_size_px: isThermal ? 88 : 104,
      show_document_barcode: documentType !== "financial_report",
    },
    footer: {
      show_receipt_footer: true,
      custom_footer_note: "",
      show_return_policy_summary:
        documentType === "pos_receipt" ||
        documentType === "sales_invoice" ||
        documentType === "sales_return",
      show_terms: documentType === "quotation" || documentType === "maintenance_receipt",
      show_stamp: isB2BDoc,
      show_signatures: isB2BDoc || documentType === "maintenance_receipt",
      signature_left_label: "توقيع العميل / المستلم",
      signature_right_label: "توقيع المحاسب / البائع",
    },
  };
}

export function normalizeTemplateConfig(
  raw: unknown,
  documentType: DocumentType = "pos_receipt",
): InvoiceTemplateConfig {
  const base = defaultTemplateConfig(documentType);
  if (!raw || typeof raw !== "object") return base;
  const src = raw as Partial<{
    [K in keyof InvoiceTemplateConfig]: Partial<InvoiceTemplateConfig[K]>;
  }>;

  return {
    branding: { ...base.branding, ...(src.branding ?? {}) },
    page: { ...base.page, ...(src.page ?? {}) },
    header: { ...base.header, ...(src.header ?? {}) },
    meta: { ...base.meta, ...(src.meta ?? {}) },
    items_table: { ...base.items_table, ...(src.items_table ?? {}) },
    totals: { ...base.totals, ...(src.totals ?? {}) },
    codes: { ...base.codes, ...(src.codes ?? {}) },
    footer: { ...base.footer, ...(src.footer ?? {}) },
  };
}
