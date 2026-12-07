using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Products.Dtos;

namespace Pedestal.Api.Features.Products;

/// <summary>
/// CRUD de prendas y variantes para el panel de administración
/// (api/admin/products). Solo los roles globales pueden escribir.
/// </summary>
[ApiController]
[Route("api/admin/products")]
[Authorize]
public sealed class ProductsController : ControllerBase
{
    private readonly ProductsService _productsService;

    public ProductsController(ProductsService productsService)
    {
        _productsService = productsService;
    }

    /// <summary>Listado paginado de prendas, con búsqueda por nombre o marca.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.SecurityRead)]
    [ProducesResponseType(typeof(PagedResult<ProductListItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(
        [FromQuery] PagedQuery query, [FromQuery] bool includeInactive, CancellationToken ct)
    {
        var result = await _productsService.GetProductsAsync(query, includeInactive, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Tipos de prenda, tallas y colores para los formularios.</summary>
    [HttpGet("catalogs")]
    [Authorize(Policy = PermissionCodes.SecurityRead)]
    [ProducesResponseType(typeof(ProductCatalogsDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCatalogs(CancellationToken ct)
    {
        var result = await _productsService.GetCatalogsAsync(ct);
        return this.ToActionResult(result);
    }

    /// <summary>Detalle de una prenda con sus variantes activas.</summary>
    [HttpGet("{id:int}")]
    [Authorize(Policy = PermissionCodes.SecurityRead)]
    [ProducesResponseType(typeof(ProductDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _productsService.GetProductAsync(id, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Registra una prenda nueva.</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.SecurityCreate)]
    [ProducesResponseType(typeof(ProductDetailDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create([FromBody] ProductUpsertDto dto, CancellationToken ct)
    {
        var result = await _productsService.CreateProductAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Actualiza los datos de una prenda.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.SecurityUpdate)]
    [ProducesResponseType(typeof(ProductDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Update(
        [FromRoute] int id, [FromBody] ProductUpsertDto dto, CancellationToken ct)
    {
        var result = await _productsService.UpdateProductAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Borrado lógico de la prenda y de sus variantes.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = PermissionCodes.SecurityDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Deactivate([FromRoute] int id, CancellationToken ct)
    {
        var result = await _productsService.DeactivateProductAsync(id, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }

    /// <summary>Agrega una variante (talla + color) a la prenda.</summary>
    [HttpPost("{id:int}/variants")]
    [Authorize(Policy = PermissionCodes.SecurityCreate)]
    [ProducesResponseType(typeof(ProductVariantDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CreateVariant(
        [FromRoute] int id, [FromBody] VariantUpsertDto dto, CancellationToken ct)
    {
        var result = await _productsService.CreateVariantAsync(id, dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Actualiza el SKU, el precio propio y el stock mínimo de la variante.</summary>
    [HttpPut("{id:int}/variants/{variantId:int}")]
    [Authorize(Policy = PermissionCodes.SecurityUpdate)]
    [ProducesResponseType(typeof(ProductVariantDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateVariant(
        [FromRoute] int id, [FromRoute] int variantId, [FromBody] VariantUpsertDto dto, CancellationToken ct)
    {
        var result = await _productsService.UpdateVariantAsync(id, variantId, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Borrado lógico de una variante.</summary>
    [HttpDelete("{id:int}/variants/{variantId:int}")]
    [Authorize(Policy = PermissionCodes.SecurityDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeactivateVariant(
        [FromRoute] int id, [FromRoute] int variantId, CancellationToken ct)
    {
        var result = await _productsService.DeactivateVariantAsync(id, variantId, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }
}
