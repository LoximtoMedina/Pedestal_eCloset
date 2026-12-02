using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Inventory.Dtos;

namespace Pedestal.Api.Features.Inventory;

/// <summary>Historial y registro de movimientos manuales de inventario.</summary>
[ApiController]
[Route("api/inventory/movements")]
[Authorize]
public sealed class MovementsController : ControllerBase
{
    private readonly InventoryService _inventoryService;

    public MovementsController(InventoryService inventoryService)
    {
        _inventoryService = inventoryService;
    }

    /// <summary>Movimientos de la tienda filtrados por variante, tipo y fecha.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.InventoryRead)]
    [ProducesResponseType(typeof(PagedResult<StockMovementDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAll(
        [FromQuery] int? storeId,
        [FromQuery] int? clotheVariantId,
        [FromQuery] string? movementType,
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        [FromQuery] PagedQuery query,
        CancellationToken ct)
    {
        var result = await _inventoryService.GetMovementsAsync(
            storeId, clotheVariantId, movementType, from, to, query, User, ct);

        return this.ToActionResult(result);
    }

    /// <summary>Registra un TRANSFER o un ADJUST (entrada o merma).</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.InventoryCreate)]
    [ProducesResponseType(typeof(StockMovementDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create([FromBody] CreateMovementDto dto, CancellationToken ct)
    {
        var result = await _inventoryService.CreateMovementAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }
}
