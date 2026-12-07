// Servicio de administración: países, áreas de trabajo, tiendas,
// roles/permisos y acciones sobre cuentas. Los tipos reflejan los DTO del
// backend (backend/Features/Admin/AdminDtos.cs).
import {
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  buildQuery,
  type PagedQuery,
  type PagedResult,
} from './apiClient';

/* ----------------------------- Áreas ------------------------------------ */

// Fila del listado de áreas (AreaListItemDto).
export interface AreaListItem {
  id: number;
  name: string;
  nationId: number;
  nationName: string;
  description: string | null;
  storeCount: number;
  managerName: string | null;
  active: boolean;
  registrationDate: string;
}

// Datos para crear o editar un área (AreaUpsertDto).
export interface AreaUpsertPayload {
  name: string;
  // País del área: con un solo país activo el backend lo resuelve solo.
  nationId: number | null;
  description: string | null;
}

export function listAreas(query: PagedQuery = {}) {
  return apiGet<PagedResult<AreaListItem>>(
    `/api/admin/areas${buildQuery({ page: query.page, pageSize: query.pageSize, search: query.search })}`
  );
}

export function createArea(payload: AreaUpsertPayload) {
  return apiPost<AreaListItem>('/api/admin/areas', payload);
}

export function updateArea(id: number, payload: AreaUpsertPayload) {
  return apiPut<AreaListItem>(`/api/admin/areas/${id}`, payload);
}

export function deactivateArea(id: number) {
  return apiDelete(`/api/admin/areas/${id}`);
}

/* ---------------------------- Tiendas ----------------------------------- */

// Tipos de tienda que admite la tabla Store.
export type StoreTypeCode = 'PHYSICAL' | 'WAREHOUSE' | 'VIRTUAL';

// Fila del listado de tiendas (StoreListItemDto).
export interface StoreListItem {
  id: number;
  name: string;
  direction: string | null;
  storeType: StoreTypeCode;
  workAreaId: number;
  workAreaName: string;
  active: boolean;
}

// Detalle de una tienda (StoreDetailDto).
export interface StoreDetail extends StoreListItem {
  registrationDate: string;
  updatedAt: string | null;
}

// Datos para crear o editar una tienda (StoreUpsertDto).
export interface StoreUpsertPayload {
  name: string;
  direction: string | null;
  storeType: StoreTypeCode;
  workAreaId: number;
}

export function listStores(query: PagedQuery & { workAreaId?: number } = {}) {
  return apiGet<PagedResult<StoreListItem>>(
    `/api/admin/stores${buildQuery({
      workAreaId: query.workAreaId,
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
    })}`
  );
}

export function getStore(id: number) {
  return apiGet<StoreDetail>(`/api/admin/stores/${id}`);
}

export function createStore(payload: StoreUpsertPayload) {
  return apiPost<StoreDetail>('/api/admin/stores', payload);
}

export function updateStore(id: number, payload: StoreUpsertPayload) {
  return apiPut<StoreDetail>(`/api/admin/stores/${id}`, payload);
}

export function deactivateStore(id: number) {
  return apiDelete(`/api/admin/stores/${id}`);
}

/* ------------------------ Roles y permisos ------------------------------ */

// Permiso del catálogo de seguridad (PermissionDto).
export interface PermissionItem {
  id: number;
  code: string;
  module: string;
  actionType: string;
}

// Rol con su matriz de permisos (RoleDto).
export interface RoleItem {
  id: number;
  name: string;
  description: string | null;
  hierarchyLevel: number;
  scopeType: string;
  active: boolean;
  permissions: PermissionItem[];
}

// Rol efectivo de una cuenta (AccountRoleDto).
export interface AccountRoleItem {
  roleId: number;
  name: string;
  hierarchyLevel: number;
  scopeType: string;
  registrationDate: string;
}

export function listRoles() {
  return apiGet<RoleItem[]>('/api/admin/roles');
}

export function listPermissions() {
  return apiGet<PermissionItem[]>('/api/admin/permissions');
}

export function updateRolePermissions(roleId: number, permissionIds: number[]) {
  return apiPut<RoleItem>(`/api/admin/roles/${roleId}/permissions`, { permissionIds });
}

export function getAccountRoles(accountId: number) {
  return apiGet<AccountRoleItem[]>(`/api/admin/accounts/${accountId}/roles`);
}

export function assignAccountRole(accountId: number, roleId: number) {
  return apiPost<AccountRoleItem[]>(`/api/admin/accounts/${accountId}/roles`, { roleId });
}

export function removeAccountRole(accountId: number, roleId: number) {
  return apiDelete(
    `/api/admin/accounts/${accountId}/roles/${roleId}`
  ) as unknown as Promise<void>;
}

/* ---------------------------- Cuentas ----------------------------------- */

// Estado de la cuenta tras desbloquearla (AccountUnlockDto).
export interface AccountUnlockResult {
  accountId: number;
  username: string;
  isLocked: boolean;
  failedAttempts: number;
}

// Desbloquea una cuenta bloqueada por intentos fallidos (jefe de tienda o superior).
export function unlockAccount(accountId: number) {
  return apiPost<AccountUnlockResult>(`/api/admin/accounts/${accountId}/unlock`);
}

/* ---------------------------- Países ------------------------------------ */

// Fila del listado de países (NationListItemDto).
export interface NationListItem {
  id: number;
  name: string;
  isoCode: string | null;
  currencyCode: string | null;
  description: string | null;
  areaCount: number;
  active: boolean;
  registrationDate: string;
}

// Datos para crear o editar un país (NationUpsertDto).
export interface NationUpsertPayload {
  name: string;
  isoCode: string | null;
  currencyCode: string | null;
  description: string | null;
}

// Lista de países activos (GET /api/admin/nations).
export function listNations() {
  return apiGet<NationListItem[]>('/api/admin/nations');
}

export function createNation(payload: NationUpsertPayload) {
  return apiPost<NationListItem>('/api/admin/nations', payload);
}

export function updateNation(id: number, payload: NationUpsertPayload) {
  return apiPut<NationListItem>(`/api/admin/nations/${id}`, payload);
}

// Borrado lógico: el backend responde 409 si el país todavía tiene áreas activas.
export function deactivateNation(id: number) {
  return apiDelete(`/api/admin/nations/${id}`);
}

/* ---------------------------- Resumen ----------------------------------- */

// Resumen financiero y de planilla del alcance consultado (AdminSummaryDto).
export interface AdminSummary {
  scopeName: string;
  from: string;
  to: string;
  income: number;
  expenses: number;
  profit: number;
  storeCount: number;
  areaCount: number;
  employeeCount: number;
  payrollGross: number;
  payrollDeductions: number;
  payrollNet: number;
  payrollPaid: number;
  payrollPending: number;
}

// Sin filtros devuelve la nación completa y los últimos doce meses.
export function getAdminSummary(
  query: { storeId?: number; areaId?: number; from?: string; to?: string } = {}
) {
  return apiGet<AdminSummary>(
    `/api/admin/summary${buildQuery({
      storeId: query.storeId,
      areaId: query.areaId,
      from: query.from,
      to: query.to,
    })}`
  );
}
