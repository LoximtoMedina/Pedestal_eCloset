using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Dashboards.Dtos;

namespace Pedestal.Api.Features.Dashboards;

/// <summary>Dashboards de área: sus tiendas y su ganancia promedio.</summary>
[ApiController]
[Route("api/dashboards/area")]
[Authorize(Policy = PermissionCodes.FinanceRead)]
public sealed class AreaDashboardsController : ControllerBase
{
    private readonly DashboardsService _dashboardsService;

    public AreaDashboardsController(DashboardsService dashboardsService)
    {
        _dashboardsService = dashboardsService;
    }

    /// <summary>Balance del período del área (total del rango) por usp_AreaBalance.</summary>
    [HttpGet("summary")]
    [ProducesResponseType(typeof(BalanceSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetSummary(
        [FromQuery] int? areaId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetAreaSummaryAsync(areaId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Ingresos vs egresos de cada tienda del área.</summary>
    [HttpGet("stores-balance")]
    [ProducesResponseType(typeof(List<ChartPointDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetStoresBalance(
        [FromQuery] int? areaId,
        [FromQuery] int? storeId,
        [FromQuery] DateRangeQuery range,
        CancellationToken ct)
    {
        var result = await _dashboardsService.GetAreaStoresBalanceAsync(areaId, storeId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Balance por tienda frente al promedio y conteo por resultado.</summary>
    [HttpGet("breakdown")]
    [ProducesResponseType(typeof(BalanceBreakdownDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetBreakdown(
        [FromQuery] int? areaId, [FromQuery] DateRangeQuery range, CancellationToken ct)
    {
        var result = await _dashboardsService.GetAreaBreakdownAsync(areaId, range, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Ganancia promedio del área y por tienda.</summary>
    [HttpGet("avg-profit")]
    [ProducesResponseType(typeof(List<AreaAvgProfitRowDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAvgProfit([FromQuery] int? areaId, CancellationToken ct)
    {
        var result = await _dashboardsService.GetAreaAvgProfitAsync(areaId, User, ct);
        return this.ToActionResult(result);
    }
}
