using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Admin.Dtos;

namespace Pedestal.Api.Features.Admin;

/// <summary>Matriz de roles/permisos y asignación de roles a cuentas.</summary>
[ApiController]
[Route("api/admin")]
[Authorize]
public sealed class RolesController : ControllerBase
{
    private readonly AdminService _adminService;

    public RolesController(AdminService adminService)
    {
        _adminService = adminService;
    }

    /// <summary>Roles activos con los permisos que tienen asignados.</summary>
    [HttpGet("roles")]
    [Authorize(Policy = PermissionCodes.SecurityRead)]
    [ProducesResponseType(typeof(List<RoleDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetRoles(CancellationToken ct)
    {
        var result = await _adminService.GetRolesAsync(ct);
        return this.ToActionResult(result);
    }

    /// <summary>Catálogo completo de permisos.</summary>
    [HttpGet("permissions")]
    [Authorize(Policy = PermissionCodes.SecurityRead)]
    [ProducesResponseType(typeof(List<PermissionDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPermissions(CancellationToken ct)
    {
        var result = await _adminService.GetPermissionsAsync(ct);
        return this.ToActionResult(result);
    }

    /// <summary>Reemplaza la matriz de permisos de un rol (solo Admin).</summary>
    [HttpPut("roles/{id:int}/permissions")]
    [Authorize(Policy = PermissionCodes.SecurityUpdate)]
    [ProducesResponseType(typeof(RoleDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> UpdateRolePermissions(
        [FromRoute] int id, [FromBody] RolePermissionsUpdateDto dto, CancellationToken ct)
    {
        var result = await _adminService.UpdateRolePermissionsAsync(id, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Roles que tiene asignados una cuenta.</summary>
    [HttpGet("accounts/{accountId:int}/roles")]
    [Authorize(Policy = PermissionCodes.SecurityRead)]
    [ProducesResponseType(typeof(List<AccountRoleDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAccountRoles([FromRoute] int accountId, CancellationToken ct)
    {
        var result = await _adminService.GetAccountRolesAsync(accountId, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Asigna un rol a una cuenta.</summary>
    [HttpPost("accounts/{accountId:int}/roles")]
    [Authorize(Policy = PermissionCodes.SecurityCreate)]
    [ProducesResponseType(typeof(List<AccountRoleDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> AssignRole(
        [FromRoute] int accountId, [FromBody] AssignRoleDto dto, CancellationToken ct)
    {
        var result = await _adminService.AssignRoleAsync(accountId, dto, User, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Quita un rol de una cuenta.</summary>
    [HttpDelete("accounts/{accountId:int}/roles/{roleId:int}")]
    [Authorize(Policy = PermissionCodes.SecurityDelete)]
    [ProducesResponseType(typeof(List<AccountRoleDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> RemoveRole(
        [FromRoute] int accountId, [FromRoute] int roleId, CancellationToken ct)
    {
        var result = await _adminService.RemoveRoleAsync(accountId, roleId, User, ct);
        return this.ToActionResult(result);
    }
}
