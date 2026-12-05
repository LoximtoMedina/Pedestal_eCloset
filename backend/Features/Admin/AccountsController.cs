using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Admin.Dtos;

namespace Pedestal.Api.Features.Admin;

/// <summary>Acciones operativas sobre cuentas existentes.</summary>
[ApiController]
[Route("api/admin/accounts")]
[Authorize]
public sealed class AccountsController : ControllerBase
{
    private readonly AdminService _adminService;

    public AccountsController(AdminService adminService)
    {
        _adminService = adminService;
    }

    /// <summary>
    /// Desbloquea una cuenta bloqueada por intentos fallidos de inicio de sesión.
    /// Solo jefes de tienda hacia arriba.
    /// </summary>
    [HttpPost("{id:int}/unlock")]
    [Authorize(Policy = ManagementRoles.AccountUnlockPolicy)]
    [ProducesResponseType(typeof(AccountUnlockDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UnlockAccount([FromRoute] int id, CancellationToken ct)
    {
        var result = await _adminService.UnlockAccountAsync(id, User, ct);
        return this.ToActionResult(result);
    }
}
