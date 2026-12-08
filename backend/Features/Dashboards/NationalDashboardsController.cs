using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Dashboards.Dtos;

namespace Pedestal.Api.Features.Dashboards;

/// <summary>Dashboards nacionales de solo lectura (Admin y NationalManager).</summary>
[ApiController]
[Route("api/dashboards/national")]
[Authorize(Policy = PermissionCodes.FinanceRead)]
public sealed class NationalDashboardsController : ControllerBase
{
    private readonly DashboardsService _dashboardsService;

    public NationalDashboardsController(DashboardsService dashboardsService)
    {
        _dashboardsService = dashboardsService;
    }

    /// <summary>Balance del período de la empresa (total del rango) por usp_NationalBalance.</summary>
    [HttpGet("summary")]
    [ProducesResponseType(typeof(BalanceSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetSummary([FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetNationalSummaryAsync(range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Ingresos vs egresos de cada área.</summary>
    [HttpGet("areas-balance")]
    [ProducesResponseType(typeof(List<ChartPointDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAreasBalance([FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetNationalAreasBalanceAsync(range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Balance por área frente al promedio y conteo por resultado.</summary>
    [HttpGet("breakdown")]
    [ProducesResponseType(typeof(BalanceBreakdownDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetBreakdown([FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetNationalBreakdownAsync(range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Ranking nacional de áreas por ganancia promedio.</summary>
    [HttpGet("avg-profit")]
    [ProducesResponseType(typeof(List<NationalAreaAvgProfitRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAvgProfit(CancellationToken ct)
    {
        var result = await _dashboardsService.GetNationalAvgProfitAsync(User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Balance consolidado de la empresa por mes.</summary>
    [HttpGet("company-balance")]
    [ProducesResponseType(typeof(List<ChartPointDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCompanyBalance([FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetNationalCompanyBalanceAsync(range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Mejores clientes de la empresa.</summary>
    [HttpGet("top-customers")]
    [ProducesResponseType(typeof(List<TopCustomerRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetTopCustomers([FromQuery] int? limit, CancellationToken ct)
    {
        var result = await _dashboardsService.GetNationalTopCustomersAsync(limit, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Uso de cupones.</summary>
    [HttpGet("coupon-usage")]
    [ProducesResponseType(typeof(List<CouponUsageRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCouponUsage(CancellationToken ct)
    {
        var result = await _dashboardsService.GetNationalCouponUsageAsync(User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Impacto de los descuentos.</summary>
    [HttpGet("discount-impact")]
    [ProducesResponseType(typeof(List<DiscountImpactRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetDiscountImpact(CancellationToken ct)
    {
        var result = await _dashboardsService.GetNationalDiscountImpactAsync(User, ct);
        return this.ToActionResult(result);
    }
}
