using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Features.Promotions.Dtos;

namespace Pedestal.Api.Features.Promotions;

// Expone el módulo de promociones: descuentos por temporada y cupones.
// Todos los endpoints requieren una sesión autenticada con JWT.
[ApiController]
[Route("api/[controller]")]
[Authorize]
public sealed class PromotionsController : ControllerBase
{
    private readonly PromotionsService _promotionsService;

    public PromotionsController(PromotionsService promotionsService)
    {
        _promotionsService = promotionsService;
    }

    // ------------------------- Descuentos -------------------------

    // GET /api/promotions/discounts?search=texto&includeInactive=false
    [HttpGet("discounts")]
    [ProducesResponseType(typeof(List<DiscountDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetDiscounts([FromQuery] string? search, [FromQuery] bool includeInactive, CancellationToken ct)
    {
        var result = await _promotionsService.GetDiscountsAsync(search, includeInactive, ct);
        return ToActionResult(result, StatusCodes.Status200OK);
    }

    // GET /api/promotions/discounts/{id}
    [HttpGet("discounts/{id:int}")]
    [ProducesResponseType(typeof(DiscountDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetDiscountById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _promotionsService.GetDiscountByIdAsync(id, ct);
        return ToActionResult(result, StatusCodes.Status200OK);
    }

    // POST /api/promotions/discounts
    [HttpPost("discounts")]
    [ProducesResponseType(typeof(DiscountDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateDiscount([FromBody] DiscountUpsertDto dto, CancellationToken ct)
    {
        var result = await _promotionsService.CreateDiscountAsync(dto, ct);
        return ToActionResult(result, StatusCodes.Status201Created);
    }

    // PUT /api/promotions/discounts/{id}
    [HttpPut("discounts/{id:int}")]
    [ProducesResponseType(typeof(DiscountDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateDiscount([FromRoute] int id, [FromBody] DiscountUpsertDto dto, CancellationToken ct)
    {
        var result = await _promotionsService.UpdateDiscountAsync(id, dto, ct);
        return ToActionResult(result, StatusCodes.Status200OK);
    }

    // DELETE /api/promotions/discounts/{id} (borrado lógico)
    [HttpDelete("discounts/{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteDiscount([FromRoute] int id, CancellationToken ct)
    {
        var result = await _promotionsService.DeleteDiscountAsync(id, ct);

        if (!result.IsSuccess)
            return Problem(statusCode: result.StatusCode, title: result.ErrorTitle, detail: result.ErrorDetail);

        return NoContent();
    }

    // GET /api/promotions/discounts/impact
    [HttpGet("discounts/impact")]
    [ProducesResponseType(typeof(List<DiscountImpactDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetDiscountImpact(CancellationToken ct)
    {
        var result = await _promotionsService.GetDiscountImpactAsync(ct);
        return ToActionResult(result, StatusCodes.Status200OK);
    }

    // ------------------------- Cupones -------------------------

    // GET /api/promotions/coupons?search=texto&includeInactive=false
    [HttpGet("coupons")]
    [ProducesResponseType(typeof(List<CouponDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCoupons([FromQuery] string? search, [FromQuery] bool includeInactive, CancellationToken ct)
    {
        var result = await _promotionsService.GetCouponsAsync(search, includeInactive, ct);
        return ToActionResult(result, StatusCodes.Status200OK);
    }

    // GET /api/promotions/coupons/{id}
    [HttpGet("coupons/{id:int}")]
    [ProducesResponseType(typeof(CouponDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetCouponById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _promotionsService.GetCouponByIdAsync(id, ct);
        return ToActionResult(result, StatusCodes.Status200OK);
    }

    // POST /api/promotions/coupons
    [HttpPost("coupons")]
    [ProducesResponseType(typeof(CouponDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CreateCoupon([FromBody] CouponUpsertDto dto, CancellationToken ct)
    {
        var result = await _promotionsService.CreateCouponAsync(dto, ct);
        return ToActionResult(result, StatusCodes.Status201Created);
    }

    // PUT /api/promotions/coupons/{id}
    [HttpPut("coupons/{id:int}")]
    [ProducesResponseType(typeof(CouponDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateCoupon([FromRoute] int id, [FromBody] CouponUpsertDto dto, CancellationToken ct)
    {
        var result = await _promotionsService.UpdateCouponAsync(id, dto, ct);
        return ToActionResult(result, StatusCodes.Status200OK);
    }

    // DELETE /api/promotions/coupons/{id} (borrado lógico)
    [HttpDelete("coupons/{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteCoupon([FromRoute] int id, CancellationToken ct)
    {
        var result = await _promotionsService.DeleteCouponAsync(id, ct);

        if (!result.IsSuccess)
            return Problem(statusCode: result.StatusCode, title: result.ErrorTitle, detail: result.ErrorDetail);

        return NoContent();
    }

    // GET /api/promotions/coupons/usage
    [HttpGet("coupons/usage")]
    [ProducesResponseType(typeof(List<CouponUsageDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCouponUsage(CancellationToken ct)
    {
        var result = await _promotionsService.GetCouponUsageAsync(ct);
        return ToActionResult(result, StatusCodes.Status200OK);
    }

    // POST /api/promotions/coupons/validate
    // Responde 200 exista o no el cupón: el campo IsValid indica si aplica.
    [HttpPost("coupons/validate")]
    [ProducesResponseType(typeof(CouponValidationResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ValidateCoupon([FromBody] CouponValidationRequestDto dto, CancellationToken ct)
    {
        var result = await _promotionsService.ValidateCouponAsync(dto, ct);
        return ToActionResult(result, StatusCodes.Status200OK);
    }

    // Traduce el resultado del servicio a la respuesta HTTP correspondiente.
    private IActionResult ToActionResult<T>(PromotionServiceResult<T> result, int successStatus)
    {
        if (!result.IsSuccess)
            return Problem(statusCode: result.StatusCode, title: result.ErrorTitle, detail: result.ErrorDetail);

        return StatusCode(successStatus, result.Data);
    }
}
