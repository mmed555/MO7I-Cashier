export interface ProductImageDto {
  id?: number;
  product_id?: number;
  product_unit_id?: number | null;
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

export interface BrandDto {
  id: number;
  tenant_id?: number;
  name: string;
  name_en?: string | null;
  slug: string;
  logo_url?: string | null;
  sort_order?: number;
  is_active?: boolean;
  products_count?: number;
  families_count?: number;
}

export interface ProductBarcodeDto {
  id?: number;
  product_unit_id?: number;
  barcode: string;
  type: "manufacturer" | "carton" | "internal" | "alias" | string;
  is_primary?: boolean;
}

export interface ProductAttributeValueDto {
  id: number;
  attribute_id: number;
  value: string;
  color_hex?: string | null;
  sort_order?: number;
}

export interface ProductAttributeDto {
  id: number;
  name: string;
  code: string;
  sort_order?: number;
  values?: ProductAttributeValueDto[];
}

export interface ProductUnitDto {
  id?: number | null;
  product_id?: number;
  name: string;
  unit_type?: "base" | "medium" | "large" | string;
  parent_unit_name?: string | null;
  factor: number;
  barcode?: string | null;
  barcodes?: ProductBarcodeDto[];
  is_default_sale?: boolean;
  is_default_purchase?: boolean;
  show_in_store?: boolean;
  purchase_price: number;
  selling_price: number;
  half_wholesale_price?: number | null;
  wholesale_price?: number | null;
  min_price?: number | null;
  image?: string | null;
  image_url?: string | null;
  thumbnail_url?: string | null;
  images?: ProductImageDto[];
  available_stock?: number;
  stock_in_unit?: number;
  sort_order?: number;
}

export interface ProductFamilyDto {
  id: number;
  tenant_id?: number;
  name: string;
  name_en?: string | null;
  slug: string;
  description?: string | null;
  category_id?: number | null;
  brand_id?: number | null;
  brand?: BrandDto | null;
  primary_image_url?: string | null;
  is_taxable?: boolean;
  show_in_store?: boolean;
  is_active?: boolean;
  axes?: Array<ProductAttributeDto & { selected_values?: ProductAttributeValueDto[] }>;
  members_count?: number;
  active_members_count?: number;
  total_stock_quantity?: number;
  price_min?: number;
  price_max?: number;
  members?: Array<Record<string, unknown>>;
}

export interface Product {
  id: number;
  tenantId: number;
  barcode: string;
  name: string;
  category: string;
  brandId?: number | null;
  brand?: string | null;
  productFamilyId?: number | null;
  variantSignature?: string | null;
  purchasePrice: number;
  sellingPrice: number;
  stockQuantity: number;
  minStockLevel: number;
  unit: string;
  isTaxable: boolean;
  taxRate?: number;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  images?: ProductImageDto[];
  units?: ProductUnitDto[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

