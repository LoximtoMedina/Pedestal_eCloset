using System.ComponentModel.DataAnnotations;

namespace Pedestal.Api.Features.Hr.Dtos;

/// <summary>Cargo con el rol que hereda al contratar.</summary>
public sealed class PositionDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int RoleId { get; set; }
    public string RoleName { get; set; } = string.Empty;
    public bool Active { get; set; }
}

/// <summary>Datos para crear o editar un cargo.</summary>
public sealed class PositionUpsertDto
{
    [Required, StringLength(100)]
    public string Name { get; set; } = string.Empty;

    [StringLength(250)]
    public string? Description { get; set; }

    [Required, Range(1, int.MaxValue)]
    public int RoleId { get; set; }
}

/// <summary>Asignación de cargo, tienda o área de un empleado.</summary>
public sealed class AssignmentDto
{
    public int Id { get; set; }
    public int PositionId { get; set; }
    public string PositionName { get; set; } = string.Empty;
    public int? StoreId { get; set; }
    public string? StoreName { get; set; }
    public int? WorkAreaId { get; set; }
    public string? AreaName { get; set; }
    public DateOnly FirstDate { get; set; }
    public DateOnly? LastDate { get; set; }
    public decimal Salary { get; set; }
    public bool Active { get; set; }
}

/// <summary>Fila del listado de empleados con su asignación vigente.</summary>
public sealed class EmployeeListItemDto
{
    public int Id { get; set; }
    public int PersonId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string? DocumentNumber { get; set; }
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public string? PositionName { get; set; }
    public int? StoreId { get; set; }
    public string? StoreName { get; set; }
    public int? WorkAreaId { get; set; }
    public string? AreaName { get; set; }
    public decimal Salary { get; set; }
    public DateOnly HireDate { get; set; }
    public bool Active { get; set; }

    /// <summary>Hora de llegada marcada hoy; null si aún no marcó.</summary>
    public DateTime? CheckIn { get; set; }

    /// <summary>Hora de salida marcada hoy; null si aún no marcó o no ha salido.</summary>
    public DateTime? CheckOut { get; set; }
}

/// <summary>Detalle del empleado con su historial de asignaciones.</summary>
public sealed class EmployeeDetailDto
{
    public int Id { get; set; }
    public int PersonId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string? MiddleName { get; set; }
    public string FirstSurname { get; set; } = string.Empty;
    public string? SecondSurname { get; set; }
    public string? DocumentNumber { get; set; }
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public decimal Salary { get; set; }
    public DateOnly HireDate { get; set; }
    public bool Active { get; set; }
    public AssignmentDto? CurrentAssignment { get; set; }
    public List<AssignmentDto> Assignments { get; set; } = [];
}

/// <summary>Contratación: datos de la persona, el cargo y el acceso al sistema.</summary>
public sealed class HireEmployeeDto
{
    [Required, StringLength(30)]
    public string DocumentNumber { get; set; } = string.Empty;

    [Required, StringLength(20)]
    public string Phone { get; set; } = string.Empty;

    [Required, StringLength(45)]
    public string FirstName { get; set; } = string.Empty;

    [StringLength(45)]
    public string? MiddleName { get; set; }

    [Required, StringLength(45)]
    public string FirstSurname { get; set; } = string.Empty;

    [StringLength(45)]
    public string? SecondSurname { get; set; }

    [Required, EmailAddress, StringLength(100)]
    public string Email { get; set; } = string.Empty;

    [Required, Range(1, int.MaxValue)]
    public int PositionId { get; set; }

    /// <summary>Tienda de la asignación; obligatoria para roles de alcance STORE.</summary>
    public int? StoreId { get; set; }

    /// <summary>Área de la asignación; obligatoria para roles de alcance AREA.</summary>
    public int? WorkAreaId { get; set; }

    [Required, Range(0, double.MaxValue)]
    public decimal Salary { get; set; }

    public DateOnly? HireDate { get; set; }

    /// <summary>Contraseña temporal que el empleado debe cambiar al entrar.</summary>
    [Required, StringLength(128, MinimumLength = 8)]
    public string TemporaryPassword { get; set; } = string.Empty;
}

/// <summary>Datos personales que RR. HH. puede corregir (el documento no cambia).</summary>
public sealed class UpdateEmployeeDto
{
    [Required, StringLength(45)]
    public string FirstName { get; set; } = string.Empty;

