using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Hr.Dtos;

namespace Pedestal.Api.Features.Hr;

/// <summary>Marcaje de asistencia: llegada y salida del día (usp_RegisterAttendance).</summary>
[ApiController]
[Route("api/hr/attendance")]
[Authorize]
public sealed class AttendanceController : ControllerBase
{
    private readonly HrService _hrService;

    public AttendanceController(HrService hrService)
    {
        _hrService = hrService;
    }

    /// <summary>
    /// Asistencia del día: el personal de la tienda con su hora de llegada y de
    /// salida. Sin tienda explícita usa la del token; los roles globales ven todas.
    /// </summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.HrRead)]
    [ProducesResponseType(typeof(List<AttendanceDayDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetDay(
        [FromQuery] int? storeId, [FromQuery] DateOnly? date, CancellationToken ct)
    {
        var result = await _hrService.GetAttendanceAsync(storeId, date, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Marca la llegada (IN) o la salida (OUT) del empleado.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(AttendanceResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Register([FromBody] RegisterAttendanceDto dto, CancellationToken ct)
    {
        var result = await _hrService.RegisterAttendanceAsync(dto, User, ct);
        return this.ToActionResult(result);
    }
}
