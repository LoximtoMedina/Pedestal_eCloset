// Servicio de recursos humanos: cargos, empleados, asistencia y planilla. Los
// tipos reflejan los DTO del backend (backend/Features/Hr/HrDtos.cs).
import {
  apiGet,
  apiPost,
  apiPut,
  buildQuery,
  type PagedQuery,
  type PagedResult,
} from './apiClient';

/* ----------------------------- Cargos ----------------------------------- */

// Cargo con el rol que hereda al contratar.
export interface PositionItem {
  id: number;
  name: string;
  description: string | null;
  roleId: number;
  roleName: string;
  active: boolean;
}

// Datos para crear o editar un cargo.
export interface PositionUpsertPayload {
  name: string;
  description: string | null;
  roleId: number;
}

export function listPositions() {
  return apiGet<PositionItem[]>('/api/hr/positions');
}

export function createPosition(payload: PositionUpsertPayload) {
  return apiPost<PositionItem>('/api/hr/positions', payload);
}

export function updatePosition(id: number, payload: PositionUpsertPayload) {
  return apiPut<PositionItem>(`/api/hr/positions/${id}`, payload);
}

/* ---------------------------- Empleados --------------------------------- */

// Asignación de cargo, tienda o área de un empleado.
export interface AssignmentItem {
  id: number;
  positionId: number;
  positionName: string;
  storeId: number | null;
  storeName: string | null;
  workAreaId: number | null;
  areaName: string | null;
  firstDate: string;
  lastDate: string | null;
  salary: number;
  active: boolean;
}

// Fila del listado de empleados con su asignación vigente.
export interface EmployeeListItem {
  id: number;
  personId: number;
  fullName: string;
  documentNumber: string | null;
  email: string | null;
  phone: string | null;
  positionName: string | null;
  storeId: number | null;
  storeName: string | null;
  workAreaId: number | null;
  areaName: string | null;
  salary: number;
  hireDate: string;
  active: boolean;
  // Marcajes de hoy (null si aún no marcó).
  checkIn: string | null;
  checkOut: string | null;
}

// Detalle del empleado con su historial de asignaciones.
export interface EmployeeDetail extends EmployeeListItem {
  firstName: string;
  middleName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  currentAssignment: AssignmentItem | null;
  assignments: AssignmentItem[];
}

// Contratación: datos de la persona, el cargo y el acceso al sistema.
export interface HireEmployeePayload {
  documentNumber: string;
  phone: string;
  firstName: string;
  middleName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  email: string;
  positionId: number;
  storeId: number | null;
  workAreaId: number | null;
  salary: number;
  hireDate: string | null;
  temporaryPassword: string;
}

// Datos personales que RR. HH. puede corregir.
export interface UpdateEmployeePayload {
  firstName: string;
  middleName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  email: string;
  phone: string;
}

// Cambio de cargo, tienda o salario.
export interface ChangePositionPayload {
  positionId: number;
  storeId: number | null;
  workAreaId: number | null;
  salary: number;
  effectiveDate: string | null;
}

export function listEmployees(query: PagedQuery & { storeId?: number } = {}) {
  return apiGet<PagedResult<EmployeeListItem>>(
    `/api/hr/employees${buildQuery({
      storeId: query.storeId,
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
    })}`
  );
}

export function getEmployee(id: number) {
  return apiGet<EmployeeDetail>(`/api/hr/employees/${id}`);
}

export function hireEmployee(payload: HireEmployeePayload) {
  return apiPost<EmployeeDetail>('/api/hr/employees', payload);
}

export function updateEmployee(id: number, payload: UpdateEmployeePayload) {
  return apiPut<EmployeeDetail>(`/api/hr/employees/${id}`, payload);
}

export function changeEmployeePosition(id: number, payload: ChangePositionPayload) {
  return apiPost<EmployeeDetail>(`/api/hr/employees/${id}/change-position`, payload);
}

// Ajusta el sueldo del empleado sin cambiar su cargo (aumento o reducción).
export function adjustEmployeeSalary(id: number, salary: number) {
  return apiPut<EmployeeDetail>(`/api/hr/employees/${id}/salary`, { salary });
}

export function terminateEmployee(
  id: number,
  payload: { terminationDate: string | null; reason: string | null }
) {
  return apiPost<void>(`/api/hr/employees/${id}/terminate`, payload);
}

/* ----------------------------- Planilla --------------------------------- */

// Fila de planilla de un empleado en un período.
export interface PayrollItem {
  id: number;
  employeeId: number;
  employeeName: string;
  storeId: number;
  storeName: string;
  periodStart: string;
  periodEnd: string;
  grossAmount: number;
  deductions: number;
  netAmount: number | null;
  paidDate: string | null;
  active: boolean;
}

export interface PayrollQuery extends PagedQuery {
  storeId?: number;
  employeeId?: number;
  periodStart?: string;
  periodEnd?: string;
}

export function listPayroll(query: PayrollQuery = {}) {
  return apiGet<PagedResult<PayrollItem>>(
    `/api/hr/payroll${buildQuery({
      storeId: query.storeId,
      employeeId: query.employeeId,
      periodStart: query.periodStart,
      periodEnd: query.periodEnd,
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
    })}`
  );
}

export function generatePayroll(payload: {
  periodStart: string;
  periodEnd: string;
  storeId: number | null;
}) {
  return apiPost<PayrollItem[]>('/api/hr/payroll/generate', payload);
}

export function payPayroll(id: number, paidDate: string | null) {
  return apiPut<PayrollItem>(`/api/hr/payroll/${id}/pay`, { paidDate });
}

/* --------------------------- Asistencia --------------------------------- */

// Asistencia de un empleado en un día (AttendanceDayDto).
export interface AttendanceDayItem {
  employeeId: number;
  fullName: string;
  positionName: string | null;
  storeId: number;
  storeName: string;
  workDate: string;
  checkIn: string | null;
  checkOut: string | null;
}

// Resultado del marcaje (AttendanceResultDto).
export interface AttendanceResult {
  employeeId: number;
  kind: string;
  message: string;
}

// Asistencia del día: sin tienda ni fecha el backend usa la del token y hoy.
export function listAttendance(query: { storeId?: number; date?: string } = {}) {
  return apiGet<AttendanceDayItem[]>(
    `/api/hr/attendance${buildQuery({ storeId: query.storeId, date: query.date })}`
  );
}

// Marca la llegada (IN) o la salida (OUT); sin employeeId usa el de la cuenta.
export function registerAttendance(payload: {
  employeeId?: number;
  storeId?: number;
  kind: 'IN' | 'OUT';
}) {
  return apiPost<AttendanceResult>('/api/hr/attendance', payload);
}
