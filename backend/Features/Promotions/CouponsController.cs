using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Promotions.Dtos;

namespace Pedestal.Api.Features.Promotions;

/// <summary>
/// CRUD de cupones y validación para cobro dentro de api/promotions.
/// Cada endpoint exige su permiso promotion.* y el servicio aplica las reglas.
/// </summary>
[ApiController]
[Route("api/promotions/coupons")]
[Authorize]
public sealed class CouponsController : ControllerBase
{
    private readonly PromotionsService _promotionsService;

    public CouponsController(PromotionsService promotionsService)
    {
        _promotionsService = promotionsService;
    }

    /// <summary>Listado paginado de cupones con sus usos; por defecto solo los activos.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.PromotionRead)]
    [ProducesResponseType(typeof(PagedResult<CouponDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAll(
        [FromQuery] PagedQuery query,
        [FromQuery] bool includeInactive,
        CancellationToken ct)
    {
        var result = await _promotionsService.GetCouponsAsync(query, includeInactive, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Detalle de un cupón, esté activo o no.</summary>
    [HttpGet("{id:int}")]
    [Authorize(Policy = PermissionCodes.PromotionRead)]
    [ProducesResponseType(typeof(CouponDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _promotionsService.GetCouponByIdAsync(id, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Uso de cada cupón según vw_CouponUsage.</summary>
    [HttpGet("usage")]
    [Authorize(Policy = PermissionCodes.PromotionRead)]
    [ProducesResponseType(typeof(List<CouponUsageDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetUsage(CancellationToken ct)
    {
        var result = await _promotionsService.GetCouponUsageAsync(ct);
        return this.ToActionResult(result);
    }

    /// <summary>Registra un cupón nuevo con código único.</summary>
    [HttpPost]
    [Authorize(Policy = PermissionCodes.PromotionCreate)]
    [ProducesResponseType(typeof(CouponDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create([FromBody] CouponUpsertDto dto, CancellationToken ct)
    {
        var result = await _promotionsService.CreateCouponAsync(dto, User, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Actualiza un cupón existente, validando que el código no se repita.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = PermissionCodes.PromotionUpdate)]
    [ProducesResponseType(typeof(CouponDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Update(
        [FromRoute] int id,
        [FromBody] CouponUpsertDto dto,
        CancellationToken ct)
    {
        var result = await _promotionsService.UpdateCouponAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Borrado lógico del cupón (Active = 0), auditado.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = PermissionCodes.PromotionDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete([FromRoute] int id, CancellationToken ct)
    {
        var result = await _promotionsService.DeleteCouponAsync(id, User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }

    /// <summary>
    /// Valida un cupón para un monto de compra y método de pago.
    /// Responde 200 exista o no el cupón: el campo IsValid indica si aplica.
    /// </summary>
    [HttpPost("validate")]
    [Authorize(Policy = PermissionCodes.PromotionRead)]
    [ProducesResponseType(typeof(CouponValidationResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Validate([FromBody] CouponValidationRequestDto dto, CancellationToken ct)
    {
        var result = await _promotionsService.ValidateCouponAsync(dto, ct);
        return this.ToActionResult(result);
    }
}
