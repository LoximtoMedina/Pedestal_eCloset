// Servicio del gestor genérico de tablas del administrador. Los tipos reflejan
// los DTO del backend (backend/Features/Admin/TableManagerDtos.cs).
import { apiDelete, apiGet, apiPost, apiPut, buildQuery } from './apiClient';

// Tabla editable del gestor (TableCatalogItemDto).
export interface TableCatalogItem {
  name: string;
  label: string;
  columnCount: number;
}

// Columna de una tabla con su tipo y banderas de clave (TableColumnDto).
export interface TableColumn {
  name: string;
  dataType: string;
  nullable: boolean;
  isPrimaryKey: boolean;
  isIdentity: boolean;
  maxLength: number | null;
  // tabla y columna referenciadas cuando la columna es llave foránea
  referencesTable: string | null;
  referencesColumn: string | null;
}

// Opción de un selector de llave foránea (TableOptionDto).
export interface TableOption {
  value: string;
  label: string;
}

// Fila con los valores de cada columna en texto.
export type TableRow = Record<string, string | null>;

// Página de filas con el esquema de la tabla (TableRowsDto).
export interface TableRowsPage {
  name: string;
  label: string;
  columns: TableColumn[];
  rows: TableRow[];
  total: number;
  page: number;
  pageSize: number;
}

// Valores que viajan al backend en un alta o una edición.
export interface TableRowPayload {
  values: Record<string, string | null>;
}

export function listTables() {
  return apiGet<TableCatalogItem[]>('/api/admin/tables');
}

export function getTableRows(
  table: string,
  params: { page: number; pageSize: number; search?: string }
) {
  return apiGet<TableRowsPage>(`/api/admin/tables/${table}${buildQuery(params)}`);
}

export function getColumnOptions(table: string, column: string) {
  return apiGet<TableOption[]>(`/api/admin/tables/${table}/options/${column}`);
}

export function insertRow(table: string, payload: TableRowPayload) {
  return apiPost<TableRowsPage>(`/api/admin/tables/${table}`, payload);
}

export function updateRow(table: string, id: string, payload: TableRowPayload) {
  return apiPut<TableRowsPage>(`/api/admin/tables/${table}/${encodeURIComponent(id)}`, payload);
}

export function deleteRow(table: string, id: string) {
  return apiDelete(`/api/admin/tables/${table}/${encodeURIComponent(id)}`);
}
