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

export interface ProductUnitDto {
  id?: number | null;
  product_id?: number;
  name: string;
  unit_type?: "base" | "medium" | "large" | string;
  parent_unit_name?: string | null;
  factor: number;
  barcode?: string | null;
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

export interface Product {
  id: number;
  tenantId: number;
  barcode: string;
  name: string;
  category: string;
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
