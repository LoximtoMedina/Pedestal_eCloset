using System.ComponentModel.DataAnnotations;

namespace Pedestal.Api.Features.Admin.Dtos;

/// <summary>Fila del listado de áreas: incluye cantidad de tiendas y jefe del área.</summary>
public sealed class AreaListItemDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public int NationId { get; set; }
    public string NationName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int StoreCount { get; set; }
    public string? ManagerName { get; set; }
    public bool Active { get; set; }
    public DateTime RegistrationDate { get; set; }
}

/// <summary>Datos para crear o editar un área.</summary>
public sealed class AreaUpsertDto
{
    [Required, StringLength(100)]
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// País al que pertenece el área. Si se omite se usa el único país activo;
    /// con varios países activos es obligatorio indicarlo.
    /// </summary>
    [Range(1, int.MaxValue)]
    public int? NationId { get; set; }

    [StringLength(250)]
    public string? Description { get; set; }
}

/// <summary>Fila del listado de tiendas.</summary>
public sealed class StoreListItemDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Direction { get; set; }
    public string StoreType { get; set; } = string.Empty;
    public int WorkAreaId { get; set; }
    public string WorkAreaName { get; set; } = string.Empty;
    public bool Active { get; set; }
}

/// <summary>Detalle de una tienda, con sus fechas de registro.</summary>
public sealed class StoreDetailDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Direction { get; set; }
    public string StoreType { get; set; } = string.Empty;
    public int WorkAreaId { get; set; }
    public string WorkAreaName { get; set; } = string.Empty;
    public bool Active { get; set; }
    public DateTime RegistrationDate { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

/// <summary>Datos para crear o editar una tienda.</summary>
public sealed class StoreUpsertDto
{
    [Required, StringLength(100)]
    public string Name { get; set; } = string.Empty;

    [StringLength(200)]
    public string? Direction { get; set; }

    /// <summary>PHYSICAL, WAREHOUSE o VIRTUAL (restricción de la tabla Store).</summary>
    [Required, StringLength(20)]
    public string StoreType { get; set; } = string.Empty;

    [Required, Range(1, int.MaxValue)]
    public int WorkAreaId { get; set; }
}

/// <summary>Permiso del catálogo de seguridad.</summary>
public sealed class PermissionDto
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Module { get; set; } = string.Empty;
    public string ActionType { get; set; } = string.Empty;
}

/// <summary>Rol con la matriz de permisos que tiene asignada.</summary>
public sealed class RoleDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int HierarchyLevel { get; set; }
    public string ScopeType { get; set; } = string.Empty;
    public bool Active { get; set; }
    public List<PermissionDto> Permissions { get; set; } = [];
}

/// <summary>Nueva matriz de permisos de un rol (reemplaza la anterior).</summary>
public sealed class RolePermissionsUpdateDto
{
    [Required]
    public List<int> PermissionIds { get; set; } = [];
}

/// <summary>Rol que se asigna o se quita a una cuenta.</summary>
public sealed class AssignRoleDto
{
    [Required, Range(1, int.MaxValue)]
    public int RoleId { get; set; }
}

/// <summary>Estado de la cuenta tras desbloquearla (POST api/admin/accounts/{id}/unlock).</summary>
public sealed class AccountUnlockDto
{
    public int AccountId { get; set; }
    public string Username { get; set; } = string.Empty;
    public bool IsLocked { get; set; }
    public int FailedAttempts { get; set; }
}

/// <summary>Rol efectivo de una cuenta (GET api/admin/accounts/{id}/roles).</summary>
public sealed class AccountRoleDto
{
    public int RoleId { get; set; }
    public string Name { get; set; } = string.Empty;
    public int HierarchyLevel { get; set; }
    public string ScopeType { get; set; } = string.Empty;
    public DateTime RegistrationDate { get; set; }
}

/// <summary>Fila del listado de países: incluye cuántas áreas activas agrupa.</summary>
public sealed class NationListItemDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? IsoCode { get; set; }
    public string? CurrencyCode { get; set; }
    public string? Description { get; set; }
    public int AreaCount { get; set; }
    public bool Active { get; set; }
    public DateTime RegistrationDate { get; set; }
}

/// <summary>
/// Resumen de administración: ingresos, egresos, balance y planilla del alcance
/// consultado (nación completa, un área o una tienda) en un rango de fechas.
/// </summary>
public sealed class AdminSummaryDto
{
    /// <summary>Nación, área o tienda sobre la que se calculó el resumen.</summary>
    public string ScopeName { get; set; } = string.Empty;
    public DateOnly From { get; set; }
    public DateOnly To { get; set; }
    public decimal Income { get; set; }
    public decimal Expenses { get; set; }
    public decimal Profit { get; set; }
    public int StoreCount { get; set; }
    public int AreaCount { get; set; }
    public int EmployeeCount { get; set; }
    public decimal PayrollGross { get; set; }
    public decimal PayrollDeductions { get; set; }
    public decimal PayrollNet { get; set; }
    public decimal PayrollPaid { get; set; }
    public decimal PayrollPending { get; set; }
}

/// <summary>Datos para crear o editar un país.</summary>
public sealed class NationUpsertDto
{
    [Required, StringLength(60)]
    public string Name { get; set; } = string.Empty;

    /// <summary>Código ISO 3166-1 alfa-3 (ej. HND).</summary>
    [StringLength(3, MinimumLength = 3)]
    public string? IsoCode { get; set; }

    /// <summary>Moneda del país (ej. HNL).</summary>
    [StringLength(3, MinimumLength = 3)]
    public string? CurrencyCode { get; set; }

    [StringLength(200)]
    public string? Description { get; set; }
}
