"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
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

interface EditableUnit {
  localId: string;
  id?: number | null;
  name: string;
  unitType: "base" | "large";
  parentUnitName: string | null;
  factor: number;
  barcode: string;
  barcodes: UnitBarcodeItem[];
  isDefaultSale: boolean;
  isDefaultPurchase: boolean;
  showInStore: boolean;
  purchasePrice: number;
  sellingPrice: number;
  halfWholesalePrice: number;
  wholesalePrice: number;
  minPrice: number;
}

interface EditableSku {
  localId: string;
  id: number | null; // null = new variant
  isNew: boolean;
  removed: boolean;
  name: string;
  sku: string;
  pairMap: Record<number, number>; // attribute_id -> attribute_value_id
  stockQuantity: number; // read-only for existing, opening stock for new
  isActive: boolean;
  showInStore: boolean;
  isTaxable: boolean;
  units: EditableUnit[];
}

interface FamilyApiResponse {
  id: number;
  name: string;
  name_en?: string | null;
  slug?: string;
  description?: string | null;
  category_id?: number | null;
  brand_id?: number | null;
  brand?: { id: number; name: string; name_en?: string | null; logo_url?: string | null } | null;
  primary_image_url?: string | null;
  is_taxable?: boolean;
  show_in_store?: boolean;
  allow_online_order?: boolean;
  is_active?: boolean;
  axes?: Array<{
    id: number;
    name: string;
    code: string;
    sort_order?: number;
    values: AttributeValue[];
  }>;
  members?: Array<{
    id: number;
    name: string;
    sku?: string | null;
    barcode?: string | null;
    unit?: string | null;
    stock_quantity?: number;
    is_active?: boolean;
    show_in_store?: boolean;
    is_taxable?: boolean;
    purchase_price?: number;
    selling_price?: number;
    half_wholesale_price?: number | null;
    wholesale_price?: number | null;
    min_price?: number | null;
    attribute_values?: Array<{
      attribute_id: number;
      attribute_value_id: number;
      attribute_name?: string;
      value: string;
    }>;
    units?: Array<{
      id?: number | null;
      name: string;
      unit_type?: string;
      parent_unit_name?: string | null;
      factor?: number;
      barcode?: string | null;
      barcodes?: Array<{
        id?: number | null;
        barcode: string;
        type?: string;
        is_primary?: boolean;
      }>;
      is_default_sale?: boolean;
      is_default_purchase?: boolean;
      show_in_store?: boolean;
      purchase_price?: number;
      selling_price?: number;
      half_wholesale_price?: number | null;
      wholesale_price?: number | null;
      min_price?: number | null;
    }>;
  }>;
}

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function computeSignature(pairMap: Record<number, number>): string {
  const keys = Object.keys(pairMap)
    .map(Number)
    .filter((aid) => aid > 0 && (pairMap[aid] ?? 0) > 0)
    .sort((a, b) => a - b);
  return keys.map((aid) => `${aid}:${pairMap[aid]}`).join("|");
}

function cloneUnitsAsTemplate(sourceUnits: EditableUnit[]): EditableUnit[] {
  if (sourceUnits.length === 0) {
    return [
      {
        localId: makeLocalId("unit"),
        id: null,
        name: "قطعة",
        unitType: "base",
        parentUnitName: null,
        factor: 1,
        barcode: "",
        barcodes: [],
        isDefaultSale: true,
        isDefaultPurchase: true,
        showInStore: true,
        purchasePrice: 0,
        sellingPrice: 0,
        halfWholesalePrice: 0,
        wholesalePrice: 0,
        minPrice: 0,
      },
    ];
  }

  return sourceUnits.map((u) => ({
    ...u,
    localId: makeLocalId("unit"),
    id: null,
    barcode: "",
    barcodes: [],
  }));
}

function hydrateFamilyMembers(family: FamilyApiResponse): EditableSku[] {
  const members = Array.isArray(family.members) ? family.members : [];
  return members.map((m) => {
    const pairMap: Record<number, number> = {};
    for (const av of m.attribute_values ?? []) {
      if (av.attribute_id > 0 && av.attribute_value_id > 0) {
        pairMap[av.attribute_id] = av.attribute_value_id;
      }
    }

    const rawUnits = Array.isArray(m.units) ? m.units : [];
    const units: EditableUnit[] =
      rawUnits.length > 0
        ? rawUnits.map((u, idx) => {
            const barcodes: UnitBarcodeItem[] = Array.isArray(u.barcodes)
              ? u.barcodes
                  .filter((b) => Boolean(b?.barcode))
                  .map((b) => ({
                    barcode: String(b.barcode),
                    type:
                      b.type === "carton" || b.type === "internal" || b.type === "alias"
                        ? b.type
                        : "manufacturer",
                    is_primary: Boolean(b.is_primary),
                  }))
              : [];
            const primaryBarcode =
              String(u.barcode ?? "") ||
              barcodes.find((b) => b.is_primary)?.barcode ||
              barcodes[0]?.barcode ||
              "";
            return {
              localId: makeLocalId(`u-${idx}`),
              id: u.id != null ? Number(u.id) : null,
              name: String(u.name || m.unit || "قطعة"),
              unitType: u.unit_type === "large" ? "large" : "base",
              parentUnitName: u.parent_unit_name ?? null,
              factor: u.unit_type === "large" ? Math.max(0.0001, Number(u.factor ?? 1)) : 1,
              barcode: primaryBarcode,
              barcodes,
              isDefaultSale: Boolean(u.is_default_sale),
              isDefaultPurchase: Boolean(u.is_default_purchase),
              showInStore: u.show_in_store !== false,
              purchasePrice: Number(u.purchase_price ?? 0),
              sellingPrice: Number(u.selling_price ?? 0),
              halfWholesalePrice: Number(u.half_wholesale_price ?? 0),
              wholesalePrice: Number(u.wholesale_price ?? 0),
              minPrice: Number(u.min_price ?? 0),
            };
          })
        : [
            {
              localId: makeLocalId("u-base"),
              id: null,
              name: String(m.unit || "قطعة"),
              unitType: "base",
              parentUnitName: null,
              factor: 1,
              barcode: String(m.barcode ?? ""),
              barcodes: m.barcode
                ? [{ barcode: String(m.barcode), type: "manufacturer", is_primary: true }]
                : [],
              isDefaultSale: true,
              isDefaultPurchase: true,
              showInStore: true,
              purchasePrice: Number(m.purchase_price ?? 0),
              sellingPrice: Number(m.selling_price ?? 0),
              halfWholesalePrice: Number(m.half_wholesale_price ?? 0),
              wholesalePrice: Number(m.wholesale_price ?? 0),
              minPrice: Number(m.min_price ?? 0),
            },
          ];

    // Ensure at least one default sale and purchase unit per SKU
    if (!units.some((u) => u.isDefaultSale)) units[0].isDefaultSale = true;
    if (!units.some((u) => u.isDefaultPurchase)) units[0].isDefaultPurchase = true;

    return {
      localId: `sku-${m.id}`,
      id: Number(m.id),
      isNew: false,
      removed: false,
      name: String(m.name || ""),
      sku: String(m.sku ?? ""),
      pairMap,
      stockQuantity: Number(m.stock_quantity ?? 0),
      isActive: m.is_active !== false,
      showInStore: m.show_in_store !== false,
      isTaxable: m.is_taxable !== false,
      units,
    };
  });
}

