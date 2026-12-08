using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Features.Dashboards.Dtos;
using Pedestal.Api.Rules;

namespace Pedestal.Api.Features.Dashboards;

/// <summary>
/// Dashboards de solo lectura: consultan las vistas Vw* del esquema y las
/// devuelven listas para las gráficas. No escriben nada en la base de datos.
/// </summary>
public sealed class DashboardsService
{
    private readonly PedestalDbContext _db;
    private readonly DatabaseProcedures _procedures;

    public DashboardsService(PedestalDbContext db, DatabaseProcedures procedures)
    {
        _db = db;
        _procedures = procedures;
    }

    // ==================================================================
    // Nivel tienda (StoreSupervisor o superior)
    // ==================================================================

    /// <summary>Ingresos vs egresos por mes de la tienda (vw_StoreBalance).</summary>
    public async Task<ServiceResult<List<ChartPointDto>>> GetStoreBalanceAsync(
        int? storeId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<ChartPointDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var query = _db.VwStoreBalances.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId);

        // Filtro de período sobre el mes de la vista.
        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        var items = await query
            .OrderBy(row => row.PeriodMonth)
            .Select(row => new ChartPointDto
            {
                Label = row.PeriodMonth != null ? row.PeriodMonth.Value.ToString("yyyy-MM") : row.StoreName,
                Income = row.Income,
                Expenses = row.Expenses,
                Profit = row.Profit ?? 0m
            })
            .ToListAsync(ct);

