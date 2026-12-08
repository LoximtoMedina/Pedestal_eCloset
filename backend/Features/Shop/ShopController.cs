using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Shop.Dtos;

namespace Pedestal.Api.Features.Shop;

/// <summary>
/// Endpoints de la tienda en línea: catálogo público y, para el cliente autenticado,
/// carrito y checkout. El controlador solo valida y delega en ShopService.
/// </summary>
[ApiController]
[Route("api/shop")]
public sealed class ShopController : ControllerBase
{
    private readonly ShopService _shopService;

    public ShopController(ShopService shopService)
    {
        _shopService = shopService;
    }

    // ---------------- Catálogo (público) ----------------

    [HttpGet("catalog")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(PagedResult<ClotheListItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCatalog([FromQuery] CatalogFilterDto filter, CancellationToken ct)
    {
        var result = await _shopService.GetCatalogAsync(filter, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpGet("catalog/{id:int}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ClotheDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetClotheById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _shopService.GetClotheByIdAsync(id, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpGet("offers")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(List<ShopOfferDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetOffers([FromQuery] int take, CancellationToken ct)
    {
        var result = await _shopService.GetOffersAsync(take, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpGet("catalog/filters")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(CatalogFiltersDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetFilters(CancellationToken ct)
    {
        var result = await _shopService.GetFiltersAsync(ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    // ---------------- Carrito (cliente autenticado) ----------------

    /// <summary>Cupones vigentes del cliente para el checkout (usp_UserCoupons).</summary>
    [HttpGet("coupons")]
    [Authorize]
    [ProducesResponseType(typeof(List<AvailableCouponDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetCoupons(CancellationToken ct)
    {
        var result = await _shopService.GetAvailableCouponsAsync(User, ct);
        return this.ToActionResult(result);
    }

    [HttpGet("cart")]
    [Authorize]
    [ProducesResponseType(typeof(CartDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetCart(CancellationToken ct)
    {
        var result = await _shopService.GetCartAsync(User, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPost("cart/items")]
    [Authorize]
    [ProducesResponseType(typeof(CartDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> AddCartItem([FromBody] AddCartItemDto dto, CancellationToken ct)
    {
        var result = await _shopService.AddCartItemAsync(User, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPut("cart/items/{id:int}")]
    [Authorize]
    [ProducesResponseType(typeof(CartDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateCartItem([FromRoute] int id, [FromBody] UpdateCartItemDto dto, CancellationToken ct)
    {
        var result = await _shopService.UpdateCartItemAsync(User, id, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpDelete("cart/items/{id:int}")]
    [Authorize]
    [ProducesResponseType(typeof(CartDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RemoveCartItem([FromRoute] int id, CancellationToken ct)
    {
        var result = await _shopService.RemoveCartItemAsync(User, id, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpDelete("cart")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> AbandonCart(CancellationToken ct)
    {
        var result = await _shopService.AbandonCartAsync(User, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }

    // ---------------- Checkout (cliente autenticado) ----------------

    [HttpPost("checkout/preview")]
    [Authorize]
    [ProducesResponseType(typeof(CheckoutPreviewDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> PreviewCheckout([FromBody] CheckoutRequestDto dto, CancellationToken ct)
    {
        var result = await _shopService.PreviewCheckoutAsync(User, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPost("checkout")]
    [Authorize]
    [ProducesResponseType(typeof(BillSummaryDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Checkout([FromBody] CheckoutRequestDto dto, CancellationToken ct)
    {
        var result = await _shopService.CheckoutAsync(User, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    // ---------------- PayPal (cliente autenticado) ----------------

    [HttpGet("checkout/paypal/config")]
    [Authorize]
    [ProducesResponseType(typeof(PayPalConfigDto), StatusCodes.Status200OK)]
    public IActionResult GetPayPalConfig()
    {
        return this.ToActionResult(_shopService.GetPayPalConfig());
    }

    [HttpPost("checkout/paypal/order")]
    [Authorize]
    [ProducesResponseType(typeof(PayPalOrderDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> CreatePayPalOrder([FromBody] PayPalOrderRequestDto dto, CancellationToken ct)
    {
        var result = await _shopService.CreatePayPalOrderAsync(User, dto, ct);
        return this.ToActionResult(result);
    }

    [HttpPost("checkout/paypal/capture")]
    [Authorize]
    [ProducesResponseType(typeof(BillSummaryDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> CapturePayPalOrder([FromBody] PayPalCaptureRequestDto dto, CancellationToken ct)
    {
        var result = await _shopService.CapturePayPalAsync(User, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }
}
