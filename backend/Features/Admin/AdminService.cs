using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;
using Pedestal.Api.Features.Admin.Dtos;
using Pedestal.Api.Rules;

namespace Pedestal.Api.Features.Admin;

/// <summary>
/// Lógica de Administración: áreas de trabajo, tiendas y la matriz de roles y
/// permisos. El controlador solo valida el DTO y traduce el resultado.
/// </summary>
public sealed class AdminService
{
    // Tipos permitidos por la restricción CK_Store_Type del esquema.
    private static readonly HashSet<string> AllowedStoreTypes =
        new(StringComparer.OrdinalIgnoreCase) { "PHYSICAL", "WAREHOUSE", "VIRTUAL" };

    private readonly PedestalDbContext _db;
    private readonly AuditService _audit;
    private readonly DatabaseProcedures _procedures;

    public AdminService(PedestalDbContext db, AuditService audit, DatabaseProcedures procedures)
    {
        _db = db;
        _audit = audit;
        _procedures = procedures;
    }

    // ------------------------------------------------------------------
    // Resumen de administración
    // ------------------------------------------------------------------

    /// <summary>
    /// Ingresos, egresos, balance, personal y planilla del alcance pedido.
    /// Sin filtros devuelve la nación completa y los últimos doce meses.
    /// </summary>
    public async Task<ServiceResult<AdminSummaryDto>> GetSummaryAsync(
        int? storeId, int? areaId, DateOnly? from, DateOnly? to,
        ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var periodTo = to ?? DateOnly.FromDateTime(DateTime.UtcNow);
        var periodFrom = from ?? periodTo.AddMonths(-11);
        if (periodFrom > periodTo)
        {
            return ServiceResult<AdminSummaryDto>.Fail(
                400, "Período inválido", "La fecha inicial no puede ser posterior a la final.");
        }

        // El alcance del token manda sobre lo que pida el cliente.
        var targetStoreId = storeId;
        var targetAreaId = areaId;

        if (!scope.IsGlobal)
        {
            if (scope.Scope == DataScope.Area)
            {
                targetAreaId = scope.AreaId;
                targetStoreId = null;
            }
            else if (scope.Scope == DataScope.Store)
            {
                targetStoreId = scope.StoreId;
                targetAreaId = null;
            }
            else
            {
                return ServiceResult<AdminSummaryDto>.Fail(
                    403, "Fuera de alcance", "Tu rol no puede consultar el resumen.");
            }
        }

        if (targetAreaId.HasValue && !scope.AllowsArea(targetAreaId.Value))
        {
            return ServiceResult<AdminSummaryDto>.Fail(
                403, "Fuera de alcance", "El área no pertenece a tu alcance.");
        }

        if (targetAreaId.HasValue &&
            !await _db.WorkAreas.AnyAsync(area => area.Id == targetAreaId.Value && area.Active, ct))
        {
            return ServiceResult<AdminSummaryDto>.Fail(
                404, "Área no encontrada", "No existe un área activa con ese id.");
        }

        var storesQuery = _db.Stores.AsNoTracking().Where(store => store.Active);

        if (targetStoreId.HasValue)
        {
            storesQuery = storesQuery.Where(store => store.Id == targetStoreId.Value);
        }
        else if (targetAreaId.HasValue)
        {
            storesQuery = storesQuery.Where(store => store.WorkAreaId == targetAreaId.Value);
        }

        var stores = await storesQuery
            .Select(store => new { store.Id, store.Name, store.WorkAreaId })
            .ToListAsync(ct);

        if (targetStoreId.HasValue && stores.Count == 0)
        {
            return ServiceResult<AdminSummaryDto>.Fail(
                404, "Tienda no encontrada", "No existe una tienda activa con ese id.");
        }

        var storeIds = stores.Select(store => store.Id).ToList();

        // Nombre del alcance para el encabezado del panel.
        string scopeName;
        if (targetStoreId.HasValue)
        {
            scopeName = stores.FirstOrDefault()?.Name ?? "Tienda";
        }
        else if (targetAreaId.HasValue)
        {
            scopeName = await _db.WorkAreas.AsNoTracking()
                .Where(area => area.Id == targetAreaId.Value)
                .Select(area => area.Name)
                .FirstOrDefaultAsync(ct) ?? "Área";
        }
        else
        {
            scopeName = await _db.Nations.AsNoTracking()
                .Where(nation => nation.Active)
                .Select(nation => nation.Name)
                .FirstOrDefaultAsync(ct) ?? "Nación";
        }

        // Los importes salen de las mismas funciones que usan los dashboards
        // (fn_StoreIncome / fn_StoreExpenses) para que los números coincidan.
        decimal income;
        decimal expenses;

        if (targetStoreId.HasValue)
        {
            var balance = await _procedures.StoreBalanceAsync(
                targetStoreId.Value, periodFrom, periodTo, ct);
            income = balance.Income;
            expenses = balance.Expenses;
        }
        else if (targetAreaId.HasValue)
        {
            var balance = await _procedures.AreaBalanceAsync(
                targetAreaId.Value, periodFrom, periodTo, ct);
            income = balance.Income;
            expenses = balance.Expenses;
        }
        else
        {
            var nationId = await _db.Nations.AsNoTracking()
                .Where(nation => nation.Active)
                .Select(nation => (int?)nation.Id)
                .FirstOrDefaultAsync(ct);

            var balance = await _procedures.NationalBalanceAsync(
                nationId, periodFrom, periodTo, ct);
            income = balance.Income;
            expenses = balance.Expenses;
        }

        // Planilla de los períodos que se cruzan con el rango consultado.
        var payroll = await _db.Payrolls.AsNoTracking()
            .Where(row =>
                row.Active &&
                storeIds.Contains(row.StoreId) &&
                row.PeriodStart <= periodTo &&
                row.PeriodEnd >= periodFrom)
            .Select(row => new { row.GrossAmount, row.Deductions, row.NetAmount, row.PaidDate })
            .ToListAsync(ct);

        var employeeCount = await _db.PositionHistorials.AsNoTracking()
            .Where(history =>
                history.Active &&
                history.LastDate == null &&
                history.StoreId != null &&
                storeIds.Contains(history.StoreId.Value))
            .Select(history => history.EmployeeId)
            .Distinct()
            .CountAsync(ct);

        var payrollNet = payroll.Sum(row => row.NetAmount ?? 0m);
        var payrollPaid = payroll
            .Where(row => row.PaidDate != null)
            .Sum(row => row.NetAmount ?? 0m);

        return ServiceResult<AdminSummaryDto>.Ok(new AdminSummaryDto
        {
            ScopeName = scopeName,
            From = periodFrom,
            To = periodTo,
            Income = income,
            Expenses = expenses,
            Profit = income - expenses,
            StoreCount = stores.Count,
            AreaCount = stores.Select(store => store.WorkAreaId).Distinct().Count(),
            EmployeeCount = employeeCount,
            PayrollGross = payroll.Sum(row => row.GrossAmount),
            PayrollDeductions = payroll.Sum(row => row.Deductions),
            PayrollNet = payrollNet,
            PayrollPaid = payrollPaid,
            PayrollPending = payrollNet - payrollPaid
        });
    }

