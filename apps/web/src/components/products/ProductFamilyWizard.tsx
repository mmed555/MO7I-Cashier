"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Barcode,
  Boxes,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Download,
  Globe,
  ImagePlus,
  Layers,
  Loader2,
  Package,
  Plus,
  PowerOff,
  RotateCcw,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tags,
  Trash2,
  Unlink,
  UploadCloud,
  X,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import {
  type UploadedGalleryImage,
  uploadProductImageFile,
} from "@/lib/image-compression";
import {
  extractImageFileFromTransfer,
  extractImageUrlFromTransfer,
  importImageFromRemoteUrl,
  isLocalMediaUrl,
  isRemoteHttpUrl,
} from "@/lib/image-drop-paste";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import ProductImageGalleryUploader from "@/components/ProductImageGalleryUploader";
import BrandCombobox, { type BrandOption } from "@/components/products/BrandCombobox";
import DecimalInput from "@/components/products/DecimalInput";
import UnitBarcodesControl, { type UnitBarcodeItem } from "@/components/products/UnitBarcodesControl";

interface ApiCategory {
  id: number;
  name: string;
  parent_id?: number | null;
}

interface AttributeValue {
  id: number;
  attribute_id: number;
  value: string;
  color_hex?: string | null;
  sort_order?: number;
}

interface ProductAttribute {
  id: number;
  name: string;
  code: string;
  sort_order?: number;
  values: AttributeValue[];
}

interface UnitPriceSet {
  purchasePrice: number;
  sellingPrice: number;
  halfWholesalePrice: number;
  wholesalePrice: number;
  minPrice: number;
}

interface UnitTemplate {
  id: string;
  name: string;
  unitType: "base" | "large";
  defaultFactor: number;
  isDefaultSale: boolean;
  isDefaultPurchase: boolean;
  showInStore: boolean;
}

interface GroupUnitRule extends UnitPriceSet {
  unitId: string;
  enabled: boolean;
  factor: number;
}

interface GroupRule {
  valueId: number;
  valueLabel: string;
  unitsById: Record<string, GroupUnitRule>;
}

interface BarcodeValidationState {
  status: "idle" | "checking" | "ok" | "local_conflict" | "remote_conflict";
  message?: string;
}

interface MatrixPair {
  attributeId: number;
  attributeName: string;
  valueId: number;
  valueLabel: string;
}

interface MatrixUnitCell extends UnitPriceSet {
  dbUnitId?: number | null;
  unitId: string;
  unitName: string;
  unitType: "base" | "large";
  enabled: boolean;
  factor: number;
  barcode: string;
  barcodes: UnitBarcodeItem[];
  check: BarcodeValidationState;
}

interface MatrixRow {
  key: string;
  label: string;
  productId?: number | null;
  skuCode?: string;
  isExisting?: boolean;
  isActive?: boolean;
  pairs: MatrixPair[];
  units: MatrixUnitCell[];
  openingStock: number;
  minStockLevel: number | null;
  customImageUrl: string;
  initialCustomImageUrl?: string;
}

interface ApiFamilyImage {
  disk?: string | null;
  path?: string | null;
  thumbnail_path?: string | null;
  url: string;
  thumbnail_url?: string | null;
  alt_text?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
  is_primary?: boolean;
  sort_order?: number;
}

interface ApiFamilyBarcode {
  id?: number | null;
  barcode: string;
  type?: string;
  is_primary?: boolean;
}

interface ApiFamilyUnit {
  id: number;
  name: string;
  unit_type?: "base" | "large" | string;
  parent_unit_name?: string | null;
  factor?: number;
  barcode?: string | null;
  barcodes?: ApiFamilyBarcode[];
  is_default_sale?: boolean;
  is_default_purchase?: boolean;
  show_in_store?: boolean;
  purchase_price?: number;
  selling_price?: number;
  half_wholesale_price?: number | null;
  wholesale_price?: number | null;
  min_price?: number | null;
}

interface ApiFamilyAttrAssignment {
  attribute_id: number;
  attribute_name?: string;
  attribute_code?: string;
  attribute_value_id: number;
  value?: string;
  color_hex?: string | null;
}

interface ApiFamilyMember {
  id: number;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  unit?: string | null;
  selling_price?: number;
  purchase_price?: number;
  half_wholesale_price?: number | null;
  wholesale_price?: number | null;
  min_price?: number | null;
  stock_quantity?: number;
  min_stock_level?: number;
  is_active?: boolean;
  image?: string | null;
  image_url?: string | null;
  images?: ApiFamilyImage[];
  attribute_values?: ApiFamilyAttrAssignment[];
  units?: ApiFamilyUnit[];
}

interface ApiFamilyAxis {
  id: number;
  name: string;
  code: string;
  sort_order?: number;
  values?: Array<{
    id: number;
    attribute_id?: number;
    value: string;
    color_hex?: string | null;
    sort_order?: number;
  }>;
}

interface ApiProductFamily {
  id: number;
  name: string;
  name_en?: string | null;
  slug?: string | null;
  description?: string | null;
  category_id?: number | null;
  brand_id?: number | null;
  brand?: { id: number; name: string } | null;
  primary_image_url?: string | null;
  images?: ApiFamilyImage[];
  is_taxable?: boolean;
  show_in_store?: boolean;
  allow_online_order?: boolean;
  product_type?: "standard" | "weighted" | "expiry" | "weighted_expiry" | "service" | string;
  expiry_date?: string | null;
  default_min_stock_level?: number;
  reorder_quantity?: number;
  is_active?: boolean;
  axes?: ApiFamilyAxis[];
  members?: ApiFamilyMember[];
}

interface ProductFamilyWizardProps {
  mode?: "create" | "edit";
  familyId?: string | number;
  categories?: ApiCategory[];
  onCreated?: (family: unknown) => void;
  onUpdated?: (family: unknown) => void;
  onCancel?: () => void;
}

const STEPS = [
  { id: 1, title: "بيانات العائلة", subtitle: "الاسم، القسم والشركة", icon: Package },
  { id: 2, title: "المحاور والقيم", subtitle: "الأطعم والأحجام", icon: Tags },
  { id: 3, title: "قواعد التسعير", subtitle: "الوحدات والأسعار", icon: Coins },
  { id: 4, title: "المصفوفة والسكانر", subtitle: "الباركود والرصيد", icon: ScanBarcode },
] as const;

const UNIT_PRESETS: Array<{ label: string; name: string; factor: number }> = [
  { label: "علبة (6)", name: "علبة", factor: 6 },
  { label: "علبة (12)", name: "علبة", factor: 12 },
  { label: "كرتونة (24)", name: "كرتونة", factor: 24 },
  { label: "صندوق (48)", name: "صندوق", factor: 48 },
];

const INITIAL_UNIT_TEMPLATES: UnitTemplate[] = [
  {
    id: "base",
    name: "كيس",
    unitType: "base",
    defaultFactor: 1,
    isDefaultSale: true,
    isDefaultPurchase: true,
    showInStore: true,
  },
  {
    id: "carton",
    name: "كرتونة",
    unitType: "large",
    defaultFactor: 24,
    isDefaultSale: false,
    isDefaultPurchase: false,
    showInStore: true,
  },
];

function computeProfitMargin(sellingPrice: number, purchasePrice: number): {
  profit: number;
  percent: number;
} {
  const sell = Number(sellingPrice) || 0;
  const cost = Number(purchasePrice) || 0;
  const profit = round2(sell - cost);
  const percent = cost > 0 ? Math.round(((sell - cost) / cost) * 1000) / 10 : 0;
  return { profit, percent };
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/**
 * Round UP to the next whole currency unit so dividing a carton/pack selling price
 * never rounds down and causes a loss per piece (e.g. 110 / 12 = 9.166 -> 10).
 * Guards against IEEE-754 noise such as 12.000000000000002 -> 12.
 */
function roundUpToInt(n: number): number {
  const safe = Number.isFinite(n) ? n : 0;
  return Math.ceil(Math.round(safe * 1e6) / 1e6);
}

function getUnitPriceWarnings(prices: UnitPriceSet, unitLabel: string): string[] {
  const warnings: string[] = [];
  const cost = Number(prices.purchasePrice) || 0;
  const sell = Number(prices.sellingPrice) || 0;
  const half = Number(prices.halfWholesalePrice) || 0;
  const whole = Number(prices.wholesalePrice) || 0;
  const min = Number(prices.minPrice) || 0;

  if (cost > 0 && sell > 0 && sell < cost) {
    warnings.push(`بيع ${unitLabel} (${sell}) أقل من الشراء (${cost})`);
  }
  if (half > 0 && sell > 0 && half > sell) {
    warnings.push(`نص جملة ${unitLabel} (${half}) أعلى من البيع (${sell})`);
  }
  if (whole > 0 && sell > 0 && whole > sell) {
    warnings.push(`جملة ${unitLabel} (${whole}) أعلى من البيع (${sell})`);
  }
  if (min > 0 && sell > 0 && min > sell) {
    warnings.push(`أقل سعر لـ ${unitLabel} (${min}) أعلى من البيع (${sell})`);
  } else if (min > 0 && cost > 0 && min < cost) {
    warnings.push(`أقل سعر لـ ${unitLabel} (${min}) أقل من الشراء (${cost})`);
  }
  return warnings;
}

function hasExtraPriceTiers(prices: UnitPriceSet): boolean {
  return (
    (Number(prices.halfWholesalePrice) || 0) > 0 ||
    (Number(prices.wholesalePrice) || 0) > 0 ||
    (Number(prices.minPrice) || 0) > 0
  );
}

function makeUnitId(): string {
  return `unit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// Prefix "29" avoids POS scale barcode prefixes ("20", "21", "99")
function generateInternalEan13(seedIndex: number, used: Set<string>): string {
  const baseStamp = String(Date.now()).slice(-7);
  let attempt = seedIndex;
  for (let i = 0; i < 500; i++) {
    const seq = String(attempt % 1000).padStart(3, "0");
    const body12 = `29${baseStamp}${seq}`;
    let sum = 0;
    for (let d = 0; d < 12; d++) {
      const digit = Number(body12[d]);
      sum += d % 2 === 0 ? digit : digit * 3;
    }
    const check = (10 - (sum % 10)) % 10;
    const candidate = `${body12}${check}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
    attempt++;
  }
  return `29${Date.now()}${Math.floor(Math.random() * 90 + 10)}`.slice(0, 13);
}

function emptyPrices(): UnitPriceSet {
  return {
    purchasePrice: 0,
    sellingPrice: 0,
    halfWholesalePrice: 0,
    wholesalePrice: 0,
    minPrice: 0,
  };
}

function createGroupUnitRule(tpl: UnitTemplate): GroupUnitRule {
  return {
    unitId: tpl.id,
    enabled: true,
    factor: tpl.unitType === "base" ? 1 : Math.max(0.0001, tpl.defaultFactor || 1),
    ...emptyPrices(),
  };
}

function buildSignatureKey(pairs: MatrixPair[]): string {
  return [...pairs]
    .sort((a, b) => a.attributeId - b.attributeId)
    .map((p) => `${p.attributeId}:${p.valueId}`)
    .join("|");
}

function defaultRule(
  valueId: number,
  valueLabel: string,
  templates: UnitTemplate[],
): GroupRule {
  const unitsById: Record<string, GroupUnitRule> = {};
  for (const tpl of templates) {
    unitsById[tpl.id] = createGroupUnitRule(tpl);
  }
  return { valueId, valueLabel, unitsById };
}

function computeBasePricesFromLarge(
  large: UnitPriceSet,
  factor: number,
  roundSellingToInt: boolean,
): Partial<UnitPriceSet> {
  const f = Math.max(0.0001, Number(factor) || 1);
  const patch: Partial<UnitPriceSet> = {};
  const roundSell = (val: number) => (roundSellingToInt ? roundUpToInt(val) : round2(val));
  if (large.purchasePrice > 0) patch.purchasePrice = round2(large.purchasePrice / f);
  if (large.sellingPrice > 0) patch.sellingPrice = roundSell(large.sellingPrice / f);
  if (large.halfWholesalePrice > 0) {
    patch.halfWholesalePrice = roundSell(large.halfWholesalePrice / f);
  }
  if (large.wholesalePrice > 0) patch.wholesalePrice = roundSell(large.wholesalePrice / f);
  if (large.minPrice > 0) patch.minPrice = roundSell(large.minPrice / f);
  return patch;
}

function computeLargePricesFromBase(
  base: UnitPriceSet,
  factor: number,
): Partial<UnitPriceSet> {
  const f = Math.max(0.0001, Number(factor) || 1);
  const patch: Partial<UnitPriceSet> = {};
  if (base.purchasePrice > 0) patch.purchasePrice = round2(base.purchasePrice * f);
  if (base.sellingPrice > 0) patch.sellingPrice = round2(base.sellingPrice * f);
  if (base.halfWholesalePrice > 0) patch.halfWholesalePrice = round2(base.halfWholesalePrice * f);
  if (base.wholesalePrice > 0) patch.wholesalePrice = round2(base.wholesalePrice * f);
  if (base.minPrice > 0) patch.minPrice = round2(base.minPrice * f);
  return patch;
}

function normalizeBarcodeType(
  raw: string | undefined,
  unitType: "base" | "large",
): UnitBarcodeItem["type"] {
  if (raw === "manufacturer" || raw === "carton" || raw === "internal" || raw === "alias") {
    return raw;
  }
  return unitType === "large" ? "carton" : "manufacturer";
}

function normalizeUnitNameKey(raw: string): string {
  return raw.trim().toLowerCase();
}

