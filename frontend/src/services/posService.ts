// Servicio del punto de venta. Los tipos reflejan los DTO del backend
// (backend/Features/Pos/PosDtos.cs). El cobro todavía no se usa desde aquí:
// falta el endpoint que liste los métodos de pago (PaymentMethodId).
import { apiGet, apiPost, buildQuery } from './apiClient';

/* ------------------------------ Cajas ----------------------------------- */

// Caja de una tienda (CashRegisterDto).
export interface CashRegister {
  id: number;
  storeId: number;
  name: string;
  description: string | null;
  active: boolean;
}

export function listRegisters(storeId?: number) {
  return apiGet<CashRegister[]>(`/api/pos/registers${buildQuery({ storeId })}`);
}

/* ------------------------------ Turnos ---------------------------------- */

// Resumen del turno de caja (ShiftSummaryDto).
export interface ShiftSummary {
  cashShiftId: number;
  storeId: number;
  cashRegisterId: number;
  cashRegisterName: string;
  employeeId: number;
  employeeName: string;
  openedAt: string;
  closedAt: string | null;
  status: string;
  openingAmount: number;
  cashSales: number;
  cardSales: number;
  expectedCash: number;
  closingAmount: number | null;
  cashDifference: number | null;
}

// Turno abierto del empleado de la sesión. El backend responde 404 si no hay.
export function getCurrentShift() {
  return apiGet<ShiftSummary | null>('/api/pos/shifts/current');
}

export function openShift(payload: { cashRegisterId: number; openingAmount: number }) {
  return apiPost<ShiftSummary>('/api/pos/shifts/open', payload);
}

export function closeShift(id: number, payload: { closingAmount: number }) {
  return apiPost<ShiftSummary>(`/api/pos/shifts/${id}/close`, payload);
}

export function listShifts(storeId?: number) {
  return apiGet<ShiftSummary[]>(`/api/pos/shifts${buildQuery({ storeId })}`);
}

/* --------------------------- Búsquedas ---------------------------------- */

// Variante vendible con su existencia en la tienda (PosProductDto).
export interface PosProduct {
  clotheVariantId: number;
  clotheId: number;
  sku: string;
  clotheName: string;
  sizeName: string | null;
  colorName: string | null;
  unitPrice: number;
  availableStock: number;
}

// Cliente encontrado por documento, nombre o correo (CustomerSearchResultDto).
export interface PosCustomer {
  personId: number;
  documentId: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
}

export function searchProducts(query: string, storeId?: number) {
  return apiGet<PosProduct[]>(
    `/api/pos/products/search${buildQuery({ q: query, storeId })}`
  );
}

export function searchCustomers(query: string) {
  return apiGet<PosCustomer[]>(`/api/pos/customers/search${buildQuery({ q: query })}`);
}

/* ---------------------------- Facturas ---------------------------------- */

// Línea del recibo (ReceiptLineDto).
export interface ReceiptLine {
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  quantity: number;
  unitPrice: number;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
}

// Pago del recibo (ReceiptPaymentDto).
export interface ReceiptPayment {
  paymentMethodId: number;
  paymentMethodName: string;
  paidAmount: number;
  paymentReference: string | null;
}

// Factura del POS con sus líneas y pagos (ReceiptDto).
export interface PosReceipt {
  billId: number;
  billCode: string;
  storeId: number;
  cashShiftId: number | null;
  employeeId: number | null;
  personId: number | null;
  customerName: string;
  channel: string;
  status: string;
  registrationDate: string;
  subTotal: number;
  discountTotal: number;
  couponTotal: number;
  taxTotal: number;
  total: number;
  lines: ReceiptLine[];
  payments: ReceiptPayment[];
}

export function listBills(storeId?: number) {
  return apiGet<PosReceipt[]>(`/api/pos/bills${buildQuery({ storeId })}`);
}

export function cancelBill(id: number) {
  return apiPost<PosReceipt>(`/api/pos/bills/${id}/cancel`);
}
