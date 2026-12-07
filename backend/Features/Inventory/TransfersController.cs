using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Inventory.Dtos;

namespace Pedestal.Api.Features.Inventory;

/// <summary>
/// Traspasos de stock entre tiendas: el jefe de tienda (o superior) pide las
/// unidades y la tienda de origen aprueba o rechaza (usp_RequestStockTransfer y
/// usp_RespondStockTransfer).
/// </summary>
[ApiController]
[Route("api/inventory/transfers")]
[Authorize]
public sealed class TransfersController : ControllerBase
{
    private readonly InventoryService _inventoryService;

    public TransfersController(InventoryService inventoryService)
    {
        _inventoryService = inventoryService;
    }

    /// <summary>
    /// Tablero de la tienda: solicitudes que hizo a otras tiendas y solicitudes
    /// que otras tiendas le hicieron, pendientes y resueltas.
    /// </summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.InventoryRead)]
    [ProducesResponseType(typeof(TransferBoardDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetBoard([FromQuery] int? storeId, CancellationToken ct)
    {
        var result = await _inventoryService.GetTransfersAsync(storeId, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Crea la solicitud de traspaso, que queda pendiente de aprobación.</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.InventoryCreate)]
    [ProducesResponseType(typeof(TransferResultDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Create([FromBody] RequestTransferDto dto, CancellationToken ct)
    {
        var result = await _inventoryService.RequestTransferAsync(dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Aprueba (mueve el stock) o rechaza una solicitud pendiente.</summary>
    [HttpPost("{id:int}/respond")]
    [Authorize(Policy = PermissionCodes.InventoryUpdate)]
    [ProducesResponseType(typeof(TransferResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Respond(
        [FromRoute] int id, [FromBody] RespondTransferDto dto, CancellationToken ct)
    {
        var result = await _inventoryService.RespondTransferAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }
}
