using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.User.Dtos;

namespace Pedestal.Api.Features.User;

/// <summary>
/// Endpoints del cliente autenticado (alcance SELF). El controlador solo valida el
/// DTO y delega; el servicio resuelve persona, usuario y pedidos desde el token.
/// </summary>
[ApiController]
[Route("api/user")]
[Authorize]
public sealed class UserController : ControllerBase
{
    private readonly UserService _userService;

    public UserController(UserService userService)
    {
        _userService = userService;
    }

    // ---------------- Perfil ----------------

    [HttpGet("profile")]
    [ProducesResponseType(typeof(ProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetProfile(CancellationToken ct)
    {
        var result = await _userService.GetProfileAsync(User, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPut("profile")]
    [ProducesResponseType(typeof(ProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileDto dto, CancellationToken ct)
    {
        var result = await _userService.UpdateProfileAsync(User, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    // ---------------- Direcciones ----------------

    [HttpGet("addresses")]
    [ProducesResponseType(typeof(List<AddressDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAddresses(CancellationToken ct)
    {
        var result = await _userService.GetAddressesAsync(User, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPost("addresses")]
    [ProducesResponseType(typeof(AddressDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateAddress([FromBody] AddressUpsertDto dto, CancellationToken ct)
    {
        var result = await _userService.CreateAddressAsync(User, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    [HttpPut("addresses/{id:int}")]
    [ProducesResponseType(typeof(AddressDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateAddress([FromRoute] int id, [FromBody] AddressUpsertDto dto, CancellationToken ct)
    {
        var result = await _userService.UpdateAddressAsync(User, id, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpDelete("addresses/{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteAddress([FromRoute] int id, CancellationToken ct)
    {
        var result = await _userService.DeleteAddressAsync(User, id, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }

    // ---------------- Tarjetas ----------------

    [HttpGet("cards")]
    [ProducesResponseType(typeof(List<CardDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCards(CancellationToken ct)
    {
        var result = await _userService.GetCardsAsync(User, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPost("cards")]
    [ProducesResponseType(typeof(CardDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateCard([FromBody] CardCreateDto dto, CancellationToken ct)
    {
        var result = await _userService.CreateCardAsync(User, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    [HttpPut("cards/{id:int}")]
    [ProducesResponseType(typeof(CardDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateCard([FromRoute] int id, [FromBody] CardUpdateDto dto, CancellationToken ct)
    {
        var result = await _userService.UpdateCardAsync(User, id, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpDelete("cards/{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteCard([FromRoute] int id, CancellationToken ct)
    {
        var result = await _userService.DeleteCardAsync(User, id, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }

    // ---------------- Pedidos ----------------

    [HttpGet("orders")]
    [ProducesResponseType(typeof(PagedResult<OrderListItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetOrders([FromQuery] PagedQuery query, CancellationToken ct)
    {
        var result = await _userService.GetOrdersAsync(User, query, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpGet("orders/{id:int}")]
    [ProducesResponseType(typeof(OrderDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetOrderById([FromRoute] int id, CancellationToken ct)
    {
        var result = await _userService.GetOrderByIdAsync(User, id, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }

    [HttpPost("orders/{id:int}/cancel")]
    [ProducesResponseType(typeof(OrderDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CancelOrder([FromRoute] int id, CancellationToken ct)
    {
        var result = await _userService.CancelOrderAsync(User, id, ct);
        return this.ToActionResult(result, StatusCodes.Status200OK);
    }
}
