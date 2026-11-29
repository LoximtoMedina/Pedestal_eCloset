using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Purchases.Dtos;

namespace Pedestal.Api.Features.Purchases;

/// <summary>Órdenes de compra (api/purchases/orders) con máquina de estados y recepción.</summary>
[ApiController]
[Route("api/purchases/orders")]
[Authorize]
public sealed class PurchaseOrdersController : ControllerBase
{
    private readonly PurchasesService _purchasesService;

    public PurchaseOrdersController(PurchasesService purchasesService)
    {
        _purchasesService = purchasesService;
    }

    [HttpGet]
    [Authorize(Policy = PermissionCodes.PurchaseRead)]
    [ProducesResponseType(typeof(PagedResult<PurchaseOrderListItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetOrders(
        [FromQuery] PagedQuery query,
        [FromQuery] string? status,
        [FromQuery] int? storeId,
        [FromQuery] int? supplierId,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        CancellationToken ct)
    {
        var result = await _purchasesService.GetOrdersAsync(User, query, status, storeId, supplierId, from, to, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpGet("{id:int}")]
    [Authorize(Policy = PermissionCodes.PurchaseRead)]
    [ProducesResponseType(typeof(PurchaseOrderDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetOrderById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _purchasesService.GetOrderByIdAsync(User, id, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPost]
    [Authorize(Policy = PermissionCodes.PurchaseCreate)]
    [ProducesResponseType(typeof(PurchaseOrderDetailDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateOrder([FromBody] PurchaseOrderCreateDto dto, CancellationToken ct)
    {
        var result = await _purchasesService.CreateOrderAsync(User, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.PurchaseUpdate)]
    [ProducesResponseType(typeof(PurchaseOrderDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateOrder([FromRoute] int id, [FromBody] PurchaseOrderCreateDto dto, CancellationToken ct)
    {
        var result = await _purchasesService.UpdateOrderAsync(User, id, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPost("{id:int}/send")]
    [Authorize(Policy = PermissionCodes.PurchaseUpdate)]
    [ProducesResponseType(typeof(PurchaseOrderDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> SendOrder([FromRoute] int id, CancellationToken ct)
    {
        var result = await _purchasesService.SendOrderAsync(User, id, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPost("{id:int}/receive")]
    [Authorize(Policy = PermissionCodes.PurchaseUpdate)]
    [ProducesResponseType(typeof(PurchaseOrderDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ReceiveOrder([FromRoute] int id, [FromBody] ReceiveOrderDto dto, CancellationToken ct)
    {
        var result = await _purchasesService.ReceiveOrderAsync(User, id, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPost("{id:int}/cancel")]
    [Authorize(Policy = PermissionCodes.PurchaseUpdate)]
    [ProducesResponseType(typeof(PurchaseOrderDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CancelOrder([FromRoute] int id, CancellationToken ct)
    {
        var result = await _purchasesService.CancelOrderAsync(User, id, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }
}
