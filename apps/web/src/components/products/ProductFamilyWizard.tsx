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
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Download,
  ImagePlus,
  Layers,
  Loader2,
  Package,
  Plus,
  ScanBarcode,
  Sparkles,
  Tags,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { uploadProductImageFile } from "@/lib/image-compression";
import {
  extractImageFileFromTransfer,
  extractImageUrlFromTransfer,
  importImageFromRemoteUrl,
  isLocalMediaUrl,
  isRemoteHttpUrl,
} from "@/lib/image-drop-paste";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import BrandCombobox, { type BrandOption } from "@/components/products/BrandCombobox";
import DecimalInput from "@/components/products/DecimalInput";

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
  unitId: string;
  unitName: string;
  unitType: "base" | "large";
  enabled: boolean;
  factor: number;
  barcode: string;
  check: BarcodeValidationState;
}

interface MatrixRow {
  key: string;
  label: string;
  pairs: MatrixPair[];
  units: MatrixUnitCell[];
  openingStock: number;
}

interface ProductFamilyWizardProps {
  categories?: ApiCategory[];
  onCreated?: (family: unknown) => void;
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
  { id: "base", name: "كيس", unitType: "base", defaultFactor: 1 },
  { id: "carton", name: "كرتونة", unitType: "large", defaultFactor: 24 },
];

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function makeUnitId(): string {
  return `unit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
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
  const roundSell = (val: number) => (roundSellingToInt ? Math.round(val) : round2(val));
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

export default function ProductFamilyWizard({
  categories: categoriesProp,
  onCreated,
  onCancel,
}: ProductFamilyWizardProps) {
  const router = useRouter();
  const { symbol } = useStoreCurrency();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Family metadata
  const [categories, setCategories] = useState<ApiCategory[]>(categoriesProp ?? []);
  const [name, setName] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [brandId, setBrandId] = useState<number | null>(null);
  const [brandName, setBrandName] = useState("");
  const [description, setDescription] = useState("");
  const [primaryImageUrl, setPrimaryImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isImportingImage, setIsImportingImage] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [imageStatusNote, setImageStatusNote] = useState("");
  const [isTaxable, setIsTaxable] = useState(true);
  const [showInStore, setShowInStore] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 2: Attributes & Values
  const [attributes, setAttributes] = useState<ProductAttribute[]>([]);
  const [loadingAttrs, setLoadingAttrs] = useState(false);
  const [selectedAxisIds, setSelectedAxisIds] = useState<number[]>([]);
  const [selectedValuesByAxis, setSelectedValuesByAxis] = useState<Record<number, number[]>>({});
  const [newAxisName, setNewAxisName] = useState("");
  const [creatingAxis, setCreatingAxis] = useState(false);
  const [newValueByAxis, setNewValueByAxis] = useState<Record<number, string>>({});
  const [creatingValueAxisId, setCreatingValueAxisId] = useState<number | null>(null);

  // Step 3: Pricing rules & dynamic multi-unit templates
  const [unitTemplates, setUnitTemplates] = useState<UnitTemplate[]>(INITIAL_UNIT_TEMPLATES);
  const [roundBaseSellingPrice, setRoundBaseSellingPrice] = useState(true);
  const [groupingAxisId, setGroupingAxisId] = useState<number | null>(null);
  const [rulesByValueId, setRulesByValueId] = useState<Record<number, GroupRule>>({});
  const [rulesAppliedNotice, setRulesAppliedNotice] = useState("");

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
    fetchAttributes();
  }, [fetchAttributes]);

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

  const handleImageUpload = async (file: File | null) => {
    if (!file) return;
    setErrorMsg("");
    setImageStatusNote("");
    setUploadingImage(true);
    try {
      const uploaded = await uploadProductImageFile(file, "products");
      setPrimaryImageUrl(uploaded.url);
      setImageStatusNote("تم رفع الصورة وحفظها على السيرفر.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر رفع صورة العائلة.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleImportImageUrl = async (urlOverride?: string) => {
    const targetUrl = (urlOverride ?? primaryImageUrl).trim();
    if (!isRemoteHttpUrl(targetUrl)) return;
    setErrorMsg("");
    setImageStatusNote("");
    setIsImportingImage(true);
    try {
      const savedUrl = await importImageFromRemoteUrl(
        targetUrl,
        "products",
        name.trim() || "product-family",
      );
      setPrimaryImageUrl(savedUrl);
      setImageStatusNote("تم تنزيل الصورة وحفظها على السيرفر بنجاح.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `${err.message} — ستُعرض الصورة مؤقتاً من الرابط المباشر حتى ترفع ملفاً.`
          : "تعذر تنزيل الصورة من الرابط الخارجي.",
      );
    } finally {
      setIsImportingImage(false);
    }
  };

  const handleImagePaste = (e: React.ClipboardEvent) => {
    if (step !== 1) return;
    const file = extractImageFileFromTransfer(e.clipboardData);
    if (file) {
      e.preventDefault();
      void handleImageUpload(file);
      return;
    }
    const pastedText = e.clipboardData.getData("text/plain")?.trim() ?? "";
    const target = e.target as HTMLElement | null;
    const isTextInput = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";
    if (!isTextInput && isRemoteHttpUrl(pastedText)) {
      e.preventDefault();
      setPrimaryImageUrl(pastedText);
      void handleImportImageUrl(pastedText);
    }
  };

  const handleImageDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingImage(false);
    const file = extractImageFileFromTransfer(e.dataTransfer);
    if (file) {
      void handleImageUpload(file);
      return;
    }
    const droppedUrl = extractImageUrlFromTransfer(e.dataTransfer);
    if (droppedUrl) {
      setPrimaryImageUrl(droppedUrl);
      void handleImportImageUrl(droppedUrl);
    }
  };

  const handleAddUnitTemplate = (presetName = "", factor = 12) => {
    const newTpl: UnitTemplate = {
      id: makeUnitId(),
      name: presetName,
      unitType: "large",
      defaultFactor: Math.max(0.0001, factor),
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
    setUnitTemplates((prev) => prev.filter((u) => u.id !== unitId));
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

  const handleCreateValue = async (axisId: number) => {
    const trimmed = (newValueByAxis[axisId] ?? "").trim();
    if (!trimmed) return;
    setErrorMsg("");
    setCreatingValueAxisId(axisId);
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
      setSelectedAxisIds((prev) => (prev.includes(axisId) ? prev : [...prev, axisId]));
      setSelectedValuesByAxis((prev) => {
        const current = prev[axisId] ?? [];
        return {
          ...prev,
          [axisId]: current.includes(createdVal.id) ? current : [...current, createdVal.id],
        };
      });
      setNewValueByAxis((prev) => ({ ...prev, [axisId]: "" }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر إضافة القيمة.");
    } finally {
      setCreatingValueAxisId(null);
    }
  };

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
        return combos.map((pairs) => {
          const key = buildSignatureKey(pairs);
          const existing = existingMap.get(key);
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
              (u) => u.unitId === tpl.id || (tpl.name.trim() !== "" && u.unitName.trim() === tpl.name.trim()),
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
            pairs,
            units: nextUnits,
            openingStock: existing?.openingStock ?? 0,
          };
        });
      });
    },
    [activeComboAxes, groupingAxis, roundBaseSellingPrice, rulesByValueId, unitTemplates],
  );

  const handleApplyRules = () => {
    setErrorMsg("");
    generateMatrix(false);
    setRulesAppliedNotice(
      `تم تطبيق قواعد التسعير والوحدات على ${formatArNumber(comboCount)} أصناف مع الحفاظ على الباركود والرصيد المدخل مسبقاً.`,
    );
    setTimeout(() => setRulesAppliedNotice(""), 4000);
  };

  // Recompute local duplicate conflicts across all enabled units of all matrix rows
  const applyLocalDuplicateFlags = useCallback((rows: MatrixRow[]): MatrixRow[] => {
    const counts = new Map<string, string[]>();
    for (const row of rows) {
      for (const unit of row.units) {
        if (!unit.enabled) continue;
        const code = unit.barcode.trim();
        if (!code) continue;
        const owner = `${row.label} (${unit.unitName.trim() || (unit.unitType === "base" ? "أساسي" : "وحدة")})`;
        counts.set(code, [...(counts.get(code) ?? []), owner]);
      }
    }

    return rows.map((row) => {
      let rowChanged = false;
      const nextUnits = row.units.map((unit) => {
        const code = unit.barcode.trim();
        const owner = `${row.label} (${unit.unitName.trim() || (unit.unitType === "base" ? "أساسي" : "وحدة")})`;
        const owners = unit.enabled && code ? counts.get(code) ?? [] : [];
        let nextCheck = unit.check;
        if (!unit.enabled || !code) {
          nextCheck = { status: "idle" };
        } else if (owners.length > 1) {
          const other = owners.find((o) => o !== owner);
          nextCheck = {
            status: "local_conflict",
            message: `مكرر داخل الجدول مع: ${other ?? "صف آخر"}`,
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
        const res = await authFetch(
          `/api/barcodes/check?barcode=${encodeURIComponent(code)}`,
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

  const goToStep = (target: 1 | 2 | 3 | 4) => {
    setErrorMsg("");
    if (target >= 2 && !name.trim()) {
      setErrorMsg("يرجى إدخال اسم العائلة (مثال: شيبسي تايجر) أولاً.");
      setStep(1);
      return;
    }
    if (target >= 3 && comboCount === 0) {
      setErrorMsg("يرجى اختيار محور واحد وقيمة واحدة على الأقل لتوليد الأصناف.");
      setStep(2);
      return;
    }
    if (target === 4) {
      if (matrixRows.length === 0) {
        generateMatrix(false);
      } else {
        generateMatrix(true);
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

    const payload = {
      name: trimmedName,
      name_en: nameEn.trim() || null,
      description: description.trim() || null,
      category_id: categoryId ? Number(categoryId) : null,
      brand_id: brandId,
      primary_image_url: primaryImageUrl.trim() || null,
      is_taxable: isTaxable,
      show_in_store: showInStore,
      is_active: true,
      attribute_ids: activeComboAxes.map((a) => a.attr.id),
      skus: flagged.map((row) => {
        const enabledUnits = row.units.filter((u) => u.enabled);
        const baseUnit =
          enabledUnits.find((u) => u.unitType === "base") ?? enabledUnits[0];
        const baseCode = baseUnit?.barcode.trim() ?? "";

        const unitsPayload = enabledUnits.map((unit, idx) => {
          const code = unit.barcode.trim();
          const unitLabel =
            unit.unitName.trim() || (unit.unitType === "base" ? resolvedBaseUnit : "وحدة");
          return {
            name: unitLabel,
            unit_type: unit.unitType,
            parent_unit_name: unit.unitType === "base" ? null : resolvedBaseUnit,
            factor:
              unit.unitType === "base" ? 1 : Math.max(0.0001, Number(unit.factor) || 1),
            barcode: code || null,
            barcodes: code
              ? [
                  {
                    barcode: code,
                    type: unit.unitType === "base" ? "manufacturer" : "carton",
                    is_primary: true,
                  },
                ]
              : [],
            is_default_sale: unit.unitType === "base",
            is_default_purchase: unit.unitType === "base",
            show_in_store: true,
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

        return {
          name: `${trimmedName} - ${row.pairs.map((p) => p.valueLabel).join(" - ")}`,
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
          stock_quantity: Math.max(0, Number(row.openingStock) || 0),
          is_taxable: isTaxable,
          show_in_store: showInStore,
          is_active: true,
          units: unitsPayload,
        };
      }),
    };

    setIsSubmitting(true);
    try {
      const res = await authFetch("/api/product-families", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        const validation =
          json?.errors && typeof json.errors === "object"
            ? Object.values(json.errors as Record<string, string[]>).flat().join(" — ")
            : "";
        throw new Error(
          validation || json?.message || "تعذر حفظ عائلة المنتجات. تحقق من البيانات وحاول مرة أخرى.",
        );
      }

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

  return (
    <div className="space-y-6" onPaste={handleImagePaste}>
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-ink transition-colors hover:bg-slate-100 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-100 dark:hover:bg-[#133327]">
                <input
                  type="checkbox"
                  checked={isTaxable}
                  onChange={(e) => setIsTaxable(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0F4C3A]"
                />
                <span>خاضع للضريبة (is_taxable)</span>
              </label>

              <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-ink transition-colors hover:bg-slate-100 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-100 dark:hover:bg-[#133327]">
                <input
                  type="checkbox"
                  checked={showInStore}
                  onChange={(e) => setShowInStore(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0F4C3A]"
                />
                <span>إظهار العائلة في المتجر الإلكتروني</span>
              </label>
            </div>
          </div>

          {/* Primary Image Panel */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isDraggingImage) setIsDraggingImage(true);
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingImage(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setIsDraggingImage(false);
              }
            }}
            onDrop={handleImageDrop}
            className={`space-y-4 rounded-xl border p-6 shadow-xs transition-colors ${
              isDraggingImage
                ? "border-[#0F4C3A] bg-emerald-50/70 dark:border-[#22C55E] dark:bg-[#133327]"
                : "border-slate-200 bg-white dark:border-emerald-900/40 dark:bg-[#0e261d]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-emerald-900/40">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink dark:text-slate-100">
                <ImagePlus className="h-4 w-4 text-[#0F4C3A] dark:text-[#22C55E]" />
                الصورة الرئيسية للعائلة
              </h3>
              {primaryImageUrl.trim() && (
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isLocalMediaUrl(primaryImageUrl)
                      ? "bg-emerald-100 text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#4ADE80]"
                      : isRemoteHttpUrl(primaryImageUrl)
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                        : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                  }`}
                >
                  {isLocalMediaUrl(primaryImageUrl)
                    ? "محفوظة على السيرفر"
                    : isRemoteHttpUrl(primaryImageUrl)
                      ? "رابط خارجي مباشر"
                      : "مسار محلي"}
                </span>
              )}
            </div>

            <div
              className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-dashed transition-colors ${
                isDraggingImage
                  ? "border-[#0F4C3A] bg-emerald-100/50 dark:border-[#22C55E] dark:bg-[#22C55E]/10"
                  : "border-slate-300 bg-slate-50 dark:border-emerald-900/60 dark:bg-[#081b14]"
              }`}
            >
              {resolveMediaPreviewUrl(primaryImageUrl) ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveMediaPreviewUrl(primaryImageUrl) || ""}
                    alt={name || "صورة العائلة"}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPrimaryImageUrl("");
                      setImageStatusNote("");
                    }}
                    aria-label="إزالة الصورة"
                    className="absolute top-2 end-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 text-white hover:bg-red-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <div className="p-4 text-center text-slate-500 dark:text-slate-400">
                  <UploadCloud className="mx-auto mb-2 h-8 w-8 text-[#0F4C3A]/60 dark:text-[#22C55E]/70" />
                  <p className="text-xs font-bold">
                    {isDraggingImage
                      ? "أفلت الصورة هنا الآن..."
                      : "ارفع صورة أو اسحبها وأفلتها هنا"}
                  </p>
                  <p className="mt-1 text-[11px]">
                    أو الصق صورة مباشرة بـ Ctrl+V أو رابطاً بالأسفل
                  </p>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleImageUpload(e.target.files?.[0] ?? null);
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImage || isImportingImage}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#0F4C3A]/30 bg-[#0F4C3A]/5 text-xs font-bold text-[#0F4C3A] transition-colors hover:bg-[#0F4C3A]/10 focus-visible:outline-2 focus-visible:outline-[#22C55E] disabled:opacity-60 dark:border-[#22C55E]/40 dark:bg-[#22C55E]/10 dark:text-[#22C55E]"
            >
              {uploadingImage ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UploadCloud className="h-4 w-4" />
              )}
              <span>{uploadingImage ? "جاري رفع الصورة..." : "رفع صورة من الجهاز"}</span>
            </button>

            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                أو رابط الصورة المباشر (URL)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  placeholder="https://..."
                  value={primaryImageUrl}
                  onChange={(e) => {
                    setPrimaryImageUrl(e.target.value);
                    setImageStatusNote("");
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData("text/plain")?.trim() ?? "";
                    if (isRemoteHttpUrl(pasted)) {
                      queueMicrotask(() => void handleImportImageUrl(pasted));
                    }
                  }}
                  className="h-11 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                />
                {isRemoteHttpUrl(primaryImageUrl) && (
                  <button
                    type="button"
                    onClick={() => void handleImportImageUrl()}
                    disabled={isImportingImage || uploadingImage}
                    title="تنزيل الصورة وحفظها على السيرفر"
                    className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[#0F4C3A] px-3 text-xs font-bold text-white transition-colors hover:bg-[#0c3f30] disabled:opacity-60"
                  >
                    {isImportingImage ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>{isImportingImage ? "تنزيل..." : "تنزيل وحفظ"}</span>
                  </button>
                )}
              </div>
              {imageStatusNote && (
                <p className="text-[11px] font-semibold text-[#0F4C3A] dark:text-[#4ADE80]">
                  {imageStatusNote}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================
          STEP 2: ATTRIBUTES & VALUES
         =================================================== */}
      {step === 2 && (
        <div className="space-y-5">
          {/* Combo count banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-900/60 dark:bg-[#133327]">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F4C3A] text-white dark:bg-[#22C55E] dark:text-[#081b14]">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0F4C3A] dark:text-slate-100">
                  اختر المحاور والقيم لتوليد مصفوفة الأصناف تلقائياً
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  مثال: اختر «الطعم» (جبنة متبلة، كباب) × «الحجم» (50جم، 100جم).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 shadow-xs dark:bg-[#081b14]">
              <Layers className="h-4 w-4 text-[#16A34A] dark:text-[#22C55E]" />
              <span className="text-sm font-bold text-[#0F4C3A] dark:text-[#22C55E]">
                {comboFormulaText}
              </span>
            </div>
          </div>

          {comboCount > 120 && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                عدد الأصناف المولّدة كبير ({formatArNumber(comboCount)} صنف). يُفضّل تقسيم العائلة أو تقليل القيم لسرعة الإدخال.
              </span>
            </div>
          )}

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

          {/* Axes Cards */}
          {loadingAttrs ? (
            <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12 text-xs font-bold text-slate-500 dark:border-emerald-900/40 dark:bg-[#0e261d] dark:text-slate-300">
              <Loader2 className="me-2 h-5 w-5 animate-spin text-[#0F4C3A] dark:text-[#22C55E]" />
              جاري تحميل المحاور...
            </div>
          ) : attributes.length === 0 ? (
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
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {attributes.map((attr) => {
                const isAxisSelected = selectedAxisIds.includes(attr.id);
                const selectedIds = selectedValuesByAxis[attr.id] ?? [];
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
                        {formatArNumber(selectedIds.length)} مختار
                      </span>
                    </div>

                    {/* Existing values as toggleable chips */}
                    <div className="mb-3 flex flex-wrap gap-2">
                      {attr.values.length === 0 ? (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          لا توجد قيم بعد — أضف أول قيمة أدناه.
                        </span>
                      ) : (
                        attr.values.map((val) => {
                          const active = selectedIds.includes(val.id);
                          return (
                            <button
                              key={val.id}
                              type="button"
                              onClick={() => handleToggleValue(attr.id, val.id)}
                              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E] ${
                                active
                                  ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#22C55E] dark:bg-[#22C55E] dark:text-[#081b14]"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-[#0F4C3A]/50 dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200"
                              }`}
                            >
                              {val.color_hex && (
                                <span
                                  className="h-3 w-3 rounded-full border border-black/15"
                                  style={{ backgroundColor: val.color_hex }}
                                />
                              )}
                              <span>{val.value}</span>
                              {active && <X className="h-3.5 w-3.5 opacity-80" />}
                            </button>
                          );
                        })
                      )}
                    </div>

                    {/* Quick-add value inside axis */}
                    <div className="flex gap-2 border-t border-slate-200 pt-3 dark:border-emerald-900/40">
                      <input
                        type="text"
                        placeholder={`أضف قيمة لـ ${attr.name} (مثال: جبنة متبلة)...`}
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
                        onClick={() => handleCreateValue(attr.id)}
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
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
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

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 self-end rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-ink transition-colors hover:bg-slate-100 dark:border-emerald-900/50 dark:bg-[#081b14] dark:text-slate-100">
                <input
                  type="checkbox"
                  checked={roundBaseSellingPrice}
                  onChange={(e) => setRoundBaseSellingPrice(e.target.checked)}
                  className="h-4 w-4 shrink-0 rounded accent-[#0F4C3A]"
                />
                <span>تقريب سعر البيع لأقرب رقم صحيح</span>
              </label>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={handleApplyRules}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0F4C3A] px-4 text-xs font-bold text-white transition-colors hover:bg-[#0c3f30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>تطبيق على كل الصفوف المطابقة</span>
                </button>
              </div>
            </div>

            {/* Dynamic Large Units Manager */}
            <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-emerald-900/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-[#0F4C3A] dark:text-[#22C55E]" />
                  <span className="text-xs font-bold text-ink dark:text-slate-100">
                    وحدات التعبئة الكبرى (يمكنك إضافة أكثر من وحدة: علبة، كرتونة، صندوق...)
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  اكتب سعر الوحدة الكبيرة فيُحسب سعر {baseUnitName} تلقائياً. مثال: كرتونة شراء 100 وبيع 110 ÷ 24 ⇒ شراء {baseUnitName} = 4.17 · بيع ={" "}
                  {roundBaseSellingPrice ? "5 (مقرّب من 4.58)" : "4.58"}
                </span>
              </div>

              {largeUnitTemplates.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  {largeUnitTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-emerald-900/50 dark:bg-[#081b14]"
                    >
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

          {/* One rule card per selected value of grouping axis */}
          <div className="space-y-4">
            {groupingAxis?.values.map((val) => {
              const rule =
                rulesByValueId[val.id] ?? defaultRule(val.id, val.value, unitTemplates);
              const baseRule =
                rule.unitsById[baseUnitTemplate.id] ?? createGroupUnitRule(baseUnitTemplate);

              const updateUnitRule = (unitId: string, patch: Partial<GroupUnitRule>) => {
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
                  className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-emerald-900/40">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-[#0F4C3A] px-3 py-1 text-xs font-bold text-white dark:bg-[#22C55E] dark:text-[#081b14]">
                        {groupingAxis.attr.name}: {val.value}
                      </span>
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        ينطبق على {formatArNumber(matchingCount)} أصناف
                      </span>
                    </div>
                  </div>

                  {/* Base Unit: All 5 Price Tiers */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#4ADE80]">
                        الوحدة الأساسية: {baseUnitName}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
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
                          className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-[#0F4C3A] dark:text-[#22C55E]">
                          سعر بيع {baseUnitName} ({symbol})
                        </label>
                        <DecimalInput
                          value={baseRule.sellingPrice}
                          aria-label={`سعر بيع ${baseUnitName}`}
                          onChange={(next) =>
                            updateUnitRule(baseUnitTemplate.id, { sellingPrice: next })
                          }
                          className="h-11 w-full rounded-lg border border-[#0F4C3A]/40 bg-emerald-50/40 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-[#22C55E]/50 dark:bg-[#133327] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          نص جملة ({symbol})
                        </label>
                        <DecimalInput
                          value={baseRule.halfWholesalePrice}
                          aria-label={`نص جملة ${baseUnitName}`}
                          onChange={(next) =>
                            updateUnitRule(baseUnitTemplate.id, { halfWholesalePrice: next })
                          }
                          className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          جملة ({symbol})
                        </label>
                        <DecimalInput
                          value={baseRule.wholesalePrice}
                          aria-label={`جملة ${baseUnitName}`}
                          onChange={(next) =>
                            updateUnitRule(baseUnitTemplate.id, { wholesalePrice: next })
                          }
                          className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          أقل سعر ({symbol})
                        </label>
                        <DecimalInput
                          value={baseRule.minPrice}
                          aria-label={`أقل سعر ${baseUnitName}`}
                          onChange={(next) =>
                            updateUnitRule(baseUnitTemplate.id, { minPrice: next })
                          }
                          className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-red-600 outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-red-300"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Every Large Unit Template */}
                  {largeUnitTemplates.map((tpl) => {
                    const unitRule = rule.unitsById[tpl.id] ?? createGroupUnitRule(tpl);
                    const unitLabel = tpl.name.trim() || "وحدة كبرى";
                    const f = Math.max(0.0001, Number(unitRule.factor) || 1);
                    const previewBasePurchase =
                      unitRule.purchasePrice > 0 ? round2(unitRule.purchasePrice / f) : null;
                    const rawPreviewBaseSelling =
                      unitRule.sellingPrice > 0 ? round2(unitRule.sellingPrice / f) : null;
                    const roundedPreviewBaseSelling =
                      rawPreviewBaseSelling !== null
                        ? roundBaseSellingPrice
                          ? Math.round(rawPreviewBaseSelling)
                          : rawPreviewBaseSelling
                        : null;
                    const wasRounded =
                      roundBaseSellingPrice &&
                      rawPreviewBaseSelling !== null &&
                      roundedPreviewBaseSelling !== rawPreviewBaseSelling;

                    return (
                      <div
                        key={tpl.id}
                        className={`space-y-3 rounded-lg border p-3.5 transition-colors ${
                          unitRule.enabled
                            ? "border-slate-200 bg-slate-50/80 dark:border-emerald-900/40 dark:bg-[#081b14]/60"
                            : "border-dashed border-slate-200 bg-slate-50/40 opacity-75 dark:border-emerald-900/30 dark:bg-[#081b14]/30"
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
                            <span>وحدة {unitLabel}</span>
                          </label>

                          {unitRule.enabled && (
                            <div className="flex flex-wrap items-center gap-2">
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
                                className="inline-flex h-8 items-center gap-1 rounded-md bg-[#0F4C3A] px-2.5 text-[11px] font-bold text-white transition-colors hover:bg-[#0c3f30] disabled:opacity-40"
                              >
                                <Calculator className="h-3 w-3" />
                                <span>
                                  احسب سعر {baseUnitName} من {unitLabel}
                                </span>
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
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#0F4C3A]/30 bg-white px-2.5 text-[11px] font-bold text-[#0F4C3A] transition-colors hover:bg-emerald-50 disabled:opacity-40 dark:border-[#22C55E]/40 dark:bg-[#133327] dark:text-[#22C55E]"
                              >
                                <Calculator className="h-3 w-3" />
                                <span>
                                  احسب {unitLabel} من {baseUnitName}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>

                        {unitRule.enabled && (
                          <>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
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
                                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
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
                                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-bold text-[#0F4C3A] dark:text-[#22C55E]">
                                  سعر بيع {unitLabel} ({symbol})
                                </label>
                                <DecimalInput
                                  value={unitRule.sellingPrice}
                                  aria-label={`سعر بيع ${unitLabel}`}
                                  onChange={(next) =>
                                    updateUnitRule(tpl.id, { sellingPrice: next })
                                  }
                                  className="h-11 w-full rounded-lg border border-[#0F4C3A]/40 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-[#22C55E]/50 dark:bg-[#133327] dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                  نص جملة ({symbol})
                                </label>
                                <DecimalInput
                                  value={unitRule.halfWholesalePrice}
                                  aria-label={`نص جملة ${unitLabel}`}
                                  onChange={(next) =>
                                    updateUnitRule(tpl.id, { halfWholesalePrice: next })
                                  }
                                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                  جملة ({symbol})
                                </label>
                                <DecimalInput
                                  value={unitRule.wholesalePrice}
                                  aria-label={`جملة ${unitLabel}`}
                                  onChange={(next) =>
                                    updateUnitRule(tpl.id, { wholesalePrice: next })
                                  }
                                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                  أقل سعر ({symbol})
                                </label>
                                <DecimalInput
                                  value={unitRule.minPrice}
                                  aria-label={`أقل سعر ${unitLabel}`}
                                  onChange={(next) =>
                                    updateUnitRule(tpl.id, { minPrice: next })
                                  }
                                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-red-600 outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-red-300"
                                />
                              </div>
                            </div>

                            {(previewBasePurchase !== null ||
                              roundedPreviewBaseSelling !== null) && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-emerald-50/90 px-3 py-1.5 text-[11px] font-bold text-[#0F4C3A] dark:bg-[#133327] dark:text-[#4ADE80]">
                                <span>
                                  معاينة القسمة ({unitLabel} ÷ {f}):
                                </span>
                                {previewBasePurchase !== null && (
                                  <span>
                                    شراء {baseUnitName} ≈ {previewBasePurchase} {symbol}
                                  </span>
                                )}
                                {roundedPreviewBaseSelling !== null && (
                                  <span>
                                    بيع {baseUnitName} ≈ {roundedPreviewBaseSelling} {symbol}
                                    {wasRounded ? ` (مقرّب من ${rawPreviewBaseSelling})` : ""}
                                  </span>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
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
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setScannerMode((prev) => !prev)}
                  className={`inline-flex h-11 items-center gap-2 rounded-lg border px-4 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E] ${
                    scannerMode
                      ? "border-[#0F4C3A] bg-[#0F4C3A] text-white dark:border-[#22C55E] dark:bg-[#22C55E] dark:text-[#081b14]"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-200"
                  }`}
                >
                  <ScanBarcode className="h-4 w-4" />
                  <span>
                    وضع السكانر السريع (Enter ينتقل للخانة التالية) —{" "}
                    {scannerMode ? "مفعّل" : "متوقف"}
                  </span>
                </button>

                <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-ink dark:bg-[#133327] dark:text-slate-200">
                  {formatArNumber(matrixRows.length)} أصناف •{" "}
                  {formatArNumber(unitTemplates.length)} وحدات • الرصيد الكلي:{" "}
                  {formatArNumber(totalOpeningStock)} {baseUnitName}
                </span>

                {conflictCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-red-100 px-3 py-2 text-xs font-bold text-red-700 dark:bg-red-950/60 dark:text-red-200">
                    <AlertTriangle className="h-4 w-4" />
                    {formatArNumber(conflictCount)} تعارض باركود
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleApplyRules}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:border-emerald-900/50 dark:bg-[#133327] dark:text-slate-200"
              >
                <Sparkles className="h-4 w-4 text-[#0F4C3A] dark:text-[#22C55E]" />
                <span>إعادة تطبيق قواعد الأسعار</span>
              </button>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-start text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-emerald-900/40 dark:bg-[#081b14] dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-3 text-start font-bold">الطعم / الحجم</th>
                      <th className="px-3 py-3 text-start font-bold">
                        بيع {baseUnitName}
                      </th>
                      <th className="px-3 py-3 text-start font-bold">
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
                            <th className="px-3 py-3 text-start font-bold">
                              باركود {label}
                            </th>
                          </Fragment>
                        );
                      })}
                      <th className="px-3 py-3 text-start font-bold">الرصيد الافتتاحي</th>
                      <th className="px-3 py-3 text-center font-bold">كل الأسعار</th>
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

                      return (
                        <Fragment key={row.key}>
                        <tr
                          className="align-top transition-colors hover:bg-slate-50/70 dark:hover:bg-[#133327]/40"
                        >
                          <td className="px-3 py-3">
                            <div className="font-bold text-ink dark:text-slate-100">
                              {row.label}
                            </div>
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
                            {baseUnit && (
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
                            )}
                          </td>

                          {/* Base unit barcode */}
                          <td className="px-3 py-3">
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
                                  <td className="px-3 py-3 text-[11px] text-slate-400">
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
                                <td className="px-3 py-3">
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

                          {/* Opening Stock */}
                          <td className="px-3 py-3">
                            <DecimalInput
                              value={row.openingStock}
                              aria-label={`الرصيد الافتتاحي - ${row.label}`}
                              onChange={(val) => updateRowOpeningStock(row.key, val)}
                              className="h-11 w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                            />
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
                              <span>الأسعار</span>
                            </button>
                          </td>

                          {/* Delete row */}
                          <td className="px-3 py-3 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setMatrixRows((prev) =>
                                  applyLocalDuplicateFlags(
                                    prev.filter((r) => r.key !== row.key),
                                  ),
                                )
                              }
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
                            <td colSpan={totalColSpan} className="px-4 py-3.5">
                              <div className="space-y-3">
                                <div className="text-[11px] font-bold text-[#0F4C3A] dark:text-[#22C55E]">
                                  تعديل جميع مستويات الأسعار لـ «{row.label}»
                                </div>
                                {row.units.map((u) => {
                                  const uLabel =
                                    u.unitName.trim() ||
                                    (u.unitType === "base" ? baseUnitName : "وحدة");
                                  return (
                                    <div
                                      key={`${row.key}-det-${u.unitId}`}
                                      className="rounded-lg border border-slate-200 bg-white p-3 dark:border-emerald-900/50 dark:bg-[#0e261d]"
                                    >
                                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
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

        <div className="flex items-center gap-3">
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
                  ? "جاري إنشاء العائلة والأصناف..."
                  : `حفظ العائلة (${formatArNumber(matrixRows.length)} أصناف)`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
