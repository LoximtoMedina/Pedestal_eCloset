using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Admin.Dtos;

namespace Pedestal.Api.Features.Admin;

/// <summary>CRUD de Store dentro de api/admin.</summary>
[ApiController]
[Route("api/admin/stores")]
[Authorize]
public sealed class StoresController : ControllerBase
{
    private readonly AdminService _adminService;

    public StoresController(AdminService adminService)
    {
        _adminService = adminService;
    }

    /// <summary>Listado paginado de tiendas filtrado por área y por alcance del token.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.StoreRead)]
    [ProducesResponseType(typeof(PagedResult<StoreListItemDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAll(
        [FromQuery] int? workAreaId, [FromQuery] PagedQuery query, CancellationToken ct)
    {
        var result = await _adminService.GetStoresAsync(workAreaId, query, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Detalle de una tienda concreta.</summary>
    [HttpGet("{id:int}")]
    [Authorize(Policy = PermissionCodes.StoreRead)]
    [ProducesResponseType(typeof(StoreDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _adminService.GetStoreAsync(id, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Registra una tienda nueva (física, bodega o virtual).</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.StoreCreate)]
    [ProducesResponseType(typeof(StoreDetailDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create([FromBody] StoreUpsertDto dto, CancellationToken ct)
    {
        var result = await _adminService.CreateStoreAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Actualiza los datos de una tienda.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.StoreUpdate)]
    [ProducesResponseType(typeof(StoreDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update([FromRoute] int id, [FromBody] StoreUpsertDto dto, CancellationToken ct)
    {
        var result = await _adminService.UpdateStoreAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Borrado lógico de una tienda.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = PermissionCodes.StoreDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Deactivate([FromRoute] int id, CancellationToken ct)
    {
        var result = await _adminService.DeactivateStoreAsync(id, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }
}
