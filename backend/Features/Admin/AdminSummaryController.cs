using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Admin.Dtos;

namespace Pedestal.Api.Features.Admin;

/// <summary>
/// Resumen financiero y de planilla del panel de administración, filtrable por
/// tienda o área (api/admin/summary). Sin filtros devuelve la nación completa.
/// </summary>
[ApiController]
[Route("api/admin/summary")]
[Authorize]
public sealed class AdminSummaryController : ControllerBase
{
    private readonly AdminService _adminService;

    public AdminSummaryController(AdminService adminService)
    {
        _adminService = adminService;
    }

    /// <summary>
    /// Ingresos, egresos, balance, personal y planilla del alcance pedido en el
    /// rango de fechas. Los importes salen de las facturas y egresos activos.
    /// </summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.SecurityRead)]
    [ProducesResponseType(typeof(AdminSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Get(
        [FromQuery] int? storeId,
        [FromQuery] int? areaId,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        CancellationToken ct)
    {
        var result = await _adminService.GetSummaryAsync(storeId, areaId, from, to, User, ct);
        return this.ToActionResult(result);
    }
}
