using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Inventory.Dtos;

namespace Pedestal.Api.Features.Inventory;

/// <summary>Stock por variante, alerta de mínimo y asignación directa a un cubículo.</summary>
[ApiController]
[Route("api/inventory/stock")]
[Authorize]
public sealed class StockController : ControllerBase
{
    private readonly InventoryService _inventoryService;

    public StockController(InventoryService inventoryService)
    {
        _inventoryService = inventoryService;
    }

    /// <summary>Stock de la tienda con el desglose por cubículo.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.InventoryRead)]
    [ProducesResponseType(typeof(PagedResult<StockItemDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAll(
        [FromQuery] int? storeId, [FromQuery] PagedQuery query, CancellationToken ct)
    {
        var result = await _inventoryService.GetStockAsync(storeId, query, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Variantes por debajo del stock mínimo (vw_LowStock).</summary>
    [HttpGet("low")]
    [Authorize(Policy = PermissionCodes.InventoryRead)]
    [ProducesResponseType(typeof(List<LowStockItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetLow([FromQuery] int? storeId, CancellationToken ct)
    {
        var result = await _inventoryService.GetLowStockAsync(storeId, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Faltantes de la tienda y si sus proveedores pueden surtirlos (usp_StoreShortage).</summary>
    [HttpGet("shortage")]
    [Authorize(Policy = PermissionCodes.InventoryRead)]
    [ProducesResponseType(typeof(List<ShortageItemDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetShortage([FromQuery] int? storeId, CancellationToken ct)
    {
        var result = await _inventoryService.GetShortageAsync(storeId, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Fija la cantidad de una variante en un cubículo concreto.</summary>
    [HttpPut("assign")]
    [Authorize(Policy = PermissionCodes.InventoryUpdate)]
    [ProducesResponseType(typeof(StockLocationDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Assign([FromBody] StockAssignDto dto, CancellationToken ct)
    {
        var result = await _inventoryService.AssignStockAsync(dto, User, ct);
        return this.ToActionResult(result);
    }
}
