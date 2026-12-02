using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Promotions.Dtos;

namespace Pedestal.Api.Features.Promotions;

/// <summary>
/// CRUD de descuentos por prenda o tipo de prenda dentro de api/promotions.
/// Cada endpoint exige su permiso promotion.* y el servicio aplica las reglas.
/// </summary>
[ApiController]
[Route("api/promotions/discounts")]
[Authorize]
public sealed class DiscountsController : ControllerBase
{
    private readonly PromotionsService _promotionsService;

    public DiscountsController(PromotionsService promotionsService)
    {
        _promotionsService = promotionsService;
    }

    /// <summary>Listado paginado de descuentos con sus objetivos; por defecto solo los activos.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.PromotionRead)]
    [ProducesResponseType(typeof(PagedResult<DiscountDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAll(
        [FromQuery] PagedQuery query,
        [FromQuery] bool includeInactive,
        CancellationToken ct)
    {
        var result = await _promotionsService.GetDiscountsAsync(query, includeInactive, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Detalle de un descuento, esté activo o no.</summary>
    [HttpGet("{id:int}")]
    [Authorize(Policy = PermissionCodes.PromotionRead)]
    [ProducesResponseType(typeof(DiscountDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _promotionsService.GetDiscountByIdAsync(id, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Consulta de impacto de los descuentos según vw_DiscountImpact.</summary>
    [HttpGet("impact")]
    [Authorize(Policy = PermissionCodes.PromotionRead)]
    [ProducesResponseType(typeof(List<DiscountImpactDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetImpact(CancellationToken ct)
    {
        var result = await _promotionsService.GetDiscountImpactAsync(ct);
        return this.ToActionResult(result);
    }

    /// <summary>Registra un descuento con sus objetivos en una sola operación.</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.PromotionCreate)]
    [ProducesResponseType(typeof(DiscountDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Create([FromBody] DiscountUpsertDto dto, CancellationToken ct)
    {
        var result = await _promotionsService.CreateDiscountAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Actualiza el descuento y reemplaza su lista de objetivos.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.PromotionUpdate)]
    [ProducesResponseType(typeof(DiscountDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(
        [FromRoute] int id,
        [FromBody] DiscountUpsertDto dto,
        CancellationToken ct)
    {
        var result = await _promotionsService.UpdateDiscountAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Borrado lógico del descuento (Active = 0), auditado.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = PermissionCodes.PromotionDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete([FromRoute] int id, CancellationToken ct)
    {
        var result = await _promotionsService.DeleteDiscountAsync(id, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }
}