    // ------------------------------------------------------------------
    // Países
    // ------------------------------------------------------------------

    /// <summary>Países activos con la cantidad de áreas activas que agrupa cada uno.</summary>
    public async Task<ServiceResult<List<NationListItemDto>>> GetNationsAsync(CancellationToken ct = default)
    {
        var items = await _db.Nations.AsNoTracking()
            .Where(nation => nation.Active)
            .OrderBy(nation => nation.Name)
            .Select(nation => new NationListItemDto
            {
                Id = nation.Id,
                Name = nation.Name,
                IsoCode = nation.IsoCode,
                CurrencyCode = nation.CurrencyCode,
                Description = nation.Description,
                AreaCount = nation.WorkAreas.Count(area => area.Active),
                Active = nation.Active,
                RegistrationDate = nation.RegistrationDate
            })
            .ToListAsync(ct);

        return ServiceResult<List<NationListItemDto>>.Ok(items);
    }

    /// <summary>Registra un país nuevo; el nombre es único en toda la tabla.</summary>
    public async Task<ServiceResult<NationListItemDto>> CreateNationAsync(
        NationUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<NationListItemDto>.Fail(
                403, "Fuera de alcance", "Solo los roles globales pueden administrar países.");
        }

        var name = dto.Name.Trim();

        // El nombre es único sin importar si el país está activo o no.
        var duplicated = await _db.Nations.AnyAsync(nation => nation.Name == name, ct);
        if (duplicated)
        {
            return ServiceResult<NationListItemDto>.Fail(
                409, "País duplicado", "Ya existe un país con ese nombre.");
        }

        var nation = new Nation
        {
            Name = name,
            IsoCode = NormalizeCode(dto.IsoCode),
            CurrencyCode = NormalizeCode(dto.CurrencyCode),
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            RegistrationDate = DateTime.UtcNow,
            Active = true
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.Nations.Add(nation);
        await _db.SaveChangesAsync(ct);

        // La auditoría necesita el Id que acaba de asignar la base de datos.
        _audit.Log(
            nameof(Nation),
            "INSERT",
            nation.Id.ToString(),
            user.GetAccountId(),
            new { nation.Name, nation.IsoCode, nation.CurrencyCode, nation.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<NationListItemDto>.Ok(ToNationListItemDto(nation, 0), 201);
    }

    /// <summary>Actualiza los datos de un país existente.</summary>
    public async Task<ServiceResult<NationListItemDto>> UpdateNationAsync(
        int nationId, NationUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<NationListItemDto>.Fail(
                403, "Fuera de alcance", "Solo los roles globales pueden administrar países.");
        }

        var nation = await _db.Nations
            .FirstOrDefaultAsync(item => item.Id == nationId && item.Active, ct);
        if (nation is null)
        {
            return ServiceResult<NationListItemDto>.Fail(
                404, "País no encontrado", "No existe un país activo con ese id.");
        }

        var name = dto.Name.Trim();

        var duplicated = await _db.Nations
            .AnyAsync(other => other.Id != nationId && other.Name == name, ct);
        if (duplicated)
        {
            return ServiceResult<NationListItemDto>.Fail(
                409, "País duplicado", "Ya existe otro país con ese nombre.");
        }

        var previous = new { nation.Name, nation.IsoCode, nation.CurrencyCode };

        nation.Name = name;
        nation.IsoCode = NormalizeCode(dto.IsoCode);
        nation.CurrencyCode = NormalizeCode(dto.CurrencyCode);
        nation.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        nation.UpdatedAt = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(
            nameof(Nation),
            "UPDATE",
            nation.Id.ToString(),
            user.GetAccountId(),
            new { nation.Name, nation.IsoCode, nation.CurrencyCode, nation.Active },
            previous);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var areaCount = await _db.WorkAreas
            .CountAsync(area => area.Active && area.NationId == nation.Id, ct);

        return ServiceResult<NationListItemDto>.Ok(ToNationListItemDto(nation, areaCount));
    }

    /// <summary>Borrado lógico del país; se rechaza si todavía tiene áreas activas.</summary>
    public async Task<ServiceResult<bool>> DeactivateNationAsync(
        int nationId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<bool>.Fail(
                403, "Fuera de alcance", "Solo los roles globales pueden desactivar países.");
        }

        var nation = await _db.Nations
            .FirstOrDefaultAsync(item => item.Id == nationId && item.Active, ct);
        if (nation is null)
        {
            return ServiceResult<bool>.Fail(404, "País no encontrado", "No existe un país activo con ese id.");
        }

        // Regla de negocio: un área activa necesita un país activo.
        var activeAreas = await _db.WorkAreas
            .CountAsync(area => area.Active && area.NationId == nationId, ct);
        if (activeAreas > 0)
        {
            return ServiceResult<bool>.Fail(
                409, "País con áreas activas",
                $"El país tiene {activeAreas} área(s) activa(s); muévelas a otro país o desactívalas antes de borrarlo.");
        }

        nation.Active = false;
        nation.UpdatedAt = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(Nation), "DELETE", nation.Id.ToString(), user.GetAccountId(),
            new { nation.Name, nation.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, 204);
    }

