using System.Security.Claims;

namespace Pedestal.Api.Common;

/// <summary>
/// Lectura tipada de los claims que emite AuthService. El alcance (tienda o
/// área) siempre sale del token: el cliente nunca lo envía.
/// </summary>
public static class ClaimsPrincipalExtensions
{
    /// <summary>Claim con el id de la cuenta autenticada.</summary>
    public static int? GetAccountId(this ClaimsPrincipal user) => ReadInt(user, "accountId");

    /// <summary>Claim con el id del usuario web (Customer), si la cuenta lo tiene.</summary>
    public static int? GetUserId(this ClaimsPrincipal user) => ReadInt(user, "userId");

    /// <summary>Claim con el id del empleado, si la cuenta pertenece a la planilla.</summary>
    public static int? GetEmployeeId(this ClaimsPrincipal user) => ReadInt(user, "employeeId");

    /// <summary>Claim con la tienda de la asignación vigente del empleado.</summary>
    public static int? GetStoreId(this ClaimsPrincipal user) => ReadInt(user, "storeId");

    /// <summary>Claim con el área de la asignación vigente del empleado.</summary>
    public static int? GetAreaId(this ClaimsPrincipal user) => ReadInt(user, "areaId");

    /// <summary>
    /// Roles del token. Se leen de ClaimTypes.Role y del claim corto "role"
    /// para tolerar tokens emitidos por distintas versiones del backend.
    /// </summary>
    public static HashSet<string> GetRoles(this ClaimsPrincipal user) =>
        user.FindAll(ClaimTypes.Role)
            .Concat(user.FindAll("role"))
            .Select(claim => claim.Value)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

    /// <summary>Indica si el token trae un permiso concreto (por ejemplo inventory.read).</summary>
    public static bool HasPermission(this ClaimsPrincipal user, string code) =>
        user.HasClaim("permission", code);

    /// <summary>Lee un claim numérico y devuelve null cuando falta o no es válido.</summary>
    private static int? ReadInt(ClaimsPrincipal user, string claimType)
    {
        var raw = user.FindFirstValue(claimType);
        return int.TryParse(raw, out var value) ? value : null;
    }
}
