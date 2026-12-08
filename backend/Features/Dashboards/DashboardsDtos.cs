namespace Pedestal.Api.Features.Dashboards.Dtos;

/// <summary>Rango de fechas que reciben todos los dashboards (meses, inclusive).</summary>
public sealed class DateRangeQuery
{
    public DateOnly? From { get; set; }
    public DateOnly? To { get; set; }
}

/// <summary>Punto de una gráfica de ingresos vs egresos (utilidad = ingresos - egresos).</summary>
public sealed class ChartPointDto
{
    public string Label { get; set; } = string.Empty;
    public decimal Income { get; set; }
    public decimal Expenses { get; set; }
    public decimal Profit { get; set; }
}

/// <summary>Ventas por empleado y mes (MonthRank = 1 es el empleado del mes).</summary>
public sealed class EmployeeSalesRowDto
{
    public int? EmployeeId { get; set; }
    public string? EmployeeName { get; set; }
    public DateOnly? PeriodMonth { get; set; }
    public int BillCount { get; set; }
    public decimal TotalSold { get; set; }
    public long? MonthRank { get; set; }
}

/// <summary>Cuánto se le compra a cada proveedor (SpendRank = 1 es el mayor).</summary>
public sealed class SupplierSpendRowDto
{
    public int SupplierId { get; set; }
    public string? SupplierName { get; set; }
    public int OrderCount { get; set; }
    public int UnitsBought { get; set; }
    public decimal TotalSpent { get; set; }
    public long? SpendRank { get; set; }
}

/// <summary>Comparativo de precios de compra entre proveedores por prenda.</summary>
public sealed class SupplierPriceRowDto
{
    public int ClotheId { get; set; }
    public string ClotheName { get; set; } = string.Empty;
    public int SupplierId { get; set; }
    public string? SupplierName { get; set; }
    public decimal AvgUnitCost { get; set; }
    public decimal MinUnitCost { get; set; }
    public decimal MaxUnitCost { get; set; }
    public int UnitsBought { get; set; }
    public long? PriceRankAsc { get; set; }
}

/// <summary>Producto más vendido por mes (SalesRank = 1 es el más vendido).</summary>
public sealed class TopProductRowDto
{
    public int ClotheId { get; set; }
    public string ClotheName { get; set; } = string.Empty;
    public string ClotheTypeName { get; set; } = string.Empty;
    public DateOnly? PeriodMonth { get; set; }
    public int UnitsSold { get; set; }
    public decimal Revenue { get; set; }
    public long? SalesRank { get; set; }
}

/// <summary>Ganancia promedio mensual de una tienda.</summary>
public sealed class StoreAvgProfitRowDto
{
    public int? StoreId { get; set; }
    public string StoreName { get; set; } = string.Empty;
    public int WorkAreaId { get; set; }
    public int MonthsCounted { get; set; }
    public decimal TotalIncome { get; set; }
    public decimal TotalExpenses { get; set; }
    public decimal TotalProfit { get; set; }
    public decimal AvgMonthlyProfit { get; set; }
}

/// <summary>Desglose de egresos por origen (compras, gastos operativos, planilla).</summary>
public sealed class ExpenseBreakdownRowDto
{
    public string Source { get; set; } = string.Empty;
    public string? Detail { get; set; }
    public DateOnly? PeriodMonth { get; set; }
    public decimal Amount { get; set; }
}

/// <summary>Variante por debajo del mínimo en la tienda.</summary>
public sealed class LowStockRowDto
{
    public int ClotheVariantId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ClotheName { get; set; } = string.Empty;
    public string SizeName { get; set; } = string.Empty;
    public string ColorName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public int MinStock { get; set; }
}

/// <summary>Merma valorada al costo promedio de compra.</summary>
public sealed class InventoryLossRowDto
{
    public int ClotheVariantId { get; set; }
    public DateOnly? PeriodMonth { get; set; }
    public int UnitsLost { get; set; }
    public decimal LossValue { get; set; }
}

/// <summary>Ventas por canal (tienda física o en línea) por mes.</summary>
public sealed class ChannelSalesRowDto
{
    public string Channel { get; set; } = string.Empty;
    public DateOnly? PeriodMonth { get; set; }
    public int BillCount { get; set; }
    public decimal Total { get; set; }
}

/// <summary>Ingresos por método de pago (respeta los pagos mixtos).</summary>
public sealed class PaymentMethodRowDto
{
    public int PaymentMethodId { get; set; }
    public string PaymentMethodName { get; set; } = string.Empty;
    public DateOnly? PeriodMonth { get; set; }
    public int PaymentCount { get; set; }
    public decimal PaidTotal { get; set; }
}