    // ------------------------------------------------------------------
    // Áreas de trabajo
    // ------------------------------------------------------------------

    /// <summary>Listado paginado de áreas activas con su número de tiendas y su jefe.</summary>
    public async Task<ServiceResult<PagedResult<AreaListItemDto>>> GetAreasAsync(
        PagedQuery query, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        // Un jefe de área solo ve su área; los roles de tienda no administran áreas.
        var areasQuery = _db.WorkAreas.AsNoTracking().Where(area => area.Active);
        if (!scope.IsGlobal)
        {
            if (!scope.AreaId.HasValue)
            {
                return ServiceResult<PagedResult<AreaListItemDto>>.Fail(
                    403, "Fuera de alcance", "Tu sesión no tiene un área asignada.");
            }

            areasQuery = areasQuery.Where(area => area.Id == scope.AreaId.Value);
        }

        // Filtro de búsqueda por nombre.
        var search = query.NormalizedSearch;
        if (search is not null)
        {
            areasQuery = areasQuery.Where(area => area.Name.Contains(search));
        }

        var total = await areasQuery.CountAsync(ct);

        var rows = await areasQuery
            .OrderBy(area => area.Name)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(area => new
            {
                area.Id,
                area.Name,
                area.NationId,
                NationName = area.Nation.Name,
                area.Description,
                area.Active,
                area.RegistrationDate,
                StoreCount = area.Stores.Count(store => store.Active)
            })
            .ToListAsync(ct);

        // Jefe del área: asignación vigente cuyo cargo tiene el rol AreaManager.
        var areaIds = rows.Select(row => row.Id).ToList();
        var managers = await _db.PositionHistorials.AsNoTracking()
            .Where(history =>
                history.Active &&
                history.LastDate == null &&
                history.WorkAreaId != null &&
                areaIds.Contains(history.WorkAreaId.Value) &&
                history.Position.Role.Name == "AreaManager")
            .Select(history => new
            {
                WorkAreaId = history.WorkAreaId!.Value,
                EmployeeName = history.Employee.Person.FirstName + " " + history.Employee.Person.FirstSurname
            })
            .ToListAsync(ct);

        var managerByArea = managers
            .GroupBy(manager => manager.WorkAreaId)
            .ToDictionary(group => group.Key, group => group.First().EmployeeName);

        var items = rows.Select(row => new AreaListItemDto
        {
            Id = row.Id,
            Name = row.Name,
            NationId = row.NationId,
            NationName = row.NationName,
            Description = row.Description,
            StoreCount = row.StoreCount,
            ManagerName = managerByArea.GetValueOrDefault(row.Id),
            Active = row.Active,
            RegistrationDate = row.RegistrationDate
        }).ToList();

        return ServiceResult<PagedResult<AreaListItemDto>>.Ok(
            new PagedResult<AreaListItemDto>(items, total, query.Page, query.PageSize));
    }

