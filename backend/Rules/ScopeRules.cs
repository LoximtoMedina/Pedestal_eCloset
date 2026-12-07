using System.Security.Claims;
using Pedestal.Api.Common;

namespace Pedestal.Api.Rules;

/// <summary>Nivel de alcance que aporta un rol del token.</summary>
public enum DataScope
{
    /// <summary>Admin y NationalManager: toda la empresa.</summary>
    Global,

    /// <summary>AreaManager: las tiendas de su área.</summary>
    Area,

    /// <summary>StoreSupervisor y el personal de tienda: solo su tienda.</summary>
    Store,

    /// <summary>Customer: solo sus propios registros.</summary>
    Self
}

/// <summary>
/// Regla de alcance compartida: traduce los claims del token a un filtro que
/// cada servicio aplica a sus consultas (tienda, área o toda la empresa).
/// </summary>
public sealed record ScopeFilter(DataScope Scope, int? AccountId, int? StoreId, int? AreaId)
{
    /// <summary>Personal de tienda (además del supervisor): todos trabajan en una sola tienda.</summary>
    public static readonly string[] StoreStaffRoles =
        ["InventoryManager", "Cashier", "ImageConsultant", "Cleaner"];

    /// <summary>Construye el filtro a partir de los roles y claims del token.</summary>
    public static ScopeFilter From(ClaimsPrincipal user)
    {
        var roles = user.GetRoles();

        var scope = roles.Contains("Admin") || roles.Contains("NationalManager")
            ? DataScope.Global
            : roles.Contains("AreaManager")
                ? DataScope.Area
                : roles.Contains("StoreSupervisor") || StoreStaffRoles.Any(roles.Contains)
                    ? DataScope.Store
                    : DataScope.Self;

        return new ScopeFilter(scope, user.GetAccountId(), user.GetStoreId(), user.GetAreaId());
    }

    /// <summary>True cuando el rol puede ver toda la empresa (Admin o NationalManager).</summary>
    public bool IsGlobal => Scope == DataScope.Global;

    /// <summary>
    /// Comprueba si el alcance permite operar sobre una tienda concreta; recibe
    /// el área de la tienda para resolver el caso de AreaManager sin ir a la BD.
    /// </summary>
    public bool AllowsStore(int storeId, int storeAreaId) => Scope switch
    {
        DataScope.Global => true,
        DataScope.Area => AreaId.HasValue && AreaId.Value == storeAreaId,
        DataScope.Store => StoreId.HasValue && StoreId.Value == storeId,
        _ => false
    };

    /// <summary>Comprueba si el alcance permite operar sobre un área concreta.</summary>
    public bool AllowsArea(int areaId) => Scope switch
    {
        DataScope.Global => true,
        DataScope.Area => AreaId.HasValue && AreaId.Value == areaId,
        _ => false
    };

    /// <summary>
    /// Tienda efectiva de la petición: respeta la pedida por el cliente cuando
    /// está permitida y, si no, devuelve la del token.
    /// </summary>
    public int? ResolveStoreId(int? requestedStoreId) => Scope switch
    {
        DataScope.Global => requestedStoreId ?? StoreId,
        DataScope.Area => requestedStoreId,
        DataScope.Store => StoreId,
        _ => null
    };
}
