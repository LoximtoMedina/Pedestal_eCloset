using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Hr.Dtos;

namespace Pedestal.Api.Features.Hr;

/// <summary>Planilla por período: consulta, generación y pago.</summary>
[ApiController]
[Route("api/hr/payroll")]
[Authorize]
public sealed class PayrollController : ControllerBase
{
    private readonly HrService _hrService;

    public PayrollController(HrService hrService)
    {
        _hrService = hrService;
    }

    /// <summary>Planillas filtradas por tienda, empleado y período.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.HrRead)]
    [ProducesResponseType(typeof(PagedResult<PayrollListItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(
        [FromQuery] int? storeId,
        [FromQuery] int? employeeId,
        [FromQuery] DateOnly? periodStart,
        [FromQuery] DateOnly? periodEnd,
        [FromQuery] PagedQuery query,
        CancellationToken ct)
    {
        var result = await _hrService.GetPayrollAsync(storeId, employeeId, periodStart, periodEnd, query, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Resumen de planilla del período (usp_PayrollSummary).</summary>
    [HttpGet("summary")]
    [Authorize(Policy = PermissionCodes.HrRead)]
    [ProducesResponseType(typeof(PayrollSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetSummary(
        [FromQuery] int? storeId,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        CancellationToken ct)
    {
        var result = await _hrService.GetPayrollSummaryAsync(storeId, from, to, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Genera la planilla del período para las asignaciones vigentes.</summary>
    [HttpPost("generate")]
    [Authorize(Policy = PermissionCodes.HrCreate)]
    [ProducesResponseType(typeof(List<PayrollListItemDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Generate([FromBody] GeneratePayrollDto dto, CancellationToken ct)
    {
        var result = await _hrService.GeneratePayrollAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Marca una planilla como pagada.</summary>
    [HttpPut("{id:int}/pay")]
    [Authorize(Policy = PermissionCodes.HrUpdate)]
    [ProducesResponseType(typeof(PayrollListItemDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Pay(
        [FromRoute] int id, [FromBody] MarkPaidDto dto, CancellationToken ct)
    {
        var result = await _hrService.MarkPayrollPaidAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }
}