function extractApiErrorMessage(json: Record<string, unknown> | null, fallback: string): string {
  if (!json) return fallback;
  const errors = json.errors;
  if (errors && typeof errors === "object") {
    const firstList = Object.values(errors as Record<string, unknown>)[0];
    if (Array.isArray(firstList) && typeof firstList[0] === "string") {
      return firstList[0];
    }
  }
  if (typeof json.message === "string" && json.message.trim()) {
    return json.message;
  }
  return fallback;
}

function buildBarcodePayload(unit: EditableUnit): {
  barcode: string | null;
  barcodes: Array<{ barcode: string; type: string; is_primary: boolean }>;
} {
  const seen = new Set<string>();
  const list: Array<{ barcode: string; type: string; is_primary: boolean }> = [];
  const main = unit.barcode.trim();

  if (main) {
    seen.add(main);
    const existing = unit.barcodes.find((b) => b.barcode.trim() === main);
    list.push({
      barcode: main,
      type: existing?.type ?? (unit.unitType === "large" ? "carton" : "manufacturer"),
      is_primary: true,
    });
  }

  for (const entry of unit.barcodes) {
    const code = entry.barcode.trim();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    list.push({
      barcode: code,
      type: entry.type || (unit.unitType === "large" ? "carton" : "manufacturer"),
      is_primary: list.length === 0,
    });
  }

  return {
    barcode: main || list[0]?.barcode || null,
    barcodes: list,
  };
}

