using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Admin.Dtos;

namespace Pedestal.Api.Features.Admin;

/// <summary>CRUD de WorkArea dentro de api/admin.</summary>
[ApiController]
[Route("api/admin/areas")]
[Authorize]
public sealed class AreasController : ControllerBase
{
    private readonly AdminService _adminService;

    public AreasController(AdminService adminService)
    {
        _adminService = adminService;
    }

    /// <summary>Listado paginado de áreas activas con tiendas y jefe del área.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.StoreRead)]
    [ProducesResponseType(typeof(PagedResult<AreaListItemDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAll([FromQuery] PagedQuery query, CancellationToken ct)
    {
        var result = await _adminService.GetAreasAsync(query, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Registra un área de trabajo nueva.</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.StoreCreate)]
    [ProducesResponseType(typeof(AreaListItemDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create([FromBody] AreaUpsertDto dto, CancellationToken ct)
    {
        var result = await _adminService.CreateAreaAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Actualiza el nombre y la descripción de un área.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.StoreUpdate)]
    [ProducesResponseType(typeof(AreaListItemDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update([FromRoute] int id, [FromBody] AreaUpsertDto dto, CancellationToken ct)
    {
        var result = await _adminService.UpdateAreaAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Borrado lógico del área; falla si todavía tiene tiendas activas.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = PermissionCodes.StoreDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Deactivate([FromRoute] int id, CancellationToken ct)
    {
        var result = await _adminService.DeactivateAreaAsync(id, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }
}
