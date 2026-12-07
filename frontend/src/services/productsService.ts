// Servicio del catálogo de productos del panel de administración (prendas y
// variantes). Los tipos reflejan los DTO del backend
// (backend/Features/Products/ProductsDtos.cs).
import {
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  buildQuery,
  type PagedQuery,
  type PagedResult,
} from './apiClient';

// Opción de un catálogo (tipo, talla o color).
export interface CatalogOption {
  id: number;
  name: string;
}

// Catálogos que necesitan los formularios (GET /api/admin/products/catalogs).
export interface ProductCatalogs {
  types: CatalogOption[];
  sizes: CatalogOption[];
  colors: CatalogOption[];
}

// Fila del listado de prendas (ProductListItemDto).
export interface ProductListItem {
  id: number;
  name: string;
  brand: string | null;
  clotheTypeId: number;
  clotheTypeName: string;
  basePrice: number;
  imageFileId: string | null;
  variantCount: number;
  active: boolean;
  registrationDate: string;
}

// Variante (talla y color) de una prenda (ProductVariantDto).
export interface ProductVariantItem {
  id: number;
  sizeId: number;
  sizeName: string;
  colorId: number;
  colorName: string;
  sku: string;
  priceOverride: number | null;
  minStock: number;
  active: boolean;
}

// Detalle de la prenda con sus variantes (ProductDetailDto).
export interface ProductDetail {
  id: number;
  name: string;
  brand: string | null;
  description: string | null;
  clotheTypeId: number;
  clotheTypeName: string;
  basePrice: number;
  imageFileId: string | null;
  active: boolean;
  registrationDate: string;
  updatedAt: string | null;
  variants: ProductVariantItem[];
}

// Datos para crear o editar una prenda (ProductUpsertDto).
export interface ProductUpsertPayload {
  name: string;
  brand: string | null;
  description: string | null;
  clotheTypeId: number;
  basePrice: number;
  imageFileId: string | null;
}

// Datos para crear o editar una variante (VariantUpsertDto).
export interface VariantUpsertPayload {
  sizeId: number;
  colorId: number;
  sku: string | null;
  priceOverride: number | null;
  minStock: number;
}

// Listado paginado de prendas con búsqueda por nombre o marca.
export function listProducts(query: PagedQuery & { includeInactive?: boolean } = {}) {
  return apiGet<PagedResult<ProductListItem>>(
    `/api/admin/products${buildQuery({
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
      includeInactive: query.includeInactive ? 'true' : undefined,
    })}`
  );
}

export function getProductCatalogs() {
  return apiGet<ProductCatalogs>('/api/admin/products/catalogs');
}

export function getProduct(id: number) {
  return apiGet<ProductDetail>(`/api/admin/products/${id}`);
}

export function createProduct(payload: ProductUpsertPayload) {
  return apiPost<ProductDetail>('/api/admin/products', payload);
}

export function updateProduct(id: number, payload: ProductUpsertPayload) {
  return apiPut<ProductDetail>(`/api/admin/products/${id}`, payload);
}

// Borrado lógico de la prenda junto con sus variantes.
export function deactivateProduct(id: number) {
  return apiDelete(`/api/admin/products/${id}`);
}

export function createVariant(productId: number, payload: VariantUpsertPayload) {
  return apiPost<ProductVariantItem>(`/api/admin/products/${productId}/variants`, payload);
}

export function updateVariant(
  productId: number,
  variantId: number,
  payload: VariantUpsertPayload
) {
  return apiPut<ProductVariantItem>(
    `/api/admin/products/${productId}/variants/${variantId}`,
    payload
  );
}

export function deactivateVariant(productId: number, variantId: number) {
  return apiDelete(`/api/admin/products/${productId}/variants/${variantId}`);
}
