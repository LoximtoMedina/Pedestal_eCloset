/* ==========================================================================
   DASHBOARDS (api/dashboards)
   Los tres controladores del backend responden con las vistas Vw* del esquema.
   Todos exigen el permiso finance.read; los de tienda exigen storeId cuando la
   cuenta no tiene tienda asignada (Admin, jefe de área/nación).
   ========================================================================== */
import { apiGet, buildQuery } from './apiClient';

// Rango de fechas que aceptan los dashboards (DateRangeQuery).
export interface DashboardRange {
  from?: string;
  to?: string;
}

/* ------------------------------ DTOs ------------------------------------ */

// Punto de una gráfica de ingresos vs egresos.
export interface ChartPoint {
  label: string;
  income: number;
  expenses: number;
  profit: number;
}

// Ventas por empleado y mes (monthRank = 1 es el empleado del mes).
export interface EmployeeSalesRow {
  employeeId: number | null;
  employeeName: string | null;
  periodMonth: string | null;
  billCount: number;
  totalSold: number;
  monthRank: number | null;
}

// Cuánto se le compra a cada proveedor (spendRank = 1 es el mayor).
export interface SupplierSpendRow {
  supplierId: number;
  supplierName: string | null;
  orderCount: number;
  unitsBought: number;
  totalSpent: number;
  spendRank: number | null;
}

// Comparativo de precios de compra por prenda.
export interface SupplierPriceRow {
  clotheId: number;
  clotheName: string;
  supplierId: number;
  supplierName: string | null;
  avgUnitCost: number;
  minUnitCost: number;
  maxUnitCost: number;
  unitsBought: number;
  priceRankAsc: number | null;
}

// Producto más vendido por mes (salesRank = 1 es el más vendido).
export interface TopProductRow {
  clotheId: number;
  clotheName: string;
  clotheTypeName: string;
  periodMonth: string | null;
  unitsSold: number;
  revenue: number;
  salesRank: number | null;
}

// Ganancia promedio mensual de una tienda.
export interface StoreAvgProfitRow {
  storeId: number | null;
  storeName: string;
  workAreaId: number;
  monthsCounted: number;
  totalIncome: number;
  totalExpenses: number;
  totalProfit: number;
  avgMonthlyProfit: number;
}

// Egresos por origen (compras, gastos operativos, planilla).
export interface ExpenseBreakdownRow {
  source: string;
  detail: string | null;
  periodMonth: string | null;
  amount: number;
}

// Variante por debajo del mínimo en la tienda.
export interface LowStockRow {
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  sizeName: string;
  colorName: string;
  quantity: number;
  minStock: number;
}

// Merma valorada al costo promedio de compra.
export interface InventoryLossRow {
  clotheVariantId: number;
  periodMonth: string | null;
  unitsLost: number;
  lossValue: number;
}

// Ventas por canal (física o en línea) por mes.
export interface ChannelSalesRow {
  channel: string;
  periodMonth: string | null;
  billCount: number;
  total: number;
}

// Ingresos por método de pago.
export interface PaymentMethodRow {
  paymentMethodId: number;
  paymentMethodName: string;
  periodMonth: string | null;
  paymentCount: number;
  paidTotal: number;
}

