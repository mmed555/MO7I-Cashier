import { apiFetch, authFetch } from "./api";
import { compressProductImage } from "./image-compression";

export interface GlobalCatalogImage {
  disk?: string;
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

export interface GlobalCatalogUnit {
  name: string;
  unit_type: "base" | "large";
  parent_unit_name?: string | null;
  factor: number;
  barcode?: string | null;
  is_default_sale?: boolean;
  is_default_purchase?: boolean;
  show_in_store?: boolean;
  suggested_selling_price?: number | null;
  image_url?: string | null;
  thumbnail_url?: string | null;
  images?: GlobalCatalogImage[];
}

export interface GlobalCatalogQualityChecklist {
  has_valid_name: boolean;
  has_valid_image: boolean;
  has_valid_units: boolean;
  has_barcode: boolean;
  has_category: boolean;
}

export interface GlobalCatalogProduct {
  id: number;
  name: string;
  name_en?: string | null;
  brand?: string | null;
  category_name?: string | null;
  description?: string | null;
  barcode?: string | null;
  unit: string;
  is_scale_item: boolean;
  suggested_retail_price?: number | null;
  units_json: GlobalCatalogUnit[];
  images_json: GlobalCatalogImage[];
  primary_image_url?: string | null;
  primary_thumbnail_url?: string | null;
  source_type: "admin" | "merchant_submission";
  source_tenant_id?: number | null;
  source_tenant_name?: string | null;
  source_product_id?: number | null;
  status: "pending_review" | "approved" | "rejected" | "archived";
  verified_at?: string | null;
  verified_by_name?: string | null;
  rejection_reason?: string | null;
  quality_checklist?: GlobalCatalogQualityChecklist;
  imports_count: number;
  created_at?: string;
  updated_at?: string;
  already_in_store?: boolean;
  existing_product?: {
    id: number;
    name: string;
    barcode?: string | null;
    match_type?: string;
  } | null;
}

export interface GlobalCatalogStats {
  pending_review: number;
  approved: number;
  rejected: number;
  archived: number;
  total_imports: number;
}

export interface GlobalCatalogCategoryCount {
  name: string;
  products_count: number;
}

export interface TenantProductPreview {
  id: number;
  tenant_id: number;
  tenant_name: string;
  name: string;
  name_en?: string | null;
  brand?: string | null;
  category?: string | null;
  barcode?: string | null;
  unit: string;
  selling_price: number;
  image_url?: string | null;
  units_count: number;
  catalog_status?: string | null;
  catalog_id?: number | null;
}

export interface BulkImportItemInput {
  catalog_product_id: number;
  selling_price?: number;
  purchase_price?: number;
  stock_quantity?: number;
  category_id?: number;
  category?: string;
}

export interface BulkImportResult {
  imported_count: number;
  skipped_duplicates_count: number;
  errors_count: number;
  imported: Array<{
    id: number;
    name: string;
    sku: string;
    barcode?: string | null;
    global_catalog_product_id?: number | null;
  }>;
  skipped_duplicates: Array<{
    catalog_product_id: number;
    name: string;
    existing_product: { id: number; name: string; barcode?: string | null };
  }>;
  errors: Array<{
    catalog_product_id: number;
    name?: string;
    reason: string;
    code?: string;
  }>;
}

// ---------------------------------------------------------------------------
// Store Manager / Merchant APIs
// ---------------------------------------------------------------------------

export async function searchGlobalCatalog(params: {
  q?: string;
  barcode?: string;
  category?: string;
  page?: number;
  per_page?: number;
}) {
  const res = await apiFetch<{
    status: string;
    data: {
      data: GlobalCatalogProduct[];
      current_page: number;
      last_page: number;
      per_page: number;
      total: number;
    };
  }>("/api/catalog/search", {
    method: "GET",
    params,
  });

  return res.data;
}

export async function fetchGlobalCatalogCategories(): Promise<GlobalCatalogCategoryCount[]> {
  const res = await apiFetch<{ status: string; data: GlobalCatalogCategoryCount[] }>(
    "/api/catalog/categories",
    { method: "GET" }
  );
  return Array.isArray(res?.data) ? res.data : [];
}

export async function fetchGlobalCatalogItem(id: number): Promise<GlobalCatalogProduct> {
  const res = await apiFetch<{ status: string; data: GlobalCatalogProduct }>(
    `/api/catalog/${id}`,
    { method: "GET" }
  );
  return res.data;
}

export async function importCatalogProduct(payload: BulkImportItemInput) {
  return apiFetch<{
    status: string;
    message: string;
    data: {
      id: number;
      name: string;
      sku: string;
      barcode?: string | null;
    };
  }>("/api/catalog/import", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function bulkImportCatalogProducts(items: BulkImportItemInput[]): Promise<{
  message: string;
  data: BulkImportResult;
}> {
  return apiFetch<{
    status: string;
    message: string;
    data: BulkImportResult;
  }>("/api/catalog/bulk-import", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}

export async function nominateProductForCatalog(productId: number): Promise<{
  message: string;
  data: GlobalCatalogProduct;
}> {
  const res = await authFetch(`/api/products/${productId}/nominate-catalog`, {
    method: "POST",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const validationMsg =
      body?.errors && typeof body.errors === "object"
        ? Object.values(body.errors as Record<string, string[]>).flat().join(" — ")
        : "";
    throw new Error(validationMsg || body?.message || "تعذر ترشيح الصنف للكتالوج العام.");
  }
  return body;
}

// ---------------------------------------------------------------------------
// SuperAdmin Moderation & Master Catalog APIs
// ---------------------------------------------------------------------------

export async function fetchSuperAdminCatalogStats(): Promise<GlobalCatalogStats> {
  const res = await apiFetch<{ status: string; data: GlobalCatalogStats }>(
    "/api/super-admin/catalog/stats",
    { method: "GET" }
  );
  return res.data;
}

export async function listSuperAdminCatalog(params: {
  status?: string;
  source_type?: string;
  q?: string;
  category?: string;
  page?: number;
  per_page?: number;
}) {
  const res = await apiFetch<{
    status: string;
    data: {
      data: GlobalCatalogProduct[];
      current_page: number;
      last_page: number;
      per_page: number;
      total: number;
    };
  }>("/api/super-admin/catalog", {
    method: "GET",
    params,
  });

  return res.data;
}

export async function createSuperAdminCatalogItem(payload: Record<string, unknown>) {
  return apiFetch<{
    status: string;
    message: string;
    data: GlobalCatalogProduct;
  }>("/api/super-admin/catalog", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateSuperAdminCatalogItem(id: number, payload: Record<string, unknown>) {
  return apiFetch<{
    status: string;
    message: string;
    data: GlobalCatalogProduct;
  }>(`/api/super-admin/catalog/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function approveSuperAdminCatalogItem(id: number, payload: Record<string, unknown>) {
  return apiFetch<{
    status: string;
    message: string;
    data: GlobalCatalogProduct;
  }>(`/api/super-admin/catalog/${id}/approve`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function rejectSuperAdminCatalogItem(id: number, rejection_reason: string) {
  return apiFetch<{
    status: string;
    message: string;
    data: GlobalCatalogProduct;
  }>(`/api/super-admin/catalog/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ rejection_reason }),
  });
}

export async function deleteSuperAdminCatalogItem(id: number) {
  return apiFetch<{ status: string; message: string }>(
    `/api/super-admin/catalog/${id}`,
    { method: "DELETE" }
  );
}

export async function uploadSuperAdminCatalogImage(file: File): Promise<GlobalCatalogImage> {
  const compressed = await compressProductImage(file);
  const formData = new FormData();
  formData.append("file", compressed.mainBlob, compressed.mainFilename);
  formData.append("thumbnail", compressed.thumbBlob, compressed.thumbFilename);

  const res = await apiFetch<{ status: string; data: GlobalCatalogImage }>(
    "/api/super-admin/catalog/upload-image",
    {
      method: "POST",
      body: formData,
    }
  );
  return {
    ...res.data,
    alt_text: file.name ? file.name.replace(/\.[^.]+$/, "") : null,
  };
}

export async function importSuperAdminCatalogImageUrl(
  url: string,
  alt_text?: string
): Promise<GlobalCatalogImage> {
  const res = await apiFetch<{ status: string; data: GlobalCatalogImage }>(
    "/api/super-admin/catalog/import-image-url",
    {
      method: "POST",
      body: JSON.stringify({ url, alt_text }),
    }
  );
  return res.data;
}

export async function listTenantProductsForCatalog(params: {
  q?: string;
  tenant_id?: number;
}): Promise<TenantProductPreview[]> {
  const res = await apiFetch<{ status: string; data: TenantProductPreview[] }>(
    "/api/super-admin/catalog/tenant-products",
    {
      method: "GET",
      params,
    }
  );
  return Array.isArray(res?.data) ? res.data : [];
}

export async function pullTenantProductToCatalog(tenant_id: number, product_id: number) {
  return apiFetch<{
    status: string;
    message: string;
    data: GlobalCatalogProduct;
  }>("/api/super-admin/catalog/pull-tenant-product", {
    method: "POST",
    body: JSON.stringify({ tenant_id, product_id }),
  });
}
