using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;

namespace Pedestal.Api.Common;

/// <summary>
/// Códigos de la tabla Permission. Se usan como nombre de política para que
/// cada endpoint exija exactamente el permiso que figura en el esquema.
/// </summary>
public static class PermissionCodes
{
    public const string PersonCreate = "person.create";
    public const string PersonRead = "person.read";
    public const string PersonUpdate = "person.update";
    public const string PersonDelete = "person.delete";

    public const string CatalogCreate = "catalog.create";
    public const string CatalogRead = "catalog.read";
    public const string CatalogUpdate = "catalog.update";
    public const string CatalogDelete = "catalog.delete";

    public const string InventoryCreate = "inventory.create";
    public const string InventoryRead = "inventory.read";
    public const string InventoryUpdate = "inventory.update";
    public const string InventoryDelete = "inventory.delete";

    public const string SalesCreate = "sales.create";
    public const string SalesRead = "sales.read";
    public const string SalesUpdate = "sales.update";
    public const string SalesDelete = "sales.delete";

    public const string HrCreate = "hr.create";
    public const string HrRead = "hr.read";
    public const string HrUpdate = "hr.update";
    public const string HrDelete = "hr.delete";

    public const string PromotionCreate = "promotion.create";
    public const string PromotionRead = "promotion.read";
    public const string PromotionUpdate = "promotion.update";
    public const string PromotionDelete = "promotion.delete";
    public const string PurchaseCreate = "purchase.create";
    public const string PurchaseRead = "purchase.read";
    public const string PurchaseUpdate = "purchase.update";
    public const string PurchaseDelete = "purchase.delete";

    public const string FinanceRead = "finance.read";

    public const string StoreCreate = "store.create";
    public const string StoreRead = "store.read";
    public const string StoreUpdate = "store.update";
    public const string StoreDelete = "store.delete";

    public const string SecurityCreate = "security.create";
    public const string SecurityRead = "security.read";
    public const string SecurityUpdate = "security.update";
    public const string SecurityDelete = "security.delete";
}

/// <summary>
/// Roles con mando (jefe de tienda hacia arriba) que pueden ejecutar acciones
/// operativas sobre cuentas ajenas, como desbloquearlas tras varios intentos
/// fallidos. Se valida por rol y no por permiso porque los permisos sembrados no
/// le dan seguridad (security.*) a los roles 2, 3 y 4.
/// </summary>
public static class ManagementRoles
{
    /// <summary>Política de autorización usada por los endpoints de cuentas.</summary>
    public const string AccountUnlockPolicy = "account.unlock";

    /// <summary>Admin, gerente nacional, jefe de área y supervisor de tienda.</summary>
    public static readonly string[] All =
        ["Admin", "NationalManager", "AreaManager", "StoreSupervisor"];
}

/// <summary>Exigencia de un permiso concreto sobre el token del usuario.</summary>
public sealed class PermissionRequirement : IAuthorizationRequirement
{
    public PermissionRequirement(string code)
    {
        Code = code;
    }

    public string Code { get; }
}

/// <summary>
/// Autoriza cuando el claim "permission" del token contiene el código pedido;
/// los permisos se cargan desde RolePermission al iniciar sesión.
/// </summary>
public sealed class PermissionAuthorizationHandler : AuthorizationHandler<PermissionRequirement>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        PermissionRequirement requirement)
    {
        if (context.User.HasClaim("permission", requirement.Code))
        {
            context.Succeed(requirement);
        }

        return Task.CompletedTask;
    }
}

/// <summary>
/// Genera una política por cada código de permiso: así los controladores usan
/// [Authorize(Policy = "inventory.read")] sin declarar cada política a mano.
/// Cualquier nombre que no sea una política registrada se interpreta como permiso.
/// </summary>
public sealed class PermissionPolicyProvider : IAuthorizationPolicyProvider
{
    private readonly DefaultAuthorizationPolicyProvider _fallbackProvider;

    public PermissionPolicyProvider(IOptions<AuthorizationOptions> options)
    {
        _fallbackProvider = new DefaultAuthorizationPolicyProvider(options);
    }

    /// <summary>Política por defecto para los [Authorize] sin nombre.</summary>
    public Task<AuthorizationPolicy> GetDefaultPolicyAsync() =>
        _fallbackProvider.GetDefaultPolicyAsync();

    /// <summary>Política de respaldo configurada en la aplicación (no hay ninguna).</summary>
    public Task<AuthorizationPolicy?> GetFallbackPolicyAsync() =>
        _fallbackProvider.GetFallbackPolicyAsync();

    /// <summary>Resuelve la política: si existe una registrada la usa, si no exige el permiso.</summary>
    public Task<AuthorizationPolicy?> GetPolicyAsync(string policyName)
    {
        var registered = _fallbackProvider.GetPolicyAsync(policyName);
        if (registered is not null && registered.Result is not null)
        {
            return registered;
        }

        var policy = new AuthorizationPolicyBuilder()
            .AddRequirements(new PermissionRequirement(policyName))
            .Build();

        return Task.FromResult<AuthorizationPolicy?>(policy);
    }
}
