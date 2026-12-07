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