    [StringLength(45)]
    public string? MiddleName { get; set; }

    [Required, StringLength(45)]
    public string FirstSurname { get; set; } = string.Empty;

    [StringLength(45)]
    public string? SecondSurname { get; set; }

    [Required, EmailAddress, StringLength(100)]
    public string Email { get; set; } = string.Empty;

    [Required, StringLength(20)]
    public string Phone { get; set; } = string.Empty;
}

/// <summary>Cambio de cargo, tienda o salario de un empleado.</summary>
public sealed class ChangePositionDto
{
    [Required, Range(1, int.MaxValue)]
    public int PositionId { get; set; }

    public int? StoreId { get; set; }

    public int? WorkAreaId { get; set; }

    [Required, Range(0, double.MaxValue)]
    public decimal Salary { get; set; }

    /// <summary>Fecha desde la que rige el cambio; por defecto hoy.</summary>
    public DateOnly? EffectiveDate { get; set; }
}

/// <summary>Ajuste de sueldo del empleado: aumento o reducción (AdjustSalaryDto).</summary>
public sealed class AdjustSalaryDto
{
    [Required, Range(0.01, 1000000)]
    public decimal Salary { get; set; }
}

/// <summary>Despido del empleado (borrado lógico + bloqueo de su cuenta).</summary>
public sealed class TerminateEmployeeDto
{
    public DateOnly? TerminationDate { get; set; }

    [StringLength(250)]
    public string? Reason { get; set; }
}

/// <summary>Fila de planilla de un empleado en un período.</summary>
public sealed class PayrollListItemDto
{
    public int Id { get; set; }
    public int EmployeeId { get; set; }
    public string EmployeeName { get; set; } = string.Empty;
    public int StoreId { get; set; }
    public string StoreName { get; set; } = string.Empty;
    public DateOnly PeriodStart { get; set; }
    public DateOnly PeriodEnd { get; set; }
    public decimal GrossAmount { get; set; }
    public decimal Deductions { get; set; }
    public decimal? NetAmount { get; set; }
    public DateOnly? PaidDate { get; set; }
    public bool Active { get; set; }
}

/// <summary>Genera la planilla del período para las asignaciones vigentes.</summary>
public sealed class GeneratePayrollDto
{
    [Required]
    public DateOnly PeriodStart { get; set; }

    [Required]
    public DateOnly PeriodEnd { get; set; }

    /// <summary>Tienda a procesar; si falta se usa la del token.</summary>
    public int? StoreId { get; set; }
}

/// <summary>Marca una planilla como pagada.</summary>
public sealed class MarkPaidDto
{
    /// <summary>Fecha de pago; por defecto hoy.</summary>
    public DateOnly? PaidDate { get; set; }
}

/// <summary>Marcaje de llegada o salida (usp_RegisterAttendance).</summary>
public sealed class RegisterAttendanceDto
{
    /// <summary>Empleado a marcar; si falta se usa el de la cuenta del token.</summary>
    public int? EmployeeId { get; set; }

    /// <summary>Tienda donde marca; si falta se usa la de su asignación vigente.</summary>
    public int? StoreId { get; set; }

    /// <summary>IN = llegada, OUT = salida.</summary>
    public string Kind { get; set; } = "IN";
}

/// <summary>Resultado del marcaje de asistencia.</summary>
public sealed class AttendanceResultDto
{
    public int EmployeeId { get; set; }
    public string Kind { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
}

/// <summary>Asistencia de un empleado en un día concreto (GET api/hr/attendance).</summary>
public sealed class AttendanceDayDto
{
    public int EmployeeId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string? PositionName { get; set; }
    public int StoreId { get; set; }
    public string StoreName { get; set; } = string.Empty;
    public DateOnly WorkDate { get; set; }
    public DateTime? CheckIn { get; set; }
    public DateTime? CheckOut { get; set; }
}

/// <summary>Resumen de planilla de una tienda en un período (usp_PayrollSummary).</summary>
public sealed class PayrollSummaryDto
{
    public int StoreId { get; set; }
    public DateOnly PeriodStart { get; set; }
    public DateOnly PeriodEnd { get; set; }
    public int EmployeeCount { get; set; }
    public decimal TotalGross { get; set; }
    public decimal TotalDeductions { get; set; }
    public decimal TotalNet { get; set; }
    public decimal TotalPaid { get; set; }
    public decimal TotalPending { get; set; }
}