// Resumen de un turno de caja.
export interface CashShiftRow {
  cashShiftId: number;
  cashRegisterName: string;
  employeeName: string | null;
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

// Ganancia promedio de un área.
export interface AreaAvgProfitRow {
  workAreaId: number;
  areaName: string;
  monthsCounted: number;
  avgMonthlyProfit: number;
  avgMonthlyProfitPerStore: number;
}

// Ranking nacional de áreas por ganancia promedio.
export interface NationalAreaAvgProfitRow extends AreaAvgProfitRow {
  profitRank: number | null;
  companyAvgPerArea: number;
}

// Mejor cliente por total gastado.
export interface TopCustomerRow {
  personId: number;
  customerName: string | null;
  billCount: number;
  totalSpent: number;
  lastPurchaseDate: string | null;
  spendRank: number | null;
}

// Uso de cupones.
export interface CouponUsageRow {
  couponId: number;
  code: string;
  name: string;
  startDate: string;
  finishDate: string;
  active: boolean;
  maxUses: number | null;
  timesUsed: number;
  totalDiscounted: number;
  usesLeft: number | null;
}

// Impacto de un descuento.
export interface DiscountImpactRow {
  discountId: number;
  name: string;
  percentage: number;
  startDate: string;
  finishDate: string;
  active: boolean;
  linesAffected: number;
  totalDiscounted: number;
}

/* ------------------------- Dashboards de tienda ------------------------- */

const storeUrl = (path: string, storeId?: number, range?: DashboardRange) =>
  `/api/dashboards/store/${path}${buildQuery({
    storeId,
    from: range?.from,
    to: range?.to,
  })}`;

export function getStoreBalance(storeId?: number, range?: DashboardRange) {
  return apiGet<ChartPoint[]>(storeUrl('balance', storeId, range));
}

export function listStoreEmployeeSales(storeId?: number, range?: DashboardRange) {
  return apiGet<EmployeeSalesRow[]>(storeUrl('employee-sales', storeId, range));
}

export function listStoreEmployeeOfTheMonth(
  storeId?: number,
  range?: DashboardRange
) {
  return apiGet<EmployeeSalesRow[]>(
    storeUrl('employee-of-the-month', storeId, range)
  );
}

export function listStoreSupplierPurchases(storeId?: number) {
  return apiGet<SupplierSpendRow[]>(
    `/api/dashboards/store/supplier-purchases${buildQuery({ storeId })}`
  );
}

export function listStoreSupplierPrices(storeId?: number, clotheId?: number) {
  return apiGet<SupplierPriceRow[]>(
    `/api/dashboards/store/supplier-prices${buildQuery({ storeId, clotheId })}`
  );
}

export function listStoreTopProducts(
  storeId?: number,
  range?: DashboardRange,
  limit?: number
) {
  return apiGet<TopProductRow[]>(
    `/api/dashboards/store/top-products${buildQuery({
      storeId,
      from: range?.from,
      to: range?.to,
      limit,
    })}`
  );
}

export function listStoreAvgProfit(storeId?: number) {
  return apiGet<StoreAvgProfitRow[]>(
    `/api/dashboards/store/avg-profit${buildQuery({ storeId })}`
  );
}

export function listStoreExpenses(storeId?: number, range?: DashboardRange) {
  return apiGet<ExpenseBreakdownRow[]>(storeUrl('expenses', storeId, range));
}

export function listStoreLowStock(storeId?: number) {
  return apiGet<LowStockRow[]>(
    `/api/dashboards/store/low-stock${buildQuery({ storeId })}`
  );
}

export function listStoreLosses(storeId?: number, range?: DashboardRange) {
  return apiGet<InventoryLossRow[]>(storeUrl('losses', storeId, range));
}

export function listStoreSalesByChannel(
  storeId?: number,
  range?: DashboardRange
) {
  return apiGet<ChannelSalesRow[]>(
    storeUrl('sales-by-channel', storeId, range)
  );
}

export function listStorePaymentMethods(
  storeId?: number,
  range?: DashboardRange
) {
  return apiGet<PaymentMethodRow[]>(
    storeUrl('payment-methods', storeId, range)
  );
}

export function listStoreCashShifts(storeId?: number, range?: DashboardRange) {
  return apiGet<CashShiftRow[]>(storeUrl('cash-shifts', storeId, range));
}

/* -------------------------- Dashboards de área -------------------------- */

export function getAreaStoresBalance(
  areaId?: number,
  storeId?: number,
  range?: DashboardRange
) {
  return apiGet<ChartPoint[]>(
    `/api/dashboards/area/stores-balance${buildQuery({
      areaId,
      storeId,
      from: range?.from,
      to: range?.to,
    })}`
  );
}

export function listAreaAvgProfit(areaId?: number) {
  return apiGet<AreaAvgProfitRow[]>(
    `/api/dashboards/area/avg-profit${buildQuery({ areaId })}`
  );
}

/* -------------------- Distribución frente al promedio ------------------- */

// Resultado del período de una tienda o área.
export type BalanceStatus = 'PROFIT' | 'LOSS' | 'BREAK_EVEN';

// Balance de una tienda (área) o área (nacional) con su clasificación.
export interface BalanceBreakdownRow {
  id: number;
  name: string;
  income: number;
  expenses: number;
  profit: number;
  status: BalanceStatus;
  aboveAverage: boolean;
}

// Distribución frente al promedio y conteo por resultado.
export interface BalanceBreakdown {
  averageProfit: number;
  aboveAverage: number;
  atAverage: number;
  belowAverage: number;
  profitCount: number;
  lossCount: number;
  breakEvenCount: number;
  rows: BalanceBreakdownRow[];
}

export function getAreaBreakdown(areaId?: number, range?: DashboardRange) {
  return apiGet<BalanceBreakdown>(
    `/api/dashboards/area/breakdown${buildQuery({
      areaId,
      from: range?.from,
      to: range?.to,
    })}`
  );
}

export function getNationalBreakdown(range?: DashboardRange) {
  return apiGet<BalanceBreakdown>(
    `/api/dashboards/national/breakdown${buildQuery({
      from: range?.from,
      to: range?.to,
    })}`
  );
}

/* ------------------------ Dashboards nacionales ------------------------- */

export function getNationalAreasBalance(range?: DashboardRange) {
  return apiGet<ChartPoint[]>(
    `/api/dashboards/national/areas-balance${buildQuery({
      from: range?.from,
      to: range?.to,
    })}`
  );
}

export function listNationalAvgProfit() {
  return apiGet<NationalAreaAvgProfitRow[]>('/api/dashboards/national/avg-profit');
}

export function getNationalCompanyBalance(range?: DashboardRange) {
  return apiGet<ChartPoint[]>(
    `/api/dashboards/national/company-balance${buildQuery({
      from: range?.from,
      to: range?.to,
    })}`
  );
}

export function listNationalTopCustomers(limit?: number) {
  return apiGet<TopCustomerRow[]>(
    `/api/dashboards/national/top-customers${buildQuery({ limit })}`
  );
}

export function listNationalCouponUsage() {
  return apiGet<CouponUsageRow[]>('/api/dashboards/national/coupon-usage');
}

export function listNationalDiscountImpact() {
  return apiGet<DiscountImpactRow[]>('/api/dashboards/national/discount-impact');
}
