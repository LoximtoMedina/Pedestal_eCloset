using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;
using Pedestal.Api.Features.Promotions.Dtos;
using Pedestal.Api.Rules;

namespace Pedestal.Api.Features.Promotions;

/// <summary>
/// Lógica del módulo de promociones: descuentos por prenda o tipo de prenda y
/// cupones de porcentaje o monto. El controlador solo traduce HTTP y la
/// validación de cupones se comparte con Shop y Pos mediante CouponValidator.
/// </summary>
public sealed class PromotionsService
{
    private readonly PedestalDbContext _db;
    private readonly AuditService _audit;
    private readonly CouponValidator _couponValidator;

    public PromotionsService(PedestalDbContext db, AuditService audit, CouponValidator couponValidator)
    {
        _db = db;
        _audit = audit;
        _couponValidator = couponValidator;
    }

    // ------------------------------------------------------------------
    // Descuentos
    // ------------------------------------------------------------------

    /// <summary>
    /// Listado paginado de descuentos. Por regla solo salen los activos; el panel
    /// pide también los inactivos con includeInactive para poder reactivarlos.
    /// </summary>
    public async Task<ServiceResult<PagedResult<DiscountDto>>> GetDiscountsAsync(
        PagedQuery query, bool includeInactive, CancellationToken ct)
    {
        var discounts = _db.Discounts.AsNoTracking().AsQueryable();

        // Filtro de borrado lógico: los descuentos desactivados no aparecen salvo que se pidan.
        if (!includeInactive)
            discounts = discounts.Where(d => d.Active);

        // Filtro por nombre solo cuando llega un término de búsqueda.
        var search = query.NormalizedSearch;
        if (search is not null)
            discounts = discounts.Where(d => d.Name.Contains(search));

        var total = await discounts.CountAsync(ct);

        // La página se materializa sin los objetivos y luego se cargan solo los de esa página.
        var pageEntities = await discounts
            .OrderByDescending(d => d.Id)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .ToListAsync(ct);

        var pageIds = pageEntities.Select(d => d.Id).ToList();
        var targets = await _db.DiscountTargets
            .AsNoTracking()
            .Where(t => pageIds.Contains(t.DiscountId))
            .OrderBy(t => t.Id)
            .ToListAsync(ct);

        var targetsByDiscount = targets
            .GroupBy(t => t.DiscountId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<DiscountTarget>)g.ToList());

        var items = pageEntities
            .Select(d => MapDiscount(d, targetsByDiscount.GetValueOrDefault(d.Id, [])))
            .ToList();

