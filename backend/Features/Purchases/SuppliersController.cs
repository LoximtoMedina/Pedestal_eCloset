using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Purchases.Dtos;

namespace Pedestal.Api.Features.Purchases;

/// <summary>Proveedores (api/purchases/suppliers) con permisos purchase.*.</summary>
[ApiController]
[Route("api/purchases/suppliers")]
[Authorize]
public sealed class SuppliersController : ControllerBase
{
    private readonly PurchasesService _purchasesService;

    public SuppliersController(PurchasesService purchasesService)
    {
        _purchasesService = purchasesService;
    }

    [HttpGet]
    [Authorize(Policy = PermissionCodes.PurchaseRead)]
    [ProducesResponseType(typeof(PagedResult<SupplierListItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSuppliers(
        [FromQuery] PagedQuery query, [FromQuery] bool includeInactive, CancellationToken ct)
    {
        var result = await _purchasesService.GetSuppliersAsync(User, query, includeInactive, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpGet("{id:int}")]
    [Authorize(Policy = PermissionCodes.PurchaseRead)]
    [ProducesResponseType(typeof(SupplierDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetSupplierById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _purchasesService.GetSupplierByIdAsync(User, id, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    /// <summary>Proveedores habilitados en la tienda (StoreSupplier).</summary>
    [HttpGet("assigned")]
    [Authorize(Policy = PermissionCodes.PurchaseRead)]
    [ProducesResponseType(typeof(List<StoreSupplierDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetStoreSuppliers([FromQuery] int? storeId, CancellationToken ct)
    {
        var result = await _purchasesService.GetStoreSuppliersAsync(storeId, User, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    /// <summary>Habilita un proveedor existente en la tienda del alcance.</summary>
    [HttpPost("{id:int}/assign")]
    [Authorize(Policy = PermissionCodes.PurchaseUpdate)]
    [ProducesResponseType(typeof(StoreSupplierDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> AssignToStore(
        [FromRoute] int id, [FromQuery] int storeId, CancellationToken ct)
    {
        var result = await _purchasesService.AssignSupplierToStoreAsync(storeId, id, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Quita un proveedor de la tienda del alcance (borrado lógico).</summary>
    [HttpDelete("{id:int}/assign")]
    [Authorize(Policy = PermissionCodes.PurchaseUpdate)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> RemoveFromStore(
        [FromRoute] int id, [FromQuery] int storeId, CancellationToken ct)
    {
        var result = await _purchasesService.RemoveSupplierFromStoreAsync(storeId, id, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }

    [HttpPost]
    [Authorize(Policy = PermissionCodes.PurchaseCreate)]
    [ProducesResponseType(typeof(SupplierDetailDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateSupplier([FromBody] SupplierCreateDto dto, CancellationToken ct)
    {
        var result = await _purchasesService.CreateSupplierAsync(User, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.PurchaseUpdate)]
    [ProducesResponseType(typeof(SupplierDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateSupplier([FromRoute] int id, [FromBody] SupplierCreateDto dto, CancellationToken ct)
    {
        var result = await _purchasesService.UpdateSupplierAsync(User, id, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Policy = PermissionCodes.PurchaseDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DeleteSupplier([FromRoute] int id, CancellationToken ct)
    {
        var result = await _purchasesService.DeleteSupplierAsync(User, id, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }
}
