using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Admin.Dtos;

namespace Pedestal.Api.Features.Admin;

/// <summary>
/// CRUD de Nation dentro de api/admin. Los países son el nivel más alto de la
/// jerarquía (país → área → tienda) y solo los roles globales los administran.
/// </summary>
[ApiController]
[Route("api/admin/nations")]
[Authorize]
public sealed class NationsController : ControllerBase
{
    private readonly AdminService _adminService;

    public NationsController(AdminService adminService)
    {
        _adminService = adminService;
    }

    /// <summary>Listado de países activos con la cantidad de áreas de cada uno.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.StoreRead)]
    [ProducesResponseType(typeof(List<NationListItemDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAll(CancellationToken ct)
    {
        var result = await _adminService.GetNationsAsync(ct);
        return this.ToActionResult(result);
    }

    /// <summary>Registra un país nuevo.</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.StoreCreate)]
    [ProducesResponseType(typeof(NationListItemDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create([FromBody] NationUpsertDto dto, CancellationToken ct)
    {
        var result = await _adminService.CreateNationAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Actualiza el nombre, los códigos ISO y la descripción de un país.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.StoreUpdate)]
    [ProducesResponseType(typeof(NationListItemDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update([FromRoute] int id, [FromBody] NationUpsertDto dto, CancellationToken ct)
    {
        var result = await _adminService.UpdateNationAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Borrado lógico del país; falla si todavía tiene áreas activas.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = PermissionCodes.StoreDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Deactivate([FromRoute] int id, CancellationToken ct)
    {
        var result = await _adminService.DeactivateNationAsync(id, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }
}
