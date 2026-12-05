// Servicio de promociones: cupones. Los tipos reflejan los DTO del backend
// (backend/Features/Promotions/CouponsDtos.cs). Cada endpoint exige su permiso
// promotion.*, así que un rol sin permiso recibe 403.
import {
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  buildQuery,
  type PagedQuery,
  type PagedResult,
} from './apiClient';

/* ----------------------------- Cupones ---------------------------------- */

// 'P' = porcentaje, 'A' = monto fijo.
export type CouponDiscountKind = 'P' | 'A';

// Cupón tal como lo devuelve la API (CouponDto).
export interface CouponItem {
  id: number;
  name: string;
  code: string;
  discountKind: CouponDiscountKind;
  percentage: number | null;
  amount: number | null;
  startDate: string;
  endDate: string;
  // null = usos ilimitados
  maxUses: number | null;
  timesUsed: number;
  minPurchaseAmount: number;
  active: boolean;
}

// Datos para crear o editar un cupón (CouponUpsertDto).
export interface CouponPayload {
  name: string;
  code: string;
  discountKind: CouponDiscountKind;
  percentage: number | null;
  amount: number | null;
  startDate: string;
  endDate: string;
  maxUses: number | null;
  minPurchaseAmount: number;
  active: boolean;
}

export function listCoupons(query: PagedQuery & { includeInactive?: boolean } = {}) {
  return apiGet<PagedResult<CouponItem>>(
    `/api/promotions/coupons${buildQuery({
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
      // el backend espera un booleano en la query; buildQuery solo acepta texto
      includeInactive: query.includeInactive ? 'true' : undefined,
    })}`
  );
}

export function createCoupon(payload: CouponPayload) {
  return apiPost<CouponItem>('/api/promotions/coupons', payload);
}

export function updateCoupon(id: number, payload: CouponPayload) {
  return apiPut<CouponItem>(`/api/promotions/coupons/${id}`, payload);
}

// Borrado lógico: el backend pone Active = 0.
export function deactivateCoupon(id: number) {
  return apiDelete(`/api/promotions/coupons/${id}`);
}

/* ---------------------------- Descuentos -------------------------------- */

// Objetivo del descuento: una prenda o un tipo de prenda, nunca los dos.
export interface DiscountTarget {
  clotheId: number | null;
  clotheTypeId: number | null;
}

// Descuento tal como lo devuelve la API (DiscountDto).
export interface DiscountItem {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  percentage: number;
  active: boolean;
  targets: DiscountTarget[];
}

// Datos para crear o editar un descuento (DiscountUpsertDto).
export interface DiscountPayload {
  name: string;
  startDate: string;
  endDate: string;
  percentage: number;
  active: boolean;
  targets: DiscountTarget[];
}

// Fila de impacto de un descuento (DiscountImpactDto).
export interface DiscountImpact {
  discountId: number;
  name: string;
  percentage: number;
  startDate: string;
  endDate: string;
  active: boolean;
  linesAffected: number;
  totalDiscounted: number;
}

export function listDiscounts(query: PagedQuery & { includeInactive?: boolean } = {}) {
  return apiGet<PagedResult<DiscountItem>>(
    `/api/promotions/discounts${buildQuery({
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
      includeInactive: query.includeInactive ? 'true' : undefined,
    })}`
  );
}

export function createDiscount(payload: DiscountPayload) {
  return apiPost<DiscountItem>('/api/promotions/discounts', payload);
}

export function updateDiscount(id: number, payload: DiscountPayload) {
  return apiPut<DiscountItem>(`/api/promotions/discounts/${id}`, payload);
}

// Borrado lógico: el backend pone Active = 0.
export function deactivateDiscount(id: number) {
  return apiDelete(`/api/promotions/discounts/${id}`);
}

// Líneas y monto descontado por campaña, desde vw_DiscountImpact.
export function getDiscountImpact() {
  return apiGet<DiscountImpact[]>('/api/promotions/discounts/impact');
}
