using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Hr.Dtos;

namespace Pedestal.Api.Features.Hr;

/// <summary>Cargos de la empresa y el rol que otorgan al contratar.</summary>
[ApiController]
[Route("api/hr/positions")]
[Authorize]
public sealed class PositionsController : ControllerBase
{
    private readonly HrService _hrService;

    public PositionsController(HrService hrService)
    {
        _hrService = hrService;
    }

    /// <summary>Cargos activos.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.HrRead)]
    [ProducesResponseType(typeof(List<PositionDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(CancellationToken ct)
    {
        var result = await _hrService.GetPositionsAsync(ct);
        return this.ToActionResult(result);
    }

    /// <summary>Registra un cargo nuevo.</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.HrCreate)]
    [ProducesResponseType(typeof(PositionDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create([FromBody] PositionUpsertDto dto, CancellationToken ct)
    {
        var result = await _hrService.CreatePositionAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Actualiza un cargo existente.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.HrUpdate)]
    [ProducesResponseType(typeof(PositionDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(
        [FromRoute] int id, [FromBody] PositionUpsertDto dto, CancellationToken ct)
    {
        var result = await _hrService.UpdatePositionAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }
}