export default function ProductFamilyEditor({ familyId }: { familyId: string }) {
  const router = useRouter();
  const { symbol: currencySymbol } = useStoreCurrency();

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // Reference lists
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [allAttributes, setAllAttributes] = useState<ProductAttribute[]>([]);

  // Family header fields
  const [familyMeta, setFamilyMeta] = useState<FamilyApiResponse | null>(null);
  const [name, setName] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [brandId, setBrandId] = useState<number | null>(null);
  const [brandName, setBrandName] = useState("");
  const [isTaxable, setIsTaxable] = useState(true);
  const [showInStore, setShowInStore] = useState(true);
  const [allowOnlineOrder, setAllowOnlineOrder] = useState(true);
  const [isActive, setIsActive] = useState(true);

  // Axes & SKUs
  const [axisIds, setAxisIds] = useState<number[]>([]);
  const [skus, setSkus] = useState<EditableSku[]>([]);
  const [expandedSkuIds, setExpandedSkuIds] = useState<Record<string, boolean>>({});
  const [skuSearch, setSkuSearch] = useState("");

  // Quick add attribute value
  const [newValueByAttr, setNewValueByAttr] = useState<Record<number, string>>({});
  const [addingValueAttrId, setAddingValueAttrId] = useState<number | null>(null);

  // Add new axis to family
  const [selectedNewAxisId, setSelectedNewAxisId] = useState<string>("");
  const [newAxisName, setNewAxisName] = useState("");
  const [isCreatingAxis, setIsCreatingAxis] = useState(false);

  // Add new variant modal/drawer
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newSkuPairs, setNewSkuPairs] = useState<Record<number, number>>({});
  const [newSkuName, setNewSkuName] = useState("");
  const [newSkuOpeningStock, setNewSkuOpeningStock] = useState(0);
  const [newSkuUnits, setNewSkuUnits] = useState<EditableUnit[]>([]);
  const [addModalError, setAddModalError] = useState<string | null>(null);

  // Generate missing combinations state
  const [selectedGenValuesByAttr, setSelectedGenValuesByAttr] = useState<Record<number, number[]>>({});
  const [showGenerator, setShowGenerator] = useState(false);

  // Deactivate/Delete family confirmation modal
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeletingFamily, setIsDeletingFamily] = useState(false);

  const hydrateFromFamily = useCallback((fam: FamilyApiResponse) => {
    setFamilyMeta(fam);
    setName(fam.name || "");
    setNameEn(fam.name_en || "");
    setDescription(fam.description || "");
    setCategoryId(fam.category_id != null ? String(fam.category_id) : "");
    setBrandId(fam.brand_id ?? null);
    setBrandName(fam.brand?.name ?? "");
    setIsTaxable(fam.is_taxable !== false);
    setShowInStore(fam.show_in_store !== false);
    setAllowOnlineOrder(fam.allow_online_order !== false);
    setIsActive(fam.is_active !== false);

    const hydratedSkus = hydrateFamilyMembers(fam);
    setSkus(hydratedSkus);

    const nextAxisIds = (fam.axes ?? []).map((a) => Number(a.id)).filter((id) => id > 0);
    if (nextAxisIds.length === 0) {
      const inferred = new Set<number>();
      for (const s of hydratedSkus) {
        for (const aid of Object.keys(s.pairMap)) inferred.add(Number(aid));
      }
      setAxisIds(Array.from(inferred));
    } else {
      setAxisIds(nextAxisIds);
    }

    // Seed generator selection with values currently used in the family
    const usedByAttr: Record<number, number[]> = {};
    for (const s of hydratedSkus) {
      for (const [aidStr, vid] of Object.entries(s.pairMap)) {
        const aid = Number(aidStr);
        if (!usedByAttr[aid]) usedByAttr[aid] = [];
        if (!usedByAttr[aid].includes(vid)) usedByAttr[aid].push(vid);
      }
    }
    setSelectedGenValuesByAttr(usedByAttr);

    // Keep first SKU expanded if few items
    if (hydratedSkus.length <= 3) {
      const initialExpanded: Record<string, boolean> = {};
      for (const s of hydratedSkus) initialExpanded[s.localId] = true;
      setExpandedSkuIds(initialExpanded);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [famRes, catRes, attrRes] = await Promise.all([
        authFetch(`/api/product-families/${familyId}`),
        authFetch("/api/categories"),
        authFetch("/api/product-attributes"),
      ]);

      if (!famRes.ok) {
        const errJson = (await famRes.json().catch(() => null)) as Record<string, unknown> | null;
        throw new Error(extractApiErrorMessage(errJson, "تعذر تحميل بيانات عائلة المنتج."));
      }

      const famJson = (await famRes.json()) as { data?: FamilyApiResponse };
      if (!famJson?.data) {
        throw new Error("العائلة غير موجودة أو تم حذفها.");
      }

      if (catRes.ok) {
        const catJson = (await catRes.json().catch(() => null)) as { data?: ApiCategory[] | { data?: ApiCategory[] } } | null;
        const rawCats = Array.isArray(catJson?.data)
          ? catJson.data
          : Array.isArray(catJson?.data?.data)
            ? catJson.data.data
            : [];
        setCategories(rawCats);
      }

      if (attrRes.ok) {
        const attrJson = (await attrRes.json().catch(() => null)) as { data?: ProductAttribute[] } | null;
        setAllAttributes(Array.isArray(attrJson?.data) ? attrJson.data : []);
      }

      hydrateFromFamily(famJson.data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "حدث خطأ أثناء تحميل بيانات العائلة.");
    } finally {
      setIsLoading(false);
    }
  }, [familyId, hydrateFromFamily]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  const activeAxes = useMemo<ProductAttribute[]>(() => {
    return axisIds.map((aid) => {
      const fromAll = allAttributes.find((a) => a.id === aid);
      if (fromAll) return fromAll;
      const fromFamily = familyMeta?.axes?.find((a) => a.id === aid);
      return {
        id: aid,
        name: fromFamily?.name ?? `خاصية #${aid}`,
        code: fromFamily?.code ?? `attr_${aid}`,
        values: fromFamily?.values ?? [],
      };
    });
  }, [axisIds, allAttributes, familyMeta]);

  const availableUnusedAttributes = useMemo(
    () => allAttributes.filter((a) => !axisIds.includes(a.id)),
    [allAttributes, axisIds]
  );

  const valueLabelMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const attr of allAttributes) {
      for (const v of attr.values ?? []) {
        map.set(v.id, v.value);
      }
    }
    for (const ax of familyMeta?.axes ?? []) {
      for (const v of ax.values ?? []) {
        if (!map.has(v.id)) map.set(v.id, v.value);
      }
    }
    return map;
  }, [allAttributes, familyMeta]);

  const formatVariantLabel = useCallback(
    (pairMap: Record<number, number>): string => {
      const parts = axisIds
        .map((aid) => {
          const vid = pairMap[aid];
          return vid ? valueLabelMap.get(vid) ?? `#${vid}` : null;
        })
        .filter((x): x is string => Boolean(x));
      return parts.join(" - ");
    },
    [axisIds, valueLabelMap]
  );

  const keptSkus = useMemo(() => skus.filter((s) => !s.removed), [skus]);
  const newSkusCount = useMemo(() => keptSkus.filter((s) => s.isNew).length, [keptSkus]);
  const removedSkusCount = useMemo(() => skus.filter((s) => s.removed && !s.isNew).length, [skus]);

  const filteredSkus = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    if (!q) return skus;
    return skus.filter((s) => {
      if (s.name.toLowerCase().includes(q)) return true;
      if (s.sku.toLowerCase().includes(q)) return true;
      if (formatVariantLabel(s.pairMap).toLowerCase().includes(q)) return true;
      return s.units.some(
        (u) =>
          u.barcode.toLowerCase().includes(q) ||
          u.barcodes.some((b) => b.barcode.toLowerCase().includes(q))
      );
    });
  }, [skus, skuSearch, formatVariantLabel]);

  const handleAddAttributeValue = async (attributeId: number) => {
    const raw = (newValueByAttr[attributeId] ?? "").trim();
    if (!raw) return;
    setAddingValueAttrId(attributeId);
    setSaveError(null);
    try {
      const res = await authFetch(`/api/product-attributes/${attributeId}/values`, {
        method: "POST",
        body: JSON.stringify({ value: raw }),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, "تعذر إضافة القيمة الجديدة."));
      }
      const created = json?.data as AttributeValue | undefined;
      if (created) {
        setAllAttributes((prev) =>
          prev.map((a) =>
            a.id === attributeId
              ? { ...a, values: [...(a.values ?? []), created] }
              : a
          )
        );
        setSelectedGenValuesByAttr((prev) => ({
          ...prev,
          [attributeId]: Array.from(new Set([...(prev[attributeId] ?? []), created.id])),
        }));
      }
      setNewValueByAttr((prev) => ({ ...prev, [attributeId]: "" }));
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "تعذر إضافة القيمة الجديدة.");
    } finally {
      setAddingValueAttrId(null);
    }
  };

  const handleAttachExistingAxis = () => {
    const aid = Number(selectedNewAxisId);
    if (!aid || axisIds.includes(aid)) return;
    setAxisIds((prev) => [...prev, aid]);
    setSelectedNewAxisId("");
  };

  const handleCreateAndAttachAxis = async () => {
    const trimmed = newAxisName.trim();
    if (!trimmed) return;
    setIsCreatingAxis(true);
    setSaveError(null);
    try {
      const res = await authFetch("/api/product-attributes", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, "تعذر إنشاء الخاصية الجديدة."));
      }
      const created = json?.data as ProductAttribute | undefined;
      if (created) {
        setAllAttributes((prev) => [...prev, { ...created, values: created.values ?? [] }]);
        setAxisIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
      }
      setNewAxisName("");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "تعذر إنشاء الخاصية الجديدة.");
    } finally {
      setIsCreatingAxis(false);
    }
  };

  const openAddVariantModal = () => {
    setAddModalError(null);
    const initialPairs: Record<number, number> = {};
    for (const axis of activeAxes) {
      const firstVal = axis.values[0];
      if (firstVal) initialPairs[axis.id] = firstVal.id;
    }
    setNewSkuPairs(initialPairs);
    const labelParts = activeAxes
      .map((axis) => axis.values[0]?.value)
      .filter((v): v is string => Boolean(v));
    setNewSkuName(labelParts.length > 0 ? `${name.trim()} - ${labelParts.join(" - ")}` : name.trim());
    setNewSkuOpeningStock(0);
    const templateSource = keptSkus[0]?.units ?? [];
    setNewSkuUnits(cloneUnitsAsTemplate(templateSource));
    setIsAddModalOpen(true);
  };

  const handleConfirmAddVariant = () => {
    setAddModalError(null);
    for (const axis of activeAxes) {
      if (!newSkuPairs[axis.id]) {
        setAddModalError(`يرجى اختيار قيمة للخاصية «${axis.name}».`);
        return;
      }
    }
    const sig = computeSignature(newSkuPairs);
    if (!sig) {
      setAddModalError("يجب تحديد قيمة خاصية واحدة على الأقل للمتغير الجديد.");
      return;
    }
    const duplicate = keptSkus.find((s) => computeSignature(s.pairMap) === sig);
    if (duplicate) {
      setAddModalError(`توجد تركيبة مطابقة بالفعل داخل العائلة (${duplicate.name}).`);
      return;
    }
    const cleanedUnits = newSkuUnits.filter((u) => u.name.trim().length > 0);
    if (cleanedUnits.length === 0) {
      setAddModalError("يجب إضافة وحدة واحدة على الأقل للمتغير الجديد.");
      return;
    }

    const label = formatVariantLabel(newSkuPairs);
    const localId = makeLocalId("new-sku");
    const newEntry: EditableSku = {
      localId,
      id: null,
      isNew: true,
      removed: false,
      name: newSkuName.trim() || `${name.trim()} - ${label}`,
      sku: "",
      pairMap: { ...newSkuPairs },
      stockQuantity: Math.max(0, Number(newSkuOpeningStock) || 0),
      isActive: true,
      showInStore,
      isTaxable,
      units: cleanedUnits,
    };

    setSkus((prev) => [newEntry, ...prev]);
    setExpandedSkuIds((prev) => ({ ...prev, [localId]: true }));
    setIsAddModalOpen(false);
    setSaveSuccess(null);
  };

  const handleGenerateMissingCombinations = () => {
    if (activeAxes.length === 0) {
      setSaveError("لا توجد خصائص محددة للعائلة.");
      return;
    }
    const lists = activeAxes.map((axis) => {
      const selected = selectedGenValuesByAttr[axis.id] ?? [];
      return selected
        .filter((vid) => axis.values.some((v) => v.id === vid))
        .map((vid) => ({ aid: axis.id, vid }));
    });
    if (lists.some((l) => l.length === 0)) {
      setSaveError("يرجى تحديد قيمة واحدة على الأقل لكل خاصية قبل توليد التركيبات الناقصة.");
      return;
    }

    let combos: Array<Record<number, number>> = [{}];
    for (const axisList of lists) {
      const next: Array<Record<number, number>> = [];
      for (const prefix of combos) {
        for (const item of axisList) {
          next.push({ ...prefix, [item.aid]: item.vid });
        }
      }
      combos = next;
    }

    const existingSigs = new Set(keptSkus.map((s) => computeSignature(s.pairMap)));
    const added: EditableSku[] = [];
    const fallbackTemplate = keptSkus[0]?.units ?? [];

    for (const pairMap of combos) {
      const sig = computeSignature(pairMap);
      if (existingSigs.has(sig)) continue;
      existingSigs.add(sig);

      // Prefer template from an existing SKU sharing the largest number of attribute values
      let bestMatch: EditableSku | null = null;
      let bestScore = -1;
      for (const existing of keptSkus) {
        let score = 0;
        for (const [aidStr, vid] of Object.entries(pairMap)) {
          if (existing.pairMap[Number(aidStr)] === vid) score++;
        }
        if (score > bestScore) {
          bestScore = score;
          bestMatch = existing;
        }
      }

      const label = formatVariantLabel(pairMap);
      const localId = makeLocalId("gen-sku");
      added.push({
        localId,
        id: null,
        isNew: true,
        removed: false,
        name: `${name.trim()} - ${label}`,
        sku: "",
        pairMap,
        stockQuantity: 0,
        isActive: true,
        showInStore,
        isTaxable,
        units: cloneUnitsAsTemplate(bestMatch?.units ?? fallbackTemplate),
      });
    }

    if (added.length === 0) {
      setSaveError(null);
      setSaveSuccess("كل التركيبات المحددة موجودة بالفعل داخل العائلة.");
      return;
    }

    setSkus((prev) => [...added, ...prev]);
    setExpandedSkuIds((prev) => {
      const next = { ...prev };
      for (const item of added) next[item.localId] = true;
      return next;
    });
    setSaveError(null);
    setSaveSuccess(`تمت إضافة ${added.length} متغير جديد للمراجعة — أدخل الباركود والأسعار ثم اضغط «حفظ تعديلات العائلة».`);
  };

  const updateSku = (localId: string, patch: Partial<EditableSku>) => {
    setSkus((prev) => prev.map((s) => (s.localId === localId ? { ...s, ...patch } : s)));
  };

  const updateSkuUnit = (skuLocalId: string, unitLocalId: string, patch: Partial<EditableUnit>) => {
    setSkus((prev) =>
      prev.map((s) => {
        if (s.localId !== skuLocalId) return s;
        return {
          ...s,
          units: s.units.map((u) => {
            if (u.localId === unitLocalId) {
              return { ...u, ...patch };
            }
            if (patch.isDefaultSale) return { ...u, isDefaultSale: false };
            if (patch.isDefaultPurchase) return { ...u, isDefaultPurchase: false };
            return u;
          }),
        };
      })
    );
  };

  const addUnitToSku = (skuLocalId: string) => {
    setSkus((prev) =>
      prev.map((s) => {
        if (s.localId !== skuLocalId) return s;
        const baseUnit = s.units.find((u) => u.unitType === "base") ?? s.units[0];
        const newUnit: EditableUnit = {
          localId: makeLocalId("unit"),
          id: null,
          name: "كرتونة",
          unitType: "large",
          parentUnitName: baseUnit?.name ?? "قطعة",
          factor: 12,
          barcode: "",
          barcodes: [],
          isDefaultSale: false,
          isDefaultPurchase: false,
          showInStore: true,
          purchasePrice: baseUnit ? Number((baseUnit.purchasePrice * 12).toFixed(2)) : 0,
          sellingPrice: baseUnit ? Number((baseUnit.sellingPrice * 12).toFixed(2)) : 0,
          halfWholesalePrice: 0,
          wholesalePrice: 0,
          minPrice: 0,
        };
        return { ...s, units: [...s.units, newUnit] };
      })
    );
  };

  const removeUnitFromSku = (skuLocalId: string, unitLocalId: string) => {
    setSkus((prev) =>
      prev.map((s) => {
        if (s.localId !== skuLocalId || s.units.length <= 1) return s;
        const remaining = s.units.filter((u) => u.localId !== unitLocalId);
        if (!remaining.some((u) => u.isDefaultSale)) remaining[0].isDefaultSale = true;
        if (!remaining.some((u) => u.isDefaultPurchase)) remaining[0].isDefaultPurchase = true;
        return { ...s, units: remaining };
      })
    );
  };

  const handleSave = async () => {
    setSaveError(null);
    setSaveSuccess(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setSaveError("اسم عائلة المنتج مطلوب.");
      return;
    }

    if (keptSkus.length === 0) {
      setSaveError("يجب أن يبقى متغير واحد على الأقل داخل العائلة. لإيقاف العائلة بالكامل استخدم زر «تعطيل / فصل العائلة».");
      return;
    }

    // Validate attribute completeness, duplicate signatures, and duplicate barcodes
    const seenSigs = new Set<string>();
    const seenBarcodes = new Map<string, string>();

    for (const s of keptSkus) {
      for (const axis of activeAxes) {
        if (!s.pairMap[axis.id]) {
          setSaveError(`المتغير «${s.name}» ينقصه اختيار قيمة للخاصية «${axis.name}».`);
          setExpandedSkuIds((prev) => ({ ...prev, [s.localId]: true }));
          return;
        }
      }
      const sig = computeSignature(s.pairMap);
      if (!sig) {
        setSaveError(`المتغير «${s.name}» لا يحتوي على قيم خصائص.`);
        return;
      }
      if (seenSigs.has(sig)) {
        setSaveError(`توجد تركيبة متغير مكررة داخل العائلة: «${formatVariantLabel(s.pairMap)}».`);
        return;
      }
      seenSigs.add(sig);

      const cleanedUnits = s.units.filter((u) => u.name.trim().length > 0);
      if (cleanedUnits.length === 0) {
        setSaveError(`المتغير «${s.name}» يجب أن يحتوي على وحدة واحدة على الأقل.`);
        setExpandedSkuIds((prev) => ({ ...prev, [s.localId]: true }));
        return;
      }

      for (const u of cleanedUnits) {
        const { barcodes } = buildBarcodePayload(u);
        for (const bc of barcodes) {
          const prevOwner = seenBarcodes.get(bc.barcode);
          if (prevOwner) {
            setSaveError(`الباركود «${bc.barcode}» مكرر بين «${prevOwner}» و«${s.name}».`);
            setExpandedSkuIds((prev) => ({ ...prev, [s.localId]: true }));
            return;
          }
          seenBarcodes.set(bc.barcode, `${s.name} (${u.name})`);
        }
      }
    }

    const payload = {
      name: trimmedName,
      name_en: nameEn.trim() || null,
      description: description.trim() || null,
      category_id: categoryId ? Number(categoryId) : null,
      brand_id: brandId,
      is_taxable: isTaxable,
      show_in_store: showInStore,
      allow_online_order: allowOnlineOrder,
      is_active: isActive,
      attribute_ids: axisIds,
      skus: keptSkus.map((s) => {
        const baseUnit = s.units.find((u) => u.unitType === "base") ?? s.units[0];
        const baseBarcodeInfo = buildBarcodePayload(baseUnit);

        const skuPayload: Record<string, unknown> = {
          name: s.name.trim() || `${trimmedName} - ${formatVariantLabel(s.pairMap)}`,
          attribute_values: axisIds
            .filter((aid) => s.pairMap[aid] > 0)
            .map((aid) => ({
              attribute_id: aid,
              attribute_value_id: s.pairMap[aid],
            })),
          unit: baseUnit.name.trim() || "قطعة",
          barcode: baseBarcodeInfo.barcode,
          is_active: s.isActive,
          show_in_store: s.showInStore,
          is_taxable: s.isTaxable,
          units: s.units
            .filter((u) => u.name.trim().length > 0)
            .map((u, idx) => {
              const { barcode, barcodes } = buildBarcodePayload(u);
              const unitObj: Record<string, unknown> = {
                name: u.name.trim(),
                unit_type: u.unitType,
                parent_unit_name: u.unitType === "large" ? u.parentUnitName || baseUnit.name : null,
                factor: u.unitType === "large" ? Math.max(0.0001, Number(u.factor) || 1) : 1,
                barcode,
                barcodes,
                is_default_sale: u.isDefaultSale,
                is_default_purchase: u.isDefaultPurchase,
                show_in_store: u.showInStore,
                purchase_price: Math.max(0, Number(u.purchasePrice) || 0),
                selling_price: Math.max(0, Number(u.sellingPrice) || 0),
                half_wholesale_price:
                  Number(u.halfWholesalePrice) > 0 ? Number(u.halfWholesalePrice) : null,
                wholesale_price: Number(u.wholesalePrice) > 0 ? Number(u.wholesalePrice) : null,
                min_price: Number(u.minPrice) > 0 ? Number(u.minPrice) : null,
                sort_order: idx,
              };
              if (u.id != null && u.id > 0) unitObj.id = u.id;
              return unitObj;
            }),
        };

        if (s.id != null && s.id > 0) {
          // Existing member: include id and omit stock_quantity / images to preserve live data
          skuPayload.id = s.id;
        } else {
          // New member: allow setting opening stock
          skuPayload.stock_quantity = Math.max(0, Number(s.stockQuantity) || 0);
        }

        if (s.sku.trim()) skuPayload.sku = s.sku.trim();
        return skuPayload;
      }),
    };

    setIsSaving(true);
    try {
      const res = await authFetch(`/api/product-families/${familyId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, "تعذر حفظ تعديلات العائلة."));
      }
      if (json?.data) {
        hydrateFromFamily(json.data as FamilyApiResponse);
      }
      setSaveSuccess("تم حفظ تعديلات العائلة والمتغيرات بنجاح.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء الحفظ.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeactivateFamily = async (unlink: boolean) => {
    setIsDeletingFamily(true);
    setSaveError(null);
    try {
      const res = await authFetch(`/api/product-families/${familyId}?unlink=${unlink ? 1 : 0}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, "تعذر تنفيذ العملية."));
      }
      router.push("/admin/products");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "حدث خطأ أثناء تعطيل العائلة.");
      setIsDeleteModalOpen(false);
    } finally {
      setIsDeletingFamily(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-600 dark:text-slate-300">
        <Loader2 className="w-8 h-8 animate-spin text-primary dark:text-emerald-400" />
        <span className="text-sm font-bold">جاري تحميل بيانات عائلة المنتج...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-xl mx-auto my-12 rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-6 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-rose-600 dark:text-rose-400 mx-auto" />
        <p className="text-sm font-bold text-rose-800 dark:text-rose-200">{loadError}</p>
        <Link
          href="/admin/products"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-xs font-bold text-white hover:bg-[#0A3A2C]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى قائمة المنتجات</span>
        </Link>
      </div>
    );
  }

  const thumbUrl = resolveMediaPreviewUrl(familyMeta?.primary_image_url);

  return (
    <div className="space-y-6 pb-20">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border dark:border-slate-800 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <Link
            href="/admin/products"
            aria-label="العودة للمنتجات"
            className="w-10 h-10 rounded-xl border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-foreground dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>

          <div className="w-12 h-12 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 overflow-hidden flex items-center justify-center shrink-0">
            {thumbUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumbUrl} alt={name} className="w-full h-full object-cover" />
            ) : (
              <Layers className="w-6 h-6 text-primary dark:text-emerald-400" />
            )}
          </div>

          <div className="min-w-0">
            <div className="text-[11px] font-medium text-text-muted dark:text-slate-400 flex items-center gap-1.5">
              <Link href="/admin/products" className="hover:text-primary dark:hover:text-emerald-400">
                إدارة المنتجات
              </Link>
              <span>/</span>
              <span>تعديل عائلة المنتج</span>
            </div>
            <h1 className="text-base sm:text-lg font-black text-foreground dark:text-white truncate">
              {name || "عائلة منتج"}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-2.5 py-0.5">
                {formatArNumber(keptSkus.length)} متغيرات نشطة/محتفظ بها
              </span>
              {newSkusCount > 0 && (
                <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5">
                  +{formatArNumber(newSkusCount)} جديد (غير محفوظ)
                </span>
              )}
              {removedSkusCount > 0 && (
                <span className="rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 px-2.5 py-0.5">
                  -{formatArNumber(removedSkusCount)} سيتم إزالته
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsDeleteModalOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-3.5 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-colors cursor-pointer"
          >
            <Unlink className="w-4 h-4" />
            <span>تعطيل / فصل العائلة</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSave()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-xs font-black text-white shadow-xs hover:bg-[#0A3A2C] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{isSaving ? "جاري الحفظ..." : "حفظ تعديلات العائلة"}</span>
          </button>
        </div>
      </div>

      {/* Feedback banners */}
      {saveError && (
        <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 flex items-start justify-between gap-3 text-xs font-bold text-rose-800 dark:text-rose-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{saveError}</span>
          </div>
          <button type="button" onClick={() => setSaveError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {saveSuccess && (
        <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-4 flex items-start justify-between gap-3 text-xs font-bold text-emerald-800 dark:text-emerald-200">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{saveSuccess}</span>
          </div>
          <button type="button" onClick={() => setSaveSuccess(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Section 1: Family Core Metadata */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-border dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-sm font-black text-foreground dark:text-white flex items-center gap-2">
          <Boxes className="w-4 h-4 text-primary dark:text-emerald-400" />
          <span>البيانات الأساسية للعائلة</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-bold text-foreground dark:text-slate-200 block">
              اسم العائلة (عربي) <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-10 rounded-xl border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-bold text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-foreground dark:text-slate-200 block">
              الاسم بالإنجليزي (اختياري)
            </label>
            <input
              type="text"
              dir="ltr"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              className="w-full h-10 rounded-xl border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-foreground dark:text-slate-200 block">القسم / التصنيف</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-10 rounded-xl border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
            >
              <option value="">-- بدون قسم --</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-foreground dark:text-slate-200 block">العلامة التجارية</label>
            <BrandCombobox
              value={brandId}
              brandName={brandName}
              onChange={(nextBrandId: number | null, brand: BrandOption | null) => {
                setBrandId(nextBrandId);
                setBrandName(brand?.name ?? "");
              }}
            />
          </div>
        </div>

        <div className="space-y-1.5 text-xs">
          <label className="font-bold text-foreground dark:text-slate-200 block">وصف العائلة (اختياري)</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs font-medium text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-bold text-foreground dark:text-slate-200">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded accent-[#0F4C3A]"
            />
            <span>العائلة نشطة</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isTaxable}
              onChange={(e) => setIsTaxable(e.target.checked)}
              className="w-4 h-4 rounded accent-[#0F4C3A]"
            />
            <span>خاضع للضريبة</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showInStore}
              onChange={(e) => setShowInStore(e.target.checked)}
              className="w-4 h-4 rounded accent-[#0F4C3A]"
            />
            <span>الظهور في المتجر</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowOnlineOrder}
              onChange={(e) => setAllowOnlineOrder(e.target.checked)}
              className="w-4 h-4 rounded accent-[#0F4C3A]"
            />
            <span>السماح بالطلب أونلاين</span>
          </label>
        </div>
      </section>

      {/* Section 2: Family Axes & Values + Missing Combinations Generator */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-border dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-foreground dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary dark:text-emerald-400" />
              <span>خصائص وخيارات العائلة (الأحجام / الأطعم / الألوان)</span>
            </h2>
            <p className="text-[11px] text-text-muted dark:text-slate-400 mt-0.5">
              أضف قيماً جديدة (مثل طعم أو حجم جديد) ثم ولّد التركيبات الناقصة أو أضف متغيراً يدوياً.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGenerator((prev) => !prev)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 text-xs font-bold text-primary dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>توليد تركيبات ناقصة</span>
            </button>
            <button
              type="button"
              onClick={openAddVariantModal}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-bold text-white hover:bg-[#0A3A2C] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة متغير جديد</span>
            </button>
          </div>
        </div>

        {/* Active Axes Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeAxes.map((axis) => {
            const selectedGen = selectedGenValuesByAttr[axis.id] ?? [];
            return (
              <div
                key={axis.id}
                className="rounded-xl border border-border dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-foreground dark:text-white">
                    {axis.name}
                  </span>
                  <span className="text-[10px] font-bold text-text-muted dark:text-slate-400">
                    {formatArNumber(axis.values.length)} قيمة
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {axis.values.length === 0 ? (
                    <span className="text-[11px] text-text-muted dark:text-slate-400">
                      لا توجد قيم بعد — أضف أول قيمة أدناه.
                    </span>
                  ) : (
                    axis.values.map((val) => {
                      const isChecked = selectedGen.includes(val.id);
                      return (
                        <button
                          key={val.id}
                          type="button"
                          onClick={() => {
                            if (!showGenerator) return;
                            setSelectedGenValuesByAttr((prev) => {
                              const current = prev[axis.id] ?? [];
                              const next = current.includes(val.id)
                                ? current.filter((x) => x !== val.id)
                                : [...current, val.id];
                              return { ...prev, [axis.id]: next };
                            });
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold border transition-colors ${
                            showGenerator
                              ? isChecked
                                ? "bg-primary text-white border-primary cursor-pointer"
                                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-border dark:border-slate-700 cursor-pointer hover:border-primary/50"
                              : "bg-white dark:bg-slate-900 text-foreground dark:text-slate-200 border-border dark:border-slate-700"
                          }`}
                        >
                          {val.color_hex && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/10"
                              style={{ backgroundColor: val.color_hex }}
                            />
                          )}
                          <span>{val.value}</span>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newValueByAttr[axis.id] ?? ""}
                    onChange={(e) =>
                      setNewValueByAttr((prev) => ({ ...prev, [axis.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleAddAttributeValue(axis.id);
                      }
                    }}
                    placeholder={`أضف قيمة جديدة لـ «${axis.name}»...`}
                    className="flex-1 h-9 rounded-lg border border-border dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    disabled={addingValueAttrId === axis.id || !(newValueByAttr[axis.id] ?? "").trim()}
                    onClick={() => void handleAddAttributeValue(axis.id)}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-slate-900 dark:bg-emerald-700 px-3 text-[11px] font-bold text-white disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {addingValueAttrId === axis.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>إضافة</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Missing combinations generator action bar */}
        {showGenerator && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="font-bold text-emerald-900 dark:text-emerald-200">
              اضغط على القيم المطلوبة أعلاه لتحديدها ثم ولّد التركيبات غير الموجودة حالياً (تُنسخ الوحدات والأسعار من أقرب متغير مشابه).
            </span>
            <button
              type="button"
              onClick={handleGenerateMissingCombinations}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-white hover:bg-[#0A3A2C] shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>توليد المتغيرات الناقصة</span>
            </button>
          </div>
        )}

        {/* Attach / Create new axis */}
        <div className="border-t border-border dark:border-slate-800 pt-3 flex flex-col md:flex-row md:items-center gap-3 text-xs">
          {availableUnusedAttributes.length > 0 && (
            <div className="flex items-center gap-2 flex-1">
              <select
                value={selectedNewAxisId}
                onChange={(e) => setSelectedNewAxisId(e.target.value)}
                className="flex-1 h-9 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-foreground dark:text-slate-100"
              >
                <option value="">-- إرفاق خاصية موجودة للعائلة --</option>
                {availableUnusedAttributes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.values.length} قيمة)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedNewAxisId}
                onClick={handleAttachExistingAxis}
                className="h-9 px-3 rounded-lg border border-border dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-foreground dark:text-slate-200 disabled:opacity-50 cursor-pointer shrink-0"
              >
                إرفاق الخاصية
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 flex-1">
            <input
              type="text"
              value={newAxisName}
              onChange={(e) => setNewAxisName(e.target.value)}
              placeholder="أو أنشئ خاصية جديدة (مثال: اللون، الوزن)..."
              className="flex-1 h-9 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
            />
            <button
              type="button"
              disabled={isCreatingAxis || !newAxisName.trim()}
              onClick={() => void handleCreateAndAttachAxis()}
              className="h-9 px-3 rounded-lg border border-border dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-foreground dark:text-slate-200 disabled:opacity-50 cursor-pointer shrink-0 inline-flex items-center gap-1"
            >
              {isCreatingAxis ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>إنشاء خاصية</span>
            </button>
          </div>
        </div>
      </section>

      {/* Section 3: Variants (SKUs) List */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-black text-foreground dark:text-white">
            متغيرات العائلة ({formatArNumber(filteredSkus.length)})
          </h2>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-text-muted dark:text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={skuSearch}
              onChange={(e) => setSkuSearch(e.target.value)}
              placeholder="ابحث باسم المتغير أو الباركود أو القيمة..."
              className="w-full h-10 rounded-xl border border-border dark:border-slate-700 bg-white dark:bg-slate-900 ps-9 pe-3 text-xs font-medium text-foreground dark:text-slate-100 focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="space-y-3">
          {filteredSkus.map((sku) => {
            const isExpanded = Boolean(expandedSkuIds[sku.localId]);
            const variantLabel = formatVariantLabel(sku.pairMap);
            return (
              <div
                key={sku.localId}
                className={`rounded-2xl border transition-colors overflow-hidden ${
                  sku.removed
                    ? "border-rose-300 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20 opacity-80"
                    : sku.isNew
                      ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/20"
                      : "border-border dark:border-slate-800 bg-white dark:bg-slate-900"
                }`}
              >
                {/* Variant Card Header */}
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {sku.isNew && (
                        <span className="rounded-full bg-emerald-600 text-white px-2 py-0.5 text-[10px] font-bold">
                          جديد
                        </span>
                      )}
                      {sku.removed && (
                        <span className="rounded-full bg-rose-600 text-white px-2 py-0.5 text-[10px] font-bold">
                          سيتم إزالته عند الحفظ
                        </span>
                      )}
                      {!sku.removed && !sku.isActive && (
                        <span className="rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                          غير نشط
                        </span>
                      )}
                      {variantLabel && (
                        <span className="rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-2 py-0.5 text-[10px] font-bold">
                          {variantLabel}
                        </span>
                      )}
                      {sku.sku && (
                        <span dir="ltr" className="font-mono text-[10px] text-text-muted dark:text-slate-400">
                          {sku.sku}
                        </span>
                      )}
                      <span className="text-[11px] font-bold text-text-muted dark:text-slate-400">
                        المخزون: <strong className="text-foreground dark:text-white tabular-nums">{formatArNumber(sku.stockQuantity)}</strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                      <input
                        type="text"
                        disabled={sku.removed}
                        value={sku.name}
                        onChange={(e) => updateSku(sku.localId, { name: e.target.value })}
                        placeholder="اسم المتغير"
                        className="h-9 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-bold text-foreground dark:text-slate-100 focus:outline-none focus:border-primary disabled:opacity-60"
                      />

                      {activeAxes.map((axis) => (
                        <div key={axis.id} className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-text-muted dark:text-slate-400 shrink-0">
                            {axis.name}:
                          </span>
                          <select
                            disabled={sku.removed}
                            value={sku.pairMap[axis.id] ?? ""}
                            onChange={(e) => {
                              const nextVid = Number(e.target.value);
                              updateSku(sku.localId, {
                                pairMap: { ...sku.pairMap, [axis.id]: nextVid },
                              });
                            }}
                            className="flex-1 h-9 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold text-foreground dark:text-slate-100 focus:outline-none focus:border-primary disabled:opacity-60"
                          >
                            <option value="">-- اختر --</option>
                            {axis.values.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.value}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Variant Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!sku.removed && (
                      <>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-foreground dark:text-slate-200 cursor-pointer px-2">
                          <input
                            type="checkbox"
                            checked={sku.isActive}
                            onChange={(e) => updateSku(sku.localId, { isActive: e.target.checked })}
                            className="w-4 h-4 rounded accent-[#0F4C3A]"
                          />
                          <span>نشط</span>
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSkuIds((prev) => ({
                              ...prev,
                              [sku.localId]: !isExpanded,
                            }))
                          }
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-[11px] font-bold text-foreground dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          <span>الوحدات والأسعار ({sku.units.length})</span>
                        </button>

                        {!sku.isNew && sku.id && (
                          <Link
                            href={`/admin/products/${sku.id}/edit`}
                            title="تعديل متقدم لهذا المنتج"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-primary dark:hover:text-emerald-400"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </>
                    )}

                    {sku.removed ? (
                      <button
                        type="button"
                        onClick={() => updateSku(sku.localId, { removed: false })}
                        className="inline-flex h-9 items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-700 px-3 text-[11px] font-bold text-white cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>تراجع عن الإزالة</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (sku.isNew) {
                            setSkus((prev) => prev.filter((item) => item.localId !== sku.localId));
                          } else {
                            updateSku(sku.localId, { removed: true });
                          }
                        }}
                        title={sku.isNew ? "حذف المتغير الجديد" : "إزالة من العائلة"}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-2.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">إزالة</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable Units / Prices / Barcodes Editor */}
                {!sku.removed && isExpanded && (
                  <div className="border-t border-border dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/30 p-4 space-y-3">
                    {sku.isNew && (
                      <div className="flex flex-wrap items-center gap-3 text-xs pb-2 border-b border-border/60 dark:border-slate-800">
                        <label className="font-bold text-foreground dark:text-slate-200">
                          الرصيد الافتتاحي (للوحدة الأساسية):
                        </label>
                        <DecimalInput
                          value={sku.stockQuantity}
                          onChange={(val) => updateSku(sku.localId, { stockQuantity: Math.max(0, val) })}
                          className="w-32 h-9 rounded-lg border border-border dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-foreground dark:text-slate-100"
                        />
                      </div>
                    )}

                    <div className="space-y-3">
                      {sku.units.map((unit) => (
                        <div
                          key={unit.localId}
                          className="rounded-xl border border-border dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={unit.name}
                                onChange={(e) =>
                                  updateSkuUnit(sku.localId, unit.localId, { name: e.target.value })
                                }
                                placeholder="اسم الوحدة"
                                className="w-28 h-8 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold text-foreground dark:text-slate-100"
                              />
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {unit.unitType === "base" ? "أساسية" : "كبرى"}
                              </span>
                              {unit.unitType === "large" && (
                                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-text-muted dark:text-slate-400">
                                  <span>×</span>
                                  <DecimalInput
                                    value={unit.factor}
                                    onChange={(val) =>
                                      updateSkuUnit(sku.localId, unit.localId, {
                                        factor: Math.max(0.0001, val),
                                      })
                                    }
                                    className="w-16 h-8 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-xs font-bold text-foreground dark:text-slate-100"
                                  />
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                              <label className="inline-flex items-center gap-1 cursor-pointer text-foreground dark:text-slate-200">
                                <input
                                  type="radio"
                                  name={`def-sale-${sku.localId}`}
                                  checked={unit.isDefaultSale}
                                  onChange={() =>
                                    updateSkuUnit(sku.localId, unit.localId, { isDefaultSale: true })
                                  }
                                  className="accent-[#0F4C3A]"
                                />
                                <span>افتراضية للبيع</span>
                              </label>
                              <label className="inline-flex items-center gap-1 cursor-pointer text-foreground dark:text-slate-200">
                                <input
                                  type="radio"
                                  name={`def-purch-${sku.localId}`}
                                  checked={unit.isDefaultPurchase}
                                  onChange={() =>
                                    updateSkuUnit(sku.localId, unit.localId, { isDefaultPurchase: true })
                                  }
                                  className="accent-[#0F4C3A]"
                                />
                                <span>افتراضية للشراء</span>
                              </label>
                              {sku.units.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeUnitFromSku(sku.localId, unit.localId)}
                                  className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                                >
                                  حذف الوحدة
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Prices Grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-[11px]">
                            <div className="space-y-1">
                              <span className="font-bold text-text-muted dark:text-slate-400 block">
                                الشراء ({currencySymbol})
                              </span>
                              <DecimalInput
                                value={unit.purchasePrice}
                                onChange={(val) =>
                                  updateSkuUnit(sku.localId, unit.localId, {
                                    purchasePrice: Math.max(0, val),
                                  })
                                }
                                className="w-full h-9 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold text-foreground dark:text-slate-100"
                              />
                            </div>
                            <div className="space-y-1">
                              <span className="font-bold text-text-muted dark:text-slate-400 block">
                                قطاعي ({currencySymbol})
                              </span>
                              <DecimalInput
                                value={unit.sellingPrice}
                                onChange={(val) =>
                                  updateSkuUnit(sku.localId, unit.localId, {
                                    sellingPrice: Math.max(0, val),
                                  })
                                }
                                className="w-full h-9 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold text-foreground dark:text-slate-100"
                              />
                            </div>
                            <div className="space-y-1">
                              <span className="font-bold text-text-muted dark:text-slate-400 block">
                                نصف جملة
                              </span>
                              <DecimalInput
                                value={unit.halfWholesalePrice}
                                onChange={(val) =>
                                  updateSkuUnit(sku.localId, unit.localId, {
                                    halfWholesalePrice: Math.max(0, val),
                                  })
                                }
                                className="w-full h-9 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold text-foreground dark:text-slate-100"
                              />
                            </div>
                            <div className="space-y-1">
                              <span className="font-bold text-text-muted dark:text-slate-400 block">
                                جملة
                              </span>
                              <DecimalInput
                                value={unit.wholesalePrice}
                                onChange={(val) =>
                                  updateSkuUnit(sku.localId, unit.localId, {
                                    wholesalePrice: Math.max(0, val),
                                  })
                                }
                                className="w-full h-9 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold text-foreground dark:text-slate-100"
                              />
                            </div>
                            <div className="space-y-1">
                              <span className="font-bold text-text-muted dark:text-slate-400 block">
                                أقل سعر بيع
                              </span>
                              <DecimalInput
                                value={unit.minPrice}
                                onChange={(val) =>
                                  updateSkuUnit(sku.localId, unit.localId, {
                                    minPrice: Math.max(0, val),
                                  })
                                }
                                className="w-full h-9 rounded-lg border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold text-foreground dark:text-slate-100"
                              />
                            </div>
                          </div>

                          {/* Barcodes */}
                          <UnitBarcodesControl
                            primaryBarcode={unit.barcode}
                            onPrimaryChange={(nextPrimary) =>
                              updateSkuUnit(sku.localId, unit.localId, {
                                barcode: nextPrimary,
                              })
                            }
                            barcodes={unit.barcodes}
                            onBarcodesChange={(nextBarcodes) =>
                              updateSkuUnit(sku.localId, unit.localId, {
                                barcodes: nextBarcodes,
                              })
                            }
                            unitId={unit.id ?? null}
                            defaultType={unit.unitType === "large" ? "carton" : "manufacturer"}
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => addUnitToSku(sku.localId)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-primary/40 px-3 text-[11px] font-bold text-primary dark:text-emerald-400 hover:bg-primary/5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة وحدة كبرى لهذا المتغير</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {removedSkusCount > 0 && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              المتغيرات المحددة للإزالة ({formatArNumber(removedSkusCount)}): إذا لم تُستخدم في فواتير أو مرتجعات سيتم حذفها نهائياً، وإذا كانت مرتبطة بحركات سابقة سيقوم النظام بتعطيلها تلقائياً للحفاظ على دقة التقارير.
            </span>
          </div>
        )}
      </section>

      {/* Sticky Footer Save Bar */}
      <div className="sticky bottom-3 z-20 rounded-2xl border border-border dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm p-3.5 shadow-lg flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-bold text-text-muted dark:text-slate-300">
          {formatArNumber(keptSkus.length)} متغير محفوظ
          {newSkusCount > 0 ? ` • +${formatArNumber(newSkusCount)} جديد` : ""}
          {removedSkusCount > 0 ? ` • -${formatArNumber(removedSkusCount)} إزالة` : ""}
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/products"
            className="inline-flex h-10 items-center px-4 rounded-xl border border-border dark:border-slate-700 text-xs font-bold text-foreground dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            إلغاء
          </Link>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSave()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-6 text-xs font-black text-white hover:bg-[#0A3A2C] disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{isSaving ? "جاري الحفظ..." : "حفظ تعديلات العائلة"}</span>
          </button>
        </div>
      </div>

      {/* Add Variant Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border dark:border-slate-700 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border dark:border-slate-800">
              <h3 className="text-sm font-black text-foreground dark:text-white">
                إضافة متغير جديد داخل العائلة
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {addModalError && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 p-3 font-bold text-rose-700 dark:text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{addModalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeAxes.map((axis) => (
                  <div key={axis.id} className="space-y-1">
                    <label className="font-bold text-foreground dark:text-slate-200 block">
                      {axis.name} <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={newSkuPairs[axis.id] ?? ""}
                      onChange={(e) => {
                        const nextPairs = {
                          ...newSkuPairs,
                          [axis.id]: Number(e.target.value),
                        };
                        setNewSkuPairs(nextPairs);
                        const label = activeAxes
                          .map((a) => a.values.find((v) => v.id === nextPairs[a.id])?.value)
                          .filter(Boolean)
                          .join(" - ");
                        if (label) setNewSkuName(`${name.trim()} - ${label}`);
                      }}
                      className="w-full h-10 rounded-xl border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-bold text-foreground dark:text-slate-100"
                    >
                      <option value="">-- اختر {axis.name} --</option>
                      {axis.values.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.value}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="font-bold text-foreground dark:text-slate-200 block">
                    اسم المتغير
                  </label>
                  <input
                    type="text"
                    value={newSkuName}
                    onChange={(e) => setNewSkuName(e.target.value)}
                    className="w-full h-10 rounded-xl border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-bold text-foreground dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-foreground dark:text-slate-200 block">
                    الرصيد الافتتاحي
                  </label>
                  <DecimalInput
                    value={newSkuOpeningStock}
                    onChange={(val) => setNewSkuOpeningStock(Math.max(0, val))}
                    className="w-full h-10 rounded-xl border border-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-bold text-foreground dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="font-bold text-foreground dark:text-slate-200 block">
                  وحدات وأسعار وباركود المتغير الجديد
                </span>
                {newSkuUnits.map((unit, idx) => (
                  <div
                    key={unit.localId}
                    className="rounded-xl border border-border dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-foreground dark:text-white">
                        {unit.name} ({unit.unitType === "base" ? "أساسية" : `×${unit.factor}`})
                      </span>
                      <div className="flex items-center gap-3 text-[11px] font-bold">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name="new-sku-def-purchase"
                            checked={unit.isDefaultPurchase}
                            onChange={() =>
                              setNewSkuUnits((prev) =>
                                prev.map((u, i) => ({ ...u, isDefaultPurchase: i === idx }))
                              )
                            }
                            className="accent-[#0F4C3A]"
                          />
                          <span>افتراضية للشراء</span>
                        </label>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <div>
                        <span className="text-[10px] font-bold text-text-muted block mb-1">الشراء</span>
                        <DecimalInput
                          value={unit.purchasePrice}
                          onChange={(val) =>
                            setNewSkuUnits((prev) =>
                              prev.map((u, i) => (i === idx ? { ...u, purchasePrice: Math.max(0, val) } : u))
                            )
                          }
                          className="w-full h-9 rounded-lg border border-border dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-text-muted block mb-1">البيع قطاعي</span>
                        <DecimalInput
                          value={unit.sellingPrice}
                          onChange={(val) =>
                            setNewSkuUnits((prev) =>
                              prev.map((u, i) => (i === idx ? { ...u, sellingPrice: Math.max(0, val) } : u))
                            )
                          }
                          className="w-full h-9 rounded-lg border border-border dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <span className="text-[10px] font-bold text-text-muted block mb-1">الباركود</span>
                        <input
                          type="text"
                          dir="ltr"
                          value={unit.barcode}
                          onChange={(e) =>
                            setNewSkuUnits((prev) =>
                              prev.map((u, i) => (i === idx ? { ...u, barcode: e.target.value } : u))
                            )
                          }
                          placeholder="اختياري"
                          className="w-full h-9 rounded-lg border border-border dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono font-bold"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-border dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="h-10 px-4 rounded-xl border border-border dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmAddVariant}
                className="h-10 px-5 rounded-xl bg-primary text-xs font-black text-white hover:bg-[#0A3A2C] cursor-pointer"
              >
                إضافة للقائمة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deactivate / Unlink Family Modal */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border dark:border-slate-700 w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-foreground dark:text-white">
                  تعطيل أو فصل عائلة «{name}»
                </h3>
                <p className="text-xs text-text-muted dark:text-slate-400 leading-relaxed">
                  اختر ما إذا كنت تريد فصل المتغيرات لتبقى كمنتجات مستقلة نشطة، أو تعطيل العائلة وجميع متغيراتها معاً.
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={isDeletingFamily}
                onClick={() => void handleDeactivateFamily(true)}
                className="w-full h-11 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-black text-primary dark:text-emerald-300 hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
              >
                {isDeletingFamily ? "جاري التنفيذ..." : "تعطيل العائلة وفصل الأصناف كمنتجات مستقلة"}
              </button>
              <button
                type="button"
                disabled={isDeletingFamily}
                onClick={() => void handleDeactivateFamily(false)}
                className="w-full h-11 rounded-xl bg-rose-600 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {isDeletingFamily ? "جاري التنفيذ..." : "تعطيل العائلة وجميع متغيراتها"}
              </button>
              <button
                type="button"
                disabled={isDeletingFamily}
                onClick={() => setIsDeleteModalOpen(false)}
                className="w-full h-10 rounded-xl border border-border dark:border-slate-700 text-xs font-bold text-foreground dark:text-slate-200 cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
