"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Barcode,
  Boxes,
  Check,
  CheckCircle2,
  Coins,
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
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import BrandCombobox, { type BrandOption } from "@/components/products/BrandCombobox";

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

interface GroupRule {
  valueId: number;
  valueLabel: string;
  bagPurchasePrice: number;
  bagSellingPrice: number;
  bagHalfWholesalePrice: number;
  bagWholesalePrice: number;
  bagMinPrice: number;
  hasCarton: boolean;
  cartonFactor: number;
  cartonSellingPrice: number;
  cartonPurchasePrice: number;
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

interface MatrixRow {
  key: string;
  label: string;
  pairs: MatrixPair[];
  bagPurchasePrice: number;
  bagSellingPrice: number;
  bagHalfWholesalePrice: number;
  bagWholesalePrice: number;
  bagMinPrice: number;
  bagBarcode: string;
  bagCheck: BarcodeValidationState;
  hasCarton: boolean;
  cartonFactor: number;
  cartonSellingPrice: number;
  cartonPurchasePrice: number;
  cartonBarcode: string;
  cartonCheck: BarcodeValidationState;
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
  { id: 3, title: "قواعد التسعير", subtitle: "التسعير والكرتونة", icon: Coins },
  { id: 4, title: "المصفوفة والسكانر", subtitle: "الباركود والرصيد", icon: ScanBarcode },
] as const;

function buildSignatureKey(pairs: MatrixPair[]): string {
  return [...pairs]
    .sort((a, b) => a.attributeId - b.attributeId)
    .map((p) => `${p.attributeId}:${p.valueId}`)
    .join("|");
}

function defaultRule(valueId: number, valueLabel: string): GroupRule {
  return {
    valueId,
    valueLabel,
    bagPurchasePrice: 0,
    bagSellingPrice: 0,
    bagHalfWholesalePrice: 0,
    bagWholesalePrice: 0,
    bagMinPrice: 0,
    hasCarton: true,
    cartonFactor: 24,
    cartonSellingPrice: 0,
    cartonPurchasePrice: 0,
  };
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

  // Step 3: Pricing rules
  const [baseUnitName, setBaseUnitName] = useState("كيس");
  const [largeUnitName, setLargeUnitName] = useState("كرتونة");
  const [groupingAxisId, setGroupingAxisId] = useState<number | null>(null);
  const [rulesByValueId, setRulesByValueId] = useState<Record<number, GroupRule>>({});
  const [rulesAppliedNotice, setRulesAppliedNotice] = useState("");

  // Step 4: Matrix & Scanner Mode
  const [matrixRows, setMatrixRows] = useState<MatrixRow[]>([]);
  const [scannerMode, setScannerMode] = useState(true);
  const barcodeInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const remoteCheckSeqRef = useRef<Record<string, number>>({});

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

  // Default grouping axis to the second axis (Size) when available.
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

  // Ensure a rule card exists for every selected value in the grouping axis.
  useEffect(() => {
    if (!groupingAxis) return;
    setRulesByValueId((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const val of groupingAxis.values) {
        if (!next[val.id]) {
          next[val.id] = defaultRule(val.id, val.value);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [groupingAxis]);

  const handleImageUpload = async (file: File | null) => {
    if (!file) return;
    setErrorMsg("");
    setUploadingImage(true);
    try {
      const uploaded = await uploadProductImageFile(file, "products");
      setPrimaryImageUrl(uploaded.url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر رفع صورة العائلة.");
    } finally {
      setUploadingImage(false);
    }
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
              defaultRule(matchedRulePair.valueId, matchedRulePair.valueLabel)
            : defaultRule(0, "");

          const label = pairs.map((p) => p.valueLabel).join(" / ");

          if (existing && preserveAllPrices) {
            return { ...existing, label, pairs };
          }

          return {
            key,
            label,
            pairs,
            bagPurchasePrice: rule.bagPurchasePrice,
            bagSellingPrice: rule.bagSellingPrice,
            bagHalfWholesalePrice: rule.bagHalfWholesalePrice,
            bagWholesalePrice: rule.bagWholesalePrice,
            bagMinPrice: rule.bagMinPrice,
            // Preserve per-SKU barcodes & opening stock overrides!
            bagBarcode: existing?.bagBarcode ?? "",
            bagCheck: existing?.bagCheck ?? { status: "idle" },
            hasCarton: rule.hasCarton,
            cartonFactor: Math.max(0.0001, rule.cartonFactor || 1),
            cartonSellingPrice: rule.cartonSellingPrice,
            cartonPurchasePrice: rule.cartonPurchasePrice,
            cartonBarcode: existing?.cartonBarcode ?? "",
            cartonCheck: existing?.cartonCheck ?? { status: "idle" },
            openingStock: existing?.openingStock ?? 0,
          };
        });
      });
    },
    [activeComboAxes, groupingAxis, rulesByValueId],
  );

  const handleApplyRules = () => {
    setErrorMsg("");
    generateMatrix(false);
    setRulesAppliedNotice(
      `تم تطبيق قواعد التسعير على ${formatArNumber(comboCount)} أصناف مع الحفاظ على الباركود والرصيد المدخل مسبقاً.`,
    );
    setTimeout(() => setRulesAppliedNotice(""), 4000);
  };

  // Recompute local duplicate conflicts across all matrix rows
  const applyLocalDuplicateFlags = useCallback((rows: MatrixRow[]): MatrixRow[] => {
    const counts = new Map<string, string[]>();
    for (const row of rows) {
      const bag = row.bagBarcode.trim();
      if (bag) {
        counts.set(bag, [...(counts.get(bag) ?? []), `${row.label} (${baseUnitName || "أساسي"})`]);
      }
      if (row.hasCarton) {
        const carton = row.cartonBarcode.trim();
        if (carton) {
          counts.set(carton, [
            ...(counts.get(carton) ?? []),
            `${row.label} (${largeUnitName || "كرتونة"})`,
          ]);
        }
      }
    }

    return rows.map((row) => {
      const bag = row.bagBarcode.trim();
      const bagOwners = bag ? counts.get(bag) ?? [] : [];
      let nextBagCheck = row.bagCheck;
      if (!bag) {
        nextBagCheck = { status: "idle" };
      } else if (bagOwners.length > 1) {
        const other = bagOwners.find(
          (o) => o !== `${row.label} (${baseUnitName || "أساسي"})`,
        );
        nextBagCheck = {
          status: "local_conflict",
          message: `مكرر داخل الجدول مع: ${other ?? "صف آخر"}`,
        };
      } else if (row.bagCheck.status === "local_conflict") {
        nextBagCheck = { status: "idle" };
      }

      const carton = row.cartonBarcode.trim();
      const cartonOwners = row.hasCarton && carton ? counts.get(carton) ?? [] : [];
      let nextCartonCheck = row.cartonCheck;
      if (!row.hasCarton || !carton) {
        nextCartonCheck = { status: "idle" };
      } else if (cartonOwners.length > 1) {
        const other = cartonOwners.find(
          (o) => o !== `${row.label} (${largeUnitName || "كرتونة"})`,
        );
        nextCartonCheck = {
          status: "local_conflict",
          message: `مكرر داخل الجدول مع: ${other ?? "صف آخر"}`,
        };
      } else if (row.cartonCheck.status === "local_conflict") {
        nextCartonCheck = { status: "idle" };
      }

      if (nextBagCheck === row.bagCheck && nextCartonCheck === row.cartonCheck) {
        return row;
      }
      return { ...row, bagCheck: nextBagCheck, cartonCheck: nextCartonCheck };
    });
  }, [baseUnitName, largeUnitName]);

  const validateBarcodeCell = useCallback(
    async (rowKey: string, field: "bag" | "carton", explicitCode?: string) => {
      const targetRow = matrixRows.find((r) => r.key === rowKey);
      if (!targetRow) return;
      const code = (
        explicitCode !== undefined
          ? explicitCode
          : field === "bag"
          ? targetRow.bagBarcode
          : targetRow.cartonBarcode
      ).trim();

      const checkKey = field === "bag" ? "bagCheck" : "cartonCheck";

      if (!code) {
        setMatrixRows((prev) =>
          applyLocalDuplicateFlags(
            prev.map((r) =>
              r.key === rowKey ? { ...r, [checkKey]: { status: "idle" } } : r,
            ),
          ),
        );
        return;
      }

      // Check local conflict first
      const snapshot = matrixRows.map((r) =>
        r.key === rowKey
          ? {
              ...r,
              [field === "bag" ? "bagBarcode" : "cartonBarcode"]: code,
            }
          : r,
      );
      const flagged = applyLocalDuplicateFlags(snapshot);
      const flaggedRow = flagged.find((r) => r.key === rowKey);
      if (flaggedRow?.[checkKey].status === "local_conflict") {
        setMatrixRows(flagged);
        return;
      }

      const seqId = `${rowKey}:${field}`;
      const nextSeq = (remoteCheckSeqRef.current[seqId] ?? 0) + 1;
      remoteCheckSeqRef.current[seqId] = nextSeq;

      setMatrixRows(
        flagged.map((r) =>
          r.key === rowKey ? { ...r, [checkKey]: { status: "checking" } } : r,
        ),
      );

      try {
        const res = await authFetch(
          `/api/barcodes/check?barcode=${encodeURIComponent(code)}`,
        );
        const json = await res.json().catch(() => null);
        if (remoteCheckSeqRef.current[seqId] !== nextSeq) return;

        if (res.ok && json?.available === false) {
          const conflict = json?.conflict as
            | { product_name?: string; unit_name?: string }
            | undefined;
          const detail = conflict?.product_name
            ? `مستخدم في: ${conflict.product_name}${conflict.unit_name ? ` (${conflict.unit_name})` : ""}`
            : "الباركود مستخدم مسبقاً في هذا المتجر";
          setMatrixRows((prev) =>
            prev.map((r) =>
              r.key === rowKey
                ? { ...r, [checkKey]: { status: "remote_conflict", message: detail } }
                : r,
            ),
          );
        } else if (res.ok && json?.available === true) {
          setMatrixRows((prev) =>
            prev.map((r) =>
              r.key === rowKey
                ? { ...r, [checkKey]: { status: "ok", message: "متاح" } }
                : r,
            ),
          );
        } else {
          setMatrixRows((prev) =>
            prev.map((r) =>
              r.key === rowKey ? { ...r, [checkKey]: { status: "idle" } } : r,
            ),
          );
        }
      } catch {
        if (remoteCheckSeqRef.current[seqId] !== nextSeq) return;
        setMatrixRows((prev) =>
          prev.map((r) =>
            r.key === rowKey ? { ...r, [checkKey]: { status: "idle" } } : r,
          ),
        );
      }
    },
    [matrixRows, applyLocalDuplicateFlags],
  );

  const handleBarcodeKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowKey: string,
    field: "bag" | "carton",
    flatRefIndex: number,
  ) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const currentValue = (e.currentTarget.value || "").trim();
    void validateBarcodeCell(rowKey, field, currentValue);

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