    /// <summary>Crea un área de trabajo validando que el nombre no esté repetido.</summary>
    public async Task<ServiceResult<AreaListItemDto>> CreateAreaAsync(
        AreaUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        // Crear áreas es una decisión global (Admin o Jefe Nacional).
        if (!ScopeFilter.From(user).IsGlobal)
        {
            return ServiceResult<AreaListItemDto>.Fail(
                403, "Fuera de alcance", "Solo la administración nacional puede crear áreas.");
        }

        var name = dto.Name.Trim();

        // Nombre único entre las áreas activas.
        var duplicated = await _db.WorkAreas
            .AnyAsync(area => area.Active && area.Name == name, ct);
        if (duplicated)
        {
            return ServiceResult<AreaListItemDto>.Fail(
                409, "Área duplicada", "Ya existe un área activa con ese nombre.");
        }

        // Un área siempre pertenece a un país: si el DTO no lo indica se usa el
        // único país activo y, si hay varios, hay que elegir uno.
        Nation? nation;
        if (dto.NationId.HasValue)
        {
            nation = await _db.Nations
                .FirstOrDefaultAsync(item => item.Id == dto.NationId.Value && item.Active, ct);
            if (nation is null)
            {
                return ServiceResult<AreaListItemDto>.Fail(
                    404, "País no encontrado", "El país indicado no existe o está inactivo.");
            }
        }
        else
        {
            var activeNations = await _db.Nations
                .Where(item => item.Active)
                .Take(2)
                .ToListAsync(ct);
            if (activeNations.Count != 1)
            {
                return ServiceResult<AreaListItemDto>.Fail(
                    400, "País requerido",
                    "Indica el país del área: no hay un único país activo en el sistema.");
            }

            nation = activeNations[0];
        }

        var now = DateTime.UtcNow;
        var area = new WorkArea
        {
            Name = name,
            NationId = nation.Id,
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            RegistrationDate = now,
            Active = true
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.WorkAreas.Add(area);
        await _db.SaveChangesAsync(ct);

        // La auditoría necesita el Id que acaba de asignar la base de datos.
        _audit.Log(
            nameof(WorkArea),
            "INSERT",
            area.Id.ToString(),
            user.GetAccountId(),
            new { area.Name, area.NationId, area.Description, area.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<AreaListItemDto>.Ok(new AreaListItemDto
        {
            Id = area.Id,
            Name = area.Name,
            NationId = area.NationId,
            NationName = nation.Name,
            Description = area.Description,
            StoreCount = 0,
            ManagerName = null,
            Active = area.Active,
            RegistrationDate = area.RegistrationDate
        }, 201);
    }

    /// <summary>Actualiza nombre y descripción de un área existente.</summary>
    public async Task<ServiceResult<AreaListItemDto>> UpdateAreaAsync(
        int areaId, AreaUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<AreaListItemDto>.Fail(
                403, "Fuera de alcance", "Solo los roles globales pueden editar áreas.");
        }

        var area = await _db.WorkAreas
            .Include(item => item.Nation)
            .FirstOrDefaultAsync(item => item.Id == areaId && item.Active, ct);
        if (area is null)
        {
            return ServiceResult<AreaListItemDto>.Fail(404, "Área no encontrada", "No existe un área activa con ese id.");
        }

        var name = dto.Name.Trim();

        // Nombre único, sin contar el área que se está editando.
        var duplicated = await _db.WorkAreas
            .AnyAsync(other => other.Active && other.Id != areaId && other.Name == name, ct);
        if (duplicated)
        {
            return ServiceResult<AreaListItemDto>.Fail(
                409, "Área duplicada", "Ya existe otra área activa con ese nombre.");
        }

        // Cambio de país: solo se aplica cuando el DTO lo pide y el país está activo.
        var nation = area.Nation;
        if (dto.NationId.HasValue && dto.NationId.Value != area.NationId)
        {
            var newNation = await _db.Nations
                .FirstOrDefaultAsync(item => item.Id == dto.NationId.Value && item.Active, ct);
            if (newNation is null)
            {
                return ServiceResult<AreaListItemDto>.Fail(
                    404, "País no encontrado", "El país indicado no existe o está inactivo.");
            }

            nation = newNation;
            area.NationId = newNation.Id;
        }

        var previousName = area.Name;
        var previousNationId = nation.Id;

        area.Name = name;
        area.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        area.UpdatedAt = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(
            nameof(WorkArea),
            "UPDATE",
            area.Id.ToString(),
            user.GetAccountId(),
            new { area.Name, area.NationId, area.Description, area.Active },
            new { Name = previousName, NationId = previousNationId });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var storeCount = await _db.Stores.CountAsync(store => store.Active && store.WorkAreaId == area.Id, ct);

        return ServiceResult<AreaListItemDto>.Ok(new AreaListItemDto
        {
            Id = area.Id,
            Name = area.Name,
            NationId = area.NationId,
            NationName = nation.Name,
            Description = area.Description,
            StoreCount = storeCount,
            ManagerName = null,
            Active = area.Active,
            RegistrationDate = area.RegistrationDate
        });
    }

    /// <summary>Borrado lógico del área; se rechaza si todavía tiene tiendas activas.</summary>
    public async Task<ServiceResult<bool>> DeactivateAreaAsync(
        int areaId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<bool>.Fail(
                403, "Fuera de alcance", "Solo los roles globales pueden desactivar áreas.");
        }

        var area = await _db.WorkAreas
            .FirstOrDefaultAsync(item => item.Id == areaId && item.Active, ct);
        if (area is null)
        {
            return ServiceResult<bool>.Fail(404, "Área no encontrada", "No existe un área activa con ese id.");
        }

        // Regla de negocio: no se puede dejar una tienda activa sin área.
        var activeStores = await _db.Stores
            .CountAsync(store => store.Active && store.WorkAreaId == areaId, ct);
        if (activeStores > 0)
        {
            return ServiceResult<bool>.Fail(
                409, "Área con tiendas activas",
                $"El área tiene {activeStores} tienda(s) activa(s); desactívalas o muévelas antes de borrarla.");
        }

        area.Active = false;
        area.UpdatedAt = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(WorkArea), "DELETE", area.Id.ToString(), user.GetAccountId(),
            new { area.Name, area.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, 204);
    }

    // ------------------------------------------------------------------
    // Tiendas
    // ------------------------------------------------------------------

    /// <summary>Listado paginado de tiendas filtrado por el alcance del token.</summary>
    public async Task<ServiceResult<PagedResult<StoreListItemDto>>> GetStoresAsync(
        int? workAreaId, PagedQuery query, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var storesQuery = _db.Stores.AsNoTracking().Where(store => store.Active);

        // Alcance: área completa, tienda propia o toda la empresa.
        if (!scope.IsGlobal)
        {
            if (scope.Scope == DataScope.Area)
            {
                if (!scope.AreaId.HasValue)
                {
                    return ServiceResult<PagedResult<StoreListItemDto>>.Fail(
                        403, "Fuera de alcance", "Tu sesión no tiene un área asignada.");
                }

                storesQuery = storesQuery.Where(store => store.WorkAreaId == scope.AreaId.Value);
            }
            else if (scope.Scope == DataScope.Store && scope.StoreId.HasValue)
            {
                storesQuery = storesQuery.Where(store => store.Id == scope.StoreId.Value);
            }
            else
            {
                return ServiceResult<PagedResult<StoreListItemDto>>.Fail(
                    403, "Fuera de alcance", "Tu rol no puede consultar tiendas.");
            }
        }

        if (workAreaId.HasValue)
        {
            storesQuery = storesQuery.Where(store => store.WorkAreaId == workAreaId.Value);
        }

        var search = query.NormalizedSearch;
        if (search is not null)
        {
            storesQuery = storesQuery.Where(store =>
                store.Name.Contains(search) ||
                (store.Direction != null && store.Direction.Contains(search)));
        }

        var total = await storesQuery.CountAsync(ct);

        var items = await storesQuery
            .OrderBy(store => store.Name)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(store => new StoreListItemDto
            {
                Id = store.Id,
                Name = store.Name,
                Direction = store.Direction,
                StoreType = store.StoreType,
                WorkAreaId = store.WorkAreaId,
                WorkAreaName = store.WorkArea.Name,
                Active = store.Active
            })
            .ToListAsync(ct);

        return ServiceResult<PagedResult<StoreListItemDto>>.Ok(
            new PagedResult<StoreListItemDto>(items, total, query.Page, query.PageSize));
    }

    /// <summary>Detalle de una tienda con sus fechas de registro.</summary>
    public async Task<ServiceResult<StoreDetailDto>> GetStoreAsync(
        int storeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var store = await _db.Stores.AsNoTracking()
            .Where(item => item.Id == storeId && item.Active)
            .Select(item => new StoreDetailDto
            {
                Id = item.Id,
                Name = item.Name,
                Direction = item.Direction,
                StoreType = item.StoreType,
                WorkAreaId = item.WorkAreaId,
                WorkAreaName = item.WorkArea.Name,
                Active = item.Active,
                RegistrationDate = item.RegistrationDate,
                UpdatedAt = item.UpdatedAt
            })
            .FirstOrDefaultAsync(ct);

        if (store is null)
        {
            return ServiceResult<StoreDetailDto>.Fail(404, "Tienda no encontrada", "No existe una tienda activa con ese id.");
        }

        if (!scope.AllowsStore(store.Id, store.WorkAreaId))
        {
            return ServiceResult<StoreDetailDto>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        return ServiceResult<StoreDetailDto>.Ok(store);
    }

    /// <summary>Registra una tienda nueva dentro de un área activa.</summary>
    public async Task<ServiceResult<StoreDetailDto>> CreateStoreAsync(
        StoreUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var storeType = dto.StoreType.Trim().ToUpperInvariant();

        // Un jefe de área solo puede crear tiendas dentro de su propia área.
        if (scope.Scope == DataScope.Area && scope.AreaId != dto.WorkAreaId)
        {
            return ServiceResult<StoreDetailDto>.Fail(
                403, "Fuera de alcance", "Solo puedes crear tiendas dentro de tu área.");
        }

        if (!AllowedStoreTypes.Contains(storeType))
        {
            return ServiceResult<StoreDetailDto>.Fail(
                400, "Tipo de tienda inválido", "El tipo debe ser PHYSICAL, WAREHOUSE o VIRTUAL.");
        }

        var area = await _db.WorkAreas
            .FirstOrDefaultAsync(item => item.Id == dto.WorkAreaId && item.Active, ct);
        if (area is null)
        {
            return ServiceResult<StoreDetailDto>.Fail(404, "Área no encontrada", "El área indicada no existe o está inactiva.");
        }

        var name = dto.Name.Trim();

        // Nombre único entre las tiendas activas.
        var duplicated = await _db.Stores
            .AnyAsync(store => store.Active && store.Name == name, ct);
        if (duplicated)
        {
            return ServiceResult<StoreDetailDto>.Fail(
                409, "Tienda duplicada", "Ya existe una tienda activa con ese nombre.");
        }

        var now = DateTime.UtcNow;
        var store = new Store
        {
            Name = name,
            Direction = string.IsNullOrWhiteSpace(dto.Direction) ? null : dto.Direction.Trim(),
            StoreType = storeType,
            WorkAreaId = area.Id,
            RegistrationDate = now,
            Active = true
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.Stores.Add(store);
        await _db.SaveChangesAsync(ct);

        _audit.Log(
            nameof(Store),
            "INSERT",
            store.Id.ToString(),
            user.GetAccountId(),
            new { store.Name, store.Direction, store.StoreType, store.WorkAreaId, store.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<StoreDetailDto>.Ok(new StoreDetailDto
        {
            Id = store.Id,
            Name = store.Name,
            Direction = store.Direction,
            StoreType = store.StoreType,
            WorkAreaId = store.WorkAreaId,
            WorkAreaName = area.Name,
            Active = store.Active,
            RegistrationDate = store.RegistrationDate,
            UpdatedAt = store.UpdatedAt
        }, 201);
    }

    /// <summary>Actualiza los datos de una tienda existente.</summary>
    public async Task<ServiceResult<StoreDetailDto>> UpdateStoreAsync(
        int storeId, StoreUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var store = await _db.Stores
            .Include(item => item.WorkArea)
            .FirstOrDefaultAsync(item => item.Id == storeId && item.Active, ct);
        if (store is null)
        {
            return ServiceResult<StoreDetailDto>.Fail(404, "Tienda no encontrada", "No existe una tienda activa con ese id.");
        }

        if (!scope.AllowsStore(store.Id, store.WorkAreaId))
        {
            return ServiceResult<StoreDetailDto>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var storeType = dto.StoreType.Trim().ToUpperInvariant();
        if (!AllowedStoreTypes.Contains(storeType))
        {
            return ServiceResult<StoreDetailDto>.Fail(
                400, "Tipo de tienda inválido", "El tipo debe ser PHYSICAL, WAREHOUSE o VIRTUAL.");
        }

        var area = await _db.WorkAreas
            .FirstOrDefaultAsync(item => item.Id == dto.WorkAreaId && item.Active, ct);
        if (area is null)
        {
            return ServiceResult<StoreDetailDto>.Fail(404, "Área no encontrada", "El área indicada no existe o está inactiva.");
        }

        // Un jefe de área no puede mover una tienda fuera de su área.
        if (!scope.IsGlobal && scope.Scope == DataScope.Area && area.Id != scope.AreaId)
        {
            return ServiceResult<StoreDetailDto>.Fail(
                403, "Fuera de alcance", "No puedes mover la tienda a otra área.");
        }

        var name = dto.Name.Trim();

        var duplicated = await _db.Stores
            .AnyAsync(other => other.Active && other.Id != storeId && other.Name == name, ct);
        if (duplicated)
        {
            return ServiceResult<StoreDetailDto>.Fail(
                409, "Tienda duplicada", "Ya existe otra tienda activa con ese nombre.");
        }

        var previous = new { store.Name, store.Direction, store.StoreType, store.WorkAreaId };

        store.Name = name;
        store.Direction = string.IsNullOrWhiteSpace(dto.Direction) ? null : dto.Direction.Trim();
        store.StoreType = storeType;
        store.WorkAreaId = area.Id;
        store.UpdatedAt = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(
            nameof(Store),
            "UPDATE",
            store.Id.ToString(),
            user.GetAccountId(),
            new { store.Name, store.Direction, store.StoreType, store.WorkAreaId, store.Active },
            previous);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<StoreDetailDto>.Ok(new StoreDetailDto
        {
            Id = store.Id,
            Name = store.Name,
            Direction = store.Direction,
            StoreType = store.StoreType,
            WorkAreaId = store.WorkAreaId,
            WorkAreaName = area.Name,
            Active = store.Active,
            RegistrationDate = store.RegistrationDate,
            UpdatedAt = store.UpdatedAt
        });
    }

    /// <summary>Borrado lógico de una tienda.</summary>
    public async Task<ServiceResult<bool>> DeactivateStoreAsync(
        int storeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var store = await _db.Stores
            .FirstOrDefaultAsync(item => item.Id == storeId && item.Active, ct);
        if (store is null)
        {
            return ServiceResult<bool>.Fail(404, "Tienda no encontrada", "No existe una tienda activa con ese id.");
        }

        if (!scope.AllowsStore(store.Id, store.WorkAreaId))
        {
            return ServiceResult<bool>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        store.Active = false;
        store.UpdatedAt = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(Store), "DELETE", store.Id.ToString(), user.GetAccountId(),
            new { store.Name, store.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, 204);
    }

    // ------------------------------------------------------------------
    // Roles y permisos
    // ------------------------------------------------------------------

    /// <summary>Roles activos con la lista de permisos que tienen asignados.</summary>
    public async Task<ServiceResult<List<RoleDto>>> GetRolesAsync(CancellationToken ct = default)
    {
        var roles = await _db.Roles.AsNoTracking()
            .Where(role => role.Active)
            .OrderBy(role => role.HierarchyLevel)
            .Include(role => role.Permissions)
            .ToListAsync(ct);

        var items = roles.Select(role => new RoleDto
        {
            Id = role.Id,
            Name = role.Name,
            Description = role.Description,
            HierarchyLevel = role.HierarchyLevel,
            ScopeType = role.ScopeType,
            Active = role.Active,
            Permissions = role.Permissions
                .OrderBy(permission => permission.Module)
                .ThenBy(permission => permission.Code)
                .Select(permission => new PermissionDto
                {
                    Id = permission.Id,
                    Code = permission.Code,
                    Module = permission.Module,
                    ActionType = permission.ActionType
                })
                .ToList()
        }).ToList();

        return ServiceResult<List<RoleDto>>.Ok(items);
    }

    /// <summary>Catálogo completo de permisos agrupado por módulo.</summary>
    public async Task<ServiceResult<List<PermissionDto>>> GetPermissionsAsync(CancellationToken ct = default)
    {
        var items = await _db.Permissions.AsNoTracking()
            .OrderBy(permission => permission.Module)
            .ThenBy(permission => permission.ActionType)
            .Select(permission => new PermissionDto
            {
                Id = permission.Id,
                Code = permission.Code,
                Module = permission.Module,
                ActionType = permission.ActionType
            })
            .ToListAsync(ct);

        return ServiceResult<List<PermissionDto>>.Ok(items);
    }

    /// <summary>
    /// Reemplaza la matriz de permisos de un rol. Solo Admin y nunca sobre un
    /// rol de jerarquía igual o superior a la propia.
    /// </summary>
    public async Task<ServiceResult<RoleDto>> UpdateRolePermissionsAsync(
        int roleId, RolePermissionsUpdateDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var roles = user.GetRoles();
        if (!roles.Contains("Admin"))
        {
            return ServiceResult<RoleDto>.Fail(
                403, "Permiso insuficiente", "Solo el rol Admin puede cambiar la matriz de permisos.");
        }

        var role = await _db.Roles
            .Include(item => item.Permissions)
            .FirstOrDefaultAsync(item => item.Id == roleId && item.Active, ct);
        if (role is null)
        {
            return ServiceResult<RoleDto>.Fail(404, "Rol no encontrado", "No existe un rol activo con ese id.");
        }

        // Se conservan solo los permisos que existen realmente en la tabla.
        var permissionIds = dto.PermissionIds.Distinct().ToList();
        var permissions = await _db.Permissions
            .Where(permission => permissionIds.Contains(permission.Id))
            .ToListAsync(ct);

        if (permissions.Count != permissionIds.Count)
        {
            return ServiceResult<RoleDto>.Fail(
                400, "Permiso inválido", "Alguno de los ids de permiso no existe en el catálogo.");
        }

        var previousCodes = role.Permissions.Select(permission => permission.Code).OrderBy(code => code).ToList();

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        role.Permissions.Clear();
        foreach (var permission in permissions)
        {
            role.Permissions.Add(permission);
        }

        _audit.Log(
            "RolePermission",
            "UPDATE",
            role.Id.ToString(),
            user.GetAccountId(),
            new { RoleId = role.Id, Permissions = permissions.Select(permission => permission.Code).OrderBy(code => code) },
            new { Permissions = previousCodes });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<RoleDto>.Ok(new RoleDto
        {
            Id = role.Id,
            Name = role.Name,
            Description = role.Description,
            HierarchyLevel = role.HierarchyLevel,
            ScopeType = role.ScopeType,
            Active = role.Active,
            Permissions = role.Permissions
                .OrderBy(permission => permission.Module)
                .ThenBy(permission => permission.Code)
                .Select(permission => new PermissionDto
                {
                    Id = permission.Id,
                    Code = permission.Code,
                    Module = permission.Module,
                    ActionType = permission.ActionType
                })
                .ToList()
        });
    }

    /// <summary>Roles que tiene asignados una cuenta.</summary>
    public async Task<ServiceResult<List<AccountRoleDto>>> GetAccountRolesAsync(
        int accountId, CancellationToken ct = default)
    {
        var accountExists = await _db.Accounts.AnyAsync(account => account.Id == accountId, ct);
        if (!accountExists)
        {
            return ServiceResult<List<AccountRoleDto>>.Fail(404, "Cuenta no encontrada", "No existe una cuenta con ese id.");
        }

        var items = await _db.AccountRoles.AsNoTracking()
            .Where(accountRole => accountRole.AccountId == accountId)
            .OrderBy(accountRole => accountRole.Role.HierarchyLevel)
            .Select(accountRole => new AccountRoleDto
            {
                RoleId = accountRole.RoleId,
                Name = accountRole.Role.Name,
                HierarchyLevel = accountRole.Role.HierarchyLevel,
                ScopeType = accountRole.Role.ScopeType,
                RegistrationDate = accountRole.RegistrationDate
            })
            .ToListAsync(ct);

        return ServiceResult<List<AccountRoleDto>>.Ok(items);
    }

    /// <summary>Asigna un rol a una cuenta respetando la jerarquía del solicitante.</summary>
    public async Task<ServiceResult<List<AccountRoleDto>>> AssignRoleAsync(
        int accountId, AssignRoleDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var role = await _db.Roles
            .FirstOrDefaultAsync(item => item.Id == dto.RoleId && item.Active, ct);
        if (role is null)
        {
            return ServiceResult<List<AccountRoleDto>>.Fail(404, "Rol no encontrado", "No existe un rol activo con ese id.");
        }

        // Nadie puede entregar un rol de jerarquía superior a la suya.
        var callerLevel = await GetCallerHierarchyLevelAsync(user, ct);
        if (role.HierarchyLevel <= callerLevel)
        {
            return ServiceResult<List<AccountRoleDto>>.Fail(
                403, "Jerarquía insuficiente",
                "No puedes asignar un rol de nivel igual o superior al tuyo.");
        }

        var account = await _db.Accounts
            .FirstOrDefaultAsync(item => item.Id == accountId && item.Active, ct);
        if (account is null)
        {
            return ServiceResult<List<AccountRoleDto>>.Fail(404, "Cuenta no encontrada", "No existe una cuenta activa con ese id.");
        }

        var alreadyAssigned = await _db.AccountRoles
            .AnyAsync(item => item.AccountId == accountId && item.RoleId == role.Id, ct);
        if (alreadyAssigned)
        {
            return ServiceResult<List<AccountRoleDto>>.Fail(
                409, "Rol ya asignado", "La cuenta ya tiene ese rol.");
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.AccountRoles.Add(new AccountRole
        {
            AccountId = accountId,
            RoleId = role.Id,
            RegistrationDate = DateTime.UtcNow
        });

        _audit.Log(
            "AccountRole",
            "INSERT",
            accountId.ToString(),
            user.GetAccountId(),
            new { AccountId = accountId, RoleId = role.Id, role.Name });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return await GetAccountRolesAsync(accountId, ct);
    }

    /// <summary>Quita un rol de una cuenta respetando la jerarquía del solicitante.</summary>
    public async Task<ServiceResult<List<AccountRoleDto>>> RemoveRoleAsync(
        int accountId, int roleId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var role = await _db.Roles
            .FirstOrDefaultAsync(item => item.Id == roleId && item.Active, ct);
        if (role is null)
        {
            return ServiceResult<List<AccountRoleDto>>.Fail(404, "Rol no encontrado", "No existe un rol activo con ese id.");
        }

        var callerLevel = await GetCallerHierarchyLevelAsync(user, ct);
        if (role.HierarchyLevel <= callerLevel)
        {
            return ServiceResult<List<AccountRoleDto>>.Fail(
                403, "Jerarquía insuficiente",
                "No puedes quitar un rol de nivel igual o superior al tuyo.");
        }

        var accountRole = await _db.AccountRoles
            .FirstOrDefaultAsync(item => item.AccountId == accountId && item.RoleId == roleId, ct);
        if (accountRole is null)
        {
            return ServiceResult<List<AccountRoleDto>>.Fail(
                404, "Asignación no encontrada", "La cuenta no tiene ese rol asignado.");
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.AccountRoles.Remove(accountRole);

        _audit.Log(
            "AccountRole",
            "DELETE",
            accountId.ToString(),
            user.GetAccountId(),
            oldValues: new { AccountId = accountId, RoleId = role.Id, role.Name });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return await GetAccountRolesAsync(accountId, ct);
    }

    /// <summary>
    /// Desbloquea una cuenta que quedó bloqueada por intentos fallidos: limpia
    /// IsLocked y reinicia FailedAttempts. Es idempotente: si la cuenta ya estaba
    /// desbloqueada responde igual y no escribe auditoría.
    /// </summary>
    public async Task<ServiceResult<AccountUnlockDto>> UnlockAccountAsync(
        int accountId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var account = await _db.Accounts
            .FirstOrDefaultAsync(item => item.Id == accountId && item.Active, ct);

        if (account is null)
        {
            return ServiceResult<AccountUnlockDto>.Fail(
                404, "Cuenta no encontrada", "No existe una cuenta activa con ese id.");
        }

        if (!account.IsLocked)
        {
            return ServiceResult<AccountUnlockDto>.Ok(ToAccountUnlockDto(account));
        }

        var previousFailedAttempts = account.FailedAttempts;

        account.IsLocked = false;
        account.FailedAttempts = 0;
        account.UpdatedAt = DateTime.UtcNow;

        _audit.Log(
            nameof(Account),
            "UPDATE",
            account.Id.ToString(),
            user.GetAccountId(),
            new { account.IsLocked, account.FailedAttempts },
            oldValues: new { IsLocked = true, FailedAttempts = previousFailedAttempts });

        await _db.SaveChangesAsync(ct);

        return ServiceResult<AccountUnlockDto>.Ok(ToAccountUnlockDto(account));
    }

    /// <summary>Código de 3 letras en mayúsculas; null cuando llega vacío.</summary>
    private static string? NormalizeCode(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim().ToUpperInvariant();

    /// <summary>Proyección de país usada por el alta y la edición.</summary>
    private static NationListItemDto ToNationListItemDto(Nation nation, int areaCount) => new()
    {
        Id = nation.Id,
        Name = nation.Name,
        IsoCode = nation.IsoCode,
        CurrencyCode = nation.CurrencyCode,
        Description = nation.Description,
        AreaCount = areaCount,
        Active = nation.Active,
        RegistrationDate = nation.RegistrationDate
    };

    private static AccountUnlockDto ToAccountUnlockDto(Account account) => new()
    {
        AccountId = account.Id,
        Username = account.Username,
        IsLocked = account.IsLocked,
        FailedAttempts = account.FailedAttempts
    };

    /// <summary>
    /// Nivel de jerarquía más alto (número más bajo) que tiene el solicitante.
    /// Un usuario sin roles conocidos se trata como el nivel más bajo.
    /// </summary>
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