        return ServiceResult<PagedResult<DiscountDto>>.Ok(
            new PagedResult<DiscountDto>(items, total, query.Page, query.PageSize));
    }

    /// <summary>Devuelve un descuento por id, esté activo o no (así se puede editar o reactivar).</summary>
    public async Task<ServiceResult<DiscountDto>> GetDiscountByIdAsync(int id, CancellationToken ct)
    {
        var entity = await _db.Discounts
            .AsNoTracking()
            .Include(d => d.DiscountTargets)
            .FirstOrDefaultAsync(d => d.Id == id, ct);

        if (entity is null)
            return ServiceResult<DiscountDto>.Fail(404, "No encontrado", $"No existe un descuento con id {id}.");

        return ServiceResult<DiscountDto>.Ok(MapDiscount(entity, entity.DiscountTargets));
    }

    /// <summary>Crea un descuento y sus objetivos en una sola transacción y deja auditoría.</summary>
    public async Task<ServiceResult<DiscountDto>> CreateDiscountAsync(
        DiscountUpsertDto dto, ClaimsPrincipal user, CancellationToken ct)
    {
        var validationError = await ValidateDiscountAsync(dto, ct);
        if (validationError is not null)
            return ServiceResult<DiscountDto>.Fail(400, "Datos inválidos", validationError);

        var entity = new Discount
        {
            Name = dto.Name.Trim(),
            StartDate = ToUtcStart(dto.StartDate!.Value),
            FinishDate = ToUtcEnd(dto.EndDate!.Value),
            Percentage = dto.Percentage,
            RegistrationDate = DateTime.UtcNow,
            Active = dto.Active
        };

        // Los objetivos ya vienen validados: cada uno apunta a una prenda o a un tipo existente.
        foreach (var target in dto.Targets)
        {
            entity.DiscountTargets.Add(new DiscountTarget
            {
                ClotheId = target.ClotheId,
                ClotheTypeId = target.ClotheTypeId
            });
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.Discounts.Add(entity);
        await _db.SaveChangesAsync(ct);

        // La auditoría necesita el Id que acaba de asignar la base de datos.
        _audit.Log(
            "Discounts",
            "INSERT",
            entity.Id.ToString(),
            user.GetAccountId(),
            new { entity.Name, entity.StartDate, entity.FinishDate, entity.Percentage, entity.Active, Targets = dto.Targets });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<DiscountDto>.Ok(MapDiscount(entity, entity.DiscountTargets), StatusCodes.Status201Created);
    }

    /// <summary>Actualiza el descuento y reemplaza por completo su lista de objetivos.</summary>
    public async Task<ServiceResult<DiscountDto>> UpdateDiscountAsync(
        int id, DiscountUpsertDto dto, ClaimsPrincipal user, CancellationToken ct)
    {
        var validationError = await ValidateDiscountAsync(dto, ct);
        if (validationError is not null)
            return ServiceResult<DiscountDto>.Fail(400, "Datos inválidos", validationError);

        var entity = await _db.Discounts
            .Include(d => d.DiscountTargets)
            .FirstOrDefaultAsync(d => d.Id == id, ct);

        if (entity is null)
            return ServiceResult<DiscountDto>.Fail(404, "No encontrado", $"No existe un descuento con id {id}.");

        // Estado previo para la auditoría; se toma antes de modificar la entidad.
        var previous = new
        {
            entity.Name,
            entity.StartDate,
            entity.FinishDate,
            entity.Percentage,
            entity.Active,
            Targets = entity.DiscountTargets.Select(t => new { t.ClotheId, t.ClotheTypeId }).ToList()
        };

        entity.Name = dto.Name.Trim();
        entity.StartDate = ToUtcStart(dto.StartDate!.Value);
        entity.FinishDate = ToUtcEnd(dto.EndDate!.Value);
        entity.Percentage = dto.Percentage;
        entity.Active = dto.Active;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        // La FK de DiscountTarget es obligatoria y el modelo no usa borrado en cascada,
        // así que los objetivos anteriores se marcan para eliminar explícitamente.
        _db.DiscountTargets.RemoveRange(entity.DiscountTargets);

        // Se agregan los nuevos objetivos; todos apuntan al descuento ya existente.
        foreach (var target in dto.Targets)
        {
            _db.DiscountTargets.Add(new DiscountTarget
            {
                DiscountId = entity.Id,
                ClotheId = target.ClotheId,
                ClotheTypeId = target.ClotheTypeId
            });
        }

        _audit.Log(
            "Discounts",
            "UPDATE",
            entity.Id.ToString(),
            user.GetAccountId(),
            new { entity.Name, entity.StartDate, entity.FinishDate, entity.Percentage, entity.Active, Targets = dto.Targets },
            previous);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        // Se relee el estado persistido para devolver exactamente lo que quedó guardado.
        var targets = await _db.DiscountTargets
            .AsNoTracking()
            .Where(t => t.DiscountId == entity.Id)
            .ToListAsync(ct);

        return ServiceResult<DiscountDto>.Ok(MapDiscount(entity, targets));
    }

    /// <summary>Borrado lógico: el descuento permanece para el histórico de las facturas que lo aplicaron.</summary>
    public async Task<ServiceResult<bool>> DeleteDiscountAsync(int id, ClaimsPrincipal user, CancellationToken ct)
    {
        var entity = await _db.Discounts.FirstOrDefaultAsync(d => d.Id == id, ct);

        if (entity is null)
            return ServiceResult<bool>.Fail(404, "No encontrado", $"No existe un descuento con id {id}.");

        // Si ya estaba inactivo la operación es idempotente y no escribe ni audita de nuevo.
        if (!entity.Active)
            return ServiceResult<bool>.Ok(true, StatusCodes.Status204NoContent);

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        entity.Active = false;
        _audit.Log("Discounts", "DELETE", entity.Id.ToString(), user.GetAccountId(),
            new { entity.Name, entity.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, StatusCodes.Status204NoContent);
    }

    /// <summary>Impacto de cada descuento según vw_DiscountImpact (líneas afectadas y monto descontado).</summary>
    public async Task<ServiceResult<List<DiscountImpactDto>>> GetDiscountImpactAsync(CancellationToken ct)
    {
        var rows = await _db.VwDiscountImpacts
            .AsNoTracking()
            .OrderByDescending(v => v.DiscountsId)
            .ToListAsync(ct);

        var items = rows.Select(v => new DiscountImpactDto
        {
            DiscountId = v.DiscountsId,
            Name = v.Name,
            Percentage = v.Percentage,
            StartDate = DateOnly.FromDateTime(v.StartDate),
            EndDate = DateOnly.FromDateTime(v.FinishDate),
            Active = v.Active,
            LinesAffected = v.LinesAffected ?? 0,
            TotalDiscounted = v.TotalDiscounted
        }).ToList();

        return ServiceResult<List<DiscountImpactDto>>.Ok(items);
    }

    // ------------------------------------------------------------------
    // Cupones
    // ------------------------------------------------------------------

    /// <summary>
    /// Listado paginado de cupones con sus usos acumulados de vw_CouponUsage.
    /// Por regla solo salen los activos; el panel pide los inactivos con includeInactive.
    /// </summary>
    public async Task<ServiceResult<PagedResult<CouponDto>>> GetCouponsAsync(
        PagedQuery query, bool includeInactive, CancellationToken ct)
    {
        var coupons = _db.Coupons.AsNoTracking().AsQueryable();

        // Filtro de borrado lógico: los cupones desactivados no aparecen salvo que se pidan.
        if (!includeInactive)
            coupons = coupons.Where(c => c.Active);

        // Filtro por código o nombre cuando llega un término de búsqueda.
        var search = query.NormalizedSearch;
        if (search is not null)
            coupons = coupons.Where(c => c.Code.Contains(search) || c.Name.Contains(search));

        var total = await coupons.CountAsync(ct);

        var pageEntities = await coupons
            .OrderByDescending(c => c.Id)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .ToListAsync(ct);

        // Los usos acumulados se leen de vw_CouponUsage, que ignora las facturas anuladas.
        var usage = await GetCouponUsageMapAsync(pageEntities.Select(c => c.Id).ToList(), ct);

        var items = pageEntities
            .Select(c => MapCoupon(c, usage.GetValueOrDefault(c.Id)))
            .ToList();

        return ServiceResult<PagedResult<CouponDto>>.Ok(
            new PagedResult<CouponDto>(items, total, query.Page, query.PageSize));
    }

    /// <summary>Devuelve un cupón por id, esté activo o no.</summary>
    public async Task<ServiceResult<CouponDto>> GetCouponByIdAsync(int id, CancellationToken ct)
    {
        var entity = await _db.Coupons
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == id, ct);

        if (entity is null)
            return ServiceResult<CouponDto>.Fail(404, "No encontrado", $"No existe un cupón con id {id}.");

        var usage = await GetCouponUsageMapAsync([entity.Id], ct);
        return ServiceResult<CouponDto>.Ok(MapCoupon(entity, usage.GetValueOrDefault(entity.Id)));
    }

    /// <summary>Crea un cupón normalizando el código a mayúsculas, validando que no se repita y auditando.</summary>
    public async Task<ServiceResult<CouponDto>> CreateCouponAsync(
        CouponUpsertDto dto, ClaimsPrincipal user, CancellationToken ct)
    {
        var validationError = ValidateCouponInput(dto);
        if (validationError is not null)
            return ServiceResult<CouponDto>.Fail(400, "Datos inválidos", validationError);

        var normalizedCode = NormalizeCode(dto.Code);
        var normalizedKind = NormalizeKind(dto.DiscountKind);

        // El código es único en la base de datos, por eso se valida antes de insertar.
        var duplicate = await _db.Coupons.AnyAsync(c => c.Code == normalizedCode, ct);
        if (duplicate)
            return ServiceResult<CouponDto>.Fail(409, "Conflicto", $"Ya existe un cupón con el código '{normalizedCode}'.");

        var entity = new Coupon
        {
            Name = dto.Name.Trim(),
            Code = normalizedCode,
            DiscountKind = normalizedKind,
            // El CHECK CK_Coupons_Kind exige que el campo que no aplica quede en NULL.
            Percentage = normalizedKind == "P" ? dto.Percentage : null,
            Amount = normalizedKind == "A" ? dto.Amount : null,
            StartDate = ToUtcStart(dto.StartDate!.Value),
            FinishDate = ToUtcEnd(dto.EndDate!.Value),
            MaxUses = dto.MaxUses,
            MinPurchaseAmount = dto.MinPurchaseAmount ?? 0m,
            RegistrationDate = DateTime.UtcNow,
            Active = dto.Active
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.Coupons.Add(entity);
        await _db.SaveChangesAsync(ct);

        _audit.Log(
            "Coupons",
            "INSERT",
            entity.Id.ToString(),
            user.GetAccountId(),
            new { entity.Name, entity.Code, entity.DiscountKind, entity.Percentage, entity.Amount,
                  entity.StartDate, entity.FinishDate, entity.MaxUses, entity.MinPurchaseAmount, entity.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<CouponDto>.Ok(MapCoupon(entity, 0), StatusCodes.Status201Created);
    }

    /// <summary>Actualiza un cupón existente, validando que el nuevo código no choque con otro.</summary>
    public async Task<ServiceResult<CouponDto>> UpdateCouponAsync(
        int id, CouponUpsertDto dto, ClaimsPrincipal user, CancellationToken ct)
    {
        var validationError = ValidateCouponInput(dto);
        if (validationError is not null)
            return ServiceResult<CouponDto>.Fail(400, "Datos inválidos", validationError);

        var entity = await _db.Coupons.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (entity is null)
            return ServiceResult<CouponDto>.Fail(404, "No encontrado", $"No existe un cupón con id {id}.");

        var normalizedCode = NormalizeCode(dto.Code);
        var normalizedKind = NormalizeKind(dto.DiscountKind);

        var duplicate = await _db.Coupons.AnyAsync(c => c.Code == normalizedCode && c.Id != id, ct);
        if (duplicate)
            return ServiceResult<CouponDto>.Fail(409, "Conflicto", $"Ya existe otro cupón con el código '{normalizedCode}'.");

        // Estado previo para la auditoría; se toma antes de modificar la entidad.
        var previous = new
        {
            entity.Name,
            entity.Code,
            entity.DiscountKind,
            entity.Percentage,
            entity.Amount,
            entity.StartDate,
            entity.FinishDate,
            entity.MaxUses,
            entity.MinPurchaseAmount,
            entity.Active
        };

        entity.Name = dto.Name.Trim();
        entity.Code = normalizedCode;
        entity.DiscountKind = normalizedKind;
        // Se limpia el campo que no corresponde al tipo para respetar el CHECK de la tabla.
        entity.Percentage = normalizedKind == "P" ? dto.Percentage : null;
        entity.Amount = normalizedKind == "A" ? dto.Amount : null;
        entity.StartDate = ToUtcStart(dto.StartDate!.Value);
        entity.FinishDate = ToUtcEnd(dto.EndDate!.Value);
        entity.MaxUses = dto.MaxUses;
        entity.MinPurchaseAmount = dto.MinPurchaseAmount ?? 0m;
        entity.Active = dto.Active;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(
            "Coupons",
            "UPDATE",
            entity.Id.ToString(),
            user.GetAccountId(),
            new { entity.Name, entity.Code, entity.DiscountKind, entity.Percentage, entity.Amount,
                  entity.StartDate, entity.FinishDate, entity.MaxUses, entity.MinPurchaseAmount, entity.Active },
            previous);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var usage = await GetCouponUsageMapAsync([entity.Id], ct);
        return ServiceResult<CouponDto>.Ok(MapCoupon(entity, usage.GetValueOrDefault(entity.Id)));
    }

    /// <summary>Borrado lógico del cupón, idempotente y auditado.</summary>
    public async Task<ServiceResult<bool>> DeleteCouponAsync(int id, ClaimsPrincipal user, CancellationToken ct)
    {
        var entity = await _db.Coupons.FirstOrDefaultAsync(c => c.Id == id, ct);

        if (entity is null)
            return ServiceResult<bool>.Fail(404, "No encontrado", $"No existe un cupón con id {id}.");

        // Si ya estaba inactivo la operación es idempotente y no escribe ni audita de nuevo.
        if (!entity.Active)
            return ServiceResult<bool>.Ok(true, StatusCodes.Status204NoContent);

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        entity.Active = false;
        _audit.Log("Coupons", "DELETE", entity.Id.ToString(), user.GetAccountId(),
            new { entity.Name, entity.Code, entity.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, StatusCodes.Status204NoContent);
    }

    /// <summary>Uso de cada cupón según vw_CouponUsage (veces usado, restantes y total descontado).</summary>
    public async Task<ServiceResult<List<CouponUsageDto>>> GetCouponUsageAsync(CancellationToken ct)
    {
        var rows = await _db.VwCouponUsages
            .AsNoTracking()
            .OrderByDescending(v => v.TimesUsed)
            .ToListAsync(ct);

        var items = rows.Select(v => new CouponUsageDto
        {
            CouponId = v.CouponsId,
            Code = v.Code,
            Name = v.Name,
            StartDate = DateOnly.FromDateTime(v.StartDate),
            EndDate = DateOnly.FromDateTime(v.FinishDate),
            Active = v.Active,
            MaxUses = v.MaxUses,
            TimesUsed = v.TimesUsed ?? 0,
            UsesLeft = v.UsesLeft,
            TotalDiscounted = v.TotalDiscounted
        }).ToList();

        return ServiceResult<List<CouponUsageDto>>.Ok(items);
    }

    /// <summary>
    /// Valida un cupón antes de cobrar usando la misma regla que Shop y Pos.
    /// No es un error HTTP cuando el cupón no aplica: se responde 200 con IsValid = false y el motivo.
    /// </summary>
    public async Task<ServiceResult<CouponValidationResultDto>> ValidateCouponAsync(
        CouponValidationRequestDto dto, CancellationToken ct)
    {
        var validation = await _couponValidator.ValidateAsync(
            dto.Code, dto.PurchaseAmount, dto.PaymentMethodId, ct);

        return ServiceResult<CouponValidationResultDto>.Ok(new CouponValidationResultDto
        {
            IsValid = validation.IsValid,
            Reason = validation.Reason,
            CouponId = validation.CouponId,
            Code = validation.Code,
            DiscountAmount = validation.DiscountAmount,
            FinalAmount = validation.FinalAmount
        });
    }

    // ------------------------------------------------------------------
    // Apoyo
    // ------------------------------------------------------------------

    /// <summary>Lee el conteo de usos de los cupones indicados en una sola consulta.</summary>
    private async Task<Dictionary<int, int>> GetCouponUsageMapAsync(List<int> couponIds, CancellationToken ct)
    {
        if (couponIds.Count == 0)
            return [];

        var rows = await _db.VwCouponUsages
            .AsNoTracking()
            .Where(v => couponIds.Contains(v.CouponsId))
            .ToListAsync(ct);

        return rows.ToDictionary(v => v.CouponsId, v => v.TimesUsed ?? 0);
    }

    /// <summary>Reglas de negocio del descuento; devuelve el mensaje de error o null si es válido.</summary>
    private async Task<string?> ValidateDiscountAsync(DiscountUpsertDto dto, CancellationToken ct)
    {
        // Coherencia de fechas, igual que la restricción CK_Discounts_Dates.
        if (dto.EndDate!.Value < dto.StartDate!.Value)
            return "La fecha de fin no puede ser menor que la fecha de inicio.";

        // Rango de porcentaje, igual que la restricción CK_Discounts_Pct.
        if (dto.Percentage <= 0 || dto.Percentage > 100)
            return "El porcentaje de descuento debe estar entre 1 y 100.";

        if (dto.Targets.Count == 0)
            return "El descuento debe tener al menos un objetivo (prenda o tipo de prenda).";

        // Cada objetivo debe apuntar a una prenda o a un tipo, nunca a ambos ni a ninguno.
        foreach (var target in dto.Targets)
        {
            if (target.ClotheId.HasValue == target.ClotheTypeId.HasValue)
                return "Cada objetivo debe indicar una prenda o un tipo de prenda, nunca ambos ni ninguno.";
        }

        // No se permiten objetivos repetidos dentro del mismo descuento.
        var hasDuplicates = dto.Targets
            .GroupBy(t => new { t.ClotheId, t.ClotheTypeId })
            .Any(g => g.Count() > 1);

        if (hasDuplicates)
            return "El descuento no puede repetir el mismo objetivo.";

        // Se verifica que las referencias existan y estén activas antes de guardar.
        foreach (var target in dto.Targets)
        {
            if (target.ClotheId.HasValue)
            {
                var clotheExists = await _db.Clothes
                    .AnyAsync(c => c.Id == target.ClotheId.Value && c.Active, ct);

                if (!clotheExists)
                    return $"La prenda con id {target.ClotheId.Value} no existe o está inactiva.";
            }

            if (target.ClotheTypeId.HasValue)
            {
                var typeExists = await _db.ClotheTypes
                    .AnyAsync(t => t.Id == target.ClotheTypeId.Value && t.Active, ct);

                if (!typeExists)
                    return $"El tipo de prenda con id {target.ClotheTypeId.Value} no existe o está inactivo.";
            }
        }

        return null;
    }

    /// <summary>Reglas de negocio del cupón al crearlo o editarlo.</summary>
    private static string? ValidateCouponInput(CouponUpsertDto dto)
    {
        // Coherencia de fechas, igual que la restricción CK_Coupons_Dates.
        if (dto.EndDate!.Value < dto.StartDate!.Value)
            return "La fecha de fin no puede ser menor que la fecha de inicio.";

        var kind = NormalizeKind(dto.DiscountKind);

        // Un cupón de porcentaje exige porcentaje y no admite monto (CK_Coupons_Kind).
        if (kind == "P")
        {
            if (!dto.Percentage.HasValue || dto.Percentage.Value <= 0 || dto.Percentage.Value > 100)
                return "Un cupón de porcentaje ('P') requiere un porcentaje entre 1 y 100.";

            if (dto.Amount.HasValue)
                return "Un cupón de porcentaje ('P') no debe incluir monto.";
        }
        // Un cupón de monto exige monto y no admite porcentaje (CK_Coupons_Kind).
        else if (kind == "A")
        {
            if (!dto.Amount.HasValue || dto.Amount.Value <= 0)
                return "Un cupón de monto ('A') requiere un monto mayor que 0.";

            if (dto.Percentage.HasValue)
                return "Un cupón de monto ('A') no debe incluir porcentaje.";
        }
        else
        {
            return "El tipo de descuento del cupón debe ser 'P' o 'A'.";
        }

        return null;
    }

    /// <summary>Inicio de vigencia en UTC a las 00:00:00.</summary>
    private static DateTime ToUtcStart(DateOnly date) =>
        date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);

    /// <summary>Fin de vigencia en UTC al final del día, para que el día completo cuente.</summary>
    private static DateTime ToUtcEnd(DateOnly date) =>
        date.ToDateTime(new TimeOnly(23, 59, 59), DateTimeKind.Utc);

    /// <summary>Código de cupón normalizado: sin espacios y en mayúsculas.</summary>
    internal static string NormalizeCode(string code) => code.Trim().ToUpperInvariant();

    /// <summary>Tipo de descuento normalizado a 'P' o 'A'.</summary>
    private static string NormalizeKind(string kind) => kind.Trim().ToUpperInvariant();

    /// <summary>Traduce la entidad de descuento y sus objetivos a su DTO de salida.</summary>
    private static DiscountDto MapDiscount(Discount discount, IEnumerable<DiscountTarget> discountTargets) => new()
    {
        Id = discount.Id,
        Name = discount.Name,
        StartDate = DateOnly.FromDateTime(discount.StartDate),
        EndDate = DateOnly.FromDateTime(discount.FinishDate),
        Percentage = discount.Percentage,
        Active = discount.Active,
        Targets = discountTargets
            .OrderBy(t => t.Id)
            .Select(t => new DiscountTargetDto
            {
                ClotheId = t.ClotheId,
                ClotheTypeId = t.ClotheTypeId
            })
            .ToList()
    };

    /// <summary>Traduce la entidad de cupón a su DTO de salida, incluyendo usos acumulados.</summary>
    private static CouponDto MapCoupon(Coupon coupon, int timesUsed) => new()
    {
        Id = coupon.Id,
        Name = coupon.Name,
        Code = coupon.Code,
        DiscountKind = coupon.DiscountKind,
        Percentage = coupon.Percentage,
        Amount = coupon.Amount,
        StartDate = DateOnly.FromDateTime(coupon.StartDate),
        EndDate = DateOnly.FromDateTime(coupon.FinishDate),
        MaxUses = coupon.MaxUses,
        TimesUsed = timesUsed,
        MinPurchaseAmount = coupon.MinPurchaseAmount,
        Active = coupon.Active
    };
}