        return ServiceResult<List<ChartPointDto>>.Ok(items);
    }

    /// <summary>Ventas por empleado y mes (vw_EmployeeSales).</summary>
    public async Task<ServiceResult<List<EmployeeSalesRowDto>>> GetStoreEmployeeSalesAsync(
        int? storeId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<EmployeeSalesRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var query = _db.VwEmployeeSales.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId);

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        var items = await query
            .OrderByDescending(row => row.PeriodMonth)
            .ThenBy(row => row.MonthRank)
            .Select(row => new EmployeeSalesRowDto
            {
                EmployeeId = row.EmployeeId,
                EmployeeName = row.EmployeeName,
                PeriodMonth = row.PeriodMonth,
                BillCount = row.BillCount ?? 0,
                TotalSold = row.TotalSold ?? 0m,
                MonthRank = row.MonthRank
            })
            .ToListAsync(ct);

        return ServiceResult<List<EmployeeSalesRowDto>>.Ok(items);
    }

    /// <summary>Empleado del mes de la tienda (vw_EmployeeOfTheMonth).</summary>
    public async Task<ServiceResult<List<EmployeeSalesRowDto>>> GetStoreEmployeeOfTheMonthAsync(
        int? storeId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<EmployeeSalesRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var query = _db.VwEmployeeOfTheMonths.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId);

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        var items = await query
            .OrderByDescending(row => row.PeriodMonth)
            .Select(row => new EmployeeSalesRowDto
            {
                EmployeeId = row.EmployeeId,
                EmployeeName = row.EmployeeName,
                PeriodMonth = row.PeriodMonth,
                BillCount = row.BillCount ?? 0,
                TotalSold = row.TotalSold ?? 0m,
                MonthRank = 1
            })
            .ToListAsync(ct);

        return ServiceResult<List<EmployeeSalesRowDto>>.Ok(items);
    }

    /// <summary>Compras por proveedor (vw_SupplierPurchases).</summary>
    public async Task<ServiceResult<List<SupplierSpendRowDto>>> GetStoreSupplierPurchasesAsync(
        int? storeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<SupplierSpendRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var items = await _db.VwSupplierPurchases.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId)
            .OrderBy(row => row.SpendRank)
            .Select(row => new SupplierSpendRowDto
            {
                SupplierId = row.SupplierId,
                SupplierName = row.SupplierName,
                OrderCount = row.OrderCount ?? 0,
                UnitsBought = row.UnitsBought ?? 0,
                TotalSpent = row.TotalSpent ?? 0m,
                SpendRank = row.SpendRank
            })
            .ToListAsync(ct);

        return ServiceResult<List<SupplierSpendRowDto>>.Ok(items);
    }

    /// <summary>Comparativo de precios entre proveedores (vw_SupplierPriceComparison).</summary>
    public async Task<ServiceResult<List<SupplierPriceRowDto>>> GetStoreSupplierPricesAsync(
        int? storeId, int? clotheId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<SupplierPriceRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var query = _db.VwSupplierPriceComparisons.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId);

        if (clotheId.HasValue)
        {
            query = query.Where(row => row.ClotheId == clotheId.Value);
        }

        var items = await query
            .OrderBy(row => row.ClotheName)
            .ThenBy(row => row.PriceRankAsc)
            .Select(row => new SupplierPriceRowDto
            {
                ClotheId = row.ClotheId,
                ClotheName = row.ClotheName,
                SupplierId = row.SupplierId,
                SupplierName = row.SupplierName,
                AvgUnitCost = row.AvgUnitCost ?? 0m,
                MinUnitCost = row.MinUnitCost ?? 0m,
                MaxUnitCost = row.MaxUnitCost ?? 0m,
                UnitsBought = row.UnitsBought ?? 0,
                PriceRankAsc = row.PriceRankAsc
            })
            .ToListAsync(ct);

        return ServiceResult<List<SupplierPriceRowDto>>.Ok(items);
    }

    /// <summary>Productos más vendidos por mes (vw_TopSellingProducts).</summary>
    public async Task<ServiceResult<List<TopProductRowDto>>> GetStoreTopProductsAsync(
        int? storeId, DateRangeQuery range, int? limit, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<TopProductRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var query = _db.VwTopSellingProducts.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId);

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        // El ranking se corta en memoria porque el tope es opcional.
        var rows = await query
            .OrderByDescending(row => row.PeriodMonth)
            .ThenBy(row => row.SalesRank)
            .Select(row => new TopProductRowDto
            {
                ClotheId = row.ClotheId,
                ClotheName = row.ClotheName,
                ClotheTypeName = row.ClotheTypeName,
                PeriodMonth = row.PeriodMonth,
                UnitsSold = row.UnitsSold ?? 0,
                Revenue = row.Revenue ?? 0m,
                SalesRank = row.SalesRank
            })
            .ToListAsync(ct);

        var items = limit is > 0 ? rows.Take(limit.Value).ToList() : rows;

        return ServiceResult<List<TopProductRowDto>>.Ok(items);
    }

    /// <summary>Ganancia promedio mensual de la tienda (vw_StoreAvgProfit).</summary>
    public async Task<ServiceResult<List<StoreAvgProfitRowDto>>> GetStoreAvgProfitAsync(
        int? storeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<StoreAvgProfitRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var items = await _db.VwStoreAvgProfits.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId)
            .Select(row => new StoreAvgProfitRowDto
            {
                StoreId = row.StoreId,
                StoreName = row.StoreName,
                WorkAreaId = row.WorkAreaId,
                MonthsCounted = row.MonthsCounted ?? 0,
                TotalIncome = row.TotalIncome ?? 0m,
                TotalExpenses = row.TotalExpenses ?? 0m,
                TotalProfit = row.TotalProfit ?? 0m,
                AvgMonthlyProfit = row.AvgMonthlyProfit ?? 0m
            })
            .ToListAsync(ct);

        return ServiceResult<List<StoreAvgProfitRowDto>>.Ok(items);
    }

    /// <summary>En qué se gasta: compras, gastos operativos y planilla (vw_StoreExpenseBreakdown).</summary>
    public async Task<ServiceResult<List<ExpenseBreakdownRowDto>>> GetStoreExpensesAsync(
        int? storeId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<ExpenseBreakdownRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var query = _db.VwStoreExpenseBreakdowns.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId);

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        var items = await query
            .OrderByDescending(row => row.PeriodMonth)
            .ThenBy(row => row.Source)
            .Select(row => new ExpenseBreakdownRowDto
            {
                Source = row.Source,
                Detail = row.Detail,
                PeriodMonth = row.PeriodMonth,
                Amount = row.Amount ?? 0m
            })
            .ToListAsync(ct);

        return ServiceResult<List<ExpenseBreakdownRowDto>>.Ok(items);
    }

    /// <summary>Alertas de stock bajo de la tienda (vw_LowStock).</summary>
    public async Task<ServiceResult<List<LowStockRowDto>>> GetStoreLowStockAsync(
        int? storeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<LowStockRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var items = await _db.VwLowStocks.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId)
            .OrderBy(row => row.ClotheName)
            .Select(row => new LowStockRowDto
            {
                ClotheVariantId = row.ClotheVariantId,
                Sku = row.Sku,
                ClotheName = row.ClotheName,
                SizeName = row.SizeName,
                ColorName = row.ColorName,
                Quantity = row.Quantity ?? 0,
                MinStock = row.MinStock
            })
            .ToListAsync(ct);

        return ServiceResult<List<LowStockRowDto>>.Ok(items);
    }

    /// <summary>Mermas valorizadas de la tienda (vw_InventoryLosses).</summary>
    public async Task<ServiceResult<List<InventoryLossRowDto>>> GetStoreLossesAsync(
        int? storeId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<InventoryLossRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var query = _db.VwInventoryLosses.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId);

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        var items = await query
            .OrderByDescending(row => row.PeriodMonth)
            .Select(row => new InventoryLossRowDto
            {
                ClotheVariantId = row.ClotheVariantId,
                PeriodMonth = row.PeriodMonth,
                UnitsLost = row.UnitsLost ?? 0,
                LossValue = row.LossValue ?? 0m
            })
            .ToListAsync(ct);

        return ServiceResult<List<InventoryLossRowDto>>.Ok(items);
    }

    /// <summary>Ventas por canal, tienda física vs en línea (vw_SalesByChannel).</summary>
    public async Task<ServiceResult<List<ChannelSalesRowDto>>> GetStoreSalesByChannelAsync(
        int? storeId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<ChannelSalesRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var query = _db.VwSalesByChannels.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId);

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        var items = await query
            .OrderByDescending(row => row.PeriodMonth)
            .ThenBy(row => row.Channel)
            .Select(row => new ChannelSalesRowDto
            {
                Channel = row.Channel,
                PeriodMonth = row.PeriodMonth,
                BillCount = row.BillCount ?? 0,
                Total = row.Total ?? 0m
            })
            .ToListAsync(ct);

        return ServiceResult<List<ChannelSalesRowDto>>.Ok(items);
    }

    /// <summary>Ingresos por método de pago (vw_PaymentMethodBreakdown).</summary>
    public async Task<ServiceResult<List<PaymentMethodRowDto>>> GetStorePaymentMethodsAsync(
        int? storeId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<PaymentMethodRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var query = _db.VwPaymentMethodBreakdowns.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId);

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        var items = await query
            .OrderByDescending(row => row.PeriodMonth)
            .ThenBy(row => row.PaymentMethodName)
            .Select(row => new PaymentMethodRowDto
            {
                PaymentMethodId = row.PaymentMethodId,
                PaymentMethodName = row.PaymentMethodName,
                PeriodMonth = row.PeriodMonth,
                PaymentCount = row.PaymentCount ?? 0,
                PaidTotal = row.PaidTotal ?? 0m
            })
            .ToListAsync(ct);

        return ServiceResult<List<PaymentMethodRowDto>>.Ok(items);
    }

    /// <summary>Turnos de caja de la tienda con su cuadre (vw_CashShiftSummary).</summary>
    public async Task<ServiceResult<List<CashShiftRowDto>>> GetStoreCashShiftsAsync(
        int? storeId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<List<CashShiftRowDto>>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var query = _db.VwCashShiftSummaries.AsNoTracking()
            .Where(row => row.StoreId == resolved.StoreId);

        // La vista no tiene PeriodMonth: el rango se aplica sobre la apertura del turno.
        if (range.From.HasValue)
        {
            var fromDate = range.From.Value.ToDateTime(TimeOnly.MinValue);
            query = query.Where(row => row.OpenedAt >= fromDate);
        }

        if (range.To.HasValue)
        {
            var toDate = range.To.Value.ToDateTime(TimeOnly.MaxValue);
            query = query.Where(row => row.OpenedAt <= toDate);
        }

        var items = await query
            .OrderByDescending(row => row.OpenedAt)
            .Select(row => new CashShiftRowDto
            {
                CashShiftId = row.CashShiftId,
                CashRegisterName = row.CashRegisterName,
                EmployeeName = row.EmployeeName,
                OpenedAt = row.OpenedAt,
                ClosedAt = row.ClosedAt,
                Status = row.Status,
                OpeningAmount = row.OpeningAmount,
                CashSales = row.CashSales,
                CardSales = row.CardSales,
                ExpectedCash = row.ExpectedCash ?? 0m,
                ClosingAmount = row.ClosingAmount,
                CashDifference = row.CashDifference
            })
            .ToListAsync(ct);

        return ServiceResult<List<CashShiftRowDto>>.Ok(items);
    }

    // ==================================================================
    // Nivel área (AreaManager o superior)
    // ==================================================================

    /// <summary>Ingresos vs egresos de cada tienda del área (vw_AreaStoreBalance).</summary>
    public async Task<ServiceResult<List<ChartPointDto>>> GetAreaStoresBalanceAsync(
        int? areaId, int? storeId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedArea = ResolveArea(scope, areaId);
        if (!resolvedArea.Ok)
        {
            return ServiceResult<List<ChartPointDto>>.Fail(403, "Fuera de alcance", resolvedArea.Error!);
        }

        var query = _db.VwAreaStoreBalances.AsNoTracking().AsQueryable();

        if (resolvedArea.AreaId.HasValue)
        {
            query = query.Where(row => row.WorkAreaId == resolvedArea.AreaId.Value);
        }

        if (storeId.HasValue)
        {
            query = query.Where(row => row.StoreId == storeId.Value);
        }

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        // La vista trae una fila por tienda y mes; el dashboard compara tiendas,
        // así que aquí se suman los meses del rango en una sola fila por tienda.
        var items = await query
            .GroupBy(row => new { row.StoreId, row.StoreName })
            .Select(group => new ChartPointDto
            {
                Label = group.Key.StoreName,
                Income = group.Sum(row => row.Income),
                Expenses = group.Sum(row => row.Expenses),
                Profit = group.Sum(row => row.Profit ?? 0m)
            })
            .OrderBy(point => point.Label)
            .ToListAsync(ct);

        return ServiceResult<List<ChartPointDto>>.Ok(items);
    }

    /// <summary>
    /// Balance por tienda del área frente al promedio, con el conteo de las que
    /// generan ganancia, pérdida o equilibrio (vw_AreaStoreBalance).
    /// </summary>
    public async Task<ServiceResult<BalanceBreakdownDto>> GetAreaBreakdownAsync(
        int? areaId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedArea = ResolveArea(scope, areaId);
        if (!resolvedArea.Ok)
        {
            return ServiceResult<BalanceBreakdownDto>.Fail(403, "Fuera de alcance", resolvedArea.Error!);
        }

        var query = _db.VwAreaStoreBalances.AsNoTracking().AsQueryable();

        if (resolvedArea.AreaId.HasValue)
        {
            query = query.Where(row => row.WorkAreaId == resolvedArea.AreaId.Value);
        }

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        // Una fila por tienda con los meses del rango sumados.
        var rows = await query
            .GroupBy(row => new { row.StoreId, row.StoreName })
            .Select(group => new
            {
                Id = group.Key.StoreId ?? 0,
                Name = group.Key.StoreName,
                Income = group.Sum(row => row.Income),
                Expenses = group.Sum(row => row.Expenses),
                Profit = group.Sum(row => row.Profit ?? 0m)
            })
            .OrderBy(row => row.Name)
            .ToListAsync(ct);

        return ServiceResult<BalanceBreakdownDto>.Ok(BuildBreakdown(
            rows.Select(row => (row.Id, row.Name, row.Income, row.Expenses, row.Profit))));
    }

    /// <summary>Ganancia promedio del área y por tienda (vw_AreaAvgProfit).</summary>
    public async Task<ServiceResult<List<AreaAvgProfitRowDto>>> GetAreaAvgProfitAsync(
        int? areaId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedArea = ResolveArea(scope, areaId);
        if (!resolvedArea.Ok)
        {
            return ServiceResult<List<AreaAvgProfitRowDto>>.Fail(403, "Fuera de alcance", resolvedArea.Error!);
        }

        var query = _db.VwAreaAvgProfits.AsNoTracking().AsQueryable();

        if (resolvedArea.AreaId.HasValue)
        {
            query = query.Where(row => row.WorkAreaId == resolvedArea.AreaId.Value);
        }

        var items = await query
            .OrderByDescending(row => row.AvgMonthlyProfit)
            .Select(row => new AreaAvgProfitRowDto
            {
                WorkAreaId = row.WorkAreaId,
                AreaName = row.AreaName,
                MonthsCounted = row.MonthsCounted ?? 0,
                AvgMonthlyProfit = row.AvgMonthlyProfit ?? 0m,
                AvgMonthlyProfitPerStore = row.AvgMonthlyProfitPerStore ?? 0m
            })
            .ToListAsync(ct);

        return ServiceResult<List<AreaAvgProfitRowDto>>.Ok(items);
    }

    // ==================================================================
    // Nivel nacional (NationalManager o superior)
    // ==================================================================

    /// <summary>Ingresos vs egresos de cada área (vw_AreaBalance).</summary>
    public async Task<ServiceResult<List<ChartPointDto>>> GetNationalAreasBalanceAsync(
        DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        if (!RequireNational(user, out var error))
        {
            return ServiceResult<List<ChartPointDto>>.Fail(403, "Fuera de alcance", error!);
        }

        var query = _db.VwAreaBalances.AsNoTracking().AsQueryable();

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        var items = await query
            .OrderBy(row => row.PeriodMonth)
            .ThenBy(row => row.AreaName)
            .Select(row => new ChartPointDto
            {
                Label = row.AreaName,
                Income = row.Income ?? 0m,
                Expenses = row.Expenses ?? 0m,
                Profit = row.Profit ?? 0m
            })
            .ToListAsync(ct);

        return ServiceResult<List<ChartPointDto>>.Ok(items);
    }

    /// <summary>
    /// Balance por área del período frente al promedio, con el conteo de las que
    /// generan ganancia, pérdida o equilibrio (vw_AreaBalance).
    /// </summary>
    public async Task<ServiceResult<BalanceBreakdownDto>> GetNationalBreakdownAsync(
        DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        if (!RequireNational(user, out var error))
        {
            return ServiceResult<BalanceBreakdownDto>.Fail(403, "Fuera de alcance", error!);
        }

        var query = _db.VwAreaBalances.AsNoTracking().AsQueryable();

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        // Una fila por área con los meses del rango sumados.
        var rows = await query
            .GroupBy(row => new { row.WorkAreaId, row.AreaName })
            .Select(group => new
            {
                Id = group.Key.WorkAreaId,
                Name = group.Key.AreaName,
                Income = group.Sum(row => row.Income ?? 0m),
                Expenses = group.Sum(row => row.Expenses ?? 0m),
                Profit = group.Sum(row => row.Profit ?? 0m)
            })
            .OrderBy(row => row.Name)
            .ToListAsync(ct);

        return ServiceResult<BalanceBreakdownDto>.Ok(BuildBreakdown(
            rows.Select(row => (row.Id, row.Name, row.Income, row.Expenses, row.Profit))));
    }

    /// <summary>Ranking nacional de áreas por ganancia promedio (vw_NationalAreaAvgProfit).</summary>
    public async Task<ServiceResult<List<NationalAreaAvgProfitRowDto>>> GetNationalAvgProfitAsync(
        ClaimsPrincipal user, CancellationToken ct = default)
    {
        if (!RequireNational(user, out var error))
        {
            return ServiceResult<List<NationalAreaAvgProfitRowDto>>.Fail(403, "Fuera de alcance", error!);
        }

        var items = await _db.VwNationalAreaAvgProfits.AsNoTracking()
            .OrderBy(row => row.ProfitRank)
            .Select(row => new NationalAreaAvgProfitRowDto
            {
                WorkAreaId = row.WorkAreaId,
                AreaName = row.AreaName,
                MonthsCounted = row.MonthsCounted ?? 0,
                AvgMonthlyProfit = row.AvgMonthlyProfit ?? 0m,
                AvgMonthlyProfitPerStore = row.AvgMonthlyProfitPerStore ?? 0m,
                ProfitRank = row.ProfitRank,
                CompanyAvgPerArea = row.CompanyAvgPerArea ?? 0m
            })
            .ToListAsync(ct);

        return ServiceResult<List<NationalAreaAvgProfitRowDto>>.Ok(items);
    }

    /// <summary>Balance consolidado de la empresa por mes (vw_CompanyBalance).</summary>
    public async Task<ServiceResult<List<ChartPointDto>>> GetNationalCompanyBalanceAsync(
        DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        if (!RequireNational(user, out var error))
        {
            return ServiceResult<List<ChartPointDto>>.Fail(403, "Fuera de alcance", error!);
        }

        var query = _db.VwCompanyBalances.AsNoTracking().AsQueryable();

        if (range.From.HasValue)
        {
            query = query.Where(row => row.PeriodMonth >= range.From.Value);
        }

        if (range.To.HasValue)
        {
            query = query.Where(row => row.PeriodMonth <= range.To.Value);
        }

        var items = await query
            .OrderBy(row => row.PeriodMonth)
            .Select(row => new ChartPointDto
            {
                Label = row.PeriodMonth != null ? row.PeriodMonth.Value.ToString("yyyy-MM") : "Total",
                Income = row.Income ?? 0m,
                Expenses = row.Expenses ?? 0m,
                Profit = row.Profit ?? 0m
            })
            .ToListAsync(ct);

        return ServiceResult<List<ChartPointDto>>.Ok(items);
    }

    /// <summary>Mejores clientes de la empresa (vw_TopCustomers).</summary>
    public async Task<ServiceResult<List<TopCustomerRowDto>>> GetNationalTopCustomersAsync(
        int? limit, ClaimsPrincipal user, CancellationToken ct = default)
    {
        if (!RequireNational(user, out var error))
        {
            return ServiceResult<List<TopCustomerRowDto>>.Fail(403, "Fuera de alcance", error!);
        }

        var rows = await _db.VwTopCustomers.AsNoTracking()
            .OrderBy(row => row.SpendRank)
            .Select(row => new TopCustomerRowDto
            {
                PersonId = row.PersonId,
                CustomerName = row.CustomerName,
                BillCount = row.BillCount ?? 0,
                TotalSpent = row.TotalSpent ?? 0m,
                LastPurchaseDate = row.LastPurchaseDate,
                SpendRank = row.SpendRank
            })
            .ToListAsync(ct);

        var items = limit is > 0 ? rows.Take(limit.Value).ToList() : rows;

        return ServiceResult<List<TopCustomerRowDto>>.Ok(items);
    }

    /// <summary>Uso de cupones (vw_CouponUsage).</summary>
    public async Task<ServiceResult<List<CouponUsageRowDto>>> GetNationalCouponUsageAsync(
        ClaimsPrincipal user, CancellationToken ct = default)
    {
        if (!RequireNational(user, out var error))
        {
            return ServiceResult<List<CouponUsageRowDto>>.Fail(403, "Fuera de alcance", error!);
        }

        var rows = await _db.VwCouponUsages.AsNoTracking()
            .OrderByDescending(row => row.TimesUsed)
            .ToListAsync(ct);

        // Las fechas de la vista son DateTime; el DTO usa DateOnly para el frontend.
        var items = rows.Select(row => new CouponUsageRowDto
        {
            CouponId = row.CouponsId,
            Code = row.Code,
            Name = row.Name,
            StartDate = DateOnly.FromDateTime(row.StartDate),
            FinishDate = DateOnly.FromDateTime(row.FinishDate),
            Active = row.Active,
            MaxUses = row.MaxUses,
            TimesUsed = row.TimesUsed ?? 0,
            TotalDiscounted = row.TotalDiscounted,
            UsesLeft = row.UsesLeft
        }).ToList();

        return ServiceResult<List<CouponUsageRowDto>>.Ok(items);
    }

    /// <summary>Impacto de cada descuento (vw_DiscountImpact).</summary>
    public async Task<ServiceResult<List<DiscountImpactRowDto>>> GetNationalDiscountImpactAsync(
        ClaimsPrincipal user, CancellationToken ct = default)
    {
        if (!RequireNational(user, out var error))
        {
            return ServiceResult<List<DiscountImpactRowDto>>.Fail(403, "Fuera de alcance", error!);
        }

        var rows = await _db.VwDiscountImpacts.AsNoTracking()
            .OrderByDescending(row => row.TotalDiscounted)
            .ToListAsync(ct);

        var items = rows.Select(row => new DiscountImpactRowDto
        {
            DiscountId = row.DiscountsId,
            Name = row.Name,
            Percentage = row.Percentage,
            StartDate = DateOnly.FromDateTime(row.StartDate),
            FinishDate = DateOnly.FromDateTime(row.FinishDate),
            Active = row.Active,
            LinesAffected = row.LinesAffected ?? 0,
            TotalDiscounted = row.TotalDiscounted
        }).ToList();

        return ServiceResult<List<DiscountImpactRowDto>>.Ok(items);
    }

    // ==================================================================
    // Resúmenes del período (procedimientos almacenados)
    // ==================================================================

    /// <summary>Balance del período de la tienda (usp_StoreBalance).</summary>
    public async Task<ServiceResult<BalanceSummaryDto>> GetStoreSummaryAsync(
        int? storeId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var resolved = await ResolveStoreAsync(storeId, user, ct);
        if (!resolved.Ok)
        {
            return ServiceResult<BalanceSummaryDto>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        var balance = await _procedures.StoreBalanceAsync(resolved.StoreId, range.From, range.To, ct);

        return ServiceResult<BalanceSummaryDto>.Ok(new BalanceSummaryDto
        {
            Income = balance.Income,
            Expenses = balance.Expenses,
            Profit = balance.Profit,
            StoreCount = 1
        });
    }

    /// <summary>Balance del período del área (usp_AreaBalance).</summary>
    public async Task<ServiceResult<BalanceSummaryDto>> GetAreaSummaryAsync(
        int? areaId, DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolved = ResolveArea(scope, areaId);

        if (!resolved.Ok)
        {
            return ServiceResult<BalanceSummaryDto>.Fail(403, "Fuera de alcance", resolved.Error!);
        }

        if (resolved.AreaId is null)
        {
            return ServiceResult<BalanceSummaryDto>.Fail(
                400, "Falta el área", "Indicá el área a consultar.");
        }

        var balance = await _procedures.AreaBalanceAsync(resolved.AreaId.Value, range.From, range.To, ct);

        return ServiceResult<BalanceSummaryDto>.Ok(new BalanceSummaryDto
        {
            Income = balance.Income,
            Expenses = balance.Expenses,
            Profit = balance.Profit,
            StoreCount = balance.StoreCount
        });
    }

    /// <summary>Balance del período de la empresa (usp_NationalBalance).</summary>
    public async Task<ServiceResult<BalanceSummaryDto>> GetNationalSummaryAsync(
        DateRangeQuery range, ClaimsPrincipal user, CancellationToken ct = default)
    {
        if (!RequireNational(user, out var error))
        {
            return ServiceResult<BalanceSummaryDto>.Fail(403, "Fuera de alcance", error!);
        }

        var balance = await _procedures.NationalBalanceAsync(null, range.From, range.To, ct);

        return ServiceResult<BalanceSummaryDto>.Ok(new BalanceSummaryDto
        {
            Income = balance.Income,
            Expenses = balance.Expenses,
            Profit = balance.Profit,
            StoreCount = balance.StoreCount,
            AreaCount = balance.AreaCount
        });
    }

    // ==================================================================
    // Apoyo
    // ==================================================================

    /// <summary>
    /// Resuelve la tienda de la petición: la pedida si está en alcance o la del
    /// token; devuelve el motivo cuando el rol no puede ver ninguna.
    /// </summary>
    private async Task<(bool Ok, int StoreId, string? Error)> ResolveStoreAsync(
        int? requestedStoreId, ClaimsPrincipal user, CancellationToken ct)
    {
        var scope = ScopeFilter.From(user);
        var storeId = scope.ResolveStoreId(requestedStoreId);

        if (storeId is null)
        {
            return (false, 0, "Indica la tienda o usa un token con tienda asignada.");
        }

        var storeAreaId = await _db.Stores.AsNoTracking()
            .Where(store => store.Id == storeId.Value && store.Active)
            .Select(store => (int?)store.WorkAreaId)
            .FirstOrDefaultAsync(ct);

        if (!storeAreaId.HasValue || !scope.AllowsStore(storeId.Value, storeAreaId.Value))
        {
            return (false, 0, "La tienda no pertenece a tu alcance.");
        }

        return (true, storeId.Value, null);
    }

    /// <summary>Resuelve el área: la pedida (roles globales) o la del token.</summary>
    private static (bool Ok, int? AreaId, string? Error) ResolveArea(ScopeFilter scope, int? requestedAreaId)
    {
        if (scope.IsGlobal)
        {
            return (true, requestedAreaId, null);
        }

        if (scope.Scope == DataScope.Area && scope.AreaId.HasValue)
        {
            return (true, scope.AreaId.Value, null);
        }

        return (false, null, "Tu rol no puede consultar dashboards de área.");
    }

    /// <summary>
    /// Arma la distribución frente al promedio y clasifica cada fila como
    /// ganancia, pérdida o equilibrio (redondeado a centavos).
    /// </summary>
    private static BalanceBreakdownDto BuildBreakdown(
        IEnumerable<(int Id, string Name, decimal Income, decimal Expenses, decimal Profit)> source)
    {
        var rows = source
            .Select(row => new
            {
                row.Id,
                row.Name,
                row.Income,
                row.Expenses,
                Profit = decimal.Round(row.Profit, 2)
            })
            .ToList();

        var average = rows.Count == 0 ? 0m : decimal.Round(rows.Average(row => row.Profit), 2);
        var result = new BalanceBreakdownDto { AverageProfit = average };

        foreach (var row in rows)
        {
            var status = row.Profit > 0 ? "PROFIT" : row.Profit < 0 ? "LOSS" : "BREAK_EVEN";

            if (row.Profit > average) result.AboveAverage++;
            else if (row.Profit < average) result.BelowAverage++;
            else result.AtAverage++;

            if (status == "PROFIT") result.ProfitCount++;
            else if (status == "LOSS") result.LossCount++;
            else result.BreakEvenCount++;

            result.Rows.Add(new BalanceBreakdownRowDto
            {
                Id = row.Id,
                Name = row.Name,
                Income = row.Income,
                Expenses = row.Expenses,
                Profit = row.Profit,
                Status = status,
                AboveAverage = row.Profit > average
            });
        }

        return result;
    }

    /// <summary>Los dashboards nacionales solo los ven Admin y NationalManager.</summary>
    private static bool RequireNational(ClaimsPrincipal user, out string? error)
    {
        if (ScopeFilter.From(user).IsGlobal)
        {
            error = null;
            return true;
        }

        error = "Tu rol no puede consultar dashboards nacionales.";
        return false;
    }
}
