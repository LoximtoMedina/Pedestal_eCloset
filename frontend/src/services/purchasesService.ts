// Servicio de compras. Los tipos reflejan los DTO del backend
// (backend/Features/Purchases/PurchasesDtos.cs). Cada endpoint exige su permiso
// purchase.*, así que un rol sin permiso recibe 403.
import {
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  buildQuery,
  type PagedQuery,
  type PagedResult,
} from './apiClient';

/* --------------------------- Proveedores -------------------------------- */

// 'N' = persona natural, 'J' = persona jurídica.
export type SupplierTypeCode = 'N' | 'J';

// Fila del listado (SupplierListItemDto).
export interface SupplierListItem {
  id: number;
  supplierType: SupplierTypeCode;
  name: string;
  documentId: string | null;
  email: string | null;
  phone: string | null;
  active: boolean;
}

// Comparación de precios por prenda (SupplierPriceComparisonDto).
export interface SupplierPriceComparison {
  clotheId: number;
  clotheName: string;
  avgUnitCost: number | null;
  minUnitCost: number | null;
  maxUnitCost: number | null;
  unitsBought: number | null;
}

// Detalle de un proveedor (SupplierDetailDto).
export interface SupplierDetail extends SupplierListItem {
  firstName: string | null;
  middleName: string | null;
  firstSurname: string | null;
  secondSurname: string | null;
  businessName: string | null;
  tradeName: string | null;
  taxId: string | null;
  direction: string | null;
  city: string | null;
  totalSpent: number;
  orderCount: number;
  unitsBought: number;
  priceComparison: SupplierPriceComparison[];
}

// Datos para crear o editar (SupplierCreateDto). El tipo no cambia al editar.
export interface SupplierPayload {
  supplierType: SupplierTypeCode;
  documentId?: string | null;
  firstName?: string | null;
  middleName?: string | null;
  firstSurname?: string | null;
  secondSurname?: string | null;
  businessName?: string | null;
  tradeName?: string | null;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  direction?: string | null;
  city?: string | null;
}

export function listSuppliers(query: PagedQuery & { includeInactive?: boolean } = {}) {
  return apiGet<PagedResult<SupplierListItem>>(
    `/api/purchases/suppliers${buildQuery({
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
      includeInactive: query.includeInactive ? 'true' : undefined,
    })}`
  );
}

export function getSupplier(id: number) {
  return apiGet<SupplierDetail>(`/api/purchases/suppliers/${id}`);
}

export function createSupplier(payload: SupplierPayload) {
  return apiPost<SupplierDetail>('/api/purchases/suppliers', payload);
}

export function updateSupplier(id: number, payload: SupplierPayload) {
  return apiPut<SupplierDetail>(`/api/purchases/suppliers/${id}`, payload);
}

// Borrado lógico: falla con 409 si el proveedor tiene órdenes abiertas.
export function deactivateSupplier(id: number) {
  return apiDelete(`/api/purchases/suppliers/${id}`);
}

// Proveedor habilitado en una tienda (StoreSupplierDto).
export interface StoreSupplierItem {
  storeId: number;
  supplierId: number;
  supplierName: string;
  supplierType: SupplierTypeCode;
  assignedDate: string;
}

export function listStoreSuppliers(storeId?: number) {
  return apiGet<StoreSupplierItem[]>(
    `/api/purchases/suppliers/assigned${buildQuery({ storeId })}`
  );
}

export function assignSupplierToStore(supplierId: number, storeId: number) {
  return apiPost<StoreSupplierItem>(
    `/api/purchases/suppliers/${supplierId}/assign${buildQuery({ storeId })}`
  );
}

export function removeSupplierFromStore(supplierId: number, storeId: number) {
  return apiDelete(
    `/api/purchases/suppliers/${supplierId}/assign${buildQuery({ storeId })}`
  );
}

/* ------------------------ Órdenes de compra ----------------------------- */

// Estados de la orden: DRAFT → SENT → RECEIVED, o CANCELLED.
export type PurchaseOrderStatus = 'DRAFT' | 'SENT' | 'RECEIVED' | 'CANCELLED';

// Fila del listado (PurchaseOrderListItemDto).
export interface PurchaseOrderListItem {
  id: number;
  orderNumber: string;
  supplierId: number;
  supplierName: string;
  storeId: number;
  storeName: string;
  orderDate: string;
  receivedDate: string | null;
  status: PurchaseOrderStatus;
  total: number;
  itemCount: number;
}

// Línea de la orden (PurchaseOrderLineDto).
export interface PurchaseOrderLine {
  id: number;
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  quantity: number;
  unitCost: number;
  subTotal: number;
  receivedQuantity: number;
}

// Detalle de la orden (PurchaseOrderDetailDto).
export interface PurchaseOrderDetail extends PurchaseOrderListItem {
  employeeId: number | null;
  employeeName: string | null;
  notes: string | null;
  registrationDate: string;
  lines: PurchaseOrderLine[];
}

// Filtros del listado (query de GET /api/purchases/orders).
export interface PurchaseOrderQuery extends PagedQuery {
  status?: string;
  storeId?: number;
  supplierId?: number;
  from?: string;
  to?: string;
}

// Línea nueva al crear o editar una orden (PurchaseOrderLineUpsertDto).
export interface PurchaseOrderLinePayload {
  clotheVariantId: number;
  quantity: number;
  unitCost: number;
}

// El total nunca se envía: lo calcula el servicio desde las líneas.
export interface PurchaseOrderPayload {
  supplierId: number;
  storeId?: number | null;
  orderDate?: string | null;
  notes?: string | null;
  lines: PurchaseOrderLinePayload[];
}

export function listPurchaseOrders(query: PurchaseOrderQuery = {}) {
  return apiGet<PagedResult<PurchaseOrderListItem>>(
    `/api/purchases/orders${buildQuery({
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
      status: query.status,
      storeId: query.storeId,
      supplierId: query.supplierId,
      from: query.from,
      to: query.to,
    })}`
  );
}

export function getPurchaseOrder(id: number) {
  return apiGet<PurchaseOrderDetail>(`/api/purchases/orders/${id}`);
}

export function createPurchaseOrder(payload: PurchaseOrderPayload) {
  return apiPost<PurchaseOrderDetail>('/api/purchases/orders', payload);
}

// DRAFT → SENT.
export function sendPurchaseOrder(id: number) {
  return apiPost<PurchaseOrderDetail>(`/api/purchases/orders/${id}/send`);
}

// Solo SENT o DRAFT; repone estados y no toca stock.
export function cancelPurchaseOrder(id: number) {
  return apiPost<PurchaseOrderDetail>(`/api/purchases/orders/${id}/cancel`);
}

// Recepción de la orden: una línea por detalle, con lote y cubículo.
export interface ReceiveOrderLinePayload {
  purchaseOrderDetailId: number;
  batchNumber: string;
  cubicleId: number;
  quantityReceived: number;
  elaborationDate: string | null;
}

export function receivePurchaseOrder(id: number, lines: ReceiveOrderLinePayload[]) {
  return apiPost<PurchaseOrderDetail>(`/api/purchases/orders/${id}/receive`, { lines });
}
