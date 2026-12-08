using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;
using Pedestal.Api.Features.Hr.Dtos;
using Pedestal.Api.Rules;

namespace Pedestal.Api.Features.Hr;

/// <summary>
/// Lógica de Recursos Humanos: cargos, contratación con su historial de
/// asignaciones y planilla. Respeta la jerarquía del rol y el alcance del token.
/// </summary>
public sealed class HrService
{
    // Deducción acordada para la planilla (5 % sobre el salario bruto).
    private const decimal DeductionRate = 0.05m;

    private readonly PedestalDbContext _db;
    private readonly AuditService _audit;
    private readonly DatabaseProcedures _procedures;
    private readonly PasswordHasher<string> _passwordHasher = new();

    public HrService(PedestalDbContext db, AuditService audit, DatabaseProcedures procedures)
    {
        _db = db;
        _audit = audit;
        _procedures = procedures;
    }

    // ------------------------------------------------------------------
    // Asistencias y resumen de planilla (procedimientos almacenados)
    // ------------------------------------------------------------------

    /// <summary>
    /// Marca la llegada o la salida del día (usp_RegisterAttendance). El propio
    /// empleado marca con su token; un jefe puede marcar a su personal.
    /// </summary>
    public async Task<ServiceResult<AttendanceResultDto>> RegisterAttendanceAsync(
        RegisterAttendanceDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var employeeId = dto.EmployeeId ?? user.GetEmployeeId();

        if (employeeId is null)
        {
            return ServiceResult<AttendanceResultDto>.Fail(
                403, "Sin empleado", "La cuenta no tiene un empleado asociado; indicá EmployeeId.");
        }

        if (dto.EmployeeId.HasValue && dto.EmployeeId != user.GetEmployeeId() && !scope.IsGlobal)
        {
            var employeeStoreId = await _db.PositionHistorials.AsNoTracking()
                .Where(history => history.EmployeeId == employeeId.Value
                    && history.LastDate == null && history.Active && history.StoreId != null)
                .Select(history => history.StoreId)
                .FirstOrDefaultAsync(ct);

            var storeAreaId = employeeStoreId is null
                ? null
                : await _db.Stores.AsNoTracking()
                    .Where(store => store.Id == employeeStoreId.Value)
                    .Select(store => (int?)store.WorkAreaId)
                    .FirstOrDefaultAsync(ct);

            if (!storeAreaId.HasValue
                || !scope.AllowsStore(employeeStoreId!.Value, storeAreaId.Value))
            {
                return ServiceResult<AttendanceResultDto>.Fail(
                    403, "Fuera de alcance", "Ese empleado no pertenece a tu alcance.");
            }
        }

        var kind = (dto.Kind ?? string.Empty).Trim().ToUpperInvariant();
        var code = await _procedures.RegisterAttendanceAsync(employeeId.Value, dto.StoreId, kind, ct);

        return code switch
        {
            DatabaseProcedures.AttendanceRegistered => ServiceResult<AttendanceResultDto>.Ok(
                new AttendanceResultDto
                {
                    EmployeeId = employeeId.Value,
                    Kind = kind,
                    Message = kind == "IN" ? "Llegada registrada." : "Salida registrada."
                }),
            DatabaseProcedures.AttendanceAlreadyRegistered => ServiceResult<AttendanceResultDto>.Fail(
                409, "Marcaje duplicado",
                kind == "IN" ? "Ya está marcada la llegada de hoy." : "Ya está registrada la salida de hoy."),
            DatabaseProcedures.AttendanceWithoutCheckIn => ServiceResult<AttendanceResultDto>.Fail(
                409, "Sin llegada", "Primero hay que marcar la llegada del día."),
            DatabaseProcedures.AttendanceInvalidKind => ServiceResult<AttendanceResultDto>.Fail(
                400, "Tipo inválido", "Usá IN para la llegada o OUT para la salida."),
            _ => ServiceResult<AttendanceResultDto>.Fail(
                409, "Empleado sin tienda", "El empleado no tiene una tienda asignada.")
        };
    }

    /// <summary>
    /// Asistencia de un día: todo el personal con asignación vigente en la tienda
    /// consultada, con su hora de llegada y de salida cuando ya marcó.
    /// </summary>
    public async Task<ServiceResult<List<AttendanceDayDto>>> GetAttendanceAsync(
        int? storeId, DateOnly? date, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var workDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);

        // Sin tienda explícita se usa la del token; los roles globales ven todas.
        var storeFilter = storeId ?? scope.StoreId;

        if (storeFilter.HasValue)
        {
            var storeAreaId = await _db.Stores.AsNoTracking()
                .Where(store => store.Id == storeFilter.Value && store.Active)
                .Select(store => (int?)store.WorkAreaId)
                .FirstOrDefaultAsync(ct);

            if (!storeAreaId.HasValue || !scope.AllowsStore(storeFilter.Value, storeAreaId.Value))
            {
                return ServiceResult<List<AttendanceDayDto>>.Fail(
                    403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
            }
        }
        else if (!scope.IsGlobal)
        {
            return ServiceResult<List<AttendanceDayDto>>.Fail(
                403, "Fuera de alcance", "Tu sesión no tiene una tienda asignada.");
        }

        // Personal con asignación vigente en la tienda (o en todas las tiendas).
        var employees = await _db.PositionHistorials.AsNoTracking()
            .Where(history =>
                history.Active &&
                history.LastDate == null &&
                history.StoreId != null &&
                (!storeFilter.HasValue || history.StoreId == storeFilter.Value))
            .Select(history => new
            {
                history.EmployeeId,
                StoreId = history.StoreId!.Value,
                StoreName = history.Store!.Name,
                FirstName = history.Employee.Person.FirstName,
                FirstSurname = history.Employee.Person.FirstSurname,
                PositionName = history.Position.Name
            })
            .ToListAsync(ct);

        // Marcajes del día, indexados por empleado (la tabla tiene un registro por día).
        var marks = await _db.Attendances.AsNoTracking()
            .Where(attendance => attendance.Active && attendance.WorkDate == workDate)
            .Select(attendance => new { attendance.EmployeeId, attendance.CheckIn, attendance.CheckOut })
            .ToListAsync(ct);

        var markByEmployee = marks
            .GroupBy(mark => mark.EmployeeId)
            .ToDictionary(group => group.Key, group => group.First());

        var items = employees
            .OrderBy(row => row.FirstName)
            .ThenBy(row => row.FirstSurname)
            .Select(row =>
            {
                var mark = markByEmployee.GetValueOrDefault(row.EmployeeId);
                return new AttendanceDayDto
                {
                    EmployeeId = row.EmployeeId,
                    FullName = $"{row.FirstName} {row.FirstSurname}",
                    PositionName = row.PositionName,
                    StoreId = row.StoreId,
                    StoreName = row.StoreName,
                    WorkDate = workDate,
                    CheckIn = mark?.CheckIn,
                    CheckOut = mark?.CheckOut
                };
            })
            .ToList();

        return ServiceResult<List<AttendanceDayDto>>.Ok(items);
    }