  const updateRowField = <K extends keyof MatrixRow>(
    rowKey: string,
    field: K,
    value: MatrixRow[K],
  ) => {
    setMatrixRows((prev) => {
      const updated = prev.map((r) => (r.key === rowKey ? { ...r, [field]: value } : r));
      if (field === "bagBarcode" || field === "cartonBarcode") {
        return applyLocalDuplicateFlags(
          updated.map((r) =>
            r.key === rowKey
              ? {
                  ...r,
                  [field === "bagBarcode" ? "bagCheck" : "cartonCheck"]: { status: "idle" },
                }
              : r,
          ),
        );
      }
      return updated;
    });
  };

  const conflictCount = useMemo(() => {
    let count = 0;
    for (const row of matrixRows) {
      if (
        row.bagCheck.status === "local_conflict" ||
        row.bagCheck.status === "remote_conflict"
      ) {
        count++;
      }
      if (
        row.hasCarton &&
        (row.cartonCheck.status === "local_conflict" ||
          row.cartonCheck.status === "remote_conflict")
      ) {
        count++;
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
    const hasConflict = flagged.some(
      (row) =>
        row.bagCheck.status === "local_conflict" ||
        row.bagCheck.status === "remote_conflict" ||
        (row.hasCarton &&
          (row.cartonCheck.status === "local_conflict" ||
            row.cartonCheck.status === "remote_conflict")),
    );

    if (hasConflict) {
      setErrorMsg("يوجد تعارض في الباركود داخل المصفوفة أو مع أصناف مسجلة. يرجى تصحيح الخانات المحددة بالأحمر قبل الحفظ.");
      return;
    }

    const resolvedBaseUnit = baseUnitName.trim() || "كيس";
    const resolvedLargeUnit = largeUnitName.trim() || "كرتونة";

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
        const bagCode = row.bagBarcode.trim();
        const cartonCode = row.cartonBarcode.trim();
        const units: Array<Record<string, unknown>> = [
          {
            name: resolvedBaseUnit,
            unit_type: "base",
            parent_unit_name: null,
            factor: 1,
            barcode: bagCode || null,
            barcodes: bagCode
              ? [{ barcode: bagCode, type: "manufacturer", is_primary: true }]
              : [],
            is_default_sale: true,
            is_default_purchase: true,
            show_in_store: true,
            purchase_price: Math.max(0, Number(row.bagPurchasePrice) || 0),
            selling_price: Math.max(0, Number(row.bagSellingPrice) || 0),
            half_wholesale_price:
              Number(row.bagHalfWholesalePrice) > 0
                ? Number(row.bagHalfWholesalePrice)
                : null,
            wholesale_price:
              Number(row.bagWholesalePrice) > 0
                ? Number(row.bagWholesalePrice)
                : null,
            min_price:
              Number(row.bagMinPrice) > 0 ? Number(row.bagMinPrice) : null,
            sort_order: 0,
          },
        ];

        if (row.hasCarton) {
          units.push({
            name: resolvedLargeUnit,
            unit_type: "large",
            parent_unit_name: resolvedBaseUnit,
            factor: Math.max(0.0001, Number(row.cartonFactor) || 1),
            barcode: cartonCode || null,
            barcodes: cartonCode
              ? [{ barcode: cartonCode, type: "carton", is_primary: true }]
              : [],
            is_default_sale: false,
            is_default_purchase: false,
            show_in_store: true,
            purchase_price: Math.max(0, Number(row.cartonPurchasePrice) || 0),
            selling_price: Math.max(0, Number(row.cartonSellingPrice) || 0),
            sort_order: 1,
          });
        }

        return {
          name: `${trimmedName} - ${row.pairs.map((p) => p.valueLabel).join(" - ")}`,
          attribute_values: row.pairs.map((p) => ({
            attribute_id: p.attributeId,
            attribute_value_id: p.valueId,
          })),
          unit: resolvedBaseUnit,
          barcode: bagCode || null,
          purchase_price: Math.max(0, Number(row.bagPurchasePrice) || 0),
          selling_price: Math.max(0, Number(row.bagSellingPrice) || 0),
          half_wholesale_price:
            Number(row.bagHalfWholesalePrice) > 0
              ? Number(row.bagHalfWholesalePrice)
              : null,
          wholesale_price:
            Number(row.bagWholesalePrice) > 0
              ? Number(row.bagWholesalePrice)
              : null,
          min_price:
            Number(row.bagMinPrice) > 0 ? Number(row.bagMinPrice) : null,
          stock_quantity: Math.max(0, Number(row.openingStock) || 0),
          is_taxable: isTaxable,
          show_in_store: showInStore,
          is_active: true,
          units,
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

  // Keep refs array aligned with matrix rows
  barcodeInputRefs.current = [];
  const registerBarcodeRef = (index: number) => (el: HTMLInputElement | null) => {
    barcodeInputRefs.current[index] = el;
  };

  return (
    <div className="space-y-6">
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
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]">
            <h3 className="flex items-center gap-2 border-b border-slate-200 pb-3 text-sm font-bold text-ink dark:border-emerald-900/40 dark:text-slate-100">
              <ImagePlus className="h-4 w-4 text-[#0F4C3A] dark:text-[#22C55E]" />
              الصورة الرئيسية للعائلة
            </h3>

            <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 dark:border-emerald-900/60 dark:bg-[#081b14]">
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
                    onClick={() => setPrimaryImageUrl("")}
                    aria-label="إزالة الصورة"
                    className="absolute top-2 end-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 text-white hover:bg-red-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <div className="p-4 text-center text-slate-500 dark:text-slate-400">
                  <UploadCloud className="mx-auto mb-2 h-8 w-8 text-[#0F4C3A]/60 dark:text-[#22C55E]/70" />
                  <p className="text-xs font-bold">ارفع صورة أو الصق رابطاً</p>
                  <p className="mt-1 text-[11px]">تُستخدم كغلاف موحد في المتجر والكاشير</p>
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
              disabled={uploadingImage}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#0F4C3A]/30 bg-[#0F4C3A]/5 text-xs font-bold text-[#0F4C3A] transition-colors hover:bg-[#0F4C3A]/10 focus-visible:outline-2 focus-visible:outline-[#22C55E] disabled:opacity-60 dark:border-[#22C55E]/40 dark:bg-[#22C55E]/10 dark:text-[#22C55E]"
            >
              {uploadingImage ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UploadCloud className="h-4 w-4" />
              )}
              <span>{uploadingImage ? "جاري رفع الصورة..." : "رفع صورة من الجهاز"}</span>
            </button>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                أو رابط الصورة المباشر (URL)
              </label>
              <input
                type="url"
                dir="ltr"
                placeholder="https://..."
                value={primaryImageUrl}
                onChange={(e) => setPrimaryImageUrl(e.target.value)}
                className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
              />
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
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs md:grid-cols-4 dark:border-emerald-900/40 dark:bg-[#0e261d]">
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
                اسم الوحدة الأساسية
              </label>
              <input
                type="text"
                value={baseUnitName}
                onChange={(e) => setBaseUnitName(e.target.value)}
                placeholder="كيس / قطعة"
                className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink dark:text-slate-200">
                اسم الوحدة الكبرى
              </label>
              <input
                type="text"
                value={largeUnitName}
                onChange={(e) => setLargeUnitName(e.target.value)}
                placeholder="كرتونة / علبة"
                className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
              />
            </div>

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

          {rulesAppliedNotice && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{rulesAppliedNotice}</span>
            </div>
          )}

          {/* One rule card per selected value of grouping axis */}
          <div className="space-y-4">
            {groupingAxis?.values.map((val) => {
              const rule = rulesByValueId[val.id] ?? defaultRule(val.id, val.value);
              const updateRule = (patch: Partial<GroupRule>) => {
                setRulesByValueId((prev) => ({
                  ...prev,
                  [val.id]: { ...rule, ...patch },
                }));
              };
              const matchingCount = activeComboAxes.reduce(
                (acc, a) =>
                  a.attr.id === groupingAxis.attr.id ? acc : acc * a.values.length,
                1,
              );

              return (
                <div
                  key={val.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-emerald-900/40 dark:bg-[#0e261d]"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-emerald-900/40">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-[#0F4C3A] px-3 py-1 text-xs font-bold text-white dark:bg-[#22C55E] dark:text-[#081b14]">
                        {groupingAxis.attr.name}: {val.value}
                      </span>
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        ينطبق على {formatArNumber(matchingCount)} أصناف
                      </span>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-ink dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={rule.hasCarton}
                        onChange={(e) => updateRule({ hasCarton: e.target.checked })}
                        className="h-4 w-4 rounded accent-[#0F4C3A]"
                      />
                      <span>تفعيل وحدة {largeUnitName || "كرتونة"}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        سعر شراء {baseUnitName || "الكيس"} ({symbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={rule.bagPurchasePrice}
                        onChange={(e) =>
                          updateRule({ bagPurchasePrice: parseFloat(e.target.value) || 0 })
                        }
                        className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#0F4C3A] dark:text-[#22C55E]">
                        سعر بيع {baseUnitName || "الكيس"} ({symbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={rule.bagSellingPrice}
                        onChange={(e) =>
                          updateRule({ bagSellingPrice: parseFloat(e.target.value) || 0 })
                        }
                        className="h-11 w-full rounded-lg border border-[#0F4C3A]/40 bg-emerald-50/40 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-[#22C55E]/50 dark:bg-[#133327] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        نص جملة ({symbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={rule.bagHalfWholesalePrice}
                        onChange={(e) =>
                          updateRule({
                            bagHalfWholesalePrice: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        جملة ({symbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={rule.bagWholesalePrice}
                        onChange={(e) =>
                          updateRule({
                            bagWholesalePrice: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        أقل سعر ({symbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={rule.bagMinPrice}
                        onChange={(e) =>
                          updateRule({ bagMinPrice: parseFloat(e.target.value) || 0 })
                        }
                        className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-red-600 outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-red-300"
                      />
                    </div>
                  </div>

                  {rule.hasCarton && (
                    <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 sm:grid-cols-3 dark:border-emerald-900/40 dark:bg-[#081b14]/60">
                      <div>
                        <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          <Boxes className="h-3.5 w-3.5 text-[#0F4C3A] dark:text-[#22C55E]" />
                          معامل التحويل (عدد {baseUnitName || "الأكياس"} في {largeUnitName || "الكرتونة"})
                        </label>
                        <input
                          type="number"
                          min="0.0001"
                          step="any"
                          value={rule.cartonFactor}
                          onChange={(e) =>
                            updateRule({
                              cartonFactor: Math.max(0.0001, parseFloat(e.target.value) || 1),
                            })
                          }
                          className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-[#0F4C3A] dark:text-[#22C55E]">
                          سعر بيع {largeUnitName || "الكرتونة"} ({symbol})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={rule.cartonSellingPrice}
                          onChange={(e) =>
                            updateRule({
                              cartonSellingPrice: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="h-11 w-full rounded-lg border border-[#0F4C3A]/40 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-[#22C55E]/50 dark:bg-[#133327] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          سعر شراء {largeUnitName || "الكرتونة"} ({symbol})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={rule.cartonPurchasePrice}
                          onChange={(e) =>
                            updateRule({
                              cartonPurchasePrice: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#133327] dark:text-slate-100"
                        />
                      </div>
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
      {step === 4 && (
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
                {formatArNumber(matrixRows.length)} أصناف • الرصيد الكلي:{" "}
                {formatArNumber(totalOpeningStock)} {baseUnitName || "كيس"}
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
                      سعر {baseUnitName || "الكيس"}
                    </th>
                    <th className="px-3 py-3 text-start font-bold">
                      باركود {baseUnitName || "الكيس"}
                    </th>
                    <th className="px-3 py-3 text-start font-bold">
                      عدد {largeUnitName || "الكرتونة"}
                    </th>
                    <th className="px-3 py-3 text-start font-bold">
                      سعر {largeUnitName || "الكرتونة"}
                    </th>
                    <th className="px-3 py-3 text-start font-bold">
                      باركود {largeUnitName || "الكرتونة"}
                    </th>
                    <th className="px-3 py-3 text-start font-bold">الرصيد الافتتاحي</th>
                    <th className="px-3 py-3 text-center font-bold">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-emerald-900/40">
                  {matrixRows.map((row, rowIdx) => {
                    const bagError =
                      row.bagCheck.status === "local_conflict" ||
                      row.bagCheck.status === "remote_conflict";
                    const cartonError =
                      row.hasCarton &&
                      (row.cartonCheck.status === "local_conflict" ||
                        row.cartonCheck.status === "remote_conflict");

                    const bagRefIndex = rowIdx * 2;
                    const cartonRefIndex = rowIdx * 2 + 1;

                    return (
                      <tr
                        key={row.key}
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

                        <td className="px-3 py-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.bagSellingPrice}
                            onChange={(e) =>
                              updateRowField(
                                row.key,
                                "bagSellingPrice",
                                parseFloat(e.target.value) || 0,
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
                                ref={registerBarcodeRef(bagRefIndex)}
                                type="text"
                                dir="ltr"
                                placeholder="امسح أو اكتب..."
                                value={row.bagBarcode}
                                onChange={(e) =>
                                  updateRowField(row.key, "bagBarcode", e.target.value)
                                }
                                onBlur={() => void validateBarcodeCell(row.key, "bag")}
                                onKeyDown={(e) =>
                                  handleBarcodeKeyDown(e, row.key, "bag", bagRefIndex)
                                }
                                className={`h-11 w-44 rounded-lg border ps-8 pe-7 font-mono text-xs font-bold outline-none focus-visible:ring-2 ${
                                  bagError
                                    ? "border-red-500 bg-red-50 text-red-900 focus-visible:ring-red-300 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100"
                                    : row.bagCheck.status === "ok"
                                    ? "border-emerald-500 bg-emerald-50/40 text-ink focus-visible:ring-[#22C55E]/30 dark:border-[#22C55E] dark:bg-[#133327] dark:text-white"
                                    : "border-slate-200 bg-slate-50 text-ink focus-visible:border-[#0F4C3A] focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                }`}
                              />
                              {row.bagCheck.status === "checking" && (
                                <Loader2 className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />
                              )}
                              {row.bagCheck.status === "ok" && (
                                <CheckCircle2 className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#16A34A] dark:text-[#22C55E]" />
                              )}
                              {bagError && (
                                <AlertCircle className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-red-600" />
                              )}
                            </div>
                            {bagError && row.bagCheck.message && (
                              <p className="max-w-[176px] text-[10px] font-bold text-red-600 dark:text-red-300">
                                {row.bagCheck.message}
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-3">
                          {row.hasCarton ? (
                            <input
                              type="number"
                              min="0.0001"
                              step="any"
                              value={row.cartonFactor}
                              onChange={(e) =>
                                updateRowField(
                                  row.key,
                                  "cartonFactor",
                                  Math.max(0.0001, parseFloat(e.target.value) || 1),
                                )
                              }
                              className="h-11 w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                            />
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          {row.hasCarton ? (
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.cartonSellingPrice}
                              onChange={(e) =>
                                updateRowField(
                                  row.key,
                                  "cartonSellingPrice",
                                  parseFloat(e.target.value) || 0,
                                )
                              }
                              className="h-11 w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                            />
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          {row.hasCarton ? (
                            <div className="space-y-1">
                              <div className="relative">
                                <Barcode className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                <input
                                  ref={registerBarcodeRef(cartonRefIndex)}
                                  type="text"
                                  dir="ltr"
                                  placeholder="باركود الكرتونة..."
                                  value={row.cartonBarcode}
                                  onChange={(e) =>
                                    updateRowField(
                                      row.key,
                                      "cartonBarcode",
                                      e.target.value,
                                    )
                                  }
                                  onBlur={() =>
                                    void validateBarcodeCell(row.key, "carton")
                                  }
                                  onKeyDown={(e) =>
                                    handleBarcodeKeyDown(
                                      e,
                                      row.key,
                                      "carton",
                                      cartonRefIndex,
                                    )
                                  }
                                  className={`h-11 w-44 rounded-lg border ps-8 pe-7 font-mono text-xs font-bold outline-none focus-visible:ring-2 ${
                                    cartonError
                                      ? "border-red-500 bg-red-50 text-red-900 focus-visible:ring-red-300 dark:border-red-500 dark:bg-red-950/40 dark:text-red-100"
                                      : row.cartonCheck.status === "ok"
                                      ? "border-emerald-500 bg-emerald-50/40 text-ink focus-visible:ring-[#22C55E]/30 dark:border-[#22C55E] dark:bg-[#133327] dark:text-white"
                                      : "border-slate-200 bg-slate-50 text-ink focus-visible:border-[#0F4C3A] focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                                  }`}
                                />
                                {row.cartonCheck.status === "checking" && (
                                  <Loader2 className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />
                                )}
                                {row.cartonCheck.status === "ok" && (
                                  <CheckCircle2 className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#16A34A] dark:text-[#22C55E]" />
                                )}
                                {cartonError && (
                                  <AlertCircle className="absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-red-600" />
                                )}
                              </div>
                              {cartonError && row.cartonCheck.message && (
                                <p className="max-w-[176px] text-[10px] font-bold text-red-600 dark:text-red-300">
                                  {row.cartonCheck.message}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">بدون كرتونة</span>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={row.openingStock}
                            onChange={(e) =>
                              updateRowField(
                                row.key,
                                "openingStock",
                                Math.max(0, parseFloat(e.target.value) || 0),
                              )
                            }
                            className="h-11 w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-ink outline-none focus-visible:border-[#0F4C3A] focus-visible:ring-2 focus-visible:ring-[#22C55E]/30 dark:border-emerald-900/60 dark:bg-[#081b14] dark:text-slate-100"
                          />
                        </td>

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
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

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