/// <summary>Resumen de un turno de caja (efectivo esperado vs contado).</summary>
public sealed class CashShiftRowDto
{
    public int CashShiftId { get; set; }
    public string CashRegisterName { get; set; } = string.Empty;
    public string? EmployeeName { get; set; }
    public DateTime OpenedAt { get; set; }
    public DateTime? ClosedAt { get; set; }
    public string Status { get; set; } = string.Empty;
    public decimal OpeningAmount { get; set; }
    public decimal CashSales { get; set; }
    public decimal CardSales { get; set; }
    public decimal ExpectedCash { get; set; }
    public decimal? ClosingAmount { get; set; }
    public decimal? CashDifference { get; set; }
}

/// <summary>Ganancia promedio de un área.</summary>
public sealed class AreaAvgProfitRowDto
{
    public int WorkAreaId { get; set; }
    public string AreaName { get; set; } = string.Empty;
    public int MonthsCounted { get; set; }
    public decimal AvgMonthlyProfit { get; set; }
    public decimal AvgMonthlyProfitPerStore { get; set; }
}

/// <summary>Ranking nacional de áreas por ganancia promedio.</summary>
public sealed class NationalAreaAvgProfitRowDto
{
    public int WorkAreaId { get; set; }
    public string AreaName { get; set; } = string.Empty;
    public int MonthsCounted { get; set; }
    public decimal AvgMonthlyProfit { get; set; }
    public decimal AvgMonthlyProfitPerStore { get; set; }
    public long? ProfitRank { get; set; }
    public decimal CompanyAvgPerArea { get; set; }
}

/// <summary>Mejor cliente por total gastado.</summary>
public sealed class TopCustomerRowDto
{
    public int PersonId { get; set; }
    public string? CustomerName { get; set; }
    public int BillCount { get; set; }
    public decimal TotalSpent { get; set; }
    public DateTime? LastPurchaseDate { get; set; }
    public long? SpendRank { get; set; }
}

/// <summary>Uso de cupones: veces usado, total descontado y usos restantes.</summary>
public sealed class CouponUsageRowDto
{
    public int CouponId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public DateOnly StartDate { get; set; }
    public DateOnly FinishDate { get; set; }
    public bool Active { get; set; }
    public int? MaxUses { get; set; }
    public int TimesUsed { get; set; }
    public decimal TotalDiscounted { get; set; }
    public int? UsesLeft { get; set; }
}

/// <summary>Impacto de un descuento sobre las líneas de factura.</summary>
public sealed class DiscountImpactRowDto
{
    public int DiscountId { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal Percentage { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly FinishDate { get; set; }
    public bool Active { get; set; }
    public int LinesAffected { get; set; }
    public decimal TotalDiscounted { get; set; }
}

/// <summary>Balance del período devuelto por los procedimientos de saldo (usp_*Balance).</summary>
public sealed class BalanceSummaryDto
{
    public decimal Income { get; set; }
    public decimal Expenses { get; set; }
    public decimal Profit { get; set; }

    /// <summary>Tiendas incluidas (area y nacional).</summary>
    public int StoreCount { get; set; }

    /// <summary>Áreas incluidas (solo nivel nacional).</summary>
    public int AreaCount { get; set; }
}

/// <summary>Balance de una tienda o área en el período, con su resultado.</summary>
public sealed class BalanceBreakdownRowDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal Income { get; set; }
    public decimal Expenses { get; set; }
    public decimal Profit { get; set; }

    /// <summary>PROFIT (ganancia), LOSS (pérdida) o BREAK_EVEN (equilibrio).</summary>
    public string Status { get; set; } = string.Empty;

    /// <summary>La utilidad quedó por encima del promedio (para resaltar la fila).</summary>
    public bool AboveAverage { get; set; }
}

/// <summary>
/// Distribución de las tiendas (área) o áreas (nacional) frente al promedio y
/// conteo de las que generan ganancia, pérdida o equilibrio.
/// </summary>
public sealed class BalanceBreakdownDto
{
    public decimal AverageProfit { get; set; }
    public int AboveAverage { get; set; }
    public int AtAverage { get; set; }
    public int BelowAverage { get; set; }
    public int ProfitCount { get; set; }
    public int LossCount { get; set; }
    public int BreakEvenCount { get; set; }
    public List<BalanceBreakdownRowDto> Rows { get; set; } = [];
}
