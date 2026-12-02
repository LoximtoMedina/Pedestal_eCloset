using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Inventory.Dtos;

namespace Pedestal.Api.Features.Inventory;

/// <summary>Árbol estante → cubículos de una tienda y su CRUD.</summary>
[ApiController]
[Route("api/inventory/racks")]
[Authorize]
public sealed class RacksController : ControllerBase
{
    private readonly InventoryService _inventoryService;

    public RacksController(InventoryService inventoryService)
    {
        _inventoryService = inventoryService;
    }

    /// <summary>Estantes activos de la tienda con sus cubículos.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.InventoryRead)]
    [ProducesResponseType(typeof(List<RackDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAll([FromQuery] int? storeId, CancellationToken ct)
    {
        var result = await _inventoryService.GetRacksAsync(storeId, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Registra un estante nuevo.</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.InventoryCreate)]
    [ProducesResponseType(typeof(RackDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create([FromBody] RackUpsertDto dto, CancellationToken ct)
    {
        var result = await _inventoryService.CreateRackAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Actualiza un estante existente.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.InventoryUpdate)]
    [ProducesResponseType(typeof(RackDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update([FromRoute] int id, [FromBody] RackUpsertDto dto, CancellationToken ct)
    {
        var result = await _inventoryService.UpdateRackAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Borrado lógico del estante; se rechaza si todavía guarda stock.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = PermissionCodes.InventoryDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Deactivate([FromRoute] int id, CancellationToken ct)
    {
        var result = await _inventoryService.DeactivateRackAsync(id, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }

    /// <summary>Agrega un cubículo al estante indicado.</summary>
    [HttpPost("{id:int}/cubicles")]
    [Authorize(Policy = PermissionCodes.InventoryCreate)]
    [ProducesResponseType(typeof(CubicleDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CreateCubicle(
        [FromRoute] int id, [FromBody] CubicleUpsertDto dto, CancellationToken ct)
    {
        var result = await _inventoryService.CreateCubicleAsync(id, dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }
}

/// <summary>Edición y borrado de cubículos, que no cuelgan del id del estante.</summary>
[ApiController]
[Route("api/inventory/cubicles")]
[Authorize]
public sealed class CubiclesController : ControllerBase
{
    private readonly InventoryService _inventoryService;

    public CubiclesController(InventoryService inventoryService)
    {
        _inventoryService = inventoryService;
    }

    /// <summary>Actualiza un cubículo existente.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.InventoryUpdate)]
    [ProducesResponseType(typeof(CubicleDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update([FromRoute] int id, [FromBody] CubicleUpsertDto dto, CancellationToken ct)
    {
        var result = await _inventoryService.UpdateCubicleAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Borrado lógico del cubículo; se rechaza si todavía guarda stock.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = PermissionCodes.InventoryDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Deactivate([FromRoute] int id, CancellationToken ct)
    {
        var result = await _inventoryService.DeactivateCubicleAsync(id, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }
}