    /// <summary>Resumen de planilla de una tienda en un período (usp_PayrollSummary).</summary>
    public async Task<ServiceResult<PayrollSummaryDto>> GetPayrollSummaryAsync(
        int? storeId, DateOnly? from, DateOnly? to, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedStoreId = scope.ResolveStoreId(storeId);

        if (resolvedStoreId is null)
        {
            return ServiceResult<PayrollSummaryDto>.Fail(
                403, "Fuera de alcance", "Indica la tienda o usa un token con tienda asignada.");
        }

        var storeAreaId = await _db.Stores.AsNoTracking()
            .Where(store => store.Id == resolvedStoreId.Value && store.Active)
            .Select(store => (int?)store.WorkAreaId)
            .FirstOrDefaultAsync(ct);

        if (!storeAreaId.HasValue || !scope.AllowsStore(resolvedStoreId.Value, storeAreaId.Value))
        {
            return ServiceResult<PayrollSummaryDto>.Fail(
                403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var periodEnd = to ?? DateOnly.FromDateTime(DateTime.UtcNow);
        var periodStart = from ?? periodEnd.AddMonths(-6);

        if (periodStart > periodEnd)
        {
            return ServiceResult<PayrollSummaryDto>.Fail(
                400, "Período inválido", "La fecha inicial no puede ser posterior a la final.");
        }

        var summary = await _procedures.PayrollSummaryAsync(
            resolvedStoreId.Value, periodStart, periodEnd, ct);

        if (summary is null)
        {
            return ServiceResult<PayrollSummaryDto>.Fail(
                404, "Sin planilla", "No hay planilla registrada en ese período.");
        }

        return ServiceResult<PayrollSummaryDto>.Ok(new PayrollSummaryDto
        {
            StoreId = summary.StoreId,
            PeriodStart = summary.PeriodStart,
            PeriodEnd = summary.PeriodEnd,
            EmployeeCount = summary.EmployeeCount,
            TotalGross = summary.TotalGross,
            TotalDeductions = summary.TotalDeductions,
            TotalNet = summary.TotalNet,
            TotalPaid = summary.TotalPaid,
            TotalPending = summary.TotalPending
        });
    }

    // ------------------------------------------------------------------
    // Cargos
    // ------------------------------------------------------------------

    /// <summary>Cargos activos con el nombre del rol que otorgan.</summary>
    public async Task<ServiceResult<List<PositionDto>>> GetPositionsAsync(CancellationToken ct = default)
    {
        var items = await _db.Positions.AsNoTracking()
            .Where(position => position.Active)
            .OrderBy(position => position.Name)
            .Select(position => new PositionDto
            {
                Id = position.Id,
                Name = position.Name,
                Description = position.Description,
                RoleId = position.RoleId,
                RoleName = position.Role.Name,
                Active = position.Active
            })
            .ToListAsync(ct);

        return ServiceResult<List<PositionDto>>.Ok(items);
    }

    /// <summary>Registra un cargo nuevo ligado a un rol activo.</summary>
    public async Task<ServiceResult<PositionDto>> CreatePositionAsync(
        PositionUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var role = await _db.Roles
            .FirstOrDefaultAsync(item => item.Id == dto.RoleId && item.Active, ct);
        if (role is null)
        {
            return ServiceResult<PositionDto>.Fail(404, "Rol no encontrado", "No existe un rol activo con ese id.");
        }

        // Nadie crea cargos con un rol de jerarquía superior a la suya.
        var callerLevel = await GetCallerHierarchyLevelAsync(user, ct);
        if (role.HierarchyLevel <= callerLevel)
        {
            return ServiceResult<PositionDto>.Fail(
                403, "Jerarquía insuficiente", "No puedes crear un cargo con un rol de nivel igual o superior al tuyo.");
        }

        var name = dto.Name.Trim();
        var duplicated = await _db.Positions.AnyAsync(position => position.Active && position.Name == name, ct);
        if (duplicated)
        {
            return ServiceResult<PositionDto>.Fail(409, "Cargo duplicado", "Ya existe un cargo activo con ese nombre.");
        }

        var position = new Position
        {
            Name = name,
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            RoleId = role.Id,
            RegistrationDate = DateTime.UtcNow,
            Active = true
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.Positions.Add(position);
        await _db.SaveChangesAsync(ct);

        _audit.Log(nameof(Position), "INSERT", position.Id.ToString(), user.GetAccountId(),
            new { position.Name, position.RoleId, position.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<PositionDto>.Ok(new PositionDto
        {
            Id = position.Id,
            Name = position.Name,
            Description = position.Description,
            RoleId = position.RoleId,
            RoleName = role.Name,
            Active = position.Active
        }, 201);
    }

    /// <summary>Actualiza un cargo existente.</summary>
    public async Task<ServiceResult<PositionDto>> UpdatePositionAsync(
        int positionId, PositionUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var position = await _db.Positions
            .FirstOrDefaultAsync(item => item.Id == positionId && item.Active, ct);
        if (position is null)
        {
            return ServiceResult<PositionDto>.Fail(404, "Cargo no encontrado", "No existe un cargo activo con ese id.");
        }

        var role = await _db.Roles
            .FirstOrDefaultAsync(item => item.Id == dto.RoleId && item.Active, ct);
        if (role is null)
        {
            return ServiceResult<PositionDto>.Fail(404, "Rol no encontrado", "No existe un rol activo con ese id.");
        }

        var callerLevel = await GetCallerHierarchyLevelAsync(user, ct);
        if (role.HierarchyLevel <= callerLevel)
        {
            return ServiceResult<PositionDto>.Fail(
                403, "Jerarquía insuficiente", "No puedes asignar un rol de nivel igual o superior al tuyo.");
        }

        var name = dto.Name.Trim();
        var duplicated = await _db.Positions.AnyAsync(other =>
            other.Active && other.Id != positionId && other.Name == name, ct);
        if (duplicated)
        {
            return ServiceResult<PositionDto>.Fail(409, "Cargo duplicado", "Ya existe otro cargo activo con ese nombre.");
        }

        var previous = new { position.Name, position.Description, position.RoleId };

        position.Name = name;
        position.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        position.RoleId = role.Id;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(Position), "UPDATE", position.Id.ToString(), user.GetAccountId(),
            new { position.Name, position.RoleId }, previous);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<PositionDto>.Ok(new PositionDto
        {
            Id = position.Id,
            Name = position.Name,
            Description = position.Description,
            RoleId = position.RoleId,
            RoleName = role.Name,
            Active = position.Active
        });
    }

    // ------------------------------------------------------------------
    // Empleados
    // ------------------------------------------------------------------

    /// <summary>Listado paginado de empleados con su asignación vigente, filtrado por alcance.</summary>
    public async Task<ServiceResult<PagedResult<EmployeeListItemDto>>> GetEmployeesAsync(
        int? storeId, PagedQuery query, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var employeesQuery = _db.Employees.AsNoTracking().Where(employee => employee.Active);

        // Alcance: la tienda propia, las tiendas del área o toda la empresa.
        if (!scope.IsGlobal)
        {
            if (scope.Scope == DataScope.Store && scope.StoreId.HasValue)
            {
                var tokenStoreId = scope.StoreId.Value;
                employeesQuery = employeesQuery.Where(employee => _db.PositionHistorials
                    .Any(history =>
                        history.EmployeeId == employee.Id &&
                        history.Active &&
                        history.LastDate == null &&
                        history.StoreId == tokenStoreId));
            }
            else if (scope.Scope == DataScope.Area && scope.AreaId.HasValue)
            {
                var tokenAreaId = scope.AreaId.Value;
                employeesQuery = employeesQuery.Where(employee => _db.PositionHistorials
                    .Any(history =>
                        history.EmployeeId == employee.Id &&
                        history.Active &&
                        history.LastDate == null &&
                        (history.WorkAreaId == tokenAreaId ||
                         (history.StoreId != null && history.Store!.WorkAreaId == tokenAreaId))));
            }
            else
            {
                return ServiceResult<PagedResult<EmployeeListItemDto>>.Fail(
                    403, "Fuera de alcance", "Tu rol no puede consultar empleados.");
            }
        }

        if (storeId.HasValue)
        {
            var filterStoreId = storeId.Value;
            employeesQuery = employeesQuery.Where(employee => _db.PositionHistorials
                .Any(history =>
                    history.EmployeeId == employee.Id &&
                    history.Active &&
                    history.LastDate == null &&
                    history.StoreId == filterStoreId));
        }

        var search = query.NormalizedSearch;
        if (search is not null)
        {
            employeesQuery = employeesQuery.Where(employee =>
                employee.Person.FirstName.Contains(search) ||
                employee.Person.FirstSurname.Contains(search) ||
                (employee.Person.DocumentId != null && employee.Person.DocumentId.Contains(search)) ||
                (employee.Person.Email != null && employee.Person.Email.Contains(search)));
        }

        var total = await employeesQuery.CountAsync(ct);

        var pageRows = await employeesQuery
            .OrderBy(employee => employee.Person.FirstSurname)
            .ThenBy(employee => employee.Person.FirstName)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(employee => new
            {
                employee.Id,
                employee.PersonId,
                employee.HireDate,
                employee.Salary,
                employee.Active,
                employee.Person.FirstName,
                employee.Person.FirstSurname,
                employee.Person.DocumentId,
                employee.Person.Email,
                Phone = employee.Person.Phones
                    .Where(phone => phone.Active)
                    .Select(phone => phone.Phone1)
                    .FirstOrDefault()
            })
            .ToListAsync(ct);

        // La asignación vigente se trae para la página completa de una sola vez.
        var employeeIds = pageRows.Select(row => row.Id).ToList();
        var currentAssignments = await _db.PositionHistorials.AsNoTracking()
            .Where(history =>
                employeeIds.Contains(history.EmployeeId) &&
                history.Active &&
                history.LastDate == null)
            .Select(history => new
            {
                history.EmployeeId,
                history.Salary,
                PositionName = history.Position.Name,
                history.StoreId,
                StoreName = history.Store != null ? history.Store.Name : null,
                history.WorkAreaId,
                AreaName = history.WorkArea != null ? history.WorkArea.Name : null
            })
            .ToListAsync(ct);

        var assignmentByEmployee = currentAssignments
            .GroupBy(assignment => assignment.EmployeeId)
            .ToDictionary(group => group.Key, group => group.First());

        // Marcajes de hoy para la página: llegada y salida del día.
        var workDate = DateOnly.FromDateTime(DateTime.UtcNow);
        var marks = await _db.Attendances.AsNoTracking()
            .Where(attendance =>
                attendance.Active &&
                attendance.WorkDate == workDate &&
                employeeIds.Contains(attendance.EmployeeId))
            .Select(attendance => new { attendance.EmployeeId, attendance.CheckIn, attendance.CheckOut })
            .ToListAsync(ct);

        var markByEmployee = marks
            .GroupBy(mark => mark.EmployeeId)
            .ToDictionary(group => group.Key, group => group.First());

        var items = pageRows.Select(row =>
        {
            assignmentByEmployee.TryGetValue(row.Id, out var assignment);
            markByEmployee.TryGetValue(row.Id, out var mark);

            return new EmployeeListItemDto
            {
                Id = row.Id,
                PersonId = row.PersonId,
                FullName = $"{row.FirstName} {row.FirstSurname}".Trim(),
                DocumentNumber = row.DocumentId,
                Email = row.Email,
                Phone = row.Phone,
                PositionName = assignment?.PositionName,
                StoreId = assignment?.StoreId,
                StoreName = assignment?.StoreName,
                WorkAreaId = assignment?.WorkAreaId,
                AreaName = assignment?.AreaName,
                Salary = assignment?.Salary ?? row.Salary,
                HireDate = row.HireDate,
                Active = row.Active,
                CheckIn = mark?.CheckIn,
                CheckOut = mark?.CheckOut
            };
        }).ToList();

        return ServiceResult<PagedResult<EmployeeListItemDto>>.Ok(
            new PagedResult<EmployeeListItemDto>(items, total, query.Page, query.PageSize));
    }

    /// <summary>Detalle del empleado con su asignación vigente y su historial.</summary>
    public async Task<ServiceResult<EmployeeDetailDto>> GetEmployeeAsync(
        int employeeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        if (!await CanAccessEmployeeAsync(scope, employeeId, ct))
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                404, "Empleado no encontrado", "No existe un empleado con ese id dentro de tu alcance.");
        }

        var detail = await BuildEmployeeDetailAsync(employeeId, ct);
        if (detail is null)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(404, "Empleado no encontrado", "No existe un empleado activo con ese id.");
        }

        return ServiceResult<EmployeeDetailDto>.Ok(detail);
    }

    /// <summary>
    /// Contrata a una persona: reutiliza o crea la Person, luego Employee, la
    /// primera asignación, su cuenta con contraseña temporal y el rol del cargo.
    /// </summary>
    public async Task<ServiceResult<EmployeeDetailDto>> HireEmployeeAsync(
        HireEmployeeDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var position = await _db.Positions.AsNoTracking()
            .Where(item => item.Id == dto.PositionId && item.Active)
            .Select(item => new
            {
                item.Id,
                item.Name,
                item.RoleId,
                RoleName = item.Role.Name,
                item.Role.ScopeType,
                item.Role.HierarchyLevel
            })
            .FirstOrDefaultAsync(ct);
        if (position is null)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(404, "Cargo no encontrado", "No existe un cargo activo con ese id.");
        }

        // Regla de jerarquía: no se contrata un rol superior al propio.
        var callerLevel = await GetCallerHierarchyLevelAsync(user, ct);
        if (position.HierarchyLevel <= callerLevel)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                403, "Jerarquía insuficiente", "No puedes contratar un empleado con un rol de nivel igual o superior al tuyo.");
        }

        // El cargo define qué dimensión necesita la asignación.
        if (position.ScopeType == "STORE" && !dto.StoreId.HasValue)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                400, "Tienda requerida", "El cargo elegido necesita la tienda de la asignación.");
        }

        if (position.ScopeType == "AREA" && !dto.WorkAreaId.HasValue)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                400, "Área requerida", "El cargo elegido necesita el área de la asignación.");
        }

        // Validación de alcance y existencia de la tienda o del área.
        if (dto.StoreId.HasValue)
        {
            var storeAreaId = await _db.Stores.AsNoTracking()
                .Where(store => store.Id == dto.StoreId.Value && store.Active)
                .Select(store => (int?)store.WorkAreaId)
                .FirstOrDefaultAsync(ct);

            if (!storeAreaId.HasValue)
            {
                return ServiceResult<EmployeeDetailDto>.Fail(404, "Tienda no encontrada", "La tienda indicada no existe o está inactiva.");
            }

            if (!scope.AllowsStore(dto.StoreId.Value, storeAreaId.Value))
            {
                return ServiceResult<EmployeeDetailDto>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
            }
        }

        if (dto.WorkAreaId.HasValue)
        {
            var areaExists = await _db.WorkAreas
                .AnyAsync(area => area.Id == dto.WorkAreaId.Value && area.Active, ct);
            if (!areaExists)
            {
                return ServiceResult<EmployeeDetailDto>.Fail(404, "Área no encontrada", "El área indicada no existe o está inactiva.");
            }

            if (!scope.AllowsArea(dto.WorkAreaId.Value))
            {
                return ServiceResult<EmployeeDetailDto>.Fail(403, "Fuera de alcance", "El área no pertenece a tu alcance.");
            }
        }

        var email = dto.Email.Trim().ToLowerInvariant();
        var document = dto.DocumentNumber.Trim();

        // La persona se reutiliza por documento o por correo (cliente físico).
        var personByDocument = await _db.People
            .Include(person => person.Account)
            .FirstOrDefaultAsync(person => person.DocumentId == document, ct);
        var personByEmail = await _db.People
            .Include(person => person.Account)
            .FirstOrDefaultAsync(person => person.Email != null && person.Email.ToLower() == email, ct);

        if (personByDocument is not null && personByEmail is not null && personByDocument.Id != personByEmail.Id)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                409, "Conflicto de identidad", "El documento y el correo pertenecen a personas distintas.");
        }

        var person = personByDocument ?? personByEmail;

        if (person is not null)
        {
            // Una persona tiene como máximo una cuenta (UQ_Account_Person).
            if (person.Account is not null)
            {
                return ServiceResult<EmployeeDetailDto>.Fail(
                    409, "La persona ya tiene cuenta",
                    "Esa persona ya tiene una cuenta; cambia su cargo en lugar de contratarla otra vez.");
            }

            var alreadyEmployee = await _db.Employees
                .AnyAsync(employee => employee.PersonId == person.Id && employee.Active, ct);
            if (alreadyEmployee)
            {
                return ServiceResult<EmployeeDetailDto>.Fail(
                    409, "La persona ya es empleada", "La persona ya tiene un registro de empleado activo.");
            }
        }

        var username = await BuildUsernameAsync(email, document, ct);
        var now = DateTime.UtcNow;
        var hireDate = dto.HireDate ?? DateOnly.FromDateTime(now);

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        // 1) Persona: se reutiliza o se crea con sus datos básicos.
        if (person is null)
        {
            person = new Person
            {
                DocumentId = document,
                FirstName = dto.FirstName.Trim(),
                MiddleName = string.IsNullOrWhiteSpace(dto.MiddleName) ? null : dto.MiddleName.Trim(),
                FirstSurname = dto.FirstSurname.Trim(),
                SecondSurname = string.IsNullOrWhiteSpace(dto.SecondSurname) ? null : dto.SecondSurname.Trim(),
                Email = email,
                RegistrationDate = now,
                UpdatedAt = now,
                Active = true
            };
            _db.People.Add(person);
            await _db.SaveChangesAsync(ct);
        }

        // 2) Teléfono de contacto.
        _db.Phones.Add(new Phone
        {
            Phone1 = dto.Phone.Trim(),
            PersonId = person.Id,
            RegistrationDate = now,
            Active = true
        });

        // 3) Registro de empleado.
        var employee = new Employee
        {
            PersonId = person.Id,
            HireDate = hireDate,
            Salary = dto.Salary,
            RegistrationDate = now,
            UpdatedAt = now,
            Active = true
        };
        _db.Employees.Add(employee);
        await _db.SaveChangesAsync(ct);

        // 4) Primera asignación de cargo (la vigente).
        _db.PositionHistorials.Add(new PositionHistorial
        {
            EmployeeId = employee.Id,
            PositionId = position.Id,
            StoreId = dto.StoreId,
            WorkAreaId = dto.WorkAreaId,
            FirstDate = hireDate,
            Salary = dto.Salary,
            RegistrationDate = now,
            Active = true
        });

        // 5) Cuenta con contraseña temporal, hasheada con el usuario como sal.
        var account = new Account
        {
            PersonId = person.Id,
            Username = username,
            PasswordHash = _passwordHasher.HashPassword(username, dto.TemporaryPassword),
            IsLocked = false,
            FailedAttempts = 0,
            RegistrationDate = now,
            UpdatedAt = now,
            Active = true
        };
        _db.Accounts.Add(account);
        await _db.SaveChangesAsync(ct);

        // 6) Rol que entrega el cargo.
        _db.AccountRoles.Add(new AccountRole
        {
            AccountId = account.Id,
            RoleId = position.RoleId,
            RegistrationDate = now
        });

        _audit.Log(nameof(Employee), "INSERT", employee.Id.ToString(), user.GetAccountId(), new
        {
            employee.PersonId,
            employee.HireDate,
            employee.Salary,
            PositionId = position.Id,
            dto.StoreId,
            dto.WorkAreaId,
            Username = username
        });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var detail = await BuildEmployeeDetailAsync(employee.Id, ct);
        return ServiceResult<EmployeeDetailDto>.Ok(detail!, 201);
    }

    /// <summary>Corrige los datos personales del empleado (el documento no cambia).</summary>
    public async Task<ServiceResult<EmployeeDetailDto>> UpdateEmployeeAsync(
        int employeeId, UpdateEmployeeDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var employee = await _db.Employees
            .Include(item => item.Person)
            .FirstOrDefaultAsync(item => item.Id == employeeId && item.Active, ct);
        if (employee is null || !await CanAccessEmployeeAsync(scope, employeeId, ct))
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                404, "Empleado no encontrado", "No existe un empleado con ese id dentro de tu alcance.");
        }

        var email = dto.Email.Trim().ToLowerInvariant();

        // El correo sigue siendo único entre las personas.
        var emailTaken = await _db.People.AnyAsync(person =>
            person.Id != employee.PersonId && person.Email != null && person.Email.ToLower() == email, ct);
        if (emailTaken)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                409, "Correo duplicado", "Ya existe otra persona registrada con ese correo.");
        }

        var person = employee.Person;
        var previous = new { person.FirstName, person.FirstSurname, person.Email };

        person.FirstName = dto.FirstName.Trim();
        person.MiddleName = string.IsNullOrWhiteSpace(dto.MiddleName) ? null : dto.MiddleName.Trim();
        person.FirstSurname = dto.FirstSurname.Trim();
        person.SecondSurname = string.IsNullOrWhiteSpace(dto.SecondSurname) ? null : dto.SecondSurname.Trim();
        person.Email = email;
        person.UpdatedAt = DateTime.UtcNow;

        // Teléfono: se actualiza el activo o se agrega uno nuevo.
        var phone = await _db.Phones
            .FirstOrDefaultAsync(item => item.PersonId == person.Id && item.Active, ct);

        if (phone is null)
        {
            _db.Phones.Add(new Phone
            {
                Phone1 = dto.Phone.Trim(),
                PersonId = person.Id,
                RegistrationDate = DateTime.UtcNow,
                Active = true
            });
        }
        else
        {
            phone.Phone1 = dto.Phone.Trim();
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log("Person", "UPDATE", person.Id.ToString(), user.GetAccountId(),
            new { person.FirstName, person.FirstSurname, person.Email }, previous);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var detail = await BuildEmployeeDetailAsync(employee.Id, ct);
        return ServiceResult<EmployeeDetailDto>.Ok(detail!);
    }

    /// <summary>
    /// Cambia el cargo, la tienda o el salario: cierra la asignación vigente y
    /// abre una nueva. Solo puede existir una asignación vigente por empleado.
    /// </summary>
    /// <summary>
    /// Ajusta el sueldo del empleado sobre su asignación vigente, sin cambiar de
    /// cargo ni de tienda. Sirve para los aumentos y reducciones de la planilla.
    /// </summary>
    public async Task<ServiceResult<EmployeeDetailDto>> AdjustSalaryAsync(
        int employeeId, AdjustSalaryDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        if (!await CanAccessEmployeeAsync(scope, employeeId, ct))
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                404, "Empleado no encontrado", "No existe un empleado con ese id dentro de tu alcance.");
        }

        var employee = await _db.Employees
            .FirstOrDefaultAsync(item => item.Id == employeeId && item.Active, ct);
        if (employee is null)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(404, "Empleado no encontrado", "No existe un empleado activo con ese id.");
        }

        var current = await _db.PositionHistorials
            .FirstOrDefaultAsync(history =>
                history.EmployeeId == employeeId && history.Active && history.LastDate == null, ct);
        if (current is null)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                409, "Sin asignación vigente", "El empleado no tiene una asignación de cargo vigente.");
        }

        var now = DateTime.UtcNow;
        current.Salary = dto.Salary;
        employee.Salary = dto.Salary;
        employee.UpdatedAt = now;

        _audit.Log(nameof(Employee), "UPDATE", employeeId.ToString(), user.GetAccountId(), new
        {
            Salary = dto.Salary
        });

        await _db.SaveChangesAsync(ct);

        return await GetEmployeeAsync(employeeId, user, ct);
    }

    public async Task<ServiceResult<EmployeeDetailDto>> ChangePositionAsync(
        int employeeId, ChangePositionDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        if (!await CanAccessEmployeeAsync(scope, employeeId, ct))
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                404, "Empleado no encontrado", "No existe un empleado con ese id dentro de tu alcance.");
        }

        var employee = await _db.Employees
            .FirstOrDefaultAsync(item => item.Id == employeeId && item.Active, ct);
        if (employee is null)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(404, "Empleado no encontrado", "No existe un empleado activo con ese id.");
        }

        var position = await _db.Positions.AsNoTracking()
            .Where(item => item.Id == dto.PositionId && item.Active)
            .Select(item => new { item.Id, item.RoleId, item.Role.HierarchyLevel, item.Role.ScopeType })
            .FirstOrDefaultAsync(ct);
        if (position is null)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(404, "Cargo no encontrado", "No existe un cargo activo con ese id.");
        }

        var callerLevel = await GetCallerHierarchyLevelAsync(user, ct);
        if (position.HierarchyLevel <= callerLevel)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                403, "Jerarquía insuficiente", "No puedes asignar un cargo de nivel igual o superior al tuyo.");
        }

        if (position.ScopeType == "STORE" && !dto.StoreId.HasValue)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                400, "Tienda requerida", "El cargo elegido necesita la tienda de la asignación.");
        }

        if (dto.StoreId.HasValue)
        {
            var storeAreaId = await _db.Stores.AsNoTracking()
                .Where(store => store.Id == dto.StoreId.Value && store.Active)
                .Select(store => (int?)store.WorkAreaId)
                .FirstOrDefaultAsync(ct);

            if (!storeAreaId.HasValue)
            {
                return ServiceResult<EmployeeDetailDto>.Fail(404, "Tienda no encontrada", "La tienda indicada no existe o está inactiva.");
            }

            if (!scope.AllowsStore(dto.StoreId.Value, storeAreaId.Value))
            {
                return ServiceResult<EmployeeDetailDto>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
            }
        }

        if (dto.WorkAreaId.HasValue)
        {
            var areaExists = await _db.WorkAreas
                .AnyAsync(area => area.Id == dto.WorkAreaId.Value && area.Active, ct);
            if (!areaExists)
            {
                return ServiceResult<EmployeeDetailDto>.Fail(404, "Área no encontrada", "El área indicada no existe o está inactiva.");
            }

            if (!scope.AllowsArea(dto.WorkAreaId.Value))
            {
                return ServiceResult<EmployeeDetailDto>.Fail(403, "Fuera de alcance", "El área no pertenece a tu alcance.");
            }
        }

        var current = await _db.PositionHistorials
            .FirstOrDefaultAsync(history =>
                history.EmployeeId == employeeId && history.Active && history.LastDate == null, ct);
        if (current is null)
        {
            return ServiceResult<EmployeeDetailDto>.Fail(
                409, "Sin asignación vigente", "El empleado no tiene una asignación de cargo vigente.");
        }

        var now = DateTime.UtcNow;
        var effectiveDate = dto.EffectiveDate ?? DateOnly.FromDateTime(now);

        // La asignación anterior se cierra el día previo al cambio.
        current.LastDate = effectiveDate > current.FirstDate ? effectiveDate.AddDays(-1) : current.FirstDate;

        _db.PositionHistorials.Add(new PositionHistorial
        {
            EmployeeId = employeeId,
            PositionId = position.Id,
            StoreId = dto.StoreId,
            WorkAreaId = dto.WorkAreaId,
            FirstDate = effectiveDate,
            Salary = dto.Salary,
            RegistrationDate = now,
            Active = true
        });

        employee.Salary = dto.Salary;
        employee.UpdatedAt = now;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log("PositionHistorial", "INSERT", employeeId.ToString(), user.GetAccountId(), new
        {
            PreviousAssignmentId = current.Id,
            dto.PositionId,
            dto.StoreId,
            dto.WorkAreaId,
            dto.Salary,
            EffectiveDate = effectiveDate
        });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var detail = await BuildEmployeeDetailAsync(employeeId, ct);
        return ServiceResult<EmployeeDetailDto>.Ok(detail!);
    }

    /// <summary>Despide al empleado: cierra la asignación, lo desactiva y bloquea su cuenta.</summary>
    public async Task<ServiceResult<bool>> TerminateEmployeeAsync(
        int employeeId, TerminateEmployeeDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        if (!await CanAccessEmployeeAsync(scope, employeeId, ct))
        {
            return ServiceResult<bool>.Fail(
                404, "Empleado no encontrado", "No existe un empleado con ese id dentro de tu alcance.");
        }

        var employee = await _db.Employees
            .FirstOrDefaultAsync(item => item.Id == employeeId && item.Active, ct);
        if (employee is null)
        {
            return ServiceResult<bool>.Fail(404, "Empleado no encontrado", "No existe un empleado activo con ese id.");
        }

        var terminationDate = dto.TerminationDate ?? DateOnly.FromDateTime(DateTime.UtcNow);

        var current = await _db.PositionHistorials
            .FirstOrDefaultAsync(history =>
                history.EmployeeId == employeeId && history.Active && history.LastDate == null, ct);

        if (current is not null)
        {
            current.LastDate = terminationDate;
        }

        employee.Active = false;
        employee.UpdatedAt = DateTime.UtcNow;

        // La cuenta queda bloqueada: ya no puede iniciar sesión.
        var account = await _db.Accounts
            .FirstOrDefaultAsync(item => item.PersonId == employee.PersonId, ct);
        if (account is not null)
        {
            account.IsLocked = true;
            account.UpdatedAt = DateTime.UtcNow;
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(Employee), "DELETE", employee.Id.ToString(), user.GetAccountId(), new
        {
            TerminationDate = terminationDate,
            Reason = string.IsNullOrWhiteSpace(dto.Reason) ? null : dto.Reason.Trim(),
            AccountLocked = account is not null
        });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, 204);
    }

    // ------------------------------------------------------------------
    // Planilla
    // ------------------------------------------------------------------

    /// <summary>Planillas del período y la tienda pedidos, filtradas por alcance.</summary>
    public async Task<ServiceResult<PagedResult<PayrollListItemDto>>> GetPayrollAsync(
        int? storeId, int? employeeId, DateOnly? periodStart, DateOnly? periodEnd,
        PagedQuery query, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedStoreId = scope.ResolveStoreId(storeId);

        var payrollQuery = _db.Payrolls.AsNoTracking().Where(payroll => payroll.Active);

        if (!scope.IsGlobal)
        {
            if (scope.Scope == DataScope.Area && scope.AreaId.HasValue)
            {
                var areaId = scope.AreaId.Value;
                payrollQuery = payrollQuery.Where(payroll => payroll.Store.WorkAreaId == areaId);
            }
            else if (scope.Scope == DataScope.Store && resolvedStoreId.HasValue)
            {
                var tokenStoreId = resolvedStoreId.Value;
                payrollQuery = payrollQuery.Where(payroll => payroll.StoreId == tokenStoreId);
            }
            else
            {
                return ServiceResult<PagedResult<PayrollListItemDto>>.Fail(
                    403, "Fuera de alcance", "Tu rol no puede consultar la planilla.");
            }
        }

        if (resolvedStoreId.HasValue && scope.IsGlobal)
        {
            payrollQuery = payrollQuery.Where(payroll => payroll.StoreId == resolvedStoreId.Value);
        }

        if (employeeId.HasValue)
        {
            payrollQuery = payrollQuery.Where(payroll => payroll.EmployeeId == employeeId.Value);
        }

        if (periodStart.HasValue)
        {
            payrollQuery = payrollQuery.Where(payroll => payroll.PeriodStart >= periodStart.Value);
        }

        if (periodEnd.HasValue)
        {
            payrollQuery = payrollQuery.Where(payroll => payroll.PeriodEnd <= periodEnd.Value);
        }

        var total = await payrollQuery.CountAsync(ct);

        var items = await payrollQuery
            .OrderByDescending(payroll => payroll.PeriodStart)
            .ThenBy(payroll => payroll.Employee.Person.FirstSurname)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(payroll => new PayrollListItemDto
            {
                Id = payroll.Id,
                EmployeeId = payroll.EmployeeId,
                EmployeeName = payroll.Employee.Person.FirstName + " " + payroll.Employee.Person.FirstSurname,
                StoreId = payroll.StoreId,
                StoreName = payroll.Store.Name,
                PeriodStart = payroll.PeriodStart,
                PeriodEnd = payroll.PeriodEnd,
                GrossAmount = payroll.GrossAmount,
                Deductions = payroll.Deductions,
                NetAmount = payroll.NetAmount,
                PaidDate = payroll.PaidDate,
                Active = payroll.Active
            })
            .ToListAsync(ct);

        return ServiceResult<PagedResult<PayrollListItemDto>>.Ok(
            new PagedResult<PayrollListItemDto>(items, total, query.Page, query.PageSize));
    }

    /// <summary>
    /// Genera una fila de planilla por empleado con asignación vigente en la
    /// tienda. Las que ya existen en el período se omiten (restricción única).
    /// </summary>
    public async Task<ServiceResult<List<PayrollListItemDto>>> GeneratePayrollAsync(
        GeneratePayrollDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedStoreId = scope.ResolveStoreId(dto.StoreId);

        if (!resolvedStoreId.HasValue)
        {
            return ServiceResult<List<PayrollListItemDto>>.Fail(
                403, "Fuera de alcance", "Indica la tienda o usa un token con tienda asignada.");
        }

        var storeAreaId = await _db.Stores.AsNoTracking()
            .Where(store => store.Id == resolvedStoreId.Value && store.Active)
            .Select(store => (int?)store.WorkAreaId)
            .FirstOrDefaultAsync(ct);

        if (!storeAreaId.HasValue || !scope.AllowsStore(resolvedStoreId.Value, storeAreaId.Value))
        {
            return ServiceResult<List<PayrollListItemDto>>.Fail(
                403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        if (dto.PeriodEnd < dto.PeriodStart)
        {
            return ServiceResult<List<PayrollListItemDto>>.Fail(
                400, "Período inválido", "La fecha final del período no puede ser anterior a la inicial.");
        }

        // Empleados con asignación vigente en la tienda.
        var assignments = await _db.PositionHistorials.AsNoTracking()
            .Where(history =>
                history.Active &&
                history.LastDate == null &&
                history.StoreId == resolvedStoreId.Value &&
                history.Employee.Active)
            .Select(history => new { history.EmployeeId, history.Salary })
            .ToListAsync(ct);

        var employeeIds = assignments.Select(assignment => assignment.EmployeeId).ToList();

        // Restricción única (Employee_Id, PeriodStart, PeriodEnd): se omiten las existentes.
        var existingIds = await _db.Payrolls
            .Where(payroll =>
                employeeIds.Contains(payroll.EmployeeId) &&
                payroll.PeriodStart == dto.PeriodStart &&
                payroll.PeriodEnd == dto.PeriodEnd)
            .Select(payroll => payroll.EmployeeId)
            .ToListAsync(ct);

        var now = DateTime.UtcNow;
        var created = new List<Payroll>();

        foreach (var assignment in assignments.Where(item => !existingIds.Contains(item.EmployeeId)))
        {
            var grossAmount = assignment.Salary;
            // Redondeo a dos decimales para no arrastrar centavos de la división.
            var deductions = Math.Round(grossAmount * DeductionRate, 2);

            var payroll = new Payroll
            {
                EmployeeId = assignment.EmployeeId,
                StoreId = resolvedStoreId.Value,
                PeriodStart = dto.PeriodStart,
                PeriodEnd = dto.PeriodEnd,
                GrossAmount = grossAmount,
                Deductions = deductions,
                NetAmount = grossAmount - deductions,
                PaidDate = null,
                RegistrationDate = now,
                Active = true
            };

            _db.Payrolls.Add(payroll);
            created.Add(payroll);
        }

        if (created.Count == 0)
        {
            return ServiceResult<List<PayrollListItemDto>>.Ok([]);
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        await _db.SaveChangesAsync(ct);

        _audit.Log("Payroll", "INSERT", $"{dto.PeriodStart:yyyyMMdd}-{dto.PeriodEnd:yyyyMMdd}", user.GetAccountId(), new
        {
            StoreId = resolvedStoreId.Value,
            dto.PeriodStart,
            dto.PeriodEnd,
            Employees = created.Count
        });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var payrollIds = created.Select(payroll => payroll.Id).ToList();

        var items = await _db.Payrolls.AsNoTracking()
            .Where(payroll => payrollIds.Contains(payroll.Id))
            .Select(payroll => new PayrollListItemDto
            {
                Id = payroll.Id,
                EmployeeId = payroll.EmployeeId,
                EmployeeName = payroll.Employee.Person.FirstName + " " + payroll.Employee.Person.FirstSurname,
                StoreId = payroll.StoreId,
                StoreName = payroll.Store.Name,
                PeriodStart = payroll.PeriodStart,
                PeriodEnd = payroll.PeriodEnd,
                GrossAmount = payroll.GrossAmount,
                Deductions = payroll.Deductions,
                NetAmount = payroll.NetAmount,
                PaidDate = payroll.PaidDate,
                Active = payroll.Active
            })
            .ToListAsync(ct);

        return ServiceResult<List<PayrollListItemDto>>.Ok(items, 201);
    }

    /// <summary>Marca una planilla como pagada; a partir de ahí cuenta como egreso.</summary>
    public async Task<ServiceResult<PayrollListItemDto>> MarkPayrollPaidAsync(
        int payrollId, MarkPaidDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var payroll = await _db.Payrolls
            .Include(item => item.Store)
            .Include(item => item.Employee)
            .ThenInclude(employee => employee.Person)
            .FirstOrDefaultAsync(item => item.Id == payrollId && item.Active, ct);

        if (payroll is null)
        {
            return ServiceResult<PayrollListItemDto>.Fail(
                404, "Planilla no encontrada", "No existe una planilla activa con ese id.");
        }

        if (!scope.AllowsStore(payroll.StoreId, payroll.Store.WorkAreaId))
        {
            return ServiceResult<PayrollListItemDto>.Fail(403, "Fuera de alcance", "La planilla no pertenece a tu alcance.");
        }

        if (payroll.PaidDate.HasValue)
        {
            return ServiceResult<PayrollListItemDto>.Fail(
                409, "Planilla ya pagada", $"La planilla ya fue pagada el {payroll.PaidDate:yyyy-MM-dd}.");
        }

        payroll.PaidDate = dto.PaidDate ?? DateOnly.FromDateTime(DateTime.UtcNow);

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log("Payroll", "UPDATE", payroll.Id.ToString(), user.GetAccountId(),
            new { payroll.PaidDate });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<PayrollListItemDto>.Ok(new PayrollListItemDto
        {
            Id = payroll.Id,
            EmployeeId = payroll.EmployeeId,
            EmployeeName = $"{payroll.Employee.Person.FirstName} {payroll.Employee.Person.FirstSurname}".Trim(),
            StoreId = payroll.StoreId,
            StoreName = payroll.Store.Name,
            PeriodStart = payroll.PeriodStart,
            PeriodEnd = payroll.PeriodEnd,
            GrossAmount = payroll.GrossAmount,
            Deductions = payroll.Deductions,
            NetAmount = payroll.NetAmount,
            PaidDate = payroll.PaidDate,
            Active = payroll.Active
        });
    }

    // ------------------------------------------------------------------
    // Apoyo
    // ------------------------------------------------------------------

    /// <summary>Arma el detalle del empleado con sus asignaciones, de la más nueva a la más vieja.</summary>
    private async Task<EmployeeDetailDto?> BuildEmployeeDetailAsync(int employeeId, CancellationToken ct)
    {
        var employee = await _db.Employees.AsNoTracking()
            .Where(item => item.Id == employeeId)
            .Select(item => new EmployeeDetailDto
            {
                Id = item.Id,
                PersonId = item.PersonId,
                FirstName = item.Person.FirstName,
                MiddleName = item.Person.MiddleName,
                FirstSurname = item.Person.FirstSurname,
                SecondSurname = item.Person.SecondSurname,
                DocumentNumber = item.Person.DocumentId,
                Email = item.Person.Email,
                Salary = item.Salary,
                HireDate = item.HireDate,
                Active = item.Active
            })
            .FirstOrDefaultAsync(ct);

        if (employee is null)
        {
            return null;
        }

        var phone = await _db.Phones.AsNoTracking()
            .Where(item => item.PersonId == employee.PersonId && item.Active)
            .Select(item => item.Phone1)
            .FirstOrDefaultAsync(ct);

        var assignments = await _db.PositionHistorials.AsNoTracking()
            .Where(history => history.EmployeeId == employeeId)
            .OrderByDescending(history => history.FirstDate)
            .ThenByDescending(history => history.Id)
            .Select(history => new AssignmentDto
            {
                Id = history.Id,
                PositionId = history.PositionId,
                PositionName = history.Position.Name,
                StoreId = history.StoreId,
                StoreName = history.Store != null ? history.Store.Name : null,
                WorkAreaId = history.WorkAreaId,
                AreaName = history.WorkArea != null ? history.WorkArea.Name : null,
                FirstDate = history.FirstDate,
                LastDate = history.LastDate,
                Salary = history.Salary,
                Active = history.Active
            })
            .ToListAsync(ct);

        employee.Phone = phone;
        employee.FullName = $"{employee.FirstName} {employee.FirstSurname}".Trim();
        employee.Assignments = assignments;
        employee.CurrentAssignment = assignments.FirstOrDefault(assignment => !assignment.LastDate.HasValue);

        return employee;
    }

    /// <summary>Indica si el empleado cae dentro del alcance del token.</summary>
    private async Task<bool> CanAccessEmployeeAsync(ScopeFilter scope, int employeeId, CancellationToken ct)
    {
        if (scope.IsGlobal)
        {
            return true;
        }

        var current = await _db.PositionHistorials.AsNoTracking()
            .Where(history =>
                history.EmployeeId == employeeId && history.Active && history.LastDate == null)
            .Select(history => new
            {
                history.StoreId,
                history.WorkAreaId,
                StoreAreaId = history.Store != null ? (int?)history.Store.WorkAreaId : null
            })
            .FirstOrDefaultAsync(ct);

        if (current is null)
        {
            return false;
        }

        return scope.Scope switch
        {
            DataScope.Store => current.StoreId.HasValue && current.StoreId == scope.StoreId,
            DataScope.Area => current.WorkAreaId == scope.AreaId || current.StoreAreaId == scope.AreaId,
            _ => false
        };
    }

    /// <summary>
    /// Nombre de usuario único derivado del correo; si ya existe se le agrega un
    /// sufijo numérico (UQ_Account_Username).
    /// </summary>
    private async Task<string> BuildUsernameAsync(string email, string document, CancellationToken ct)
    {
        var localPart = email.Split('@')[0];
        var baseName = new string(localPart.Where(char.IsLetterOrDigit).ToArray()).ToLowerInvariant();

        if (string.IsNullOrEmpty(baseName))
        {
            baseName = new string(document.Where(char.IsLetterOrDigit).ToArray()).ToLowerInvariant();
        }

        if (string.IsNullOrEmpty(baseName))
        {
            baseName = "empleado";
        }

        if (baseName.Length > 50)
        {
            baseName = baseName[..50];
        }

        var candidate = baseName;
        var suffix = 1;

        while (await _db.Accounts.AnyAsync(account => account.Username == candidate, ct))
        {
            candidate = $"{baseName}{suffix++}";
        }

        return candidate;
    }

    /// <summary>Nivel de jerarquía más alto (número más bajo) del solicitante.</summary>
    private async Task<int> GetCallerHierarchyLevelAsync(ClaimsPrincipal user, CancellationToken ct)
    {
        var roleNames = user.GetRoles().ToList();
        if (roleNames.Count == 0)
        {
            return int.MaxValue;
        }

        var levels = await _db.Roles.AsNoTracking()
            .Where(role => roleNames.Contains(role.Name))
            .Select(role => role.HierarchyLevel)
            .ToListAsync(ct);

        return levels.Count == 0 ? int.MaxValue : levels.Min();
    }
}
