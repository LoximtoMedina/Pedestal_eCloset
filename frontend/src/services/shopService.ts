// Servicio de la tienda en línea. Los tipos reflejan los DTO del backend
// (backend/Features/Shop/ShopDtos.cs). El catálogo es público: no exige token.
import { apiGet, buildQuery, type PagedResult } from './apiClient';

/* ---------------------------- Catálogo ---------------------------------- */

// Filtros que acepta GET /api/shop/catalog (CatalogFilterDto).
export interface CatalogQuery {
  clotheTypeId?: number;
  brand?: string;
  sizeId?: number;
  colorId?: number;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
  page?: number;
  pageSize?: number;
}

// Prenda del listado (ClotheListItemDto).
export interface ClotheListItem {
  id: number;
  name: string;
  brand: string | null;
  clotheType: string;
  // precio efectivo más bajo entre las variantes activas
  priceFrom: number;
  // valor de Clothe.ImageFileId: puede ser una URL o el publicId de Cloudinary
  imageUrl: string | null;
  hasStock: boolean;
}

// Opción simple de los filtros (CatalogOptionDto): tipo, talla.
export interface CatalogOption {
  id: number;
  name: string;
}

// Color disponible en el catálogo (CatalogColorDto).
export interface CatalogColor extends CatalogOption {
  hexCode: string | null;
}

// Valores para armar los filtros (CatalogFiltersDto).
export interface CatalogFilters {
  types: CatalogOption[];
  brands: string[];
  sizes: CatalogOption[];
  colors: CatalogColor[];
  minPrice: number;
  maxPrice: number;
}

// Prendas del catálogo con los filtros aplicados y paginadas.
export function getCatalog(query: CatalogQuery = {}) {
  return apiGet<PagedResult<ClotheListItem>>(
    `/api/shop/catalog${buildQuery({
      clotheTypeId: query.clotheTypeId,
      brand: query.brand,
      sizeId: query.sizeId,
      colorId: query.colorId,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      search: query.search,
      page: query.page,
      pageSize: query.pageSize,
    })}`
  );
}

// Tipos, marcas, tallas, colores y rango de precio reales del catálogo.
export function getCatalogFilters() {
  return apiGet<CatalogFilters>('/api/shop/catalog/filters');
}
