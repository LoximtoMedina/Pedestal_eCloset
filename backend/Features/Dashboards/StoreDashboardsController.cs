using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Dashboards.Dtos;

namespace Pedestal.Api.Features.Dashboards;

/// <summary>Dashboards de tienda: balance, empleados, proveedores, stock y caja.</summary>
[ApiController]
[Route("api/dashboards/store")]
[Authorize(Policy = PermissionCodes.FinanceRead)]
public sealed class StoreDashboardsController : ControllerBase
{
    private readonly DashboardsService _dashboardsService;

    public StoreDashboardsController(DashboardsService dashboardsService)
    {
        _dashboardsService = dashboardsService;
    }

    /// <summary>Balance del período (total del rango) por usp_StoreBalance.</summary>
    [HttpGet("summary")]
    [ProducesResponseType(typeof(BalanceSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetSummary(
        [FromQuery] int? storeId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreSummaryAsync(storeId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Ingresos vs egresos por mes.</summary>
    [HttpGet("balance")]
    [ProducesResponseType(typeof(List<ChartPointDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetBalance(
        [FromQuery] int? storeId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreBalanceAsync(storeId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Ventas por empleado y mes.</summary>
    [HttpGet("employee-sales")]
    [ProducesResponseType(typeof(List<EmployeeSalesRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetEmployeeSales(
        [FromQuery] int? storeId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreEmployeeSalesAsync(storeId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Empleado del mes.</summary>
    [HttpGet("employee-of-the-month")]
    [ProducesResponseType(typeof(List<EmployeeSalesRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetEmployeeOfTheMonth(
        [FromQuery] int? storeId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreEmployeeOfTheMonthAsync(storeId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Compras por proveedor.</summary>
    [HttpGet("supplier-purchases")]
    [ProducesResponseType(typeof(List<SupplierSpendRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSupplierPurchases([FromQuery] int? storeId, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreSupplierPurchasesAsync(storeId, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Comparativo de precios entre proveedores.</summary>
    [HttpGet("supplier-prices")]
    [ProducesResponseType(typeof(List<SupplierPriceRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSupplierPrices(
        [FromQuery] int? storeId, [FromQuery] int? clotheId, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreSupplierPricesAsync(storeId, clotheId, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Productos más vendidos.</summary>
    [HttpGet("top-products")]
    [ProducesResponseType(typeof(List<TopProductRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetTopProducts(
        [FromQuery] int? storeId,
        [FromQuery] DateRangeQuery range,
        [FromQuery] int? limit,
        CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreTopProductsAsync(storeId, range, limit, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Ganancia promedio mensual.</summary>
    [HttpGet("avg-profit")]
    [ProducesResponseType(typeof(List<StoreAvgProfitRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAvgProfit([FromQuery] int? storeId, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreAvgProfitAsync(storeId, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Desglose de egresos por origen.</summary>
    [HttpGet("expenses")]
    [ProducesResponseType(typeof(List<ExpenseBreakdownRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetExpenses(
        [FromQuery] int? storeId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreExpensesAsync(storeId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Variantes por debajo del mínimo.</summary>
    [HttpGet("low-stock")]
    [ProducesResponseType(typeof(List<LowStockRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetLowStock([FromQuery] int? storeId, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreLowStockAsync(storeId, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Mermas valorizadas.</summary>
    [HttpGet("losses")]
    [ProducesResponseType(typeof(List<InventoryLossRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetLosses(
        [FromQuery] int? storeId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreLossesAsync(storeId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Ventas por canal.</summary>
    [HttpGet("sales-by-channel")]
    [ProducesResponseType(typeof(List<ChannelSalesRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSalesByChannel(
        [FromQuery] int? storeId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreSalesByChannelAsync(storeId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Ingresos por método de pago.</summary>
    [HttpGet("payment-methods")]
    [ProducesResponseType(typeof(List<PaymentMethodRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPaymentMethods(
        [FromQuery] int? storeId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStorePaymentMethodsAsync(storeId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Turnos de caja con su cuadre.</summary>
    [HttpGet("cash-shifts")]
    [ProducesResponseType(typeof(List<CashShiftRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCashShifts(
        [FromQuery] int? storeId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetStoreCashShiftsAsync(storeId, range, User, ct);
        return this.ToActionResult(result);
    }
}
