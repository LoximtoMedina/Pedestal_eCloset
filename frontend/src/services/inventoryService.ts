// Servicio de inventario: estanterías, cubículos, stock por variante,
// movimientos y traspasos entre tiendas. Los tipos reflejan los DTO del backend
// (backend/Features/Inventory/InventoryDtos.cs).
import {
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  buildQuery,
  type PagedQuery,
  type PagedResult,
} from './apiClient';

/* -------------------------- Estanterías --------------------------------- */

// Cubículo de un estante con la cantidad de prendas que guarda.
export interface CubicleItem {
  id: number;
  rackId: number;
  cubicleNumber: string;
  name: string | null;
  description: string | null;
  active: boolean;
  totalQuantity: number;
}

// Estante con sus cubículos.
export interface RackItem {
  id: number;
  storeId: number;
  rackNumber: string;
  zone: string;
  name: string | null;
  description: string | null;
  active: boolean;
  cubicles: CubicleItem[];
}

// Datos para crear o editar un estante.
export interface RackUpsertPayload {
  storeId: number;
  rackNumber: string;
  zone: string;
  name: string | null;
  description: string | null;
}

// Datos para crear o editar un cubículo.
export interface CubicleUpsertPayload {
  cubicleNumber: string;
  name: string | null;
  description: string | null;
}

export function listRacks(storeId?: number) {
  return apiGet<RackItem[]>(
    `/api/inventory/racks${buildQuery({ storeId })}`
  );
}

export function createRack(payload: RackUpsertPayload) {
  return apiPost<RackItem>('/api/inventory/racks', payload);
}

export function updateRack(id: number, payload: RackUpsertPayload) {
  return apiPut<RackItem>(`/api/inventory/racks/${id}`, payload);
}

export function deactivateRack(id: number) {
  return apiDelete(`/api/inventory/racks/${id}`);
}

export function createCubicle(rackId: number, payload: CubicleUpsertPayload) {
  return apiPost<CubicleItem>(`/api/inventory/racks/${rackId}/cubicles`, payload);
}

export function updateCubicle(id: number, payload: CubicleUpsertPayload) {
  return apiPut<CubicleItem>(`/api/inventory/cubicles/${id}`, payload);
}

export function deactivateCubicle(id: number) {
  return apiDelete(`/api/inventory/cubicles/${id}`);
}

/* ----------------------------- Stock ------------------------------------ */

// Cantidad de una variante dentro de un cubículo concreto.
export interface StockLocationItem {
  cubicleId: number;
  cubicleName: string;
  rackNumber: string;
  quantity: number;
}

// Fila de stock: una por variante, con el desglose por cubículo.
export interface StockItem {
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  sizeName: string;
  colorName: string;
  totalQuantity: number;
  minStock: number;
  lowStock: boolean;
  locations: StockLocationItem[];
}

// Alerta de stock bajo (vw_LowStock).
export interface LowStockItem {
  storeId: number;
  storeName: string;
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  sizeName: string;
  colorName: string;
  quantity: number;
  minStock: number;
}

// Fija la cantidad de una variante en un cubículo.
export interface StockAssignPayload {
  clotheVariantId: number;
  cubicleId: number;
  quantity: number;
  reason: string | null;
}

export function listStock(query: PagedQuery & { storeId?: number } = {}) {
  return apiGet<PagedResult<StockItem>>(
    `/api/inventory/stock${buildQuery({
      storeId: query.storeId,
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
    })}`
  );
}

export function listLowStock(storeId?: number) {
  return apiGet<LowStockItem[]>(`/api/inventory/stock/low${buildQuery({ storeId })}`);
}

// Faltante de la tienda con la recomendación de reposición (usp_StoreShortage).
export interface ShortageItem {
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  minStock: number;
  quantity: number;
  missing: number;
  suppliersAvailable: number;
  advice: string;
}

export function listShortage(storeId?: number) {
  return apiGet<ShortageItem[]>(`/api/inventory/stock/shortage${buildQuery({ storeId })}`);
}

export function assignStock(payload: StockAssignPayload) {
  return apiPut<StockLocationItem>('/api/inventory/stock/assign', payload);
}

/* -------------------------- Movimientos --------------------------------- */

// Movimiento de inventario ya registrado.
export interface StockMovementItem {
  id: number;
  movementType: string;
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  quantity: number;
  fromCubicleId: number | null;
  fromCubicleName: string | null;
  toCubicleId: number | null;
  toCubicleName: string | null;
  reason: string | null;
  employeeId: number | null;
  employeeName: string | null;
  registrationDate: string;
}

// Movimiento manual: TRANSFER entre cubículos o ADJUST (entrada o merma).
export interface CreateMovementPayload {
  movementType: 'TRANSFER' | 'ADJUST';
  clotheVariantId: number;
  quantity: number;
  fromCubicleId?: number | null;
  toCubicleId?: number | null;
  reason?: string | null;
}

export interface MovementQuery extends PagedQuery {
  storeId?: number;
  clotheVariantId?: number;
  movementType?: string;
  from?: string;
  to?: string;
}

export function listMovements(query: MovementQuery = {}) {
  return apiGet<PagedResult<StockMovementItem>>(
    `/api/inventory/movements${buildQuery({
      storeId: query.storeId,
      clotheVariantId: query.clotheVariantId,
      movementType: query.movementType,
      from: query.from,
      to: query.to,
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
    })}`
  );
}

export function createMovement(payload: CreateMovementPayload) {
  return apiPost<StockMovementItem>('/api/inventory/movements', payload);
}

/* --------------------------- Traspasos ---------------------------------- */

// Fila del tablero de traspasos (TransferListItemDto).
export interface TransferListItem {
  id: number;
  requestNumber: string;
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  sizeName: string;
  colorName: string;
  quantity: number;
  fromStoreId: number;
  fromStoreName: string;
  toStoreId: number;
  toStoreName: string;
  status: string;
  requestNote: string | null;
  responseNote: string | null;
  requestedAt: string;
  respondedAt: string | null;
}

// Solicitudes que la tienda pidió y las que otras tiendas le pidieron.
export interface TransferBoard {
  storeId: number;
  storeName: string;
  outgoing: TransferListItem[];
  incoming: TransferListItem[];
}

// Resultado de crear o responder un traspaso (TransferResultDto).
export interface TransferResult {
  requestId: number;
  status: string;
  message: string;
}

// Datos de la solicitud: la tienda de origen es la que entrega.
export interface RequestTransferPayload {
  clotheVariantId: number;
  fromStoreId: number;
  toStoreId: number;
  quantity: number;
  note: string | null;
}

// Tablero de traspasos de la tienda (sin storeId usa la del token).
export function listTransfers(storeId?: number) {
  return apiGet<TransferBoard>(`/api/inventory/transfers${buildQuery({ storeId })}`);
}

export function requestTransfer(payload: RequestTransferPayload) {
  return apiPost<TransferResult>('/api/inventory/transfers', payload);
}

// La tienda de origen aprueba (mueve el stock) o rechaza con un motivo.
export function respondTransfer(id: number, payload: { accept: boolean; note: string | null }) {
  return apiPost<TransferResult>(`/api/inventory/transfers/${id}/respond`, payload);
}