export default function ProductFamilyWizard({
  mode = "create",
  familyId,
  categories: categoriesProp,
  onCreated,
  onUpdated,
  onCancel,
}: ProductFamilyWizardProps) {
  const isEdit = mode === "edit" && Boolean(familyId);
  const router = useRouter();
  const { symbol } = useStoreCurrency();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Edit mode lifecycle state
  const [loadingFamily, setLoadingFamily] = useState(isEdit);
  const [familyLoadError, setFamilyLoadError] = useState("");
  const [familyReloadKey, setFamilyReloadKey] = useState(0);
  const [initialExistingRows, setInitialExistingRows] = useState<MatrixRow[]>([]);
  const knownExistingRowsRef = useRef<Map<string, MatrixRow>>(new Map());
  const trashedRowKeysRef = useRef<Set<string>>(new Set());
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivateUnlink, setDeactivateUnlink] = useState(true);
  const [deactivating, setDeactivating] = useState(false);

  // Step 1: Family metadata
  const [categories, setCategories] = useState<ApiCategory[]>(categoriesProp ?? []);
  const [name, setName] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [brandId, setBrandId] = useState<number | null>(null);
  const [brandName, setBrandName] = useState("");
  const [description, setDescription] = useState("");
  const [primaryImageUrl, setPrimaryImageUrl] = useState("");
  const [galleryImages, setGalleryImages] = useState<UploadedGalleryImage[]>([]);
  const [isTaxable, setIsTaxable] = useState(true);
  const [showInStore, setShowInStore] = useState(true);
  const [allowOnlineOrder, setAllowOnlineOrder] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [slug, setSlug] = useState("");
  const [productType, setProductType] = useState<
    "standard" | "weighted" | "expiry" | "weighted_expiry" | "service"
  >("standard");
  const [expiryDate, setExpiryDate] = useState("");
  const [defaultMinStockLevel, setDefaultMinStockLevel] = useState(0);
  const [reorderQuantity, setReorderQuantity] = useState(0);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [uploadingRowKey, setUploadingRowKey] = useState<string | null>(null);
  const [draggingRowKey, setDraggingRowKey] = useState<string | null>(null);
  const [rowImageUrlDraft, setRowImageUrlDraft] = useState<Record<string, string>>({});

  // Step 2: Attributes & Values
  const [attributes, setAttributes] = useState<ProductAttribute[]>([]);
  const [loadingAttrs, setLoadingAttrs] = useState(false);
  const [selectedAxisIds, setSelectedAxisIds] = useState<number[]>([]);
  const [selectedValuesByAxis, setSelectedValuesByAxis] = useState<Record<number, number[]>>({});
  const [newAxisName, setNewAxisName] = useState("");
  const [creatingAxis, setCreatingAxis] = useState(false);
  const [newValueByAxis, setNewValueByAxis] = useState<Record<number, string>>({});
  const [creatingValueAxisId, setCreatingValueAxisId] = useState<number | null>(null);
  const [valueSearchByAxis, setValueSearchByAxis] = useState<Record<number, string>>({});
  const [showAllValuesByAxis, setShowAllValuesByAxis] = useState<Record<number, boolean>>({});
  const [usedExactMode, setUsedExactMode] = useState(isEdit);
  const [showStep4ExactAdder, setShowStep4ExactAdder] = useState(false);
  const [exactAdderPairs, setExactAdderPairs] = useState<Record<number, number>>({});
  const [exactAdderSearch, setExactAdderSearch] = useState<Record<number, string>>({});
  const [exactAdderOpenAxisId, setExactAdderOpenAxisId] = useState<number | null>(null);
  const [exactAdderNotice, setExactAdderNotice] = useState("");
  const [exactAdderError, setExactAdderError] = useState("");
  const [exactAdderCreatingAxisId, setExactAdderCreatingAxisId] = useState<number | null>(null);

  // Step 3: Pricing rules & dynamic multi-unit templates
  const [unitTemplates, setUnitTemplates] = useState<UnitTemplate[]>(INITIAL_UNIT_TEMPLATES);
  const [roundBaseSellingPrice, setRoundBaseSellingPrice] = useState(true);
  const [groupingAxisId, setGroupingAxisId] = useState<number | null>(null);
  const [rulesByValueId, setRulesByValueId] = useState<Record<number, GroupRule>>({});
  const [rulesAppliedNotice, setRulesAppliedNotice] = useState("");
  const [rulesDirty, setRulesDirty] = useState(false);
  const [showWholesaleTiers, setShowWholesaleTiers] = useState(false);
  const [collapsedRuleIds, setCollapsedRuleIds] = useState<Record<number, boolean>>({});

  // Step 4: Matrix & Scanner Mode
  const [matrixRows, setMatrixRows] = useState<MatrixRow[]>([]);
  const [scannerMode, setScannerMode] = useState(true);
  const [expandedRowKeys, setExpandedRowKeys] = useState<Record<string, boolean>>({});
  const barcodeInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const remoteCheckSeqRef = useRef<Record<string, number>>({});

  const baseUnitTemplate = useMemo(
    () => unitTemplates.find((u) => u.unitType === "base") ?? INITIAL_UNIT_TEMPLATES[0],
    [unitTemplates],
  );
  const largeUnitTemplates = useMemo(
    () => unitTemplates.filter((u) => u.unitType === "large"),
    [unitTemplates],
  );
  const baseUnitName = baseUnitTemplate.name.trim() || "كيس";

  useEffect(() => {
    if (categoriesProp && categoriesProp.length > 0) {
      setCategories(categoriesProp);
      return;
    }
    let active = true;
    authFetch("/api/product-categories")
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        const rows = Array.isArray(json?.data) ? (json.data as ApiCategory[]) : [];
        setCategories(rows);
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => {
      active = false;
    };
  }, [categoriesProp]);

  const fetchAttributes = useCallback(async () => {
    setLoadingAttrs(true);
    try {
      const res = await authFetch("/api/product-attributes");
      const json = await res.json().catch(() => null);
      const list = Array.isArray(json?.data) ? (json.data as ProductAttribute[]) : [];
      setAttributes(list);
    } catch {
      setAttributes([]);
    } finally {
      setLoadingAttrs(false);
    }
  }, []);

  useEffect(() => {
    if (isEdit) return;
    void fetchAttributes();
  }, [isEdit, fetchAttributes]);

  // Edit mode: load attributes + family in parallel and hydrate all 4 wizard steps
  useEffect(() => {
    if (!isEdit || !familyId) return;
    let active = true;
    trashedRowKeysRef.current.clear();

    Promise.all([
      authFetch(`/api/product-attributes`).then((r) => r.json().catch(() => null)),
      authFetch(`/api/product-families/${encodeURIComponent(String(familyId))}`).then(async (r) => {
        const json = await r.json().catch(() => null);
        if (!r.ok || json?.status === "error" || !json?.data) {
          throw new Error(json?.message || "تعذر تحميل بيانات عائلة المنتجات.");
        }
        return json.data as ApiProductFamily;
      }),
    ])
      .then(([attrsJson, family]) => {
        if (!active) return;

        const apiAttrs: ProductAttribute[] = Array.isArray(attrsJson?.data)
          ? (attrsJson.data as ProductAttribute[])
          : [];
        const mergedAttrsMap = new Map<number, ProductAttribute>();
        for (const a of apiAttrs) {
          mergedAttrsMap.set(a.id, { ...a, values: [...(a.values ?? [])] });
        }

        const familyAxes = [...(family.axes ?? [])].sort(
          (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id,
        );
        const members = Array.isArray(family.members) ? family.members : [];

        // Ensure all axes/values referenced by the family exist in mergedAttrsMap
        for (const ax of familyAxes) {
          let target = mergedAttrsMap.get(ax.id);
          if (!target) {
            target = {
              id: ax.id,
              name: ax.name,
              code: ax.code,
              sort_order: ax.sort_order,
              values: [],
            };
            mergedAttrsMap.set(ax.id, target);
          }
          const existingValIds = new Set(target.values.map((v) => v.id));
          for (const v of ax.values ?? []) {
            if (!existingValIds.has(v.id)) {
              target.values.push({
                id: v.id,
                attribute_id: ax.id,
                value: v.value,
                color_hex: v.color_hex ?? null,
                sort_order: v.sort_order,
              });
              existingValIds.add(v.id);
            }
          }
        }
        for (const m of members) {
          for (const av of m.attribute_values ?? []) {
            let target = mergedAttrsMap.get(av.attribute_id);
            if (!target) {
              target = {
                id: av.attribute_id,
                name: av.attribute_name || `محور ${av.attribute_id}`,
                code: av.attribute_code || `attr_${av.attribute_id}`,
                values: [],
              };
              mergedAttrsMap.set(av.attribute_id, target);
            }
            if (!target.values.some((v) => v.id === av.attribute_value_id)) {
              target.values.push({
                id: av.attribute_value_id,
                attribute_id: av.attribute_id,
                value: av.value || String(av.attribute_value_id),
                color_hex: av.color_hex ?? null,
              });
            }
          }
        }

        const mergedAttrs = Array.from(mergedAttrsMap.values());

        // Step 1 metadata
        const validProductType =
          family.product_type === "weighted" ||
          family.product_type === "expiry" ||
          family.product_type === "weighted_expiry" ||
          family.product_type === "service"
            ? family.product_type
            : "standard";

        const rawImages = Array.isArray(family.images) ? family.images : [];
        const hydratedGallery: UploadedGalleryImage[] =
          rawImages.length > 0
            ? rawImages
                .filter((img) => Boolean(img?.url))
                .map((img, idx) => ({
                  disk: img.disk ?? "public",
                  path: img.path ?? null,
                  thumbnail_path: img.thumbnail_path ?? null,
                  url: img.url,
                  thumbnail_url: img.thumbnail_url || img.url,
                  alt_text: img.alt_text ?? family.name,
                  mime_type: img.mime_type ?? null,
                  size_bytes: img.size_bytes ?? null,
                  is_primary: Boolean(img.is_primary ?? idx === 0),
                  sort_order: typeof img.sort_order === "number" ? img.sort_order : idx,
                }))
            : family.primary_image_url
              ? [
                  {
                    disk: "public",
                    path: null,
                    thumbnail_path: null,
                    url: family.primary_image_url,
                    thumbnail_url: family.primary_image_url,
                    alt_text: family.name,
                    mime_type: null,
                    size_bytes: null,
                    is_primary: true,
                    sort_order: 0,
                  },
                ]
              : [];

        const familyPrimaryImgUrl = (
          hydratedGallery.find((img) => img.is_primary)?.url ||
          hydratedGallery[0]?.url ||
          family.primary_image_url ||
          ""
        ).trim();

        // Step 2 axes & values
        const nextAxisIds: number[] = [];
        const nextValsByAxis: Record<number, number[]> = {};
        for (const ax of familyAxes) {
          if (!nextAxisIds.includes(ax.id)) nextAxisIds.push(ax.id);
          const list = nextValsByAxis[ax.id] ?? [];
          for (const v of ax.values ?? []) {
            if (!list.includes(v.id)) list.push(v.id);
          }
          nextValsByAxis[ax.id] = list;
        }
        for (const m of members) {
          for (const av of m.attribute_values ?? []) {
            if (!nextAxisIds.includes(av.attribute_id)) nextAxisIds.push(av.attribute_id);
            const list = nextValsByAxis[av.attribute_id] ?? [];
            if (!list.includes(av.attribute_value_id)) list.push(av.attribute_value_id);
            nextValsByAxis[av.attribute_id] = list;
          }
        }

        // Step 3 unit templates derived from union of all members' units
        let baseTpl: UnitTemplate | null = null;
        const largeTplMap = new Map<string, UnitTemplate>();
        let hasDefaultSale = false;
        let hasDefaultPurchase = false;

        for (const m of members) {
          for (const u of m.units ?? []) {
            const uType: "base" | "large" = u.unit_type === "large" ? "large" : "base";
            const uName = (u.name || "").trim() || (uType === "base" ? (m.unit || "قطعة") : "كرتونة");
            if (uType === "base") {
              if (!baseTpl) {
                baseTpl = {
                  id: "base",
                  name: uName,
                  unitType: "base",
                  defaultFactor: 1,
                  isDefaultSale: Boolean(u.is_default_sale),
                  isDefaultPurchase: Boolean(u.is_default_purchase),
                  showInStore: u.show_in_store !== false,
                };
              } else {
                if (u.is_default_sale) baseTpl.isDefaultSale = true;
                if (u.is_default_purchase) baseTpl.isDefaultPurchase = true;
              }
              if (u.is_default_sale) hasDefaultSale = true;
              if (u.is_default_purchase) hasDefaultPurchase = true;
            } else {
              const key = normalizeUnitNameKey(uName);
              const existing = largeTplMap.get(key);
              if (!existing) {
                largeTplMap.set(key, {
                  id: `large_${largeTplMap.size + 1}_${key.replace(/[^a-z0-9\u0600-\u06ff]+/gi, "_")}`,
                  name: uName,
                  unitType: "large",
                  defaultFactor: Math.max(0.0001, Number(u.factor) || 12),
                  isDefaultSale: Boolean(u.is_default_sale),
                  isDefaultPurchase: Boolean(u.is_default_purchase),
                  showInStore: u.show_in_store !== false,
                });
              } else {
                if (u.is_default_sale) existing.isDefaultSale = true;
                if (u.is_default_purchase) existing.isDefaultPurchase = true;
              }
              if (u.is_default_sale) hasDefaultSale = true;
              if (u.is_default_purchase) hasDefaultPurchase = true;
            }
          }
        }

        if (!baseTpl) {
          const fallbackBaseName =
            (members[0]?.unit || "").trim() || INITIAL_UNIT_TEMPLATES[0].name;
          baseTpl = {
            id: "base",
            name: fallbackBaseName,
            unitType: "base",
            defaultFactor: 1,
            isDefaultSale: true,
            isDefaultPurchase: true,
            showInStore: true,
          };
        }
        if (!hasDefaultSale) baseTpl.isDefaultSale = true;
        if (!hasDefaultPurchase) baseTpl.isDefaultPurchase = true;

        const hydratedTemplates: UnitTemplate[] = [
          baseTpl,
          ...Array.from(largeTplMap.values()),
        ];

        // Normalize default flags so at most one sale and one purchase default is checked
        let saleAssigned = false;
        let purchaseAssigned = false;
        for (const tpl of hydratedTemplates) {
          if (tpl.isDefaultSale && !saleAssigned) {
            saleAssigned = true;
          } else {
            tpl.isDefaultSale = false;
          }
          if (tpl.isDefaultPurchase && !purchaseAssigned) {
            purchaseAssigned = true;
          } else {
            tpl.isDefaultPurchase = false;
          }
        }
        if (!saleAssigned) hydratedTemplates[0].isDefaultSale = true;
        if (!purchaseAssigned) hydratedTemplates[0].isDefaultPurchase = true;

        // Build MatrixRows from existing members
        const familyDefaultMinStock = Number(family.default_min_stock_level ?? 0);
        const hydratedRows: MatrixRow[] = members.map((m) => {
          const pairs: MatrixPair[] = (m.attribute_values ?? []).map((av) => {
            const attrObj = mergedAttrsMap.get(av.attribute_id);
            const valObj = attrObj?.values.find((v) => v.id === av.attribute_value_id);
            return {
              attributeId: av.attribute_id,
              attributeName: av.attribute_name || attrObj?.name || "",
              valueId: av.attribute_value_id,
              valueLabel: av.value || valObj?.value || "",
            };
          });
          pairs.sort(
            (a, b) => nextAxisIds.indexOf(a.attributeId) - nextAxisIds.indexOf(b.attributeId),
          );

          const rowKey = pairs.length > 0 ? buildSignatureKey(pairs) : `sku_${m.id}`;
          const rowLabel =
            pairs.length > 0 ? pairs.map((p) => p.valueLabel).join(" / ") : m.name;

          const memberUnits = Array.isArray(m.units) ? m.units : [];
          const rowUnits: MatrixUnitCell[] = hydratedTemplates.map((tpl) => {
            const matched =
              tpl.unitType === "base"
                ? memberUnits.find((u) => (u.unit_type || "base") === "base")
                : memberUnits.find(
                    (u) =>
                      u.unit_type === "large" &&
                      normalizeUnitNameKey(u.name || "") === normalizeUnitNameKey(tpl.name),
                  );

            if (!matched) {
              return {
                dbUnitId: null,
                unitId: tpl.id,
                unitName: tpl.name,
                unitType: tpl.unitType,
                enabled: tpl.unitType === "base",
                factor: tpl.unitType === "base" ? 1 : tpl.defaultFactor,
                purchasePrice: tpl.unitType === "base" ? Number(m.purchase_price ?? 0) : 0,
                sellingPrice: tpl.unitType === "base" ? Number(m.selling_price ?? 0) : 0,
                halfWholesalePrice:
                  tpl.unitType === "base" ? Number(m.half_wholesale_price ?? 0) : 0,
                wholesalePrice:
                  tpl.unitType === "base" ? Number(m.wholesale_price ?? 0) : 0,
                minPrice: tpl.unitType === "base" ? Number(m.min_price ?? 0) : 0,
                barcode: tpl.unitType === "base" ? (m.barcode ?? "") : "",
                barcodes:
                  tpl.unitType === "base" && m.barcode
                    ? [{ barcode: m.barcode, type: "manufacturer", is_primary: true }]
                    : [],
                check: { status: "idle" },
              };
            }

            const rawBarcodes = Array.isArray(matched.barcodes) ? matched.barcodes : [];
            const mappedBarcodes: UnitBarcodeItem[] = rawBarcodes
              .filter((b) => Boolean(b?.barcode && b.barcode.trim()))
              .map((b) => ({
                id: b.id ?? undefined,
                barcode: b.barcode.trim(),
                type: normalizeBarcodeType(b.type, tpl.unitType),
                is_primary: Boolean(b.is_primary),
              }));
            const primaryBarcode = (
              matched.barcode ||
              mappedBarcodes.find((b) => b.is_primary)?.barcode ||
              mappedBarcodes[0]?.barcode ||
              ""
            ).trim();
            if (primaryBarcode && !mappedBarcodes.some((b) => b.barcode === primaryBarcode)) {
              mappedBarcodes.unshift({
                barcode: primaryBarcode,
                type: normalizeBarcodeType(undefined, tpl.unitType),
                is_primary: true,
              });
            }

            return {
              dbUnitId: matched.id,
              unitId: tpl.id,
              unitName: tpl.name,
              unitType: tpl.unitType,
              enabled: true,
              factor:
                tpl.unitType === "base"
                  ? 1
                  : Math.max(0.0001, Number(matched.factor) || tpl.defaultFactor || 1),
              purchasePrice: Number(matched.purchase_price ?? 0),
              sellingPrice: Number(matched.selling_price ?? 0),
              halfWholesalePrice: Number(matched.half_wholesale_price ?? 0),
              wholesalePrice: Number(matched.wholesale_price ?? 0),
              minPrice: Number(matched.min_price ?? 0),
              barcode: primaryBarcode,
              barcodes: mappedBarcodes,
              check: { status: "idle" },
            };
          });

          const memberImgUrl = (
            m.images?.find((img) => img.is_primary)?.url ||
            m.images?.[0]?.url ||
            m.image_url ||
            m.image ||
            ""
          ).trim();
          const hasDistinctMemberImg =
            memberImgUrl !== "" && memberImgUrl !== familyPrimaryImgUrl;
          const customImageUrl = hasDistinctMemberImg ? memberImgUrl : "";

          const mMinStock =
            m.min_stock_level !== undefined && m.min_stock_level !== null
              ? Number(m.min_stock_level)
              : null;

          return {
            key: rowKey,
            label: rowLabel,
            productId: m.id,
            skuCode: m.sku ?? "",
            isExisting: true,
            isActive: m.is_active !== false,
            pairs,
            units: rowUnits,
            openingStock: Number(m.stock_quantity ?? 0),
            minStockLevel:
              mMinStock !== null && mMinStock !== familyDefaultMinStock ? mMinStock : null,
            customImageUrl,
            initialCustomImageUrl: customImageUrl,
          };
        });

        // Preferred grouping axis (2nd axis if available, else 1st)
        const activeAxesIds = nextAxisIds.filter(
          (aid) => (nextValsByAxis[aid] ?? []).length > 0,
        );
        const preferredGroupingAxisId =
          activeAxesIds.length >= 2 ? activeAxesIds[1] : (activeAxesIds[0] ?? null);

        // Hydrate Step 3 rulesByValueId from real saved member unit prices
        const hydratedRules: Record<number, GroupRule> = {};
        if (preferredGroupingAxisId !== null) {
          const valIds = nextValsByAxis[preferredGroupingAxisId] ?? [];
          const attrObj = mergedAttrsMap.get(preferredGroupingAxisId);
          for (const vid of valIds) {
            const valLabel =
              attrObj?.values.find((v) => v.id === vid)?.value ?? String(vid);
            const rule = defaultRule(vid, valLabel, hydratedTemplates);
            const sampleRow = hydratedRows.find((r) =>
              r.pairs.some(
                (p) =>
                  p.attributeId === preferredGroupingAxisId && p.valueId === vid,
              ),
            );
            if (sampleRow) {
              for (const tpl of hydratedTemplates) {
                const cell = sampleRow.units.find((u) => u.unitId === tpl.id);
                if (cell) {
                  rule.unitsById[tpl.id] = {
                    unitId: tpl.id,
                    enabled: tpl.unitType === "base" ? true : cell.enabled,
                    factor: cell.factor,
                    purchasePrice: cell.purchasePrice,
                    sellingPrice: cell.sellingPrice,
                    halfWholesalePrice: cell.halfWholesalePrice,
                    wholesalePrice: cell.wholesalePrice,
                    minPrice: cell.minPrice,
                  };
                }
              }
            }
            hydratedRules[vid] = rule;
          }
        }

        // Index existing rows so deselected/deleted rows restore with IDs intact
        const existingMap = new Map<string, MatrixRow>();
        for (const r of hydratedRows) {
          existingMap.set(r.key, r);
        }
        knownExistingRowsRef.current = existingMap;

        setAttributes(mergedAttrs);
        setName(family.name || "");
        setNameEn(family.name_en || "");
        setSlug(family.slug || "");
        setDescription(family.description || "");
        setCategoryId(family.category_id ? String(family.category_id) : "");
        setBrandId(family.brand_id ?? null);
        setBrandName(family.brand?.name || "");
        setGalleryImages(hydratedGallery);
        setPrimaryImageUrl(familyPrimaryImgUrl);
        setIsTaxable(family.is_taxable !== false);
        setShowInStore(family.show_in_store !== false);
        setAllowOnlineOrder(family.allow_online_order !== false);
        setIsActive(family.is_active !== false);
        setProductType(validProductType);
        setExpiryDate(family.expiry_date || "");
        setDefaultMinStockLevel(familyDefaultMinStock);
        setReorderQuantity(Number(family.reorder_quantity ?? 0));

        setSelectedAxisIds(nextAxisIds);
        setSelectedValuesByAxis(nextValsByAxis);
        setUnitTemplates(hydratedTemplates);
        setGroupingAxisId(preferredGroupingAxisId);
        setRulesByValueId(hydratedRules);
        setMatrixRows(hydratedRows);
        setInitialExistingRows(hydratedRows);
        setRulesDirty(false);
        setRoundBaseSellingPrice(false);
      })
      .catch((err) => {
        if (!active) return;
        setFamilyLoadError(
          err instanceof Error ? err.message : "تعذر تحميل بيانات عائلة المنتجات.",
        );
      })
      .finally(() => {
        if (active) setLoadingFamily(false);
      });

    return () => {
      active = false;
    };
  }, [isEdit, familyId, familyReloadKey]);

  const handleDeactivateFamily = async () => {
    if (!isEdit || !familyId) return;
    setDeactivating(true);
    setErrorMsg("");
    try {
      const res = await authFetch(
        `/api/product-families/${encodeURIComponent(String(familyId))}?unlink=${deactivateUnlink ? 1 : 0}`,
        { method: "DELETE" },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر تعطيل عائلة المنتجات.");
      }
      setDeactivateOpen(false);
      router.push("/admin/products");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر تعطيل عائلة المنتجات.");
      setDeactivateOpen(false);
    } finally {
      setDeactivating(false);
    }
  };

  const selectedAxesWithValues = useMemo(() => {
    return selectedAxisIds
      .map((axisId) => {
        const attr = attributes.find((a) => a.id === axisId);
        if (!attr) return null;
        const valIds = selectedValuesByAxis[axisId] ?? [];
        const vals = valIds
          .map((vid) => attr.values.find((v) => v.id === vid))
          .filter((v): v is AttributeValue => Boolean(v));
        return { attr, values: vals };
      })
      .filter((x): x is { attr: ProductAttribute; values: AttributeValue[] } => x !== null);
  }, [selectedAxisIds, selectedValuesByAxis, attributes]);

  const activeComboAxes = useMemo(
    () => selectedAxesWithValues.filter((a) => a.values.length > 0),
    [selectedAxesWithValues],
  );

  const comboCount = useMemo(() => {
    if (activeComboAxes.length === 0) return 0;
    return activeComboAxes.reduce((acc, axis) => acc * axis.values.length, 1);
  }, [activeComboAxes]);

  const comboFormulaText = useMemo(() => {
    if (activeComboAxes.length === 0) return "0 أصناف";
    if (activeComboAxes.length === 1) {
      return `${formatArNumber(comboCount)} أصناف`;
    }
    return `${activeComboAxes.map((a) => formatArNumber(a.values.length)).join(" × ")} = ${formatArNumber(comboCount)} أصناف`;
  }, [activeComboAxes, comboCount]);

  // Selected axes appear first in Step 2 so families don't get buried under unused global axes.
  const sortedAttributes = useMemo(() => {
    const selectedSet = new Set(selectedAxisIds);
    return [...attributes].sort((a, b) => {
      const aSelected = selectedSet.has(a.id) ? 0 : 1;
      const bSelected = selectedSet.has(b.id) ? 0 : 1;
      if (aSelected !== bSelected) return aSelected - bSelected;
      return 0;
    });
  }, [attributes, selectedAxisIds]);

  // Axes shown inside the exact-variant picker: currently selected axes (even if empty),
  // falling back to all axes present in existing matrixRows.
  const exactAdderAxes = useMemo(() => {
    const idSet = new Set<number>(selectedAxisIds);
    if (idSet.size === 0) {
      for (const row of matrixRows) {
        for (const pair of row.pairs) idSet.add(pair.attributeId);
      }
    }
    return attributes.filter((attr) => idSet.has(attr.id));
  }, [attributes, matrixRows, selectedAxisIds]);

  // Number of Cartesian combos not currently present in matrixRows (capped check to avoid
  // expensive enumeration when someone selects huge value sets).
  const missingCartesianCount = useMemo(() => {
    if (activeComboAxes.length === 0) return 0;
    if (comboCount > 500) {
      return Math.max(0, comboCount - matrixRows.length);
    }
    const existingKeys = new Set(matrixRows.map((r) => r.key));
    let missing = 0;
    let combos: MatrixPair[][] = [[]];
    for (const { attr, values } of activeComboAxes) {
      const nextCombos: MatrixPair[][] = [];
      for (const prefix of combos) {
        for (const val of values) {
          nextCombos.push([
            ...prefix,
            {
              attributeId: attr.id,
              attributeName: attr.name,
              valueId: val.id,
              valueLabel: val.value,
            },
          ]);
        }
      }
      combos = nextCombos;
    }
    for (const pairs of combos) {
      const key = buildSignatureKey(pairs);
      if (!existingKeys.has(key)) missing += 1;
    }
    return missing;
  }, [activeComboAxes, comboCount, matrixRows]);

  // Default grouping axis to the second axis (Size/Price) when available.
  useEffect(() => {
    if (activeComboAxes.length === 0) {
      setGroupingAxisId(null);
      return;
    }
    const stillValid = activeComboAxes.some((a) => a.attr.id === groupingAxisId);
    if (!stillValid) {
      const preferred = activeComboAxes.length >= 2 ? activeComboAxes[1] : activeComboAxes[0];
      setGroupingAxisId(preferred.attr.id);
    }
  }, [activeComboAxes, groupingAxisId]);

  const groupingAxis = useMemo(
    () => activeComboAxes.find((a) => a.attr.id === groupingAxisId) ?? activeComboAxes[0] ?? null,
    [activeComboAxes, groupingAxisId],
  );

  // Ensure a rule card and all unit entries exist for every selected value in the grouping axis.
  useEffect(() => {
    if (!groupingAxis) return;
    setRulesByValueId((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const val of groupingAxis.values) {
        if (!next[val.id]) {
          next[val.id] = defaultRule(val.id, val.value, unitTemplates);
          changed = true;
        } else {
          const existingRule = next[val.id];
          let ruleChanged = false;
          const unitsById = { ...existingRule.unitsById };
          for (const tpl of unitTemplates) {
            if (!unitsById[tpl.id]) {
              unitsById[tpl.id] = createGroupUnitRule(tpl);
              ruleChanged = true;
            }
          }
          if (ruleChanged) {
            next[val.id] = { ...existingRule, unitsById };
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [groupingAxis, unitTemplates]);

  const handleAddUnitTemplate = (presetName = "", factor = 12) => {
    const newTpl: UnitTemplate = {
      id: makeUnitId(),
      name: presetName,
      unitType: "large",
      defaultFactor: Math.max(0.0001, factor),
      isDefaultSale: false,
      isDefaultPurchase: false,
      showInStore: true,
    };
    setUnitTemplates((prev) => [...prev, newTpl]);
    setRulesByValueId((prev) => {
      const next: Record<number, GroupRule> = {};
      for (const [vid, rule] of Object.entries(prev)) {
        next[Number(vid)] = {
          ...rule,
          unitsById: {
            ...rule.unitsById,
            [newTpl.id]: createGroupUnitRule(newTpl),
          },
        };
      }
      return next;
    });
  };

  const handleSetDefaultUnitFlag = (
    unitId: string,
    flag: "isDefaultSale" | "isDefaultPurchase",
  ) => {
    setUnitTemplates((prev) =>
      prev.map((u) => ({
        ...u,
        [flag]: u.id === unitId,
      })),
    );
  };

  const handleUpdateUnitTemplate = (unitId: string, patch: Partial<UnitTemplate>) => {
    setUnitTemplates((prev) =>
      prev.map((u) => {
        if (u.id !== unitId) return u;
        return {
          ...u,
          ...patch,
          unitType: u.unitType, // never change base <-> large
          defaultFactor:
            u.unitType === "base"
              ? 1
              : Math.max(0.0001, patch.defaultFactor ?? u.defaultFactor),
        };
      }),
    );
    if (patch.defaultFactor !== undefined) {
      const nextFactor = Math.max(0.0001, patch.defaultFactor);
      setRulesByValueId((prev) => {
        const next: Record<number, GroupRule> = {};
        for (const [vid, rule] of Object.entries(prev)) {
          const existingUnit = rule.unitsById[unitId];
          next[Number(vid)] = existingUnit
            ? {
                ...rule,
                unitsById: {
                  ...rule.unitsById,
                  [unitId]: { ...existingUnit, factor: nextFactor },
                },
              }
            : rule;
        }
        return next;
      });
    }
    if (patch.name !== undefined) {
      setMatrixRows((prev) =>
        prev.map((row) => ({
          ...row,
          units: row.units.map((u) =>
            u.unitId === unitId ? { ...u, unitName: patch.name ?? u.unitName } : u,
          ),
        })),
      );
    }
  };

  const handleRemoveUnitTemplate = (unitId: string) => {
    const target = unitTemplates.find((u) => u.id === unitId);
    if (!target || target.unitType === "base") return;
    setUnitTemplates((prev) => {
      const filtered = prev.filter((u) => u.id !== unitId);
      const baseId = filtered.find((u) => u.unitType === "base")?.id ?? filtered[0]?.id;
      return filtered.map((u) => ({
        ...u,
        isDefaultSale: target.isDefaultSale ? u.id === baseId : u.isDefaultSale,
        isDefaultPurchase: target.isDefaultPurchase ? u.id === baseId : u.isDefaultPurchase,
      }));
    });
    setRulesByValueId((prev) => {
      const next: Record<number, GroupRule> = {};
      for (const [vid, rule] of Object.entries(prev)) {
        const unitsById = { ...rule.unitsById };
        delete unitsById[unitId];
        next[Number(vid)] = { ...rule, unitsById };
      }
      return next;
    });
    setMatrixRows((prev) =>
      prev.map((row) => ({
        ...row,
        units: row.units.filter((u) => u.unitId !== unitId),
      })),
    );
  };

  const handleToggleAxis = (axisId: number) => {
    setSelectedAxisIds((prev) => {
      if (prev.includes(axisId)) {
        return prev.filter((id) => id !== axisId);
      }
      return [...prev, axisId];
    });
  };

  const handleToggleValue = (axisId: number, valueId: number) => {
    setSelectedAxisIds((prev) => (prev.includes(axisId) ? prev : [...prev, axisId]));
    setSelectedValuesByAxis((prev) => {
      const current = prev[axisId] ?? [];
      const nextValues = current.includes(valueId)
        ? current.filter((id) => id !== valueId)
        : [...current, valueId];
      return { ...prev, [axisId]: nextValues };
    });
  };

  const handleCreateAxis = async () => {
    const trimmed = newAxisName.trim();
    if (!trimmed) return;
    setErrorMsg("");
    setCreatingAxis(true);
    try {
      const res = await authFetch("/api/product-attributes", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر إنشاء المحور الجديد.");
      }
      const created = json.data as ProductAttribute;
      setAttributes((prev) => [...prev, { ...created, values: created.values ?? [] }]);
      setSelectedAxisIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
      setNewAxisName("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر إنشاء المحور.");
    } finally {
      setCreatingAxis(false);
    }
  };

  const handleCreateValue = async (
    axisId: number,
    overrideValue?: string,
    opts?: { autoSelect?: boolean; fromExactAdder?: boolean },
  ): Promise<AttributeValue | null> => {
    const trimmed = (overrideValue ?? newValueByAxis[axisId] ?? "").trim();
    if (!trimmed) return null;

    // Reuse existing matching value instead of failing with a unique-constraint error
    const targetAxis = attributes.find((a) => a.id === axisId);
    const existingMatch = targetAxis?.values.find(
      (v) => v.value.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (existingMatch) {
      if (opts?.autoSelect !== false) {
        setSelectedAxisIds((prev) => (prev.includes(axisId) ? prev : [...prev, axisId]));
        setSelectedValuesByAxis((prev) => {
          const current = prev[axisId] ?? [];
          return {
            ...prev,
            [axisId]: current.includes(existingMatch.id) ? current : [...current, existingMatch.id],
          };
        });
      }
      if (overrideValue === undefined) {
        setNewValueByAxis((prev) => ({ ...prev, [axisId]: "" }));
      }
      return existingMatch;
    }

    setErrorMsg("");
    if (opts?.fromExactAdder) {
      setExactAdderError("");
      setExactAdderCreatingAxisId(axisId);
    } else {
      setCreatingValueAxisId(axisId);
    }
    try {
      const res = await authFetch(`/api/product-attributes/${axisId}/values`, {
        method: "POST",
        body: JSON.stringify({ value: trimmed }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        const validation =
          json?.errors && typeof json.errors === "object"
            ? Object.values(json.errors as Record<string, string[]>).flat().join(" — ")
            : "";
        throw new Error(validation || json?.message || "تعذر إضافة القيمة.");
      }
      const createdVal = json.data as AttributeValue;
      setAttributes((prev) =>
        prev.map((a) =>
          a.id === axisId ? { ...a, values: [...a.values, createdVal] } : a,
        ),
      );
      if (opts?.autoSelect !== false) {
        setSelectedAxisIds((prev) => (prev.includes(axisId) ? prev : [...prev, axisId]));
        setSelectedValuesByAxis((prev) => {
          const current = prev[axisId] ?? [];
          return {
            ...prev,
            [axisId]: current.includes(createdVal.id) ? current : [...current, createdVal.id],
          };
        });
      }
      if (overrideValue === undefined) {
        setNewValueByAxis((prev) => ({ ...prev, [axisId]: "" }));
      }
      return createdVal;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر إضافة القيمة.";
      if (opts?.fromExactAdder) {
        setExactAdderError(msg);
      } else {
        setErrorMsg(msg);
      }
      return null;
    } finally {
      if (opts?.fromExactAdder) {
        setExactAdderCreatingAxisId(null);
      } else {
        setCreatingValueAxisId(null);
      }
    }
  };

  const buildMatrixRowFromPairs = useCallback(
    (pairs: MatrixPair[], existing: MatrixRow | undefined, preserveAllPrices: boolean): MatrixRow => {
      const key = buildSignatureKey(pairs);
      const matchedRulePair = groupingAxis
        ? pairs.find((p) => p.attributeId === groupingAxis.attr.id)
        : pairs[0];
      const rule = matchedRulePair
        ? rulesByValueId[matchedRulePair.valueId] ??
          defaultRule(matchedRulePair.valueId, matchedRulePair.valueLabel, unitTemplates)
        : defaultRule(0, "", unitTemplates);

      const label = pairs.map((p) => p.valueLabel).join(" / ");

      const nextUnits: MatrixUnitCell[] = unitTemplates.map((tpl) => {
        const ruleUnit = rule.unitsById[tpl.id] ?? createGroupUnitRule(tpl);
        const existingUnit = existing?.units.find(
          (u) =>
            u.unitId === tpl.id ||
            (tpl.name.trim() !== "" && u.unitName.trim() === tpl.name.trim()),
        );

        if (existingUnit && preserveAllPrices) {
          return {
            ...existingUnit,
            unitId: tpl.id,
            unitName: tpl.name,
            unitType: tpl.unitType,
          };
        }

        return {
          dbUnitId: existingUnit?.dbUnitId ?? null,
          unitId: tpl.id,
          unitName: tpl.name,
          unitType: tpl.unitType,
          enabled: tpl.unitType === "base" ? true : ruleUnit.enabled,
          factor:
            tpl.unitType === "base"
              ? 1
              : Math.max(0.0001, Number(ruleUnit.factor) || tpl.defaultFactor || 1),
          purchasePrice: ruleUnit.purchasePrice,
          sellingPrice: ruleUnit.sellingPrice,
          halfWholesalePrice: ruleUnit.halfWholesalePrice,
          wholesalePrice: ruleUnit.wholesalePrice,
          minPrice: ruleUnit.minPrice,
          barcode: existingUnit?.barcode ?? "",
          barcodes: existingUnit?.barcodes ?? [],
          check: existingUnit?.check ?? { status: "idle" },
        };
      });

      const baseCell = nextUnits.find((u) => u.unitType === "base");
      const largeSource = nextUnits.find(
        (u) =>
          u.unitType === "large" &&
          u.enabled &&
          (u.purchasePrice > 0 || u.sellingPrice > 0),
      );
      if (
        baseCell &&
        largeSource &&
        baseCell.purchasePrice <= 0 &&
        baseCell.sellingPrice <= 0
      ) {
        const patch = computeBasePricesFromLarge(
          largeSource,
          largeSource.factor,
          roundBaseSellingPrice,
        );
        Object.assign(baseCell, patch);
      }

      return {
        key,
        label,
        productId: existing?.productId ?? null,
        skuCode: existing?.skuCode,
        isExisting: existing?.isExisting ?? false,
        isActive: existing?.isActive ?? true,
        pairs,
        units: nextUnits,
        openingStock: existing?.openingStock ?? 0,
        minStockLevel: existing?.minStockLevel ?? null,
        customImageUrl: existing?.customImageUrl ?? "",
        initialCustomImageUrl: existing?.initialCustomImageUrl,
      };
    },
    [groupingAxis, roundBaseSellingPrice, rulesByValueId, unitTemplates],
  );

  const generateMatrix = useCallback(
    (preserveAllPrices = false) => {
      if (activeComboAxes.length === 0) {
        setMatrixRows([]);
        return;
      }

      // Cartesian product of selected axis values
      let combos: MatrixPair[][] = [[]];
      for (const { attr, values } of activeComboAxes) {
        const nextCombos: MatrixPair[][] = [];
        for (const prefix of combos) {
          for (const val of values) {
            nextCombos.push([
              ...prefix,
              {
                attributeId: attr.id,
                attributeName: attr.name,
                valueId: val.id,
                valueLabel: val.value,
              },
            ]);
          }
        }
        combos = nextCombos;
      }

      setMatrixRows((prevRows) => {
        const existingMap = new Map(prevRows.map((r) => [r.key, r]));
        return combos
          .filter((pairs) => {
            if (!isEdit) return true;
            const key = buildSignatureKey(pairs);
            return !trashedRowKeysRef.current.has(key);
          })
          .map((pairs) => {
            const key = buildSignatureKey(pairs);
            const existing = existingMap.get(key) ?? knownExistingRowsRef.current.get(key);
            return buildMatrixRowFromPairs(pairs, existing, preserveAllPrices);
          });
      });
    },
    [activeComboAxes, buildMatrixRowFromPairs, isEdit],
  );

  const handleGenerateMissingCombos = () => {
    if (activeComboAxes.length === 0) {
      setErrorMsg("اختر محور واحد وقيمة واحدة على الأقل أولاً.");
      return;
    }
    setErrorMsg("");
    setUsedExactMode(false);
    // Preserve every existing row (even sparse ones whose values aren't currently checked)
    // and only append Cartesian combinations not yet present in matrixRows.
    let combos: MatrixPair[][] = [[]];
    for (const { attr, values } of activeComboAxes) {
      const nextCombos: MatrixPair[][] = [];
      for (const prefix of combos) {
        for (const val of values) {
          nextCombos.push([
            ...prefix,
            {
              attributeId: attr.id,
              attributeName: attr.name,
              valueId: val.id,
              valueLabel: val.value,
            },
          ]);
        }
      }
      combos = nextCombos;
    }

    let addedCount = 0;
    setMatrixRows((prevRows) => {
      const existingKeys = new Set(prevRows.map((r) => r.key));
      const additions: MatrixRow[] = [];
      for (const pairs of combos) {
        const key = buildSignatureKey(pairs);
        if (existingKeys.has(key)) continue;
        trashedRowKeysRef.current.delete(key);
        const restored = knownExistingRowsRef.current.get(key);
        additions.push(buildMatrixRowFromPairs(pairs, restored, Boolean(restored)));
      }
      addedCount = additions.length;
      return additions.length > 0 ? [...prevRows, ...additions] : prevRows;
    });

    setExactAdderNotice(
      addedCount > 0
        ? `تم توليد ${formatArNumber(addedCount)} تركيبة جديدة مع الاحتفاظ بكل الأصناف الحالية.`
        : "جميع التركيبات المختارة موجودة بالفعل في المصفوفة.",
    );
    setTimeout(() => setExactAdderNotice(""), 4500);
  };

  const handleAddExactVariant = () => {
    setExactAdderError("");
    setExactAdderNotice("");
    if (exactAdderAxes.length === 0) {
      setExactAdderError("اختر محوراً واحداً على الأقل أولاً من الأسفل.");
      return;
    }

    const pairs: MatrixPair[] = [];
    for (const axis of exactAdderAxes) {
      const valueId = exactAdderPairs[axis.id];
      const val = axis.values.find((v) => v.id === valueId);
      if (!val) {
        setExactAdderError(`اختر قيمة لمحور «${axis.name}» أولاً.`);
        return;
      }
      pairs.push({
        attributeId: axis.id,
        attributeName: axis.name,
        valueId: val.id,
        valueLabel: val.value,
      });
    }

    const key = buildSignatureKey(pairs);
    const label = pairs.map((p) => p.valueLabel).join(" / ");
    if (matrixRows.some((r) => r.key === key)) {
      setExactAdderError(`التركيبة «${label}» موجودة بالفعل في المصفوفة.`);
      return;
    }

    trashedRowKeysRef.current.delete(key);
    setUsedExactMode(true);

    // Ensure the chosen axes & values are reflected in Step 2 selection
    setSelectedAxisIds((prev) => {
      const next = [...prev];
      for (const pair of pairs) {
        if (!next.includes(pair.attributeId)) next.push(pair.attributeId);
      }
      return next;
    });
    setSelectedValuesByAxis((prev) => {
      const next = { ...prev };
      for (const pair of pairs) {
        const cur = next[pair.attributeId] ?? [];
        if (!cur.includes(pair.valueId)) {
          next[pair.attributeId] = [...cur, pair.valueId];
        }
      }
      return next;
    });

    const knownExisting = knownExistingRowsRef.current.get(key);
    const newRow = buildMatrixRowFromPairs(pairs, knownExisting, Boolean(knownExisting));
    setMatrixRows((prev) => [...prev, newRow]);
    setExactAdderPairs({});
    setExactAdderSearch({});
    setExactAdderOpenAxisId(null);
    setExactAdderNotice(
      knownExisting
        ? `تمت استعادة الصنف الموجود «${label}» بنفس المخزون والبيانات.`
        : `تمت إضافة الصنف المحدد «${label}» فقط إلى المصفوفة (بدون توليد تركيبات إضافية).`,
    );
    setTimeout(() => setExactAdderNotice(""), 4500);
  };

  const handleApplyRules = () => {
    setErrorMsg("");
    const preserveSparseRows = isEdit || usedExactMode;
    if (preserveSparseRows && matrixRows.length > 0) {
      setMatrixRows((prevRows) =>
        prevRows.map((row) => buildMatrixRowFromPairs(row.pairs, row, false)),
      );
      setRulesDirty(false);
      setRulesAppliedNotice(
        `تم تطبيق قواعد التسعير والوحدات على ${formatArNumber(matrixRows.length)} أصناف حالية فقط مع الحفاظ على الباركود والرصيد المدخل مسبقاً.`,
      );
      setTimeout(() => setRulesAppliedNotice(""), 4000);
      return;
    }

    generateMatrix(false);
    setRulesDirty(false);
    setRulesAppliedNotice(
      `تم تطبيق قواعد التسعير والوحدات على ${formatArNumber(comboCount)} أصناف مع الحفاظ على الباركود والرصيد المدخل مسبقاً.`,
    );
    setTimeout(() => setRulesAppliedNotice(""), 4000);
  };

  const handleGenerateMissingBarcodes = () => {
    const used = new Set<string>();
    for (const row of matrixRows) {
      for (const unit of row.units) {
        if (unit.barcode.trim()) used.add(unit.barcode.trim());
        for (const extra of unit.barcodes) {
          if (extra.barcode.trim()) used.add(extra.barcode.trim());
        }
      }
    }
    let generatedCount = 0;
    const updated = matrixRows.map((row) => ({
      ...row,
      units: row.units.map((unit) => {
        if (!unit.enabled || unit.barcode.trim() !== "") return unit;
        const code = generateInternalEan13(generatedCount + 1, used);
        generatedCount++;
        const nextBarcodes: UnitBarcodeItem[] = [
          { barcode: code, type: "internal", is_primary: true },
          ...unit.barcodes.filter((b) => b.barcode.trim() !== "" && b.barcode.trim() !== code),
        ];
        return {
          ...unit,
          barcode: code,
          barcodes: nextBarcodes,
          check: { status: "idle" as const },
        };
      }),
    }));
    if (generatedCount > 0) {
      setMatrixRows(applyLocalDuplicateFlags(updated));
      setRulesAppliedNotice(
        `تم توليد ${formatArNumber(generatedCount)} باركود داخلي (يبدأ بـ 29 لتجنّب تعارض الميزان) للخانات الفارغة.`,
      );
      setTimeout(() => setRulesAppliedNotice(""), 5000);
    }
  };

  // Recompute local duplicate conflicts across all enabled units of all matrix rows
  const applyLocalDuplicateFlags = useCallback((rows: MatrixRow[]): MatrixRow[] => {
    const counts = new Map<string, string[]>();
    const collectUnitCodes = (unit: MatrixUnitCell): string[] => {
      const seen = new Set<string>();
      const primary = unit.barcode.trim();
      if (primary) seen.add(primary);
      for (const b of unit.barcodes) {
        const extra = b.barcode.trim();
        if (extra) seen.add(extra);
      }
      return Array.from(seen);
    };

    for (const row of rows) {
      for (const unit of row.units) {
        if (!unit.enabled) continue;
        const owner = `${row.label} (${unit.unitName.trim() || (unit.unitType === "base" ? "أساسي" : "وحدة")})`;
        for (const code of collectUnitCodes(unit)) {
          counts.set(code, [...(counts.get(code) ?? []), owner]);
        }
      }
    }

    return rows.map((row) => {
      let rowChanged = false;
      const nextUnits = row.units.map((unit) => {
        const owner = `${row.label} (${unit.unitName.trim() || (unit.unitType === "base" ? "أساسي" : "وحدة")})`;
        const codes = unit.enabled ? collectUnitCodes(unit) : [];
        let conflictCode: string | null = null;
        let conflictOther: string | undefined;
        for (const c of codes) {
          const owners = counts.get(c) ?? [];
          if (owners.length > 1) {
            conflictCode = c;
            conflictOther = owners.find((o) => o !== owner);
            break;
          }
        }
        let nextCheck = unit.check;
        if (!unit.enabled || codes.length === 0) {
          nextCheck = { status: "idle" };
        } else if (conflictCode) {
          nextCheck = {
            status: "local_conflict",
            message:
              conflictCode !== unit.barcode.trim()
                ? `باركود بديل (${conflictCode}) مكرر مع: ${conflictOther ?? "صف آخر"}`
                : `مكرر داخل الجدول مع: ${conflictOther ?? "صف آخر"}`,
          };
        } else if (unit.check.status === "local_conflict") {
          nextCheck = { status: "idle" };
        }
        if (nextCheck !== unit.check) {
          rowChanged = true;
          return { ...unit, check: nextCheck };
        }
        return unit;
      });
      return rowChanged ? { ...row, units: nextUnits } : row;
    });
  }, []);

  const validateBarcodeCell = useCallback(
    async (rowKey: string, unitId: string, explicitCode?: string) => {
      const targetRow = matrixRows.find((r) => r.key === rowKey);
      const targetUnit = targetRow?.units.find((u) => u.unitId === unitId);
      if (!targetRow || !targetUnit) return;
      const code = (explicitCode !== undefined ? explicitCode : targetUnit.barcode).trim();

      if (!code) {
        setMatrixRows((prev) =>
          applyLocalDuplicateFlags(
            prev.map((r) =>
              r.key === rowKey
                ? {
                    ...r,
                    units: r.units.map((u) =>
                      u.unitId === unitId ? { ...u, check: { status: "idle" } } : u,
                    ),
                  }
                : r,
            ),
          ),
        );
        return;
      }

      const snapshot = matrixRows.map((r) =>
        r.key === rowKey
          ? {
              ...r,
              units: r.units.map((u) => (u.unitId === unitId ? { ...u, barcode: code } : u)),
            }
          : r,
      );
      const flagged = applyLocalDuplicateFlags(snapshot);
      const flaggedUnit = flagged
        .find((r) => r.key === rowKey)
        ?.units.find((u) => u.unitId === unitId);
      if (flaggedUnit?.check.status === "local_conflict") {
        setMatrixRows(flagged);
        return;
      }

      const seqId = `${rowKey}:${unitId}`;
      const nextSeq = (remoteCheckSeqRef.current[seqId] ?? 0) + 1;
      remoteCheckSeqRef.current[seqId] = nextSeq;

      setMatrixRows(
        flagged.map((r) =>
          r.key === rowKey
            ? {
                ...r,
                units: r.units.map((u) =>
                  u.unitId === unitId ? { ...u, check: { status: "checking" } } : u,
                ),
              }
            : r,
        ),
      );

      try {
        const ignoreParam = targetUnit.dbUnitId
          ? `&ignore_unit_id=${encodeURIComponent(String(targetUnit.dbUnitId))}`
          : "";
        const res = await authFetch(
          `/api/barcodes/check?barcode=${encodeURIComponent(code)}${ignoreParam}`,
        );
        const json = await res.json().catch(() => null);
        if (remoteCheckSeqRef.current[seqId] !== nextSeq) return;

        let nextCheck: BarcodeValidationState = { status: "idle" };
        if (res.ok && json?.available === false) {
          const conflict = json?.conflict as
            | { product_name?: string; unit_name?: string }
            | undefined;
          const detail = conflict?.product_name
            ? `مستخدم في: ${conflict.product_name}${conflict.unit_name ? ` (${conflict.unit_name})` : ""}`
            : "الباركود مستخدم مسبقاً في هذا المتجر";
          nextCheck = { status: "remote_conflict", message: detail };
        } else if (res.ok && json?.available === true) {
          nextCheck = { status: "ok", message: "متاح" };
        }

        setMatrixRows((prev) =>
          prev.map((r) =>
            r.key === rowKey
              ? {
                  ...r,
                  units: r.units.map((u) =>
                    u.unitId === unitId ? { ...u, check: nextCheck } : u,
                  ),
                }
              : r,
          ),
        );
      } catch {
        if (remoteCheckSeqRef.current[seqId] !== nextSeq) return;
        setMatrixRows((prev) =>
          prev.map((r) =>
            r.key === rowKey
              ? {
                  ...r,
                  units: r.units.map((u) =>
                    u.unitId === unitId ? { ...u, check: { status: "idle" } } : u,
                  ),
                }
              : r,
          ),
        );
      }
    },
    [matrixRows, applyLocalDuplicateFlags],
  );

  const handleBarcodeKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowKey: string,
    unitId: string,
    flatRefIndex: number,
  ) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const currentValue = (e.currentTarget.value || "").trim();
    void validateBarcodeCell(rowKey, unitId, currentValue);

    if (scannerMode) {
      for (let i = flatRefIndex + 1; i < barcodeInputRefs.current.length; i++) {
        const nextEl = barcodeInputRefs.current[i];
        if (nextEl && !nextEl.disabled) {
          nextEl.focus();
          nextEl.select();
          break;
        }
      }
    }
  };

  const updateRowOpeningStock = (rowKey: string, openingStock: number) => {
    setMatrixRows((prev) =>
      prev.map((r) => (r.key === rowKey ? { ...r, openingStock: Math.max(0, openingStock) } : r)),
    );
  };

  const updateRowMeta = (
    rowKey: string,
    patch: Partial<Pick<MatrixRow, "minStockLevel" | "customImageUrl">>,
  ) => {
    setMatrixRows((prev) =>
      prev.map((r) => (r.key === rowKey ? { ...r, ...patch } : r)),
    );
  };

  const updateRowUnitBarcodes = (
    rowKey: string,
    unitId: string,
    nextBarcodes: UnitBarcodeItem[],
  ) => {
    const primaryItem =
      nextBarcodes.find((b) => b.is_primary) ?? nextBarcodes[0] ?? null;
    const primaryCode = primaryItem?.barcode.trim() ?? "";
    setMatrixRows((prev) => {
      const updated = prev.map((r) => {
        if (r.key !== rowKey) return r;
        return {
          ...r,
          units: r.units.map((u) =>
            u.unitId === unitId
              ? {
                  ...u,
                  barcode: primaryCode,
                  barcodes: nextBarcodes,
                  check: primaryCode ? u.check : { status: "idle" as const },
                }
              : u,
          ),
        };
      });
      return applyLocalDuplicateFlags(updated);
    });
  };

  const handleUploadRowImage = async (rowKey: string, file: File | null) => {
    if (!file) return;
    setUploadingRowKey(rowKey);
    setErrorMsg("");
    try {
      const uploaded = await uploadProductImageFile(file, "products");
      updateRowMeta(rowKey, { customImageUrl: uploaded.url });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر رفع صورة الطعم.");
    } finally {
      setUploadingRowKey(null);
    }
  };

  const handleImportRowImageUrl = async (rowKey: string, url: string) => {
    const target = url.trim();
    if (!isRemoteHttpUrl(target)) return;
    setUploadingRowKey(rowKey);
    setErrorMsg("");
    try {
      const rowLabel = matrixRows.find((r) => r.key === rowKey)?.label;
      const importedUrl = await importImageFromRemoteUrl(
        target,
        "products",
        rowLabel || name.trim() || "product-sku",
      );
      updateRowMeta(rowKey, { customImageUrl: importedUrl });
      setRowImageUrlDraft((prev) => ({ ...prev, [rowKey]: "" }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر تنزيل الصورة وحفظها.");
    } finally {
      setUploadingRowKey(null);
    }
  };

  const handleRowImageDrop = (rowKey: string, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingRowKey(null);
    const file = extractImageFileFromTransfer(e.dataTransfer);
    if (file) {
      void handleUploadRowImage(rowKey, file);
      return;
    }
    const droppedUrl = extractImageUrlFromTransfer(e.dataTransfer);
    if (droppedUrl) {
      setRowImageUrlDraft((prev) => ({ ...prev, [rowKey]: droppedUrl }));
      void handleImportRowImageUrl(rowKey, droppedUrl);
    }
  };

  const updateRowUnitField = <K extends keyof MatrixUnitCell>(
    rowKey: string,
    unitId: string,
    field: K,
    value: MatrixUnitCell[K],
  ) => {
    setMatrixRows((prev) => {
      const updated = prev.map((r) => {
        if (r.key !== rowKey) return r;
        const nextUnits = r.units.map((u) => {
          if (u.unitId !== unitId) return u;
          const nextUnit = { ...u, [field]: value };
          if (field === "barcode") {
            nextUnit.check = { status: "idle" };
          }
          return nextUnit;
        });
        const changed = nextUnits.find((u) => u.unitId === unitId);
        const shouldDeriveBase =
          changed?.unitType === "large" &&
          (field === "purchasePrice" ||
            field === "sellingPrice" ||
            field === "halfWholesalePrice" ||
            field === "wholesalePrice" ||
            field === "minPrice" ||
            field === "factor");
        if (changed && shouldDeriveBase) {
          const derived = computeBasePricesFromLarge(
            changed,
            changed.factor,
            roundBaseSellingPrice,
          );
          return {
            ...r,
            units: nextUnits.map((u) =>
              u.unitType === "base" ? { ...u, ...derived } : u,
            ),
          };
        }
        return { ...r, units: nextUnits };
      });
      if (field === "barcode" || field === "enabled") {
        return applyLocalDuplicateFlags(updated);
      }
      return updated;
    });
  };

  const applyReverseCalcOnRow = (rowKey: string, sourceUnitId: string) => {
    setMatrixRows((prev) =>
      prev.map((row) => {
        if (row.key !== rowKey) return row;
        const source = row.units.find((u) => u.unitId === sourceUnitId);
        if (!source) return row;
        const basePatch = computeBasePricesFromLarge(
          source,
          source.factor,
          roundBaseSellingPrice,
        );
        if (Object.keys(basePatch).length === 0) return row;
        return {
          ...row,
          units: row.units.map((u) =>
            u.unitType === "base" ? { ...u, ...basePatch } : u,
          ),
        };
      }),
    );
  };

  const conflictCount = useMemo(() => {
    let count = 0;
    for (const row of matrixRows) {
      for (const unit of row.units) {
        if (
          unit.enabled &&
          (unit.check.status === "local_conflict" || unit.check.status === "remote_conflict")
        ) {
          count++;
        }
      }
    }
    return count;
  }, [matrixRows]);

  const totalOpeningStock = useMemo(
    () => matrixRows.reduce((sum, r) => sum + (Number(r.openingStock) || 0), 0),
    [matrixRows],
  );

  const removedExistingRows = useMemo(() => {
    if (!isEdit || initialExistingRows.length === 0) return [];
    const activeIds = new Set(
      matrixRows
        .map((r) => r.productId)
        .filter((id): id is number => typeof id === "number" && id > 0),
    );
    return initialExistingRows.filter(
      (r) => typeof r.productId === "number" && !activeIds.has(r.productId),
    );
  }, [isEdit, initialExistingRows, matrixRows]);

  const keptExistingCount = useMemo(
    () => matrixRows.filter((r) => r.isExisting).length,
    [matrixRows],
  );

  const newRowsCount = useMemo(
    () => matrixRows.filter((r) => !r.isExisting).length,
    [matrixRows],
  );

  const ensurePairsSelected = useCallback((rowsToEnsure: MatrixRow[]) => {
    if (rowsToEnsure.length === 0) return;
    setSelectedAxisIds((prev) => {
      const next = [...prev];
      for (const r of rowsToEnsure) {
        for (const p of r.pairs) {
          if (!next.includes(p.attributeId)) next.push(p.attributeId);
        }
      }
      return next.length === prev.length ? prev : next;
    });
    setSelectedValuesByAxis((prev) => {
      let changed = false;
      const next: Record<number, number[]> = { ...prev };
      for (const r of rowsToEnsure) {
        for (const p of r.pairs) {
          const list = next[p.attributeId] ? [...next[p.attributeId]] : [];
          if (!list.includes(p.valueId)) {
            list.push(p.valueId);
            next[p.attributeId] = list;
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const handleRestoreRemovedRow = (rowToRestore: MatrixRow) => {
    trashedRowKeysRef.current.delete(rowToRestore.key);
    ensurePairsSelected([rowToRestore]);
    setMatrixRows((prev) => {
      if (prev.some((r) => r.key === rowToRestore.key)) return prev;
      return applyLocalDuplicateFlags([...prev, rowToRestore]);
    });
  };

  const handleRestoreAllRemovedRows = () => {
    if (removedExistingRows.length === 0) return;
    for (const r of removedExistingRows) {
      trashedRowKeysRef.current.delete(r.key);
    }
    ensurePairsSelected(removedExistingRows);
    setMatrixRows((prev) => {
      const existingKeys = new Set(prev.map((r) => r.key));
      const additions = removedExistingRows.filter((r) => !existingKeys.has(r.key));
      if (additions.length === 0) return prev;
      return applyLocalDuplicateFlags([...prev, ...additions]);
    });
  };

  const goToStep = (target: 1 | 2 | 3 | 4) => {
    setErrorMsg("");
    if (target >= 2 && !name.trim()) {
      setErrorMsg("يرجى إدخال اسم العائلة (مثال: شيبسي تايجر) أولاً.");
      setStep(1);
      return;
    }
    if (target >= 3 && comboCount === 0 && !(matrixRows.length > 0)) {
      setErrorMsg("يرجى اختيار محور واحد وقيمة واحدة على الأقل لتوليد الأصناف.");
      setStep(2);
      return;
    }
    if (target === 4) {
      if (isEdit || usedExactMode) {
        if (matrixRows.length === 0 && comboCount > 0) {
          generateMatrix(false);
          setRulesDirty(false);
        }
      } else if (comboCount > 0) {
        if (matrixRows.length === 0) {
          generateMatrix(false);
          setRulesDirty(false);
        } else {
          generateMatrix(true);
        }
      }
    }
    setStep(target);
  };

  const handleSubmit = async () => {
    setErrorMsg("");
    setSuccessMsg("");

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg("اسم العائلة مطلوب.");
      setStep(1);
      return;
    }

    if (matrixRows.length === 0) {
      setErrorMsg("لا توجد أصناف مولدة في المصفوفة.");
      setStep(2);
      return;
    }

    const flagged = applyLocalDuplicateFlags(matrixRows);
    setMatrixRows(flagged);
    const hasConflict = flagged.some((row) =>
      row.units.some(
        (u) =>
          u.enabled &&
          (u.check.status === "local_conflict" || u.check.status === "remote_conflict"),
      ),
    );

    if (hasConflict) {
      setErrorMsg(
        "يوجد تعارض في الباركود داخل المصفوفة أو مع أصناف مسجلة. يرجى تصحيح الخانات المحددة بالأحمر قبل الحفظ.",
      );
      return;
    }

    const resolvedBaseUnit = baseUnitName;

    const resolvedPrimaryImage =
      galleryImages.find((img) => img.is_primary)?.url ||
      galleryImages[0]?.url ||
      primaryImageUrl.trim() ||
      null;
    const isScaleItem =
      productType === "weighted" || productType === "weighted_expiry";
    const resolvedExpiryDate =
      (productType === "expiry" || productType === "weighted_expiry") && expiryDate
        ? expiryDate
        : null;

    const payload = {
      name: trimmedName,
      name_en: nameEn.trim() || null,
      slug: slug.trim() || null,
      description: description.trim() || null,
      category_id: categoryId ? Number(categoryId) : null,
      brand_id: brandId,
      primary_image_url: resolvedPrimaryImage,
      images: isEdit
        ? galleryImages
        : galleryImages.length > 0
          ? galleryImages
          : undefined,
      is_taxable: isTaxable,
      show_in_store: showInStore,
      allow_online_order: allowOnlineOrder,
      product_type: productType,
      is_scale_item: isScaleItem,
      expiry_date: resolvedExpiryDate,
      default_min_stock_level: Math.max(0, Number(defaultMinStockLevel) || 0),
      reorder_quantity: Math.max(0, Number(reorderQuantity) || 0),
      is_active: isActive,
      attribute_ids: (() => {
        const ids = new Set<number>();
        for (const row of flagged) {
          for (const pair of row.pairs) ids.add(pair.attributeId);
        }
        return ids.size > 0 ? Array.from(ids) : activeComboAxes.map((a) => a.attr.id);
      })(),
      skus: flagged.map((row) => {
        const enabledUnits = row.units.filter((u) => u.enabled);
        const baseUnit =
          enabledUnits.find((u) => u.unitType === "base") ?? enabledUnits[0];
        const baseCode = baseUnit?.barcode.trim() ?? "";

        const unitsPayload = enabledUnits.map((unit, idx) => {
          const tpl = unitTemplates.find((t) => t.id === unit.unitId);
          const code = unit.barcode.trim();
          const unitLabel =
            unit.unitName.trim() || (unit.unitType === "base" ? resolvedBaseUnit : "وحدة");

          const mergedBarcodes: UnitBarcodeItem[] = [];
          const seen = new Set<string>();
          if (code) {
            seen.add(code);
            const existingPrimary = unit.barcodes.find((b) => b.barcode.trim() === code);
            mergedBarcodes.push({
              barcode: code,
              type: existingPrimary?.type ?? (unit.unitType === "base" ? "manufacturer" : "carton"),
              is_primary: true,
            });
          }
          for (const extra of unit.barcodes) {
            const c = extra.barcode.trim();
            if (!c || seen.has(c)) continue;
            seen.add(c);
            mergedBarcodes.push({
              barcode: c,
              type: extra.type || "alias",
              is_primary: mergedBarcodes.length === 0,
            });
          }

          return {
            ...(unit.dbUnitId ? { id: unit.dbUnitId } : {}),
            name: unitLabel,
            unit_type: unit.unitType,
            parent_unit_name: unit.unitType === "base" ? null : resolvedBaseUnit,
            factor:
              unit.unitType === "base" ? 1 : Math.max(0.0001, Number(unit.factor) || 1),
            barcode: code || mergedBarcodes[0]?.barcode || null,
            barcodes: mergedBarcodes,
            is_default_sale: tpl ? tpl.isDefaultSale : unit.unitType === "base",
            is_default_purchase: tpl ? tpl.isDefaultPurchase : unit.unitType === "base",
            show_in_store: tpl ? tpl.showInStore : true,
            purchase_price: Math.max(0, Number(unit.purchasePrice) || 0),
            selling_price: Math.max(0, Number(unit.sellingPrice) || 0),
            half_wholesale_price:
              Number(unit.halfWholesalePrice) > 0
                ? Number(unit.halfWholesalePrice)
                : null,
            wholesale_price:
              Number(unit.wholesalePrice) > 0 ? Number(unit.wholesalePrice) : null,
            min_price: Number(unit.minPrice) > 0 ? Number(unit.minPrice) : null,
            sort_order: idx,
          };
        });

        const customImg = row.customImageUrl.trim();
        const customImgChanged =
          !row.isExisting || customImg !== (row.initialCustomImageUrl ?? "").trim();
        const effectiveMinStock =
          row.minStockLevel !== null && Number.isFinite(row.minStockLevel)
            ? Math.max(0, Number(row.minStockLevel))
            : Math.max(0, Number(defaultMinStockLevel) || 0);

        const skuName =
          row.pairs.length > 0
            ? `${trimmedName} - ${row.pairs.map((p) => p.valueLabel).join(" - ")}`
            : row.label || trimmedName;

        const baseSkuPayload: Record<string, unknown> = {
          ...(row.isExisting && row.productId ? { id: row.productId } : {}),
          ...(row.isExisting && row.skuCode ? { sku: row.skuCode } : {}),
          name: skuName,
          attribute_values: row.pairs.map((p) => ({
            attribute_id: p.attributeId,
            attribute_value_id: p.valueId,
          })),
          unit: resolvedBaseUnit,
          barcode: baseCode || null,
          purchase_price: Math.max(0, Number(baseUnit?.purchasePrice) || 0),
          selling_price: Math.max(0, Number(baseUnit?.sellingPrice) || 0),
          half_wholesale_price:
            Number(baseUnit?.halfWholesalePrice) > 0
              ? Number(baseUnit?.halfWholesalePrice)
              : null,
          wholesale_price:
            Number(baseUnit?.wholesalePrice) > 0
              ? Number(baseUnit?.wholesalePrice)
              : null,
          min_price: Number(baseUnit?.minPrice) > 0 ? Number(baseUnit?.minPrice) : null,
          // Never overwrite live warehouse stock for existing SKUs on edit
          ...(!row.isExisting
            ? { stock_quantity: Math.max(0, Number(row.openingStock) || 0) }
            : {}),
          min_stock_level: effectiveMinStock,
          reorder_quantity: Math.max(0, Number(reorderQuantity) || 0),
          product_type: productType,
          is_scale_item: isScaleItem,
          expiry_date: resolvedExpiryDate,
          is_taxable: isTaxable,
          show_in_store: showInStore,
          allow_online_order: allowOnlineOrder,
          is_active: row.isExisting ? isActive && row.isActive !== false : isActive,
          units: unitsPayload,
        };

        // Preserve existing multi-image galleries on unchanged existing SKUs
        if (customImgChanged) {
          baseSkuPayload.image = customImg || null;
          baseSkuPayload.images = customImg
            ? [{ url: customImg, is_primary: true, sort_order: 0 }]
            : [];
        }

        return baseSkuPayload;
      }),
    };

    setIsSubmitting(true);
    try {
      const endpoint = isEdit
        ? `/api/product-families/${encodeURIComponent(String(familyId))}`
        : "/api/product-families";
      const res = await authFetch(endpoint, {
        method: isEdit ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        const validation =
          json?.errors && typeof json.errors === "object"
            ? Object.values(json.errors as Record<string, string[]>).flat().join(" — ")
            : "";
        throw new Error(
          validation ||
            json?.message ||
            "تعذر حفظ عائلة المنتجات. تحقق من البيانات وحاول مرة أخرى.",
        );
      }

      if (isEdit) {
        setSuccessMsg(
          `تم تحديث عائلة "${trimmedName}" (${formatArNumber(flagged.length)} أصناف) بنجاح!`,
        );
        if (onUpdated) {
          onUpdated(json?.data);
        } else {
          setFamilyReloadKey((k) => k + 1);
          setTimeout(() => {
            router.push("/admin/products");
          }, 700);
        }
      } else {
        setSuccessMsg(
          `تم إنشاء عائلة "${trimmedName}" مع ${formatArNumber(flagged.length)} أصناف بنجاح!`,
        );
        if (onCreated) {
          onCreated(json?.data);
        } else {
          setTimeout(() => {
            router.push("/admin/products");
          }, 600);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر حفظ عائلة المنتجات.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Keep refs array aligned with matrix rows & enabled units
  barcodeInputRefs.current = [];
  const registerBarcodeRef = (index: number) => (el: HTMLInputElement | null) => {
    barcodeInputRefs.current[index] = el;
  };

  if (isEdit && loadingFamily) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-14 text-sm font-bold text-slate-600 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d] dark:text-slate-300">
        <Loader2 className="h-7 w-7 animate-spin text-[#0F4C3A] dark:text-[#22C55E]" />
        <span>جاري تحميل بيانات عائلة المنتجات...</span>
      </div>
    );
  }

  if (isEdit && familyLoadError) {
    return (
      <div className="space-y-4 rounded-xl border border-red-200 bg-red-50 p-6 text-sm font-bold text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{familyLoadError}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoadingFamily(true);
              setFamilyLoadError("");
              setErrorMsg("");
              setFamilyReloadKey((k) => k + 1);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0F4C3A] px-4 text-xs font-bold text-white hover:bg-[#0c3f30]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>إعادة المحاولة</span>
          </button>
          <button
            type="button"
            onClick={() => (onCancel ? onCancel() : router.push("/admin/products"))}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-4 text-xs font-bold text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-[#081b14] dark:text-red-200"
          >
            <span>العودة للمنتجات</span>
          </button>
        </div>
      </div>
    );
  }

  const renderExactVariantAdder = (compact = false) => {
    const previewParts = exactAdderAxes.map((axis) => {
      const val = axis.values.find((v) => v.id === exactAdderPairs[axis.id]);
      return val ? val.value : null;
    });
    const allChosen =
      exactAdderAxes.length > 0 && previewParts.every((p) => p !== null);
    const previewLabel = previewParts.filter(Boolean).join(" / ");
    const addedDraftRows = matrixRows.filter((r) => !r.isExisting);

    return (
      <div
        className={`rounded-xl border border-[#0F4C3A]/30 bg-white shadow-xs dark:border-[#22C55E]/40 dark:bg-[#0e261d] ${
          compact ? "p-4" : "p-5"
        }`}
      >
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F4C3A] text-white dark:bg-[#22C55E] dark:text-[#081b14]">
              <Plus className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F4C3A] dark:text-slate-100">
                إضافة متغير محدد (بدون توليد تركيبات إضافية)
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                اختر قيمة محددة لكل محور (مثل: <span className="font-bold">10 ج</span> +{" "}
                <span className="font-bold">كيك بار</span>) لإضافة هذا الصنف فقط دون ضرب جميع القيم في بعضها.
              </p>
            </div>
          </div>

          {compact && (
            <button
              type="button"
              onClick={() => {
                setShowStep4ExactAdder(false);
                setExactAdderOpenAxisId(null);
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-300 dark:hover:bg-[#133327]"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {exactAdderAxes.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-600 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-300">
            اختر محوراً واحداً على الأقل من البطاقات أدناه (مثل «الفئة السعرية» و«الطعم / النكهة») ثم أضف متغيراً محدداً مباشرة.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {exactAdderAxes.map((axis) => {
                const selectedValId = exactAdderPairs[axis.id];
                const selectedVal = axis.values.find((v) => v.id === selectedValId);
                const query = exactAdderSearch[axis.id] ?? "";
                const trimmedQuery = query.trim();
                const lowerQuery = trimmedQuery.toLowerCase();
                const isOpen = exactAdderOpenAxisId === axis.id;
                const filteredValues = lowerQuery
                  ? axis.values.filter((v) => v.value.toLowerCase().includes(lowerQuery))
                  : axis.values;
                const visibleMatches = filteredValues.slice(0, 40);
                const hasExactMatch =
                  trimmedQuery !== "" &&
                  axis.values.some((v) => v.value.trim().toLowerCase() === lowerQuery);
                const isCreating = exactAdderCreatingAxisId === axis.id;

                return (
                  <div key={`exact-axis-${axis.id}`} className="relative space-y-1.5">
                    <label className="flex items-center justify-between text-xs font-bold text-ink dark:text-slate-200">
                      <span>
                        {axis.name} <span className="text-red-500">*</span>
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {formatArNumber(axis.values.length)} قيمة
                      </span>
                    </label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={isOpen ? query : (selectedVal?.value ?? query)}
                        placeholder={`ابحث أو اكتب قيمة جديدة لـ ${axis.name}...`}
                        onFocus={() => {
                          setExactAdderOpenAxisId(axis.id);
                          if (selectedVal && !query) {
                            setExactAdderSearch((prev) => ({
                              ...prev,
                              [axis.id]: "",
                            }));
                          }
                        }}
                        onBlur={() => {
                          setTimeout(() => {
                            setExactAdderOpenAxisId((cur) => (cur === axis.id ? null : cur));
                          }, 160);
                        }}
                        onChange={(e) => {
                          const nextText = e.target.value;
                          setExactAdderOpenAxisId(axis.id);
                          setExactAdderSearch((prev) => ({ ...prev, [axis.id]: nextText }));
                          if (selectedValId && nextText.trim() !== selectedVal?.value.trim()) {
                            setExactAdderPairs((prev) => {
                              const next = { ...prev };
                              delete next[axis.id];
                              return next;
                            });
                          }
                        }}
                        className={`h-10 w-full rounded-lg border ps-9 pe-8 text-xs font-bold outline-none transition-colors focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:text-slate-100 ${
                          selectedVal
                            ? "border-[#0F4C3A] bg-emerald-50/70 text-[#0F4C3A] dark:border-[#22C55E] dark:bg-[#133327]"
                            : "border-slate-200 bg-slate-50 text-ink dark:border-emerald-900/60 dark:bg-[#081b14]"
                        }`}
                      />
                      {(selectedVal || query) && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setExactAdderPairs((prev) => {
                              const next = { ...prev };
                              delete next[axis.id];
                              return next;
                            });
                            setExactAdderSearch((prev) => ({ ...prev, [axis.id]: "" }));
                            setExactAdderOpenAxisId(axis.id);
                          }}
                          className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-[#133327]"
                          aria-label="مسح الاختيار"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {isOpen && (
                      <div className="absolute start-0 end-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg dark:border-emerald-800/80 dark:bg-[#0b1f18]">
                        {trimmedQuery !== "" && !hasExactMatch && (
                          <button
                            type="button"
                            disabled={isCreating}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={async () => {
                              const created = await handleCreateValue(axis.id, trimmedQuery, {
                                autoSelect: true,
                                fromExactAdder: true,
                              });
                              if (created) {
                                setExactAdderPairs((prev) => ({
                                  ...prev,
                                  [axis.id]: created.id,
                                }));
                                setExactAdderSearch((prev) => ({
                                  ...prev,
                                  [axis.id]: "",
                                }));
                                setExactAdderOpenAxisId(null);
                              }
                            }}
                            className="mb-1 flex w-full items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-2 text-start text-xs font-bold text-[#0F4C3A] hover:bg-emerald-100 disabled:opacity-60 dark:bg-[#133327] dark:text-[#4ADE80]"
                          >
                            {isCreating ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Plus className="h-3.5 w-3.5" />
                            )}
                            <span>إضافة «{trimmedQuery}» كقيمة جديدة</span>
                          </button>
                        )}

                        {visibleMatches.length === 0 ? (
                          <p className="px-2.5 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            لا توجد قيمة مطابقة — اضغط الزر أعلاه لإضافتها فوراً.
                          </p>
                        ) : (
                          <>
                            {visibleMatches.map((val) => {
                              const active = val.id === selectedValId;
                              return (
                                <button
                                  key={`exact-opt-${axis.id}-${val.id}`}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    setExactAdderPairs((prev) => ({
                                      ...prev,
                                      [axis.id]: val.id,
                                    }));
                                    setExactAdderSearch((prev) => ({
                                      ...prev,
                                      [axis.id]: "",
                                    }));
                                    setExactAdderOpenAxisId(null);
                                  }}
                                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-start text-xs font-bold transition-colors ${
                                    active
                                      ? "bg-[#0F4C3A] text-white dark:bg-[#22C55E] dark:text-[#081b14]"
                                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#133327]"
                                  }`}
                                >
                                  <span>{val.value}</span>
                                  {active && <Check className="h-3.5 w-3.5" />}
                                </button>
                              );
                            })}
                            {filteredValues.length > visibleMatches.length && (
                              <p className="px-2.5 py-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                عرض أول {formatArNumber(visibleMatches.length)} من {formatArNumber(filteredValues.length)} — اكتب للبحث بدقة.
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-emerald-900/40">
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {previewLabel ? (
                  <span>
                    الصنف الذي سيُضاف:{" "}
                    <span className="rounded bg-emerald-50 px-2 py-0.5 text-[#0F4C3A] dark:bg-[#133327] dark:text-[#4ADE80]">
                      {name.trim() ? `${name.trim()} — ${previewLabel}` : previewLabel}
                    </span>
                  </span>
                ) : (
                  <span>اختر قيمة من كل محور ثم اضغط إضافة.</span>
                )}
              </div>
              <button
                type="button"
                onClick={handleAddExactVariant}
                disabled={!allChosen}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0F4C3A] px-4 text-xs font-bold text-white transition-colors hover:bg-[#0c3f30] focus-visible:outline-2 focus-visible:outline-[#22C55E] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة هذا المتغير فقط</span>
              </button>
            </div>

            {exactAdderError && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{exactAdderError}</span>
              </div>
            )}

            {exactAdderNotice && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{exactAdderNotice}</span>
              </div>
            )}

            {!compact && isEdit && addedDraftRows.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 text-[11px] dark:border-emerald-900/40">
                <span className="font-bold text-[#16A34A] dark:text-[#4ADE80]">
                  أصناف جديدة جاهزة في الجدول ({formatArNumber(addedDraftRows.length)}):
                </span>
                {addedDraftRows.map((row) => (
                  <span
                    key={`draft-chip-${row.key}`}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-bold text-[#0F4C3A] dark:border-emerald-800 dark:bg-[#133327] dark:text-[#4ADE80]"
                  >
                    <span>{row.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setMatrixRows((prev) => prev.filter((r) => r.key !== row.key))
                      }
                      className="rounded hover:bg-emerald-200/70 dark:hover:bg-emerald-900/60"
                      aria-label={`إزالة ${row.label}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Edit Mode Compact Status Bar */}
      {isEdit && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                isActive
                  ? "bg-emerald-50 text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#4ADE80]"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              }`}
            >
              {isActive ? "عائلة نشطة" : "عائلة معطّلة"}
            </span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:bg-[#133327] dark:text-slate-200">
              محفوظة: {formatArNumber(keptExistingCount)}
            </span>
            {newRowsCount > 0 && (
              <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-[#0F4C3A] dark:bg-emerald-900/50 dark:text-[#4ADE80]">
                +جديدة: {formatArNumber(newRowsCount)}
              </span>
            )}
            {removedExistingRows.length > 0 && (
              <span className="rounded-lg bg-red-100 px-2.5 py-1 text-[11px] font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                −سيُزال/يُعطَّل: {formatArNumber(removedExistingRows.length)}
              </span>
            )}
            <span className="hidden text-[11px] font-medium text-slate-500 sm:inline dark:text-slate-400">
              • المخزون الحالي للأصناف الموجودة محمي ولا يتغير عند الحفظ
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDeactivateOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 text-[11px] font-bold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
          >
            <PowerOff className="h-3.5 w-3.5" />
            <span>تعطيل / فصل العائلة</span>
          </button>
        </div>
      )}

      {/* 4-Step Progress Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const isActive = step === s.id;
            const isDone = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStep(s.id)}
                className={`flex min-h-[56px] items-center gap-3 rounded-lg border px-3 py-2 text-start transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E] ${
                  isActive
                    ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#22C55E] dark:bg-[#0F4C3A]"
                    : isDone
                    ? "border-emerald-200 bg-emerald-50 text-[#0F4C3A] dark:border-emerald-800 dark:bg-[#133327] dark:text-[#22C55E]"
                    : "border-transparent bg-slate-50 text-slate-600 hover:bg-slate-100 dark:bg-[#081b14]/60 dark:text-slate-300 dark:hover:bg-[#133327]"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    isActive
                      ? "bg-white/15 text-white"
                      : isDone
                      ? "bg-[#22C55E] text-[#081b14]"
                      : "bg-white text-slate-500 dark:bg-[#0e261d] dark:text-slate-300"
                  }`}
                >
                  {isDone ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold">
                    {s.id}. {s.title}
                  </div>
                  <div
                    className={`truncate text-[11px] ${
                      isActive
                        ? "text-white/80"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {s.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Banners */}
      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* ===================================================
          STEP 1: FAMILY METADATA
         =================================================== */}
      {step === 1 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2 dark:border-emerald-900/40 dark:bg-[#0e261d]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-emerald-900/40">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink dark:text-slate-100">
                <Package className="h-4 w-4 text-[#0F4C3A] dark:text-[#22C55E]" />
                البيانات الأساسية لعائلة المنتجات
              </h3>
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#22C55E]">
                مثال: شيبسي تايجر
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                  اسم العائلة (عربي) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: شيبسي تايجر"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                  الاسم بالإنجليزية (اختياري)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="Tiger Chips"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                  القسم
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                >
                  <option value="">غير مصنف</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={String(cat.id)}>
                      {cat.parent_id ? `↳ ${cat.name}` : cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                  العلامة التجارية (الشركة)
                </label>
                <BrandCombobox
                  value={brandId}
                  brandName={brandName}
                  onChange={(nextId: number | null, brand: BrandOption | null) => {
                    setBrandId(nextId);
                    setBrandName(brand?.name ?? "");
                  }}
                  placeholder="ابحث أو أضف شركة مثل تايجر..."
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                وصف العائلة (اختياري)
              </label>
              <textarea
                rows={3}
                placeholder="وصف مشترك يظهر في صفحة العائلة بالمتجر الإلكتروني..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-ink transition-colors hover:bg-slate-100 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-100 dark:hover:bg-[#133327]">
                <input
                  type="checkbox"
                  checked={isTaxable}
                  onChange={(e) => setIsTaxable(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0F4C3A]"
                />
                <span>خاضع للضريبة</span>
              </label>

              <label className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-ink transition-colors hover:bg-slate-100 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-100 dark:hover:bg-[#133327]">
                <input
                  type="checkbox"
                  checked={showInStore}
                  onChange={(e) => setShowInStore(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0F4C3A]"
                />
                <span>إظهار في المتجر</span>
              </label>

              <label className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-ink transition-colors hover:bg-slate-100 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-100 dark:hover:bg-[#133327]">
                <input
                  type="checkbox"
                  checked={allowOnlineOrder}
                  onChange={(e) => setAllowOnlineOrder(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0F4C3A]"
                />
                <span>متاح للشراء أونلاين</span>
              </label>
            </div>

            {/* Collapsible Advanced Family Settings */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 dark:border-emerald-900/50 dark:bg-[#081b14]/60">
              <button
                type="button"
                onClick={() => setShowAdvancedSettings((prev) => !prev)}
                aria-expanded={showAdvancedSettings}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 text-xs font-bold text-ink transition-colors hover:text-[#0F4C3A] dark:text-slate-100 dark:hover:text-[#22C55E]"
              >
                <span className="flex min-w-0 items-center gap-2.5 text-start">
                  <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#0F4C3A] dark:text-[#22C55E]" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-ink dark:text-slate-100">
                      إعدادات متقدمة للعائلة
                    </span>
                    <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      الحالة، الميزان والصلاحية، حدود المخزون، ورابط المتجر
                    </span>
                  </span>
                </span>
                {showAdvancedSettings ? (
                  <ChevronUp className="h-4 w-4 shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0" />
                )}
              </button>

              {showAdvancedSettings && (
                <div className="space-y-4 border-t border-slate-200 p-4 dark:border-emerald-900/40">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                        حالة التفعيل
                      </label>
                      <select
                        value={isActive ? "active" : "inactive"}
                        onChange={(e) => setIsActive(e.target.value === "active")}
                        className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                      >
                        <option value="active">نشط ومتاح للبيع والشراء</option>
                        <option value="inactive">موقوف مؤقتاً</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                        نوع وطبيعة الأصناف (افتراضي لكل صف)
                      </label>
                      <select
                        value={productType}
                        onChange={(e) =>
                          setProductType(
                            e.target.value as
                              | "standard"
                              | "weighted"
                              | "expiry"
                              | "weighted_expiry"
                              | "service",
                          )
                        }
                        className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                      >
                        <option value="standard">منتج مخزني قياسي</option>
                        <option value="weighted">منتج موزون (ميزان)</option>
                        <option value="expiry">منتج ذو تاريخ صلاحية</option>
                        <option value="weighted_expiry">موزون مع صلاحية</option>
                        <option value="service">خدمة غير مخزنية</option>
                      </select>
                    </div>
                  </div>

                  {(productType === "expiry" || productType === "weighted_expiry") && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800/60 dark:bg-amber-950/30">
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-200">
                        <Calendar className="h-3.5 w-3.5" />
                        تاريخ انتهاء الصلاحية الافتراضي (اختياري)
                      </label>
                      <input
                        type="date"
                        value={expiryDate}
                        onChange={(e) => setExpiryDate(e.target.value)}
                        className="h-10 w-full rounded-lg border border-amber-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-amber-500 sm:w-56 dark:border-amber-800 dark:bg-[#081b14] dark:text-slate-100"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                        الحد الأدنى للتنبيه الافتراضي (لكل صنف)
                      </label>
                      <DecimalInput
                        value={defaultMinStockLevel}
                        min={0}
                        aria-label="الحد الأدنى للتنبيه الافتراضي"
                        onChange={(val) => setDefaultMinStockLevel(Math.max(0, val))}
                        className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-amber-700 outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-amber-300"
                      />
                      <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                        يمكن تعديله لكل طعم/حجم بشكل مستقل من خطوة المصفوفة.
                      </p>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                        كمية إعادة الطلب الافتراضية
                      </label>
                      <DecimalInput
                        value={reorderQuantity}
                        min={0}
                        aria-label="كمية إعادة الطلب الافتراضية"
                        onChange={(val) => setReorderQuantity(Math.max(0, val))}
                        className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F4C3A] outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-[#22C55E]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-ink dark:text-slate-200">
                      <Globe className="h-3.5 w-3.5 text-[#0F4C3A] dark:text-[#22C55E]" />
                      الرابط المخصص للعائلة بالمتجر (Slug - اختياري)
                    </label>
                    <div className="flex h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs dark:border-emerald-900/60 dark:bg-[#133327]">
                      <span className="text-slate-400">/shop/</span>
                      <input
                        type="text"
                        dir="ltr"
                        value={slug}
                        onChange={(e) => setSlug(e.target.value)}
                        placeholder="tiger-chips (يُولّد تلقائياً لو فارغ)"
                        className="flex-1 bg-transparent font-bold text-ink outline-none dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Family Multi-Image Gallery Panel */}
          <div className="self-start lg:sticky lg:top-4">
            <ProductImageGalleryUploader
              compact
              title="معرض صور العائلة"
              subtitle="تُعرض الصورة الرئيسية افتراضياً لجميع الأصناف ما لم تُخصص صورة مستقلة لطعم محدد"
              images={galleryImages}
              onChange={(nextImages) => {
                setGalleryImages(nextImages);
                const primary = nextImages.find((img) => img.is_primary) ?? nextImages[0];
                setPrimaryImageUrl(primary?.url ?? "");
              }}
              maxImages={10}
              defaultSearchQuery={name.trim() || nameEn.trim()}
            />
          </div>
        </div>
      )}

      {/* ===================================================
          STEP 2: ATTRIBUTES & VALUES
         =================================================== */}
      {step === 2 && (
        <div className="space-y-5">
          {/* Combo / Actual count banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-900/60 dark:bg-[#133327]">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F4C3A] text-white dark:bg-[#22C55E] dark:text-[#081b14]">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F4C3A] dark:text-slate-100">
                  {isEdit || usedExactMode
                    ? "إدارة محاور العائلة وإضافة المتغيرات المطلوبة بدقة"
                    : "اختر المحاور والقيم لتوليد مصفوفة الأصناف تلقائياً"}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isEdit || usedExactMode
                    ? "في هذا الوضع لا يتم توليد كل التركيبات عشوائياً — أضف كل صنف بتركيبته المحددة بالأسفل أو اضغط «توليد التركيبات الناقصة» يدوياً."
                    : "مثال: اختر «الطعم» (جبنة متبلة، كباب) × «الحجم» (50جم، 100جم) — أو أضف أصنافاً محددة بالأسفل."}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 shadow-xs dark:bg-[#081b14]">
                <Layers className="h-4 w-4 text-[#16A34A] dark:text-[#22C55E]" />
                <span className="text-sm font-bold text-[#0F4C3A] dark:text-[#22C55E]">
                  {isEdit || usedExactMode
                    ? `${formatArNumber(matrixRows.length)} أصناف فعلية`
                    : comboFormulaText}
                </span>
              </div>
              {(isEdit || usedExactMode) && missingCartesianCount > 0 && (
                <button
                  type="button"
                  onClick={handleGenerateMissingCombos}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3.5 text-xs font-bold text-[#0F4C3A] transition-colors hover:bg-emerald-100 dark:border-emerald-700 dark:bg-[#081b14] dark:text-[#4ADE80]"
                  title="يضيف جميع التركيبات غير الموجودة من القيم المحددة أدناه (ضرب ديكارتي)"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    توليد التركيبات الناقصة (+{formatArNumber(missingCartesianCount)})
                  </span>
                </button>
              )}
            </div>
          </div>

          {!isEdit && !usedExactMode && comboCount > 120 && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                عدد الأصناف المولّدة كبير ({formatArNumber(comboCount)} صنف). يُفضّل استخدام «إضافة متغير محدد» بالأسفل لإضافة التركيبات المطلوبة فقط.
              </span>
            </div>
          )}

          {/* Exact-Combination Variant Adder (no Cartesian explosion!) */}
          {renderExactVariantAdder(false)}

          {/* Quick-create new axis */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
            <label className="mb-2 block text-xs font-bold text-ink dark:text-slate-200">
              إضافة محور جديد سريع (مثال: الطعم، الحجم، النكهة)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="اسم المحور الجديد..."
                value={newAxisName}
                onChange={(e) => setNewAxisName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleCreateAxis();
                  }
                }}
                className="h-11 min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleCreateAxis}
                disabled={creatingAxis || !newAxisName.trim()}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[#0F4C3A] px-5 text-xs font-bold text-white transition-colors hover:bg-[#0c3f30] focus-visible:outline-2 focus-visible:outline-[#22C55E] disabled:opacity-60"
              >
                {creatingAxis ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>إنشاء محور</span>
              </button>
            </div>
          </div>

          {/* Axes Cards (sorted so selected axes appear first) */}
          {loadingAttrs ? (
            <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12 text-xs font-bold text-slate-500 dark:border-emerald-900/40 dark:bg-[#0e261d] dark:text-slate-300">
              <Loader2 className="me-2 h-5 w-5 animate-spin text-[#0F4C3A] dark:text-[#22C55E]" />
              جاري تحميل المحاور...
            </div>
          ) : sortedAttributes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-emerald-900/60 dark:bg-[#0e261d]">
              <Tags className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              <p className="text-sm font-bold text-ink dark:text-slate-100">
                لا توجد محاور خصائص مسجلة بعد
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
                ابدأ بإنشاء محور «الطعم» و«الحجم» من الحقل أعلاه لتكوين أصنافك بسرعة.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                ملاحظة: قيم المحاور مشتركة على مستوى المتجر بالكامل (كل النكهات/الأحجام المسجلة لأي منتج) — لذلك تظهر القيم المختارة لهذه العائلة في الأعلى أولاً، ويمكنك البحث أو الإضافة الفورية داخل أي محور كبير.
              </p>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {sortedAttributes.map((attr) => {
                  const isAxisSelected = selectedAxisIds.includes(attr.id);
                  const selectedIds = selectedValuesByAxis[attr.id] ?? [];
                  const selectedSet = new Set(selectedIds);
                  const selectedValues = attr.values.filter((v) => selectedSet.has(v.id));
                  const unselectedValues = attr.values.filter((v) => !selectedSet.has(v.id));

                  const searchQuery = valueSearchByAxis[attr.id] ?? "";
                  const trimmedSearch = searchQuery.trim();
                  const lowerSearch = trimmedSearch.toLowerCase();
                  const showSearch = attr.values.length > 16 || searchQuery !== "";
                  const filteredUnselected = lowerSearch
                    ? unselectedValues.filter((v) =>
                        v.value.toLowerCase().includes(lowerSearch),
                      )
                    : unselectedValues;

                  const isShowingAll = Boolean(showAllValuesByAxis[attr.id]);
                  const capLimit = lowerSearch ? 60 : 24;
                  const visibleUnselected = isShowingAll
                    ? filteredUnselected
                    : filteredUnselected.slice(0, capLimit);
                  const hiddenCount = Math.max(
                    0,
                    filteredUnselected.length - visibleUnselected.length,
                  );
                  const hasExactMatch =
                    trimmedSearch !== "" &&
                    attr.values.some(
                      (v) => v.value.trim().toLowerCase() === lowerSearch,
                    );

                  return (
                    <div
                      key={attr.id}
                      className={`rounded-xl border p-5 transition-colors ${
                        isAxisSelected
                          ? "border-[#0F4C3A] bg-white shadow-xs dark:border-[#22C55E]/70 dark:bg-[#0e261d]"
                          : "border-slate-200 bg-slate-50/70 dark:border-emerald-900/40 dark:bg-[#081b14]/50"
                      }`}
                    >
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <label className="flex cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isAxisSelected}
                            onChange={() => handleToggleAxis(attr.id)}
                            className="h-4 w-4 rounded accent-[#0F4C3A]"
                          />
                          <span className="text-sm font-bold text-ink dark:text-slate-100">
                            {attr.name}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-[#133327] dark:text-slate-300">
                            {attr.code}
                          </span>
                        </label>
                        <span className="text-[11px] font-bold text-[#16A34A] dark:text-[#22C55E]">
                          {formatArNumber(selectedIds.length)} مختار من{" "}
                          {formatArNumber(attr.values.length)}
                        </span>
                      </div>

                      {/* Selected values pinned at top */}
                      {selectedValues.length > 0 && (
                        <div className="mb-3 rounded-lg border border-emerald-200/80 bg-emerald-50/60 p-2.5 dark:border-emerald-900/60 dark:bg-[#133327]/60">
                          <div className="mb-1.5 text-[10px] font-bold text-[#0F4C3A] dark:text-[#4ADE80]">
                            المختار في هذه العائلة ({formatArNumber(selectedValues.length)})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedValues.map((val) => (
                              <button
                                key={`sel-${val.id}`}
                                type="button"
                                onClick={() => handleToggleValue(attr.id, val.id)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#0F4C3A] bg-[#0F4C3A] px-2.5 text-xs font-bold text-white transition-colors hover:bg-[#0c3f30] focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:border-[#22C55E] dark:bg-[#22C55E] dark:text-[#081b14]"
                              >
                                {val.color_hex && (
                                  <span
                                    className="h-3 w-3 rounded-full border border-black/15"
                                    style={{ backgroundColor: val.color_hex }}
                                  />
                                )}
                                <span>{val.value}</span>
                                <X className="h-3.5 w-3.5 opacity-85" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Search box when axis has many values */}
                      {showSearch && (
                        <div className="relative mb-2.5">
                          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            placeholder={`ابحث داخل ${formatArNumber(attr.values.length)} قيمة في «${attr.name}»...`}
                            value={searchQuery}
                            onChange={(e) =>
                              setValueSearchByAxis((prev) => ({
                                ...prev,
                                [attr.id]: e.target.value,
                              }))
                            }
                            className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-8 text-xs font-semibold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() =>
                                setValueSearchByAxis((prev) => ({
                                  ...prev,
                                  [attr.id]: "",
                                }))
                              }
                              className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-[#133327]"
                              aria-label="مسح البحث"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {/* Quick-create from search if not found */}
                      {trimmedSearch !== "" && !hasExactMatch && (
                        <button
                          type="button"
                          disabled={creatingValueAxisId === attr.id}
                          onClick={async () => {
                            const created = await handleCreateValue(attr.id, trimmedSearch);
                            if (created) {
                              setValueSearchByAxis((prev) => ({
                                ...prev,
                                [attr.id]: "",
                              }));
                            }
                          }}
                          className="mb-2.5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-[#0F4C3A] hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-700 dark:bg-[#133327] dark:text-[#4ADE80]"
                        >
                          {creatingValueAxisId === attr.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          <span>إضافة «{trimmedSearch}» إلى {attr.name}</span>
                        </button>
                      )}

                      {/* Unselected values as capped toggleable chips */}
                      <div className="mb-3 flex flex-wrap gap-2">
                        {attr.values.length === 0 ? (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            لا توجد قيم بعد — أضف أول قيمة أدناه.
                          </span>
                        ) : visibleUnselected.length === 0 ? (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {trimmedSearch
                              ? "لا توجد قيم أخرى مطابقة للبحث."
                              : "جميع قيم هذا المحور مختارة بالفعل."}
                          </span>
                        ) : (
                          visibleUnselected.map((val) => (
                            <button
                              key={val.id}
                              type="button"
                              onClick={() => handleToggleValue(attr.id, val.id)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition-colors hover:border-[#0F4C3A]/50 focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200"
                            >
                              {val.color_hex && (
                                <span
                                  className="h-3 w-3 rounded-full border border-black/15"
                                  style={{ backgroundColor: val.color_hex }}
                                />
                              )}
                              <span>{val.value}</span>
                            </button>
                          ))
                        )}
                      </div>

                      {hiddenCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setShowAllValuesByAxis((prev) => ({
                              ...prev,
                              [attr.id]: true,
                            }))
                          }
                          className="mb-3 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-200"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                          <span>عرض كل القيم (+{formatArNumber(hiddenCount)})</span>
                        </button>
                      )}
                      {isShowingAll && filteredUnselected.length > capLimit && (
                        <button
                          type="button"
                          onClick={() =>
                            setShowAllValuesByAxis((prev) => ({
                              ...prev,
                              [attr.id]: false,
                            }))
                          }
                          className="mb-3 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-200"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>عرض أقل</span>
                        </button>
                      )}

                      {/* Quick-add value inside axis */}
                      <div className="flex gap-2 border-t border-slate-200 pt-3 dark:border-emerald-900/40">
                        <input
                          type="text"
                          placeholder={`أضف قيمة لـ ${attr.name} (مثال: كيك بار)...`}
                          value={newValueByAxis[attr.id] ?? ""}
                          onChange={(e) =>
                            setNewValueByAxis((prev) => ({
                              ...prev,
                              [attr.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleCreateValue(attr.id);
                            }
                          }}
                          className="h-11 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCreateValue(attr.id)}
                          disabled={
                            creatingValueAxisId === attr.id ||
                            !(newValueByAxis[attr.id] ?? "").trim()
                          }
                          className="inline-flex h-11 items-center gap-1 rounded-lg border border-[#0F4C3A]/30 bg-[#0F4C3A]/5 px-4 text-xs font-bold text-[#0F4C3A] hover:bg-[#0F4C3A]/10 focus-visible:outline-2 focus-visible:outline-[#22C55E] disabled:opacity-50 dark:border-[#22C55E]/40 dark:bg-[#22C55E]/10 dark:text-[#22C55E]"
                        >
                          {creatingValueAxisId === attr.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Plus className="h-4 w-4" />
                          )}
                          <span>إضافة</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================
          STEP 3: PRICING & PACKAGING RULES
         =================================================== */}
      {step === 3 && (
        <div className="space-y-5">
          {/* Controls bar */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
            <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                  تجميع قواعد التسعير حسب
                </label>
                <select
                  value={groupingAxis?.attr.id ?? ""}
                  onChange={(e) => setGroupingAxisId(Number(e.target.value) || null)}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                >
                  {activeComboAxes.map((a) => (
                    <option key={a.attr.id} value={a.attr.id}>
                      {a.attr.name} ({formatArNumber(a.values.length)} قيم)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                  اسم الوحدة الأساسية (الصغرى)
                </label>
                <input
                  type="text"
                  value={baseUnitTemplate.name}
                  onChange={(e) =>
                    handleUpdateUnitTemplate(baseUnitTemplate.id, { name: e.target.value })
                  }
                  placeholder="كيس / قطعة / زجاجة"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                />
              </div>

              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3.5 py-2 text-xs font-bold text-ink transition-colors hover:bg-emerald-50 dark:border-emerald-800/60 dark:bg-[#081b14] dark:text-slate-100">
                <input
                  type="checkbox"
                  checked={roundBaseSellingPrice}
                  onChange={(e) => setRoundBaseSellingPrice(e.target.checked)}
                  className="h-4 w-4 shrink-0 rounded accent-[#0F4C3A]"
                />
                <div className="min-w-0 leading-tight">
                  <div>تقريب البيع للأعلى لأقرب جنيه (↑)</div>
                  <div className="mt-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    {roundBaseSellingPrice
                      ? "مثال: 110 ÷ 12 = 9.17 ← 10 ج"
                      : "يحافظ على الكسور كما هي (9.17)"}
                  </div>
                </div>
              </label>
            </div>

            {/* Base unit default flags strip */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-emerald-100 bg-emerald-50/50 px-3.5 py-2.5 text-[11px] font-bold text-[#0F4C3A] dark:border-emerald-900/50 dark:bg-[#081b14]/70 dark:text-[#4ADE80]">
              <span className="shrink-0">إعدادات الوحدة الأساسية ({baseUnitName}):</span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink dark:text-slate-200">
                <input
                  type="radio"
                  name="family-default-sale-unit"
                  checked={baseUnitTemplate.isDefaultSale}
                  onChange={() =>
                    handleSetDefaultUnitFlag(baseUnitTemplate.id, "isDefaultSale")
                  }
                  className="h-3.5 w-3.5 accent-[#0F4C3A]"
                />
                <span>افتراضي بيع</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink dark:text-slate-200">
                <input
                  type="radio"
                  name="family-default-purchase-unit"
                  checked={baseUnitTemplate.isDefaultPurchase}
                  onChange={() =>
                    handleSetDefaultUnitFlag(baseUnitTemplate.id, "isDefaultPurchase")
                  }
                  className="h-3.5 w-3.5 accent-[#0F4C3A]"
                />
                <span>افتراضي شراء</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={baseUnitTemplate.showInStore}
                  onChange={(e) =>
                    handleUpdateUnitTemplate(baseUnitTemplate.id, {
                      showInStore: e.target.checked,
                    })
                  }
                  className="h-3.5 w-3.5 rounded accent-[#0F4C3A]"
                />
                <span>عرض بالمتجر</span>
              </label>
            </div>

            {/* Dynamic Large Units Manager */}
            <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-emerald-900/40">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Boxes className="h-4 w-4 shrink-0 text-[#0F4C3A] dark:text-[#22C55E]" />
                  <span className="text-xs font-bold text-ink dark:text-slate-100">
                    وحدات التعبئة الكبرى (علبة، كرتونة، صندوق...)
                  </span>
                </div>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  أدخل سعر الوحدة الكبيرة ليُحسب سعر {baseUnitName} تلقائياً دون خسارة كسور.
                </span>
              </div>

              {largeUnitTemplates.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  {largeUnitTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-emerald-900/50 dark:bg-[#081b14]"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={tpl.name}
                          onChange={(e) =>
                            handleUpdateUnitTemplate(tpl.id, { name: e.target.value })
                          }
                          placeholder="اسم الوحدة (علبة/كرتونة)"
                          className="h-9 w-28 rounded-md border border-slate-200 bg-white px-2 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                        />
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          تحتوي
                        </span>
                        <DecimalInput
                          value={tpl.defaultFactor}
                          min={0.0001}
                          aria-label={`معامل تحويل ${tpl.name}`}
                          onChange={(val) =>
                            handleUpdateUnitTemplate(tpl.id, { defaultFactor: val })
                          }
                          className="h-9 w-16 rounded-md border border-slate-200 bg-white px-2 text-center text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                        />
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {baseUnitName}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveUnitTemplate(tpl.id)}
                          title="حذف هذه الوحدة"
                          aria-label={`حذف وحدة ${tpl.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200/80 pt-1.5 text-[10px] font-bold text-slate-600 dark:border-emerald-900/40 dark:text-slate-300">
                        <label className="inline-flex cursor-pointer items-center gap-1">
                          <input
                            type="radio"
                            name="family-default-sale-unit"
                            checked={tpl.isDefaultSale}
                            onChange={() =>
                              handleSetDefaultUnitFlag(tpl.id, "isDefaultSale")
                            }
                            className="h-3.5 w-3.5 accent-[#0F4C3A]"
                          />
                          <span>افتراضي بيع</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1">
                          <input
                            type="radio"
                            name="family-default-purchase-unit"
                            checked={tpl.isDefaultPurchase}
                            onChange={() =>
                              handleSetDefaultUnitFlag(tpl.id, "isDefaultPurchase")
                            }
                            className="h-3.5 w-3.5 accent-[#0F4C3A]"
                          />
                          <span>افتراضي شراء</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1">
                          <input
                            type="checkbox"
                            checked={tpl.showInStore}
                            onChange={(e) =>
                              handleUpdateUnitTemplate(tpl.id, {
                                showInStore: e.target.checked,
                              })
                            }
                            className="h-3.5 w-3.5 rounded accent-[#0F4C3A]"
                          />
                          <span>عرض بالمتجر</span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  إضافة سريعة:
                </span>
                {UNIT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleAddUnitTemplate(preset.name, preset.factor)}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-[#0F4C3A] transition-colors hover:border-[#0F4C3A]/40 hover:bg-emerald-50 dark:border-emerald-900/50 dark:bg-[#133327] dark:text-[#22C55E]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{preset.label}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleAddUnitTemplate("", 12)}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-dashed border-[#0F4C3A]/40 bg-[#0F4C3A]/5 px-3 text-[11px] font-bold text-[#0F4C3A] transition-colors hover:bg-[#0F4C3A]/10 dark:border-[#22C55E]/40 dark:bg-[#22C55E]/10 dark:text-[#22C55E]"
                >
                  <Plus className="h-3 w-3" />
                  <span>وحدة مخصصة</span>
                </button>
              </div>
            </div>
          </div>

          {rulesAppliedNotice && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{rulesAppliedNotice}</span>
            </div>
          )}

          {/* Step 3 View Controls Toolbar */}
          {groupingAxis && groupingAxis.values.length > 0 && (() => {
            const groupsWithExtras = groupingAxis.values.filter((v) => {
              const r = rulesByValueId[v.id];
              if (!r) return false;
              return Object.values(r.unitsById).some((u) => u.enabled && hasExtraPriceTiers(u));
            }).length;
            const allCollapsed =
              groupingAxis.values.length > 1 &&
              groupingAxis.values.every((v) => Boolean(collapsedRuleIds[v.id]));

            return (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowWholesaleTiers((prev) => !prev)}
                    className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E] ${
                      showWholesaleTiers
                        ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#22C55E] dark:bg-[#22C55E] dark:text-[#081b14]"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-200 dark:hover:bg-[#133327]"
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>
                      {showWholesaleTiers
                        ? "إخفاء نص الجملة والجملة وأقل سعر"
                        : "إظهار أسعار الجملة وأقل سعر"}
                    </span>
                    {groupsWithExtras > 0 && !showWholesaleTiers && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
                        {formatArNumber(groupsWithExtras)} بها قيم
                      </span>
                    )}
                  </button>

                  {!showWholesaleTiers && (
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      مخفية لتبسيط الصفحة — يمكنك إظهارها عند الحاجة.
                    </span>
                  )}
                </div>

                {groupingAxis.values.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<number, boolean> = {};
                      if (!allCollapsed) {
                        for (const v of groupingAxis.values) next[v.id] = true;
                      }
                      setCollapsedRuleIds(next);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600 transition-colors hover:bg-slate-50 dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200"
                  >
                    {allCollapsed ? (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" />
                        <span>فتح كل الفئات</span>
                      </>
                    ) : (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" />
                        <span>طي كل الفئات</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })()}

          {/* One rule card per selected value of grouping axis */}
          <div className="space-y-3">
            {groupingAxis?.values.map((val) => {
              const rule =
                rulesByValueId[val.id] ?? defaultRule(val.id, val.value, unitTemplates);
              const baseRule =
                rule.unitsById[baseUnitTemplate.id] ?? createGroupUnitRule(baseUnitTemplate);
              const isCollapsed = Boolean(collapsedRuleIds[val.id]);
              const baseMargin = computeProfitMargin(
                baseRule.sellingPrice,
                baseRule.purchasePrice,
              );
              const showBaseExtras = showWholesaleTiers || hasExtraPriceTiers(baseRule);

              const groupWarnings: string[] = [
                ...getUnitPriceWarnings(baseRule, baseUnitName),
                ...largeUnitTemplates.flatMap((tpl) => {
                  const u = rule.unitsById[tpl.id];
                  if (!u || !u.enabled) return [];
                  return getUnitPriceWarnings(u, tpl.name.trim() || "وحدة كبرى");
                }),
              ];

              const updateUnitRule = (unitId: string, patch: Partial<GroupUnitRule>) => {
                setRulesDirty(true);
                setRulesByValueId((prev) => {
                  const currentRule =
                    prev[val.id] ?? defaultRule(val.id, val.value, unitTemplates);
                  const tpl =
                    unitTemplates.find((u) => u.id === unitId) ?? baseUnitTemplate;
                  const currentUnit =
                    currentRule.unitsById[unitId] ?? createGroupUnitRule(tpl);
                  const nextUnit = { ...currentUnit, ...patch };
                  const unitsById = {
                    ...currentRule.unitsById,
                    [unitId]: nextUnit,
                  };
                  const priceKeys: Array<keyof GroupUnitRule> = [
                    "purchasePrice",
                    "sellingPrice",
                    "halfWholesalePrice",
                    "wholesalePrice",
                    "minPrice",
                    "factor",
                  ];
                  if (
                    tpl.unitType === "large" &&
                    priceKeys.some((key) => key in patch)
                  ) {
                    const baseId = baseUnitTemplate.id;
                    const baseUnit =
                      unitsById[baseId] ?? createGroupUnitRule(baseUnitTemplate);
                    const derived = computeBasePricesFromLarge(
                      nextUnit,
                      nextUnit.factor,
                      roundBaseSellingPrice,
                    );
                    if (Object.keys(derived).length > 0) {
                      unitsById[baseId] = { ...baseUnit, ...derived };
                    }
                  }
                  return {
                    ...prev,
                    [val.id]: {
                      ...currentRule,
                      unitsById,
                    },
                  };
                });
              };

              const matchingCount = activeComboAxes.reduce(
                (acc, a) =>
                  a.attr.id === groupingAxis.attr.id ? acc : acc * a.values.length,
                1,
              );

              return (
                <div
                  key={val.id}
                  className={`rounded-xl border bg-white shadow-xs transition-colors dark:bg-[#0e261d] ${
                    groupWarnings.length > 0
                      ? "border-amber-300 dark:border-amber-700/70"
                      : "border-slate-200 dark:border-emerald-900/40"
                  }`}
                >
                  {/* Compact Collapsible Summary Header */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 ${
                      !isCollapsed
                        ? "border-b border-slate-200/80 dark:border-emerald-900/40"
                        : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#0F4C3A] px-2.5 py-1 text-xs font-bold text-white dark:bg-[#22C55E] dark:text-[#081b14]">
                        {groupingAxis.attr.name}: {val.value}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {formatArNumber(matchingCount)} أصناف
                      </span>

                      {baseRule.sellingPrice > 0 && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-ink tabular-nums dark:bg-[#133327] dark:text-slate-100">
                          بيع {baseUnitName}: {baseRule.sellingPrice} {symbol}
                        </span>
                      )}

                      {baseRule.purchasePrice > 0 && baseRule.sellingPrice > 0 && (
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            baseMargin.profit >= 0
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-[#4ADE80]"
                              : "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                          }`}
                        >
                          {baseMargin.profit >= 0
                            ? `ربح +${baseMargin.profit} ${symbol} (${baseMargin.percent}%)`
                            : `خسارة ${baseMargin.profit} ${symbol}`}
                        </span>
                      )}

                      {groupWarnings.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          <span>{formatArNumber(groupWarnings.length)} تنبيه تسعير</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedRuleIds((prev) => ({
                          ...prev,
                          [val.id]: !prev[val.id],
                        }))
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-600 transition-colors hover:bg-slate-100 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-300 dark:hover:bg-[#133327]"
                    >
                      {isCollapsed ? (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          <span>تعديل</span>
                        </>
                      ) : (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>طي</span>
                        </>
                      )}
                    </button>
                  </div>

                  {!isCollapsed && (
                    <div className="space-y-4 p-4">
                      {groupWarnings.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>تنبيه تسعير:</span>
                          <span className="font-semibold">
                            {groupWarnings.join(" · ")}
                          </span>
                        </div>
                      )}

                      {/* Base Unit */}
                      <div className="space-y-2.5 rounded-lg border border-emerald-200/70 bg-emerald-50/35 p-3.5 dark:border-emerald-900/50 dark:bg-[#081b14]/50">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#4ADE80]">
                            الوحدة الأساسية: {baseUnitName}
                          </span>
                          {hasExtraPriceTiers(baseRule) && !showWholesaleTiers && (
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                              أُظهرت الأسعار الإضافية لوجود قيم مدخلة
                            </span>
                          )}
                        </div>

                        <div
                          className={`grid grid-cols-1 items-end gap-3 sm:grid-cols-2 ${
                            showBaseExtras ? "lg:grid-cols-5" : "lg:grid-cols-3"
                          }`}
                        >
                          <div>
                            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                              سعر شراء {baseUnitName} ({symbol})
                            </label>
                            <DecimalInput
                              value={baseRule.purchasePrice}
                              aria-label={`سعر شراء ${baseUnitName}`}
                              onChange={(next) =>
                                updateUnitRule(baseUnitTemplate.id, { purchasePrice: next })
                              }
                              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#0e261d] dark:text-slate-100"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-bold text-[#0F4C3A] dark:text-[#4ADE80]">
                              سعر بيع {baseUnitName} ({symbol})
                            </label>
                            <DecimalInput
                              value={baseRule.sellingPrice}
                              aria-label={`سعر بيع ${baseUnitName}`}
                              onChange={(next) =>
                                updateUnitRule(baseUnitTemplate.id, { sellingPrice: next })
                              }
                              className="h-10 w-full rounded-lg border border-[#0F4C3A]/45 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-[#22C55E]/50 dark:bg-[#133327] dark:text-white"
                            />
                          </div>

                          {!showBaseExtras && (
                            <div className="flex h-10 items-center rounded-lg border border-dashed border-slate-200 bg-white/70 px-3 text-[11px] font-bold dark:border-emerald-900/40 dark:bg-[#0e261d]/60">
                              {baseRule.purchasePrice > 0 && baseRule.sellingPrice > 0 ? (
                                <span
                                  className={`tabular-nums ${
                                    baseMargin.profit >= 0
                                      ? "text-emerald-700 dark:text-[#4ADE80]"
                                      : "text-red-600 dark:text-red-400"
                                  }`}
                                >
                                  هامش {baseUnitName}:{" "}
                                  {baseMargin.profit >= 0 ? `+${baseMargin.profit}` : baseMargin.profit}{" "}
                                  {symbol} ({baseMargin.percent}%)
                                </span>
                              ) : (
                                <span className="font-medium text-slate-400 dark:text-slate-500">
                                  يُحسب هامش الربح تلقائياً
                                </span>
                              )}
                            </div>
                          )}

                          {showBaseExtras && (
                            <>
                              <div>
                                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                  نص جملة ({symbol})
                                </label>
                                <DecimalInput
                                  value={baseRule.halfWholesalePrice}
                                  placeholder="اختياري"
                                  aria-label={`نص جملة ${baseUnitName}`}
                                  onChange={(next) =>
                                    updateUnitRule(baseUnitTemplate.id, {
                                      halfWholesalePrice: next,
                                    })
                                  }
                                  className={`h-10 w-full rounded-lg border px-3 text-xs font-bold outline-none focus-visible:ring-2 ${
                                    baseRule.halfWholesalePrice > 0 &&
                                    baseRule.sellingPrice > 0 &&
                                    baseRule.halfWholesalePrice > baseRule.sellingPrice
                                      ? "border-amber-400 bg-amber-50 text-amber-900 focus-visible:ring-amber-300 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-100"
                                      : "border-slate-200 bg-white text-ink focus-visible:border-[#0F4C3A] focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#0e261d] dark:text-slate-100"
                                  }`}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                  جملة ({symbol})
                                </label>
                                <DecimalInput
                                  value={baseRule.wholesalePrice}
                                  placeholder="اختياري"
                                  aria-label={`جملة ${baseUnitName}`}
                                  onChange={(next) =>
                                    updateUnitRule(baseUnitTemplate.id, { wholesalePrice: next })
                                  }
                                  className={`h-10 w-full rounded-lg border px-3 text-xs font-bold outline-none focus-visible:ring-2 ${
                                    baseRule.wholesalePrice > 0 &&
                                    baseRule.sellingPrice > 0 &&
                                    baseRule.wholesalePrice > baseRule.sellingPrice
                                      ? "border-amber-400 bg-amber-50 text-amber-900 focus-visible:ring-amber-300 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-100"
                                      : "border-slate-200 bg-white text-ink focus-visible:border-[#0F4C3A] focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#0e261d] dark:text-slate-100"
                                  }`}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                  أقل سعر ({symbol})
                                </label>
                                <DecimalInput
                                  value={baseRule.minPrice}
                                  placeholder="اختياري"
                                  aria-label={`أقل سعر ${baseUnitName}`}
                                  onChange={(next) =>
                                    updateUnitRule(baseUnitTemplate.id, { minPrice: next })
                                  }
                                  className={`h-10 w-full rounded-lg border px-3 text-xs font-bold outline-none focus-visible:ring-2 ${
                                    baseRule.minPrice > 0 &&
                                    ((baseRule.sellingPrice > 0 &&
                                      baseRule.minPrice > baseRule.sellingPrice) ||
                                      (baseRule.purchasePrice > 0 &&
                                        baseRule.minPrice < baseRule.purchasePrice))
                                      ? "border-amber-400 bg-amber-50 text-amber-900 focus-visible:ring-amber-300 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-100"
                                      : "border-slate-200 bg-white text-ink focus-visible:border-[#0F4C3A] focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#0e261d] dark:text-slate-100"
                                  }`}
                                />
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Every Large Unit Template */}
                      {largeUnitTemplates.map((tpl) => {
                        const unitRule = rule.unitsById[tpl.id] ?? createGroupUnitRule(tpl);
                        const unitLabel = tpl.name.trim() || "وحدة كبرى";
                        const f = Math.max(0.0001, Number(unitRule.factor) || 1);
                        const showUnitExtras =
                          showWholesaleTiers || hasExtraPriceTiers(unitRule);
                        const previewBasePurchase =
                          unitRule.purchasePrice > 0
                            ? round2(unitRule.purchasePrice / f)
                            : null;
                        const exactBaseSelling =
                          unitRule.sellingPrice > 0 ? unitRule.sellingPrice / f : null;
                        const rawPreviewBaseSelling =
                          exactBaseSelling !== null ? round2(exactBaseSelling) : null;
                        const roundedPreviewBaseSelling =
                          exactBaseSelling !== null
                            ? roundBaseSellingPrice
                              ? roundUpToInt(exactBaseSelling)
                              : round2(exactBaseSelling)
                            : null;
                        const wasRounded =
                          roundBaseSellingPrice &&
                          exactBaseSelling !== null &&
                          roundedPreviewBaseSelling !== rawPreviewBaseSelling;
                        const sellingOutOfSync =
                          roundedPreviewBaseSelling !== null &&
                          baseRule.sellingPrice !== roundedPreviewBaseSelling;

                        return (
                          <div
                            key={tpl.id}
                            className={`space-y-3 rounded-lg border p-3.5 transition-colors ${
                              unitRule.enabled
                                ? "border-slate-200 bg-slate-50/70 dark:border-emerald-900/40 dark:bg-[#081b14]/50"
                                : "border-dashed border-slate-200 bg-slate-50/35 opacity-75 dark:border-emerald-900/30 dark:bg-[#081b14]/25"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-ink dark:text-slate-100">
                                <input
                                  type="checkbox"
                                  checked={unitRule.enabled}
                                  onChange={(e) =>
                                    updateUnitRule(tpl.id, { enabled: e.target.checked })
                                  }
                                  className="h-4 w-4 rounded accent-[#0F4C3A]"
                                />
                                <Boxes className="h-3.5 w-3.5 text-[#0F4C3A] dark:text-[#22C55E]" />
                                <span>
                                  {unitLabel}{" "}
                                  <span className="font-medium text-slate-500 dark:text-slate-400">
                                    (×{f} {baseUnitName})
                                  </span>
                                </span>
                              </label>

                              {unitRule.enabled && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const patch = computeBasePricesFromLarge(
                                        unitRule,
                                        f,
                                        roundBaseSellingPrice,
                                      );
                                      if (Object.keys(patch).length > 0) {
                                        updateUnitRule(baseUnitTemplate.id, patch);
                                      }
                                    }}
                                    disabled={
                                      unitRule.purchasePrice <= 0 &&
                                      unitRule.sellingPrice <= 0 &&
                                      unitRule.halfWholesalePrice <= 0 &&
                                      unitRule.wholesalePrice <= 0 &&
                                      unitRule.minPrice <= 0
                                    }
                                    title={`يقسم أسعار ${unitLabel} على ${f} لتحديث ${baseUnitName}`}
                                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 transition-colors hover:border-[#0F4C3A]/40 hover:bg-emerald-50 hover:text-[#0F4C3A] disabled:opacity-40 dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200 dark:hover:text-[#4ADE80]"
                                  >
                                    <Calculator className="h-3 w-3" />
                                    <span>÷ احسب {baseUnitName}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const patch = computeLargePricesFromBase(baseRule, f);
                                      if (Object.keys(patch).length > 0) {
                                        updateUnitRule(tpl.id, patch);
                                      }
                                    }}
                                    disabled={
                                      baseRule.purchasePrice <= 0 &&
                                      baseRule.sellingPrice <= 0 &&
                                      baseRule.halfWholesalePrice <= 0 &&
                                      baseRule.wholesalePrice <= 0 &&
                                      baseRule.minPrice <= 0
                                    }
                                    title={`يضرب أسعار ${baseUnitName} في ${f} لتحديث ${unitLabel}`}
                                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 transition-colors hover:border-[#0F4C3A]/40 hover:bg-emerald-50 hover:text-[#0F4C3A] disabled:opacity-40 dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200 dark:hover:text-[#4ADE80]"
                                  >
                                    <Calculator className="h-3 w-3" />
                                    <span>× احسب {unitLabel}</span>
                                  </button>
                                </div>
                              )}
                            </div>

                            {unitRule.enabled && (
                              <>
                                <div
                                  className={`grid grid-cols-1 items-end gap-3 sm:grid-cols-3 ${
                                    showUnitExtras ? "lg:grid-cols-6" : "lg:grid-cols-3"
                                  }`}
                                >
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                                      عدد {baseUnitName} في {unitLabel}
                                    </label>
                                    <DecimalInput
                                      value={unitRule.factor}
                                      min={0.0001}
                                      aria-label={`معامل تحويل ${unitLabel}`}
                                      onChange={(next) =>
                                        updateUnitRule(tpl.id, {
                                          factor: Math.max(0.0001, next || 1),
                                        })
                                      }
                                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                                      سعر شراء {unitLabel} ({symbol})
                                    </label>
                                    <DecimalInput
                                      value={unitRule.purchasePrice}
                                      aria-label={`سعر شراء ${unitLabel}`}
                                      onChange={(next) =>
                                        updateUnitRule(tpl.id, { purchasePrice: next })
                                      }
                                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold text-[#0F4C3A] dark:text-[#4ADE80]">
                                      سعر بيع {unitLabel} ({symbol})
                                    </label>
                                    <DecimalInput
                                      value={unitRule.sellingPrice}
                                      aria-label={`سعر بيع ${unitLabel}`}
                                      onChange={(next) =>
                                        updateUnitRule(tpl.id, { sellingPrice: next })
                                      }
                                      className="h-10 w-full rounded-lg border border-[#0F4C3A]/45 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-[#22C55E]/50 dark:bg-[#133327] dark:text-white"
                                    />
                                  </div>

                                  {showUnitExtras && (
                                    <>
                                      <div>
                                        <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                          نص جملة ({symbol})
                                        </label>
                                        <DecimalInput
                                          value={unitRule.halfWholesalePrice}
                                          placeholder="اختياري"
                                          aria-label={`نص جملة ${unitLabel}`}
                                          onChange={(next) =>
                                            updateUnitRule(tpl.id, {
                                              halfWholesalePrice: next,
                                            })
                                          }
                                          className={`h-10 w-full rounded-lg border px-3 text-xs font-bold outline-none focus-visible:ring-2 ${
                                            unitRule.halfWholesalePrice > 0 &&
                                            unitRule.sellingPrice > 0 &&
                                            unitRule.halfWholesalePrice > unitRule.sellingPrice
                                              ? "border-amber-400 bg-amber-50 text-amber-900 focus-visible:ring-amber-300 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-100"
                                              : "border-slate-200 bg-white text-ink focus-visible:border-[#0F4C3A] focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                                          }`}
                                        />
                                      </div>
                                      <div>
                                        <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                          جملة ({symbol})
                                        </label>
                                        <DecimalInput
                                          value={unitRule.wholesalePrice}
                                          placeholder="اختياري"
                                          aria-label={`جملة ${unitLabel}`}
                                          onChange={(next) =>
                                            updateUnitRule(tpl.id, { wholesalePrice: next })
                                          }
                                          className={`h-10 w-full rounded-lg border px-3 text-xs font-bold outline-none focus-visible:ring-2 ${
                                            unitRule.wholesalePrice > 0 &&
                                            unitRule.sellingPrice > 0 &&
                                            unitRule.wholesalePrice > unitRule.sellingPrice
                                              ? "border-amber-400 bg-amber-50 text-amber-900 focus-visible:ring-amber-300 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-100"
                                              : "border-slate-200 bg-white text-ink focus-visible:border-[#0F4C3A] focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                                          }`}
                                        />
                                      </div>
                                      <div>
                                        <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                          أقل سعر ({symbol})
                                        </label>
                                        <DecimalInput
                                          value={unitRule.minPrice}
                                          placeholder="اختياري"
                                          aria-label={`أقل سعر ${unitLabel}`}
                                          onChange={(next) =>
                                            updateUnitRule(tpl.id, { minPrice: next })
                                          }
                                          className={`h-10 w-full rounded-lg border px-3 text-xs font-bold outline-none focus-visible:ring-2 ${
                                            unitRule.minPrice > 0 &&
                                            ((unitRule.sellingPrice > 0 &&
                                              unitRule.minPrice > unitRule.sellingPrice) ||
                                              (unitRule.purchasePrice > 0 &&
                                                unitRule.minPrice < unitRule.purchasePrice))
                                              ? "border-amber-400 bg-amber-50 text-amber-900 focus-visible:ring-amber-300 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-100"
                                              : "border-slate-200 bg-white text-ink focus-visible:border-[#0F4C3A] focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                                          }`}
                                        />
                                      </div>
                                    </>
                                  )}
                                </div>

                                {(previewBasePurchase !== null ||
                                  roundedPreviewBaseSelling !== null) && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-emerald-50/90 px-3 py-1.5 text-[11px] font-bold text-[#0F4C3A] dark:bg-[#133327] dark:text-[#4ADE80]">
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                      <span>
                                        معاينة القسمة ({unitLabel} ÷ {f}):
                                      </span>
                                      {previewBasePurchase !== null && (
                                        <span className="tabular-nums">
                                          شراء {baseUnitName} ≈ {previewBasePurchase} {symbol}
                                        </span>
                                      )}
                                      {roundedPreviewBaseSelling !== null && (
                                        <span className="tabular-nums">
                                          بيع {baseUnitName} = {roundedPreviewBaseSelling}{" "}
                                          {symbol}
                                          {wasRounded
                                            ? ` (مقرّب للأعلى ↑ من ${rawPreviewBaseSelling})`
                                            : ""}
                                        </span>
                                      )}
                                    </div>
                                    {sellingOutOfSync && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateUnitRule(baseUnitTemplate.id, {
                                            sellingPrice: roundedPreviewBaseSelling,
                                          })
                                        }
                                        className="rounded-md bg-[#0F4C3A] px-2 py-0.5 text-[10px] font-bold text-white transition-colors hover:bg-[#0c3f30] dark:bg-[#22C55E] dark:text-[#081b14]"
                                      >
                                        تطبيق {roundedPreviewBaseSelling} {symbol}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================
          STEP 4: MATRIX & SCANNER AUTO-ADVANCE
         =================================================== */}
      {step === 4 && (() => {
        let flatBarcodeCursor = 0;
        const totalColSpan = 4 + 2 + largeUnitTemplates.length * 3;
        const missingBarcodeCount = matrixRows.reduce(
          (sum, r) =>
            sum + r.units.filter((u) => u.enabled && u.barcode.trim() === "").length,
          0,
        );
        return (
          <div className="space-y-4">
            {isEdit && removedExistingRows.length > 0 && (
              <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    سيُزال أو يُعطَّل {formatArNumber(removedExistingRows.length)} صنف موجود عند حفظ التعديلات (الأصناف المرتبطة بفواتير تُعطَّل تلقائياً دون حذف).
                  </span>
                  <button
                    type="button"
                    onClick={handleRestoreAllRemovedRows}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-red-300 bg-white px-3 text-[11px] font-bold text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-[#081b14] dark:text-red-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>استعادة الكل</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {removedExistingRows.map((removed) => (
                    <button
                      key={`removed-${removed.productId ?? removed.key}`}
                      type="button"
                      onClick={() => handleRestoreRemovedRow(removed)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-bold text-red-800 hover:bg-emerald-50 hover:text-[#0F4C3A] dark:border-red-900/60 dark:bg-[#0e261d] dark:text-red-200 dark:hover:text-[#4ADE80]"
                    >
                      <span>{removed.label}</span>
                      {removed.skuCode && (
                        <span className="font-mono text-[10px] opacity-70">{removed.skuCode}</span>
                      )}
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {rulesDirty && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  عدّلت قواعد الأسعار في الخطوة 3 — اضغط «إعادة تطبيق» لتحديث الصفوف بالأسعار الجديدة.
                </span>
                <button
                  type="button"
                  onClick={handleApplyRules}
                  className="inline-flex h-8 items-center gap-1 rounded-md bg-amber-600 px-3 text-[11px] font-bold text-white hover:bg-amber-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>تطبيق الآن</span>
                </button>
              </div>
            )}

            {rulesAppliedNotice && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{rulesAppliedNotice}</span>
              </div>
            )}

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setScannerMode((prev) => !prev)}
                    className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E] ${
                      scannerMode
                        ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#22C55E] dark:bg-[#22C55E] dark:text-[#081b14]"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-200"
                    }`}
                  >
                    <ScanBarcode className="h-4 w-4" />
                    <span>وضع السكانر — {scannerMode ? "مفعّل" : "متوقف"}</span>
                  </button>

                  <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-ink dark:bg-[#133327] dark:text-slate-200">
                    {formatArNumber(matrixRows.length)} أصناف •{" "}
                    {formatArNumber(unitTemplates.length)} وحدات •{" "}
                    {isEdit ? "المخزون:" : "الرصيد:"}{" "}
                    {formatArNumber(totalOpeningStock)} {baseUnitName}
                  </span>

                  {conflictCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-red-100 px-3 py-2 text-xs font-bold text-red-700 dark:bg-red-950/60 dark:text-red-200">
                      <AlertTriangle className="h-4 w-4" />
                      {formatArNumber(conflictCount)} تعارض باركود
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowStep4ExactAdder((prev) => !prev);
                      setExactAdderError("");
                    }}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E] ${
                      showStep4ExactAdder
                        ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#22C55E] dark:bg-[#22C55E] dark:text-[#081b14]"
                        : "border-[#0F4C3A]/30 bg-emerald-50/70 text-[#0F4C3A] hover:bg-emerald-100 dark:border-emerald-700 dark:bg-[#133327] dark:text-[#4ADE80]"
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                    <span>إضافة متغير محدد</span>
                  </button>

                  {missingBarcodeCount > 0 && (
                    <button
                      type="button"
                      onClick={handleGenerateMissingBarcodes}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-[#0F4C3A] transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:border-emerald-800/70 dark:bg-[#133327] dark:text-[#4ADE80] dark:hover:bg-[#194232]"
                      title="يولّد باركود داخلي EAN-13 يبدأ بـ 29 لتجنّب تعارض الميزان"
                    >
                      <Barcode className="h-4 w-4" />
                      <span>توليد باركود داخلي ({formatArNumber(missingBarcodeCount)})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleApplyRules}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200"
                  >
                    <Sparkles className="h-4 w-4 text-[#0F4C3A] dark:text-[#22C55E]" />
                    <span>إعادة تطبيق الأسعار</span>
                  </button>
                </div>
              </div>

              <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600 dark:bg-[#081b14] dark:text-slate-300">
                <strong className="font-bold text-[#0F4C3A] dark:text-[#4ADE80]">معلومة للبقالة:</strong>{" "}
                الأصناف بدون باركود (مثل اللبان أو حلويات بجنيه) يمكنك ترك باركودها فارغاً وبيعها بالضغط من شاشة الكاشير، أو الضغط على «توليد باركود داخلي» لطباعة ورقة باركود على الكاونتر.
              </p>
            </div>

            {showStep4ExactAdder && renderExactVariantAdder(true)}

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-start text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-emerald-900/40 dark:bg-[#081b14] dark:text-slate-300">
                    <tr>
                      <th className="sticky start-0 z-10 min-w-[160px] border-e border-slate-200 bg-slate-50 px-3 py-3 text-start font-bold dark:border-emerald-900/50 dark:bg-[#081b14]">
                        الطعم / الحجم
                      </th>
                      <th className="bg-emerald-50/50 px-3 py-3 text-start font-bold text-[#0F4C3A] dark:bg-[#133327]/60 dark:text-[#4ADE80]">
                        بيع {baseUnitName}
                      </th>
                      <th className="border-e border-slate-200 bg-emerald-50/50 px-3 py-3 text-start font-bold text-[#0F4C3A] dark:border-emerald-900/50 dark:bg-[#133327]/60 dark:text-[#4ADE80]">
                        باركود {baseUnitName}
                      </th>
                      {largeUnitTemplates.map((tpl) => {
                        const label = tpl.name.trim() || "وحدة";
                        return (
                          <Fragment key={tpl.id}>
                            <th className="px-3 py-3 text-start font-bold">
                              عدد {label}
                            </th>
                            <th className="px-3 py-3 text-start font-bold">
                              بيع {label}
                            </th>
                            <th className="border-e border-slate-200 px-3 py-3 text-start font-bold dark:border-emerald-900/50">
                              باركود {label}
                            </th>
                          </Fragment>
                        );
                      })}
                      <th className="px-3 py-3 text-start font-bold">
                        {isEdit ? "المخزون الحالي" : "الرصيد الافتتاحي"}
                      </th>
                      <th className="px-3 py-3 text-center font-bold">التفاصيل</th>
                      <th className="px-3 py-3 text-center font-bold">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-emerald-900/40">
                    {matrixRows.map((row) => {
                      const baseUnit =
                        row.units.find((u) => u.unitType === "base") ?? row.units[0];
                      const baseError =
                        baseUnit &&
                        (baseUnit.check.status === "local_conflict" ||
                          baseUnit.check.status === "remote_conflict");
                      const baseRefIndex = flatBarcodeCursor++;
                      const isExpanded = Boolean(expandedRowKeys[row.key]);
                      const hasRowOverrides =
                        row.minStockLevel !== null ||
                        row.customImageUrl.trim() !== "" ||
                        row.units.some((u) => u.barcodes.length > 1);

                      return (
                        <Fragment key={row.key}>
                        <tr
                          className={`group align-top transition-colors hover:bg-slate-50/70 dark:hover:bg-[#133327]/40 ${
                            isEdit && !row.isExisting
                              ? "bg-emerald-50/25 dark:bg-emerald-950/20"
                              : isEdit && row.isActive === false
                                ? "opacity-75"
                                : ""
                          }`}
                        >
                          <td className="sticky start-0 z-10 min-w-[160px] border-e border-slate-200 bg-white px-3 py-3 group-hover:bg-slate-50 dark:border-emerald-900/50 dark:bg-[#0e261d] dark:group-hover:bg-[#133327]">
                            <div className="flex flex-wrap items-center gap-1.5 font-bold text-ink dark:text-slate-100">
                              <span>{row.label}</span>
                              {isEdit && !row.isExisting && (
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-[#0F4C3A] dark:bg-[#22C55E]/20 dark:text-[#4ADE80]">
                                  جديد
                                </span>
                              )}
                              {isEdit && row.isExisting && row.isActive === false && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                  غير نشط
                                </span>
                              )}
                            </div>
                            {isEdit && row.skuCode && (
                              <div className="mt-0.5 font-mono text-[10px] font-semibold text-slate-400">
                                {row.skuCode}
                              </div>
                            )}
                            <div className="mt-1 flex flex-wrap gap-1">
                              {row.pairs.map((p) => (
                                <span
                                  key={`${row.key}-${p.attributeId}`}
                                  className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-[#081b14] dark:text-slate-300"
                                >
                                  {p.attributeName}: {p.valueLabel}
                                </span>
                              ))}
                            </div>
                          </td>

                          {/* Base unit selling price */}
                          <td className="px-3 py-3">
                            {baseUnit && (() => {
                              const margin = computeProfitMargin(
                                baseUnit.sellingPrice,
                                baseUnit.purchasePrice,
                              );
                              return (
                                <div className="space-y-1">
                                  <DecimalInput
                                    value={baseUnit.sellingPrice}
                                    aria-label={`سعر بيع ${baseUnitName} - ${row.label}`}
                                    onChange={(val) =>
                                      updateRowUnitField(
                                        row.key,
                                        baseUnit.unitId,
                                        "sellingPrice",
                                        val,
                                      )
                                    }
                                    className="h-11 w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                  />
                                  {baseUnit.purchasePrice > 0 && (
                                    <div
                                      className={`text-[10px] font-bold tabular-nums ${
                                        margin.profit >= 0
                                          ? "text-emerald-700 dark:text-[#4ADE80]"
                                          : "text-red-600 dark:text-red-400"
                                      }`}
                                      title={`هامش الربح: ${margin.profit} ${symbol}`}
                                    >
                                      هامش {margin.percent > 0 ? `+${margin.percent}` : margin.percent}%
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>

                          {/* Base unit barcode */}
                          <td className="border-e border-slate-200 px-3 py-3 dark:border-emerald-900/50">
                            {baseUnit && (
                              <div className="space-y-1">
                                <div className="relative">
                                  <Barcode className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                  <input
                                    ref={registerBarcodeRef(baseRefIndex)}
                                    type="text"
                                    dir="ltr"
                                    placeholder="امسح أو اكتب..."
                                    value={baseUnit.barcode}
                                    onChange={(e) =>
                                      updateRowUnitField(
                                        row.key,
                                        baseUnit.unitId,
                                        "barcode",
                                        e.target.value,
                                      )
                                    }
                                    onBlur={() =>
                                      void validateBarcodeCell(row.key, baseUnit.unitId)
                                    }
                                    onKeyDown={(e) =>
                                      handleBarcodeKeyDown(
                                        e,
                                        row.key,
                                        baseUnit.unitId,
                                        baseRefIndex,
                                      )
                                    }
                                    className={`h-11 w-40 rounded-lg border ps-8 pe-7 font-mono text-xs font-bold outline-none focus-visible:ring-2 ${
                                      baseError
                                        ? "border-red-500 bg-red-50 text-red-900 focus-visible:ring-red-300 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100"
                                        : baseUnit.check.status === "ok"
                                          ? "border-emerald-500 bg-emerald-50/40 text-ink focus-visible:ring-[#22C55E]/30 dark:border-[#22C55E] dark:bg-[#133327] dark:text-white"
                                          : "border-slate-200 bg-slate-50 text-ink focus-visible:border-[#0F4C3A] focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                    }`}
                                  />
                                  {baseUnit.check.status === "checking" && (
                                    <Loader2 className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />
                                  )}
                                  {baseUnit.check.status === "ok" && (
                                    <CheckCircle2 className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#16A34A] dark:text-[#22C55E]" />
                                  )}
                                  {baseError && (
                                    <AlertCircle className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-red-600" />
                                  )}
                                </div>
                                {baseError && baseUnit.check.message && (
                                  <p className="max-w-[160px] text-[10px] font-bold text-red-600 dark:text-red-300">
                                    {baseUnit.check.message}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Dynamic Large Units Columns */}
                          {largeUnitTemplates.map((tpl) => {
                            const unit = row.units.find((u) => u.unitId === tpl.id);
                            const label = tpl.name.trim() || "وحدة";
                            if (!unit || !unit.enabled) {
                              return (
                                <Fragment key={`${row.key}-${tpl.id}`}>
                                  <td className="px-3 py-3 text-center text-[11px] text-slate-400">
                                    —
                                  </td>
                                  <td className="px-3 py-3 text-center text-[11px] text-slate-400">
                                    —
                                  </td>
                                  <td className="border-e border-slate-200 px-3 py-3 text-[11px] text-slate-400 dark:border-emerald-900/50">
                                    غير مفعلة
                                  </td>
                                </Fragment>
                              );
                            }

                            const uError =
                              unit.check.status === "local_conflict" ||
                              unit.check.status === "remote_conflict";
                            const uRefIndex = flatBarcodeCursor++;

                            return (
                              <Fragment key={`${row.key}-${tpl.id}`}>
                                <td className="px-3 py-3">
                                  <DecimalInput
                                    value={unit.factor}
                                    min={0.0001}
                                    aria-label={`معامل ${label} - ${row.label}`}
                                    onChange={(val) =>
                                      updateRowUnitField(
                                        row.key,
                                        unit.unitId,
                                        "factor",
                                        Math.max(0.0001, val || 1),
                                      )
                                    }
                                    className="h-11 w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                  />
                                </td>
                                <td className="px-3 py-3">
                                  <DecimalInput
                                    value={unit.sellingPrice}
                                    aria-label={`سعر بيع ${label} - ${row.label}`}
                                    onChange={(val) =>
                                      updateRowUnitField(
                                        row.key,
                                        unit.unitId,
                                        "sellingPrice",
                                        val,
                                      )
                                    }
                                    className="h-11 w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                  />
                                </td>
                                <td className="border-e border-slate-200 px-3 py-3 dark:border-emerald-900/50">
                                  <div className="space-y-1">
                                    <div className="relative">
                                      <Barcode className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                      <input
                                        ref={registerBarcodeRef(uRefIndex)}
                                        type="text"
                                        dir="ltr"
                                        placeholder={`باركود ${label}...`}
                                        value={unit.barcode}
                                        onChange={(e) =>
                                          updateRowUnitField(
                                            row.key,
                                            unit.unitId,
                                            "barcode",
                                            e.target.value,
                                          )
                                        }
                                        onBlur={() =>
                                          void validateBarcodeCell(row.key, unit.unitId)
                                        }
                                        onKeyDown={(e) =>
                                          handleBarcodeKeyDown(
                                            e,
                                            row.key,
                                            unit.unitId,
                                            uRefIndex,
                                          )
                                        }
                                        className={`h-11 w-40 rounded-lg border ps-8 pe-7 font-mono text-xs font-bold outline-none focus-visible:ring-2 ${
                                          uError
                                            ? "border-red-500 bg-red-50 text-red-900 focus-visible:ring-red-300 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100"
                                            : unit.check.status === "ok"
                                              ? "border-emerald-500 bg-emerald-50/40 text-ink focus-visible:ring-[#22C55E]/30 dark:border-[#22C55E] dark:bg-[#133327] dark:text-white"
                                              : "border-slate-200 bg-slate-50 text-ink focus-visible:border-[#0F4C3A] focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                        }`}
                                      />
                                      {unit.check.status === "checking" && (
                                        <Loader2 className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />
                                      )}
                                      {unit.check.status === "ok" && (
                                        <CheckCircle2 className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#16A34A] dark:text-[#22C55E]" />
                                      )}
                                      {uError && (
                                        <AlertCircle className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-red-600" />
                                      )}
                                    </div>
                                    {uError && unit.check.message && (
                                      <p className="max-w-[160px] text-[10px] font-bold text-red-600 dark:text-red-300">
                                        {unit.check.message}
                                      </p>
                                    )}
                                  </div>
                                </td>
                              </Fragment>
                            );
                          })}

                          {/* Opening / Current Stock */}
                          <td className="px-3 py-3">
                            {isEdit && row.isExisting ? (
                              <div
                                className="flex h-11 w-24 flex-col justify-center rounded-lg border border-slate-200 bg-slate-100/80 px-2.5 text-center dark:border-emerald-900/40 dark:bg-[#081b14]/80"
                                title="المخزون الحالي يُعدّل عبر الجرد أو المشتريات فقط"
                              >
                                <span className="text-xs font-bold text-ink tabular-nums dark:text-slate-100">
                                  {formatArNumber(row.openingStock)}
                                </span>
                                <span className="text-[9px] font-semibold text-slate-400">
                                  {baseUnitName} • محمي
                                </span>
                              </div>
                            ) : (
                              <DecimalInput
                                value={row.openingStock}
                                aria-label={`الرصيد الافتتاحي - ${row.label}`}
                                onChange={(val) => updateRowOpeningStock(row.key, val)}
                                className="h-11 w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                              />
                            )}
                          </td>

                          {/* Expand all 5 prices button */}
                          <td className="px-3 py-3 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedRowKeys((prev) => ({
                                  ...prev,
                                  [row.key]: !prev[row.key],
                                }))
                              }
                              className={`inline-flex h-10 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                                isExpanded
                                  ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#22C55E] dark:bg-[#22C55E] dark:text-[#081b14]"
                                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200"
                              }`}
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                              <span>التفاصيل</span>
                              {hasRowOverrides && (
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    isExpanded
                                      ? "bg-white dark:bg-[#081b14]"
                                      : "bg-[#16A34A] dark:bg-[#22C55E]"
                                  }`}
                                  title="يحتوي هذا الصنف على تخصيصات (صورة / حد أدنى / باركودات بديلة)"
                                />
                              )}
                            </button>
                          </td>

                          {/* Delete row */}
                          <td className="px-3 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEdit) {
                                  trashedRowKeysRef.current.add(row.key);
                                }
                                setMatrixRows((prev) =>
                                  applyLocalDuplicateFlags(
                                    prev.filter((r) => r.key !== row.key),
                                  ),
                                );
                              }}
                              disabled={matrixRows.length <= 1}
                              title="حذف هذا التركيب من المصفوفة"
                              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-red-400 disabled:opacity-40 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr
                            className="bg-slate-50/90 dark:bg-[#081b14]/70"
                          >
                            <td colSpan={totalColSpan} className="px-4 py-4">
                              <div className="sticky start-0 max-w-[min(100%,calc(100vw-4rem))] space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="text-xs font-bold text-[#0F4C3A] dark:text-[#22C55E]">
                                    تعديل تفاصيل وأسعار «{row.label}»
                                  </div>
                                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    الباركودات البديلة، هامش الربح، الحد الأدنى للمخزون، وصورة مخصصة للطعم
                                  </span>
                                </div>

                                {/* SKU-level metadata bar: min stock override & custom flavor image */}
                                <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-3 md:grid-cols-2 dark:border-emerald-900/50 dark:bg-[#0e261d]">
                                  <div>
                                    <label className="mb-1 block text-[11px] font-bold text-ink dark:text-slate-200">
                                      الحد الأدنى للمخزون لهذا الصنف (اختياري)
                                    </label>
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="number"
                                        min={0}
                                        step="any"
                                        value={row.minStockLevel === null ? "" : row.minStockLevel}
                                        placeholder={`افتراضي العائلة: ${defaultMinStockLevel}`}
                                        onChange={(e) => {
                                          const raw = e.target.value;
                                          updateRowMeta(row.key, {
                                            minStockLevel:
                                              raw === "" ? null : Math.max(0, Number(raw) || 0),
                                          });
                                        }}
                                        className="h-10 w-full rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                      />
                                      {row.minStockLevel !== null && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateRowMeta(row.key, { minStockLevel: null })
                                          }
                                          className="inline-flex h-10 shrink-0 items-center justify-center rounded-md border border-slate-200 px-2.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 dark:border-emerald-900/60 dark:text-slate-300 dark:hover:bg-[#133327]"
                                          title="استخدام القيمة الافتراضية للعائلة"
                                        >
                                          افتراضي
                                        </button>
                                      )}
                                    </div>
                                    <p className="mt-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                      اتركه فارغاً لتطبيق الحد الأدنى الافتراضي للعائلة ({formatArNumber(defaultMinStockLevel)} {baseUnitName}).
                                    </p>
                                  </div>

                                  <div
                                    onDragOver={(e) => {
                                      e.preventDefault();
                                      if (draggingRowKey !== row.key) setDraggingRowKey(row.key);
                                    }}
                                    onDragLeave={(e) => {
                                      e.preventDefault();
                                      if (draggingRowKey === row.key) setDraggingRowKey(null);
                                    }}
                                    onDrop={(e) => handleRowImageDrop(row.key, e)}
                                    className={`rounded-lg border border-dashed p-2.5 transition-colors ${
                                      draggingRowKey === row.key
                                        ? "border-[#22C55E] bg-emerald-50/70 dark:bg-[#133327]"
                                        : "border-slate-300 bg-slate-50/60 dark:border-emerald-900/60 dark:bg-[#081b14]/60"
                                    }`}
                                  >
                                    <div className="mb-1.5 flex items-center justify-between gap-2">
                                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink dark:text-slate-200">
                                        <ImagePlus className="h-3.5 w-3.5 text-[#0F4C3A] dark:text-[#22C55E]" />
                                        صورة مخصصة لـ «{row.label}»
                                      </span>
                                      {row.customImageUrl && (
                                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#4ADE80]">
                                          {isLocalMediaUrl(row.customImageUrl)
                                            ? "محفوظة محلياً"
                                            : "رابط خارجي"}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2.5">
                                      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white dark:border-emerald-900/60 dark:bg-[#0e261d]">
                                        {row.customImageUrl ? (
                                          <img
                                            src={resolveMediaPreviewUrl(row.customImageUrl) ?? row.customImageUrl}
                                            alt={row.label}
                                            className="h-full w-full object-cover"
                                          />
                                        ) : (
                                          <ImagePlus className="h-5 w-5 text-slate-400" />
                                        )}
                                      </div>

                                      <div className="flex min-w-[180px] flex-1 flex-col gap-1.5">
                                        <div className="flex items-center gap-1.5">
                                          <input
                                            type="url"
                                            dir="ltr"
                                            value={rowImageUrlDraft[row.key] ?? ""}
                                            placeholder="الصق رابط صورة خارجي أو اسحب ملفاً..."
                                            onChange={(e) =>
                                              setRowImageUrlDraft((prev) => ({
                                                ...prev,
                                                [row.key]: e.target.value,
                                              }))
                                            }
                                            onKeyDown={(e) => {
                                              if (e.key === "Enter") {
                                                e.preventDefault();
                                                void handleImportRowImageUrl(
                                                  row.key,
                                                  rowImageUrlDraft[row.key] ?? "",
                                                );
                                              }
                                            }}
                                            className="h-9 flex-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-ink outline-none focus-visible:border-[#0F4C3A] dark:border-emerald-900/60 dark:bg-[#0e261d] dark:text-slate-100"
                                          />
                                          <button
                                            type="button"
                                            disabled={
                                              uploadingRowKey === row.key ||
                                              !isRemoteHttpUrl(rowImageUrlDraft[row.key] ?? "")
                                            }
                                            onClick={() =>
                                              void handleImportRowImageUrl(
                                                row.key,
                                                rowImageUrlDraft[row.key] ?? "",
                                              )
                                            }
                                            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[10px] font-bold text-[#0F4C3A] hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-[#22C55E]"
                                            title="جلب الصورة وحفظها على السيرفر"
                                          >
                                            <Download className="h-3.5 w-3.5" />
                                            <span>جلب</span>
                                          </button>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-[#0F4C3A] px-2.5 text-[10px] font-bold text-white hover:bg-[#0c3f30]">
                                            {uploadingRowKey === row.key ? (
                                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                              <UploadCloud className="h-3.5 w-3.5" />
                                            )}
                                            <span>رفع صورة</span>
                                            <input
                                              type="file"
                                              accept="image/*"
                                              className="hidden"
                                              onChange={(e) => {
                                                const f = e.target.files?.[0] ?? null;
                                                e.target.value = "";
                                                void handleUploadRowImage(row.key, f);
                                              }}
                                            />
                                          </label>
                                          {row.customImageUrl && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                updateRowMeta(row.key, { customImageUrl: "" })
                                              }
                                              className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 text-[10px] font-bold text-red-700 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                                            >
                                              <X className="h-3 w-3" />
                                              <span>إزالة</span>
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                    <p className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                                      اتركها فارغة لوراثة صور العائلة تلقائياً.
                                    </p>
                                  </div>
                                </div>

                                {row.units.map((u) => {
                                  const uLabel =
                                    u.unitName.trim() ||
                                    (u.unitType === "base" ? baseUnitName : "وحدة");
                                  const unitMargin = computeProfitMargin(
                                    u.sellingPrice,
                                    u.purchasePrice,
                                  );
                                  return (
                                    <div
                                      key={`${row.key}-det-${u.unitId}`}
                                      className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-emerald-900/50 dark:bg-[#0e261d]"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                          {u.unitType === "large" ? (
                                            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-ink dark:text-slate-100">
                                              <input
                                                type="checkbox"
                                                checked={u.enabled}
                                                onChange={(e) =>
                                                  updateRowUnitField(
                                                    row.key,
                                                    u.unitId,
                                                    "enabled",
                                                    e.target.checked,
                                                  )
                                                }
                                                className="h-4 w-4 rounded accent-[#0F4C3A]"
                                              />
                                              <span>
                                                {uLabel} (معامل {u.factor})
                                              </span>
                                            </label>
                                          ) : (
                                            <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#4ADE80]">
                                              الوحدة الأساسية: {uLabel}
                                            </span>
                                          )}
                                          {u.enabled && u.purchasePrice > 0 && (
                                            <span
                                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                                                unitMargin.profit >= 0
                                                  ? "bg-emerald-50 text-emerald-700 dark:bg-[#22C55E]/15 dark:text-[#4ADE80]"
                                                  : "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                                              }`}
                                            >
                                              هامش الربح: {unitMargin.profit >= 0 ? "+" : ""}
                                              {unitMargin.profit} {symbol} (
                                              {unitMargin.percent >= 0 ? "+" : ""}
                                              {unitMargin.percent}%)
                                            </span>
                                          )}
                                        </div>
                                        {u.unitType === "large" && u.enabled && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              applyReverseCalcOnRow(row.key, u.unitId)
                                            }
                                            className="inline-flex h-8 items-center gap-1 rounded-md bg-[#0F4C3A] px-2.5 text-[11px] font-bold text-white hover:bg-[#0c3f30]"
                                          >
                                            <Calculator className="h-3 w-3" />
                                            <span>
                                              احسب سعر {baseUnitName} من {uLabel}
                                            </span>
                                          </button>
                                        )}
                                      </div>

                                      {u.enabled && (
                                        <>
                                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                                            <div>
                                              <label className="mb-1 block text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                                شراء ({symbol})
                                              </label>
                                              <DecimalInput
                                                value={u.purchasePrice}
                                                onChange={(val) =>
                                                  updateRowUnitField(
                                                    row.key,
                                                    u.unitId,
                                                    "purchasePrice",
                                                    val,
                                                  )
                                                }
                                                className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-ink dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                              />
                                            </div>
                                            <div>
                                              <label className="mb-1 block text-[10px] font-bold text-[#0F4C3A] dark:text-[#22C55E]">
                                                بيع ({symbol})
                                              </label>
                                              <DecimalInput
                                                value={u.sellingPrice}
                                                onChange={(val) =>
                                                  updateRowUnitField(
                                                    row.key,
                                                    u.unitId,
                                                    "sellingPrice",
                                                    val,
                                                  )
                                                }
                                                className="h-9 w-full rounded-md border border-[#0F4C3A]/40 bg-emerald-50/40 px-2 text-xs font-bold text-ink dark:border-[#22C55E]/50 dark:bg-[#133327] dark:text-white"
                                              />
                                            </div>
                                            <div>
                                              <label className="mb-1 block text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                                نص جملة ({symbol})
                                              </label>
                                              <DecimalInput
                                                value={u.halfWholesalePrice}
                                                onChange={(val) =>
                                                  updateRowUnitField(
                                                    row.key,
                                                    u.unitId,
                                                    "halfWholesalePrice",
                                                    val,
                                                  )
                                                }
                                                className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-ink dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                              />
                                            </div>
                                            <div>
                                              <label className="mb-1 block text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                                جملة ({symbol})
                                              </label>
                                              <DecimalInput
                                                value={u.wholesalePrice}
                                                onChange={(val) =>
                                                  updateRowUnitField(
                                                    row.key,
                                                    u.unitId,
                                                    "wholesalePrice",
                                                    val,
                                                  )
                                                }
                                                className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-ink dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                              />
                                            </div>
                                            <div>
                                              <label className="mb-1 block text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                                أقل سعر ({symbol})
                                              </label>
                                              <DecimalInput
                                                value={u.minPrice}
                                                onChange={(val) =>
                                                  updateRowUnitField(
                                                    row.key,
                                                    u.unitId,
                                                    "minPrice",
                                                    val,
                                                  )
                                                }
                                                className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-red-600 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-red-300"
                                              />
                                            </div>
                                          </div>

                                          <div className="border-t border-slate-200/80 pt-2.5 dark:border-emerald-900/40">
                                            <div className="mb-1.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                              الباركود الأساسي والباركودات البديلة لـ {uLabel}
                                            </div>
                                            <UnitBarcodesControl
                                              unitId={u.dbUnitId ?? null}
                                              primaryBarcode={u.barcode}
                                              onPrimaryChange={(val) =>
                                                updateRowUnitField(
                                                  row.key,
                                                  u.unitId,
                                                  "barcode",
                                                  val,
                                                )
                                              }
                                              barcodes={u.barcodes}
                                              onBarcodesChange={(nextBarcodes) =>
                                                updateRowUnitBarcodes(
                                                  row.key,
                                                  u.unitId,
                                                  nextBarcodes,
                                                )
                                              }
                                              defaultType={
                                                u.unitType === "base"
                                                  ? "manufacturer"
                                                  : "carton"
                                              }
                                              placeholder={`امسح باركود ${uLabel}...`}
                                            />
                                          </div>
                                        </>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Navigation Footer */}
      <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 p-4 shadow-md backdrop-blur-sm dark:border-emerald-900/50 dark:bg-[#0e261d]/95">
        <div className="flex items-center gap-2">
          {onCancel && step === 1 && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-12 items-center justify-center rounded-lg border border-slate-200 bg-white px-5 text-xs font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200"
            >
              إلغاء
            </button>
          )}
          {step > 1 && (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as 1 | 2 | 3 | 4)}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-5 text-xs font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200"
            >
              <ArrowRight className="h-4 w-4" />
              <span>السابق</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {step === 3 && matrixRows.length > 0 && (
            <button
              type="button"
              onClick={() => {
                handleApplyRules();
                setStep(4);
              }}
              className={`inline-flex h-12 items-center justify-center gap-2 rounded-lg border px-4 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E] ${
                rulesDirty
                  ? "border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/70 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-950/80"
                  : "border-slate-200 bg-white text-[#0F4C3A] hover:bg-emerald-50 dark:border-emerald-900/50 dark:bg-[#133327] dark:text-[#4ADE80] dark:hover:bg-[#184031]"
              }`}
            >
              <Sparkles className="h-4 w-4" />
              <span>تطبيق قواعد الأسعار</span>
            </button>
          )}
          {isEdit && step < 4 && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || conflictCount > 0 || matrixRows.length === 0}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-[#0F4C3A] bg-emerald-50 px-5 text-xs font-bold text-[#0F4C3A] transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#22C55E]/70 dark:bg-[#133327] dark:text-[#4ADE80] dark:hover:bg-[#184031]"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>{isSubmitting ? "جاري الحفظ..." : "حفظ التعديلات"}</span>
            </button>
          )}
          {step < 4 ? (
            <button
              type="button"
              onClick={() => goToStep((step + 1) as 1 | 2 | 3 | 4)}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#0F4C3A] px-6 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0c3f30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
            >
              <span>
                {step === 3 ? "التالي: جدول المصفوفة والسكانر" : "التالي"}
              </span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || conflictCount > 0 || matrixRows.length === 0}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#0F4C3A] px-7 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0c3f30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>
                {isSubmitting
                  ? isEdit
                    ? "جاري حفظ التعديلات..."
                    : "جاري إنشاء العائلة والأصناف..."
                  : isEdit
                    ? `حفظ التعديلات (${formatArNumber(matrixRows.length)} أصناف)`
                    : `حفظ العائلة (${formatArNumber(matrixRows.length)} أصناف)`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Edit Mode Deactivate / Unlink Modal */}
      {isEdit && deactivateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="تعطيل أو فصل عائلة المنتجات"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-emerald-900/60 dark:bg-[#0e261d]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                  <PowerOff className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-ink dark:text-white">
                    تعطيل أو فصل العائلة
                  </h3>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeactivateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#133327] dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <label
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                  deactivateUnlink
                    ? "border-[#0F4C3A] bg-emerald-50/70 dark:border-[#22C55E]/70 dark:bg-[#133327]"
                    : "border-slate-200 bg-slate-50 dark:border-emerald-900/40 dark:bg-[#081b14]"
                }`}
              >
                <input
                  type="radio"
                  name="deactivate-mode"
                  checked={deactivateUnlink}
                  onChange={() => setDeactivateUnlink(true)}
                  className="mt-0.5 h-4 w-4 accent-[#0F4C3A]"
                />
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-ink dark:text-white">
                    <Unlink className="h-3.5 w-3.5 text-[#0F4C3A] dark:text-[#22C55E]" />
                    <span>تعطيل العائلة وفصل الأصناف كمنتجات مستقلة</span>
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    تبقى جميع الأصناف نشطة وقابلة للبيع بمفردها دون فقدان أي فواتير أو مخزون.
                  </p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                  !deactivateUnlink
                    ? "border-red-500 bg-red-50/70 dark:border-red-500/70 dark:bg-red-950/30"
                    : "border-slate-200 bg-slate-50 dark:border-emerald-900/40 dark:bg-[#081b14]"
                }`}
              >
                <input
                  type="radio"
                  name="deactivate-mode"
                  checked={!deactivateUnlink}
                  onChange={() => setDeactivateUnlink(false)}
                  className="mt-0.5 h-4 w-4 accent-red-600"
                />
                <div>
                  <div className="font-bold text-red-700 dark:text-red-300">
                    تعطيل العائلة وجميع أصنافها معاً
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    تُخفى العائلة وأصنافها من المتجر ونقطة البيع مع الاحتفاظ بتاريخ الفواتير.
                  </p>
                </div>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeactivateOpen(false)}
                disabled={deactivating}
                className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleDeactivateFamily}
                disabled={deactivating}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-red-600 px-5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deactivating && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>تأكيد التنفيذ</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
