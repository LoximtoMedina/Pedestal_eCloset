using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;
using Pedestal.Api.Features.Inventory.Dtos;
using Pedestal.Api.Rules;

namespace Pedestal.Api.Features.Inventory;

/// <summary>
/// Lógica de inventario: estantes y cubículos, consulta de stock por tienda y
/// movimientos manuales (TRANSFER y ADJUST) que actualizan ClothesInCubicle.
/// </summary>
public sealed class InventoryService
{
    // Zonas permitidas por la restricción CK_Rack_Zone del esquema.
    private static readonly HashSet<string> AllowedZones =
        new(StringComparer.OrdinalIgnoreCase) { "WAREHOUSE", "POS" };

    // Motivo por defecto del ADJUST que genera una asignación directa de stock.
    private const string DefaultAdjustReason = "Ajuste manual de stock";

    private readonly PedestalDbContext _db;
    private readonly AuditService _audit;
    private readonly DatabaseProcedures _procedures;

    public InventoryService(PedestalDbContext db, AuditService audit, DatabaseProcedures procedures)
    {
        _db = db;
        _audit = audit;
        _procedures = procedures;
    }

    // ------------------------------------------------------------------
    // Estantes y cubículos
    // ------------------------------------------------------------------

    /// <summary>Árbol de estantes con sus cubículos para una tienda del alcance.</summary>
    public async Task<ServiceResult<List<RackDto>>> GetRacksAsync(
        int? storeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedStoreId = scope.ResolveStoreId(storeId);

        if (resolvedStoreId is null)
        {
            return ServiceResult<List<RackDto>>.Fail(
                403, "Fuera de alcance", "Indica la tienda o usa un token con tienda asignada.");
        }

        if (!await CanUseStoreAsync(scope, resolvedStoreId.Value, ct))
        {
            return ServiceResult<List<RackDto>>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var racks = await _db.Racks.AsNoTracking()
            .Where(rack => rack.StoreId == resolvedStoreId.Value && rack.Active)
            .OrderBy(rack => rack.Zone)
            .ThenBy(rack => rack.RackNumber)
            .Select(rack => new RackDto
            {
                Id = rack.Id,
                StoreId = rack.StoreId,
                RackNumber = rack.RackNumber,
                Zone = rack.Zone,
                Name = rack.Name,
                Description = rack.Description,
                Active = rack.Active,
                Cubicles = new List<CubicleDto>()
            })
            .ToListAsync(ct);

        // Los cubículos se cargan aparte y se cosen en memoria para no repetir filas por estante.
        var rackIds = racks.Select(rack => rack.Id).ToList();
        var cubicles = await _db.Cubicles.AsNoTracking()
            .Where(cubicle => rackIds.Contains(cubicle.RackId) && cubicle.Active)
            .OrderBy(cubicle => cubicle.CubicleNumber)
            .Select(cubicle => new
            {
                cubicle.Id,
                cubicle.RackId,
                cubicle.CubicleNumber,
                cubicle.Name,
                cubicle.Description,
                cubicle.Active,
                TotalQuantity = cubicle.ClothesInCubicles.Sum(item => item.Quantity)
            })
            .ToListAsync(ct);

        var cubiclesByRack = cubicles
            .GroupBy(cubicle => cubicle.RackId)
            .ToDictionary(group => group.Key, group => group.ToList());

        foreach (var rack in racks)
        {
            if (!cubiclesByRack.TryGetValue(rack.Id, out var rackCubicles))
            {
                continue;
            }

            rack.Cubicles = rackCubicles.Select(cubicle => new CubicleDto
            {
                Id = cubicle.Id,
                RackId = cubicle.RackId,
                CubicleNumber = cubicle.CubicleNumber,
                Name = cubicle.Name,
                Description = cubicle.Description,
                Active = cubicle.Active,
                TotalQuantity = cubicle.TotalQuantity
            }).ToList();
        }

        return ServiceResult<List<RackDto>>.Ok(racks);
    }

    /// <summary>Registra un estante nuevo en una tienda.</summary>
    public async Task<ServiceResult<RackDto>> CreateRackAsync(
        RackUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!await CanUseStoreAsync(scope, dto.StoreId, ct))
        {
            return ServiceResult<RackDto>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var zone = dto.Zone.Trim().ToUpperInvariant();
        if (!AllowedZones.Contains(zone))
        {
            return ServiceResult<RackDto>.Fail(
                400, "Zona inválida", "La zona del estante debe ser WAREHOUSE o POS.");
        }

        var rackNumber = dto.RackNumber.Trim();

        // Un estante se identifica por tienda + número.
        var duplicated = await _db.Racks.AnyAsync(rack =>
            rack.StoreId == dto.StoreId && rack.Active && rack.RackNumber == rackNumber, ct);
        if (duplicated)
        {
            return ServiceResult<RackDto>.Fail(
                409, "Estante duplicado", "Ya existe un estante activo con ese número en la tienda.");
        }

        var rack = new Rack
        {
            StoreId = dto.StoreId,
            RackNumber = rackNumber,
            Zone = zone,
            Name = string.IsNullOrWhiteSpace(dto.Name) ? null : dto.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            RegistrationDate = DateTime.UtcNow,
            Active = true
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.Racks.Add(rack);
        await _db.SaveChangesAsync(ct);

        _audit.Log(nameof(Rack), "INSERT", rack.Id.ToString(), user.GetAccountId(),
            new { rack.StoreId, rack.RackNumber, rack.Zone, rack.Name, rack.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<RackDto>.Ok(new RackDto
        {
            Id = rack.Id,
            StoreId = rack.StoreId,
            RackNumber = rack.RackNumber,
            Zone = rack.Zone,
            Name = rack.Name,
            Description = rack.Description,
            Active = rack.Active,
            Cubicles = []
        }, 201);
    }

    /// <summary>Actualiza los datos de un estante.</summary>
    public async Task<ServiceResult<RackDto>> UpdateRackAsync(
        int rackId, RackUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var rack = await _db.Racks
            .FirstOrDefaultAsync(item => item.Id == rackId && item.Active, ct);
        if (rack is null)
        {
            return ServiceResult<RackDto>.Fail(404, "Estante no encontrado", "No existe un estante activo con ese id.");
        }

        if (!await CanUseStoreAsync(scope, rack.StoreId, ct))
        {
            return ServiceResult<RackDto>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        // El estante no cambia de tienda: mover stock es un TRANSFER, no una edición.
        if (dto.StoreId != rack.StoreId)
        {
            return ServiceResult<RackDto>.Fail(
                400, "Tienda inválida", "Un estante no puede cambiar de tienda; usa un movimiento TRANSFER.");
        }

        var zone = dto.Zone.Trim().ToUpperInvariant();
        if (!AllowedZones.Contains(zone))
        {
            return ServiceResult<RackDto>.Fail(
                400, "Zona inválida", "La zona del estante debe ser WAREHOUSE o POS.");
        }

        var rackNumber = dto.RackNumber.Trim();

        var duplicated = await _db.Racks.AnyAsync(other =>
            other.Id != rackId && other.StoreId == rack.StoreId && other.Active && other.RackNumber == rackNumber, ct);
        if (duplicated)
        {
            return ServiceResult<RackDto>.Fail(
                409, "Estante duplicado", "Ya existe otro estante activo con ese número en la tienda.");
        }

        var previous = new { rack.RackNumber, rack.Zone, rack.Name };

        rack.RackNumber = rackNumber;
        rack.Zone = zone;
        rack.Name = string.IsNullOrWhiteSpace(dto.Name) ? null : dto.Name.Trim();
        rack.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(Rack), "UPDATE", rack.Id.ToString(), user.GetAccountId(),
            new { rack.RackNumber, rack.Zone, rack.Name, rack.Description }, previous);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<RackDto>.Ok(new RackDto
        {
            Id = rack.Id,
            StoreId = rack.StoreId,
            RackNumber = rack.RackNumber,
            Zone = rack.Zone,
            Name = rack.Name,
            Description = rack.Description,
            Active = rack.Active,
            Cubicles = []
        });
    }

    /// <summary>Borrado lógico del estante y de sus cubículos.</summary>
    public async Task<ServiceResult<bool>> DeactivateRackAsync(
        int rackId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var rack = await _db.Racks
            .Include(item => item.Cubicles)
            .FirstOrDefaultAsync(item => item.Id == rackId && item.Active, ct);
        if (rack is null)
        {
            return ServiceResult<bool>.Fail(404, "Estante no encontrado", "No existe un estante activo con ese id.");
        }

        if (!await CanUseStoreAsync(scope, rack.StoreId, ct))
        {
            return ServiceResult<bool>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        // Los cubículos con stock no se pueden sacar de circulación.
        var cubiclesWithStock = rack.Cubicles
            .Where(cubicle => cubicle.Active)
            .Select(cubicle => cubicle.Id)
            .ToList();

        var hasStock = await _db.ClothesInCubicles
            .AnyAsync(item => cubiclesWithStock.Contains(item.CubicleId) && item.Quantity > 0, ct);
        if (hasStock)
        {
            return ServiceResult<bool>.Fail(
                409, "Estante con stock", "Mueve o ajusta el stock del estante antes de desactivarlo.");
        }

        var now = DateTime.UtcNow;
        foreach (var cubicle in rack.Cubicles.Where(cubicle => cubicle.Active))
        {
            cubicle.Active = false;
        }

        rack.Active = false;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(Rack), "DELETE", rack.Id.ToString(), user.GetAccountId(),
            new { rack.StoreId, rack.RackNumber, rack.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, 204);
    }

    /// <summary>Agrega un cubículo a un estante existente.</summary>
    public async Task<ServiceResult<CubicleDto>> CreateCubicleAsync(
        int rackId, CubicleUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var rack = await _db.Racks
            .FirstOrDefaultAsync(item => item.Id == rackId && item.Active, ct);
        if (rack is null)
        {
            return ServiceResult<CubicleDto>.Fail(404, "Estante no encontrado", "No existe un estante activo con ese id.");
        }

        if (!await CanUseStoreAsync(scope, rack.StoreId, ct))
        {
            return ServiceResult<CubicleDto>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var cubicleNumber = dto.CubicleNumber.Trim();

        var duplicated = await _db.Cubicles.AnyAsync(cubicle =>
            cubicle.RackId == rackId && cubicle.Active && cubicle.CubicleNumber == cubicleNumber, ct);
        if (duplicated)
        {
            return ServiceResult<CubicleDto>.Fail(
                409, "Cubículo duplicado", "Ya existe un cubículo activo con ese número en el estante.");
        }

        var entity = new Cubicle
        {
            RackId = rackId,
            CubicleNumber = cubicleNumber,
            Name = string.IsNullOrWhiteSpace(dto.Name) ? null : dto.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            RegistrationDate = DateTime.UtcNow,
            Active = true
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.Cubicles.Add(entity);
        await _db.SaveChangesAsync(ct);

        _audit.Log(nameof(Cubicle), "INSERT", entity.Id.ToString(), user.GetAccountId(),
            new { entity.RackId, entity.CubicleNumber, entity.Name, entity.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<CubicleDto>.Ok(new CubicleDto
        {
            Id = entity.Id,
            RackId = entity.RackId,
            CubicleNumber = entity.CubicleNumber,
            Name = entity.Name,
            Description = entity.Description,
            Active = entity.Active,
            TotalQuantity = 0
        }, 201);
    }

    /// <summary>Actualiza los datos de un cubículo.</summary>
    public async Task<ServiceResult<CubicleDto>> UpdateCubicleAsync(
        int cubicleId, CubicleUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var cubicle = await _db.Cubicles
            .Include(item => item.Rack)
            .FirstOrDefaultAsync(item => item.Id == cubicleId && item.Active, ct);
        if (cubicle is null)
        {
            return ServiceResult<CubicleDto>.Fail(404, "Cubículo no encontrado", "No existe un cubículo activo con ese id.");
        }

        if (!await CanUseStoreAsync(scope, cubicle.Rack.StoreId, ct))
        {
            return ServiceResult<CubicleDto>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var cubicleNumber = dto.CubicleNumber.Trim();

        var duplicated = await _db.Cubicles.AnyAsync(other =>
            other.Id != cubicleId && other.RackId == cubicle.RackId && other.Active &&
            other.CubicleNumber == cubicleNumber, ct);
        if (duplicated)
        {
            return ServiceResult<CubicleDto>.Fail(
                409, "Cubículo duplicado", "Ya existe otro cubículo activo con ese número en el estante.");
        }

        var previous = new { cubicle.CubicleNumber, cubicle.Name };

        cubicle.CubicleNumber = cubicleNumber;
        cubicle.Name = string.IsNullOrWhiteSpace(dto.Name) ? null : dto.Name.Trim();
        cubicle.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(Cubicle), "UPDATE", cubicle.Id.ToString(), user.GetAccountId(),
            new { cubicle.CubicleNumber, cubicle.Name, cubicle.Description }, previous);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var totalQuantity = await _db.ClothesInCubicles
            .Where(item => item.CubicleId == cubicle.Id)
            .SumAsync(item => (int?)item.Quantity, ct) ?? 0;

        return ServiceResult<CubicleDto>.Ok(new CubicleDto
        {
            Id = cubicle.Id,
            RackId = cubicle.RackId,
            CubicleNumber = cubicle.CubicleNumber,
            Name = cubicle.Name,
            Description = cubicle.Description,
            Active = cubicle.Active,
            TotalQuantity = totalQuantity
        });
    }

    /// <summary>Borrado lógico de un cubículo vacío.</summary>
    public async Task<ServiceResult<bool>> DeactivateCubicleAsync(
        int cubicleId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var cubicle = await _db.Cubicles
            .Include(item => item.Rack)
            .FirstOrDefaultAsync(item => item.Id == cubicleId && item.Active, ct);
        if (cubicle is null)
        {
            return ServiceResult<bool>.Fail(404, "Cubículo no encontrado", "No existe un cubículo activo con ese id.");
        }

        if (!await CanUseStoreAsync(scope, cubicle.Rack.StoreId, ct))
        {
            return ServiceResult<bool>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var hasStock = await _db.ClothesInCubicles
            .AnyAsync(item => item.CubicleId == cubicleId && item.Quantity > 0, ct);
        if (hasStock)
        {
            return ServiceResult<bool>.Fail(
                409, "Cubículo con stock", "Mueve o ajusta el stock del cubículo antes de desactivarlo.");
        }

        cubicle.Active = false;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(Cubicle), "DELETE", cubicle.Id.ToString(), user.GetAccountId(),
            new { cubicle.RackId, cubicle.CubicleNumber, cubicle.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, 204);
    }

    // ------------------------------------------------------------------
    // Stock
    // ------------------------------------------------------------------

    /// <summary>
    /// Stock por variante en una tienda, con el desglose por cubículo. El
    /// agrupado se hace en memoria porque el total combina varias tablas.
    /// </summary>
    public async Task<ServiceResult<PagedResult<StockItemDto>>> GetStockAsync(
        int? storeId, PagedQuery query, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedStoreId = scope.ResolveStoreId(storeId);

        if (resolvedStoreId is null)
        {
            return ServiceResult<PagedResult<StockItemDto>>.Fail(
                403, "Fuera de alcance", "Indica la tienda o usa un token con tienda asignada.");
        }

        if (!await CanUseStoreAsync(scope, resolvedStoreId.Value, ct))
        {
            return ServiceResult<PagedResult<StockItemDto>>.Fail(
                403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var rows = await _db.ClothesInCubicles.AsNoTracking()
            .Where(item =>
                item.Cubicle.Rack.StoreId == resolvedStoreId.Value &&
                item.Cubicle.Active &&
                item.Cubicle.Rack.Active &&
                item.ClotheVariant.Active)
            .Select(item => new
            {
                item.ClotheVariantId,
                item.ClotheVariant.Sku,
                ClotheName = item.ClotheVariant.Clothe.Name,
                SizeName = item.ClotheVariant.Size.Name,
                ColorName = item.ClotheVariant.Color.Name,
                item.ClotheVariant.MinStock,
                item.CubicleId,
                CubicleNumber = item.Cubicle.Name ?? item.Cubicle.CubicleNumber,
                RackNumber = item.Cubicle.Rack.RackNumber,
                item.Quantity
            })
            .ToListAsync(ct);

        // Variantes del catálogo de la tienda, aunque todavía no tengan stock.
        var catalogClotheIds = await _db.StoreClothes.AsNoTracking()
            .Where(link => link.StoreId == resolvedStoreId.Value && link.Active)
            .Select(link => link.ClotheId)
            .ToListAsync(ct);

        var catalogVariants = catalogClotheIds.Count == 0
            ? []
            : await _db.ClotheVariants.AsNoTracking()
                .Where(variant => variant.Active && catalogClotheIds.Contains(variant.ClotheId))
                .Select(variant => new
                {
                    variant.Id,
                    variant.Sku,
                    ClotheName = variant.Clothe.Name,
                    SizeName = variant.Size.Name,
                    ColorName = variant.Color.Name,
                    variant.MinStock
                })
                .ToListAsync(ct);

        var search = query.NormalizedSearch;
        if (search is not null)
        {
            rows = rows.Where(row =>
                row.Sku.Contains(search, StringComparison.OrdinalIgnoreCase) ||
                row.ClotheName.Contains(search, StringComparison.OrdinalIgnoreCase)).ToList();

            catalogVariants = catalogVariants.Where(variant =>
                variant.Sku.Contains(search, StringComparison.OrdinalIgnoreCase) ||
                variant.ClotheName.Contains(search, StringComparison.OrdinalIgnoreCase)).ToList();
        }

        // Una fila por variante: las que tienen stock y las del catálogo todavía sin stock.
        var byVariant = rows
            .GroupBy(row => row.ClotheVariantId)
            .ToDictionary(group => group.Key, group => group.ToList());

        var variantIds = byVariant.Keys
            .Union(catalogVariants.Select(variant => variant.Id))
            .ToList();

        var allItems = variantIds
            .Select(id =>
            {
                byVariant.TryGetValue(id, out var group);
                var first = group?.FirstOrDefault();
                var catalog = catalogVariants.FirstOrDefault(variant => variant.Id == id);
                var total = group?.Sum(row => row.Quantity) ?? 0;
                var minStock = first?.MinStock ?? catalog?.MinStock ?? 0;

                return new StockItemDto
                {
                    ClotheVariantId = id,
                    Sku = first?.Sku ?? catalog?.Sku ?? string.Empty,
                    ClotheName = first?.ClotheName ?? catalog?.ClotheName ?? string.Empty,
                    SizeName = first?.SizeName ?? catalog?.SizeName ?? string.Empty,
                    ColorName = first?.ColorName ?? catalog?.ColorName ?? string.Empty,
                    TotalQuantity = total,
                    MinStock = minStock,
                    LowStock = total <= minStock,
                    Locations = group?
                        .Where(row => row.Quantity > 0)
                        .Select(row => new StockLocationDto
                        {
                            CubicleId = row.CubicleId,
                            CubicleName = row.CubicleNumber,
                            RackNumber = row.RackNumber,
                            Quantity = row.Quantity
                        })
                        .ToList() ?? []
                };
            })
            .OrderBy(item => item.ClotheName)
            .ThenBy(item => item.Sku)
            .ToList();

        var items = allItems
            .Skip(query.Skip)
            .Take(query.PageSize)
            .ToList();

        return ServiceResult<PagedResult<StockItemDto>>.Ok(
            new PagedResult<StockItemDto>(items, allItems.Count, query.Page, query.PageSize));
    }

    /// <summary>Variantes por debajo del mínimo en una tienda (usp_LowStock).</summary>
    public async Task<ServiceResult<List<LowStockItemDto>>> GetLowStockAsync(
        int? storeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedStoreId = scope.ResolveStoreId(storeId);

        if (resolvedStoreId is null)
        {
            return ServiceResult<List<LowStockItemDto>>.Fail(
                403, "Fuera de alcance", "Indica la tienda o usa un token con tienda asignada.");
        }

        if (!await CanUseStoreAsync(scope, resolvedStoreId.Value, ct))
        {
            return ServiceResult<List<LowStockItemDto>>.Fail(
                403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var rows = await _procedures.LowStockAsync(resolvedStoreId.Value, ct);

        var items = rows
            .Select(row => new LowStockItemDto
            {
                StoreId = row.StoreId,
                StoreName = row.StoreName,
                ClotheVariantId = row.ClotheVariantId,
                Sku = row.Sku,
                ClotheName = row.ClotheName,
                SizeName = row.SizeName,
                ColorName = row.ColorName,
                Quantity = row.Quantity,
                MinStock = row.MinStock
            })
            .OrderBy(item => item.StoreName)
            .ThenBy(item => item.ClotheName)
            .ToList();

        return ServiceResult<List<LowStockItemDto>>.Ok(items);
    }

    /// <summary>Faltantes de la tienda y si sus proveedores pueden surtirlos (usp_StoreShortage).</summary>
    public async Task<ServiceResult<List<ShortageItemDto>>> GetShortageAsync(
        int? storeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedStoreId = scope.ResolveStoreId(storeId);

        if (resolvedStoreId is null)
        {
            return ServiceResult<List<ShortageItemDto>>.Fail(
                403, "Fuera de alcance", "Indica la tienda o usa un token con tienda asignada.");
        }

        if (!await CanUseStoreAsync(scope, resolvedStoreId.Value, ct))
        {
            return ServiceResult<List<ShortageItemDto>>.Fail(
                403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var rows = await _procedures.StoreShortageAsync(resolvedStoreId.Value, ct);

        var items = rows
            .Select(row => new ShortageItemDto
            {
                ClotheVariantId = row.ClotheVariantId,
                Sku = row.Sku,
                ClotheName = row.ClotheName,
                MinStock = row.MinStock,
                Quantity = row.Quantity,
                Missing = row.Missing,
                SuppliersAvailable = row.SuppliersAvailable,
                Advice = row.Advice
            })
            .ToList();

        return ServiceResult<List<ShortageItemDto>>.Ok(items);
    }

    /// <summary>
    /// Pide un traspaso de stock entre dos tiendas del alcance. La solicitud queda
    /// PENDING hasta que el jefe de la tienda de origen la responda
    /// (usp_RequestStockTransfer).
    /// </summary>
    public async Task<ServiceResult<TransferResultDto>> RequestTransferAsync(
        RequestTransferDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        if (dto.FromStoreId == dto.ToStoreId)
        {
            return ServiceResult<TransferResultDto>.Fail(
                400, "Traspaso inválido", "La tienda de origen y la de destino deben ser distintas.");
        }

        if (!await CanUseStoreAsync(scope, dto.FromStoreId, ct))
        {
            return ServiceResult<TransferResultDto>.Fail(
                403, "Fuera de alcance", "La tienda de origen no pertenece a tu alcance.");
        }

        if (!await CanUseStoreAsync(scope, dto.ToStoreId, ct))
        {
            return ServiceResult<TransferResultDto>.Fail(
                403, "Fuera de alcance", "La tienda de destino no pertenece a tu alcance.");
        }

        var employeeId = await GetEmployeeIdAsync(user, ct);

        var requestId = await _procedures.RequestStockTransferAsync(
            dto.ClotheVariantId, dto.FromStoreId, dto.ToStoreId, dto.Quantity, employeeId, dto.Note, ct);

        if (requestId is null)
        {
            return ServiceResult<TransferResultDto>.Fail(
                400, "Traspaso inválido",
                "Revisá la cantidad (mayor que cero), las tiendas (distintas y existentes) y la variante.");
        }

        _audit.Log("StockTransferRequest", "INSERT", requestId.Value.ToString(), user.GetAccountId(), new
        {
            dto.ClotheVariantId,
            dto.FromStoreId,
            dto.ToStoreId,
            dto.Quantity,
            dto.Note
        });

        return ServiceResult<TransferResultDto>.Ok(new TransferResultDto
        {
            RequestId = requestId.Value,
            Status = "PENDING",
            Message = "Solicitud registrada; queda pendiente de aprobación."
        }, 201);
    }

    /// <summary>
    /// Tablero de traspasos de una tienda: lo que la tienda pidió a otras tiendas
    /// (Outgoing) y lo que otras tiendas le pidieron (Incoming), con su estado.
    /// </summary>
    public async Task<ServiceResult<TransferBoardDto>> GetTransfersAsync(
        int? storeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedStoreId = scope.ResolveStoreId(storeId);

        if (resolvedStoreId is null)
        {
            return ServiceResult<TransferBoardDto>.Fail(
                403, "Fuera de alcance", "Indica la tienda o usa un token con tienda asignada.");
        }

        if (!await CanUseStoreAsync(scope, resolvedStoreId.Value, ct))
        {
            return ServiceResult<TransferBoardDto>.Fail(
                403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var storeName = await _db.Stores.AsNoTracking()
            .Where(store => store.Id == resolvedStoreId.Value)
            .Select(store => store.Name)
            .FirstOrDefaultAsync(ct) ?? string.Empty;

        // Solicitudes en las que la tienda participa como origen o como destino.
        var requests = await _db.StockTransferRequests.AsNoTracking()
            .Where(request =>
                request.Active &&
                (request.FromStoreId == resolvedStoreId.Value || request.ToStoreId == resolvedStoreId.Value))
            .OrderByDescending(request => request.RequestedAt)
            .Select(request => new TransferListItemDto
            {
                Id = request.Id,
                RequestNumber = request.RequestNumber,
                ClotheVariantId = request.ClotheVariantId,
                Sku = request.ClotheVariant.Sku,
                ClotheName = request.ClotheVariant.Clothe.Name,
                SizeName = request.ClotheVariant.Size.Name,
                ColorName = request.ClotheVariant.Color.Name,
                Quantity = request.Quantity,
                FromStoreId = request.FromStoreId,
                FromStoreName = request.FromStore.Name,
                ToStoreId = request.ToStoreId,
                ToStoreName = request.ToStore.Name,
                Status = request.Status,
                RequestNote = request.RequestNote,
                ResponseNote = request.ResponseNote,
                RequestedAt = request.RequestedAt,
                RespondedAt = request.RespondedAt
            })
            .ToListAsync(ct);

        // La tienda pide cuando es el destino; atiende cuando es el origen.
        var outgoing = requests
            .Where(row => row.ToStoreId == resolvedStoreId.Value)
            .ToList();
        var incoming = requests
            .Where(row => row.FromStoreId == resolvedStoreId.Value)
            .ToList();

        return ServiceResult<TransferBoardDto>.Ok(new TransferBoardDto
        {
            StoreId = resolvedStoreId.Value,
            StoreName = storeName,
            Outgoing = outgoing,
            Incoming = incoming
        });
    }

    /// <summary>
    /// Aprueba (mueve el stock y deja el movimiento TRANSFER) o rechaza una
    /// solicitud pendiente (usp_RespondStockTransfer).
    /// </summary>
    public async Task<ServiceResult<TransferResultDto>> RespondTransferAsync(
        int requestId, RespondTransferDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var details = await _procedures.StockTransferDetailsAsync(requestId, ct);

        if (details is null)
        {
            return ServiceResult<TransferResultDto>.Fail(
                404, "Solicitud no encontrada", "No existe un traspaso con ese identificador.");
        }

        var scope = ScopeFilter.From(user);

        if (!await CanUseStoreAsync(scope, details.Value.FromStoreId, ct)
            && !await CanUseStoreAsync(scope, details.Value.ToStoreId, ct))
        {
            return ServiceResult<TransferResultDto>.Fail(
                403, "Fuera de alcance", "Ninguna de las tiendas del traspaso pertenece a tu alcance.");
        }

        var employeeId = await GetEmployeeIdAsync(user, ct);
        var code = await _procedures.RespondStockTransferAsync(requestId, dto.Accept, employeeId, dto.Note, ct);

        switch (code)
        {
            case DatabaseProcedures.TransferApproved:
                _audit.Log("StockTransferRequest", "UPDATE", requestId.ToString(), user.GetAccountId(), new
                {
                    Status = "APPROVED",
                    dto.Note
                });

                return ServiceResult<TransferResultDto>.Ok(new TransferResultDto
                {
                    RequestId = requestId,
                    Status = "APPROVED",
                    Message = "Traspaso aprobado: el stock ya está en la tienda de destino."
                });

            case DatabaseProcedures.TransferRejected:
                _audit.Log("StockTransferRequest", "UPDATE", requestId.ToString(), user.GetAccountId(), new
                {
                    Status = "REJECTED",
                    dto.Note
                });

                return ServiceResult<TransferResultDto>.Ok(new TransferResultDto
                {
                    RequestId = requestId,
                    Status = "REJECTED",
                    Message = "Traspaso rechazado."
                });

            case DatabaseProcedures.TransferAlreadyResolved:
                return ServiceResult<TransferResultDto>.Fail(
                    409, "Solicitud ya resuelta", $"El traspaso ya está en estado {details.Value.Status}.");

            case DatabaseProcedures.TransferInsufficientStock:
                return ServiceResult<TransferResultDto>.Fail(
                    409, "Stock insuficiente", "La tienda de origen ya no tiene las unidades pedidas.");

            case DatabaseProcedures.TransferWithoutDestination:
                return ServiceResult<TransferResultDto>.Fail(
                    409, "Tienda sin ubicaciones", "La tienda de destino no tiene cubículos donde recibir el stock.");

            default:
                return ServiceResult<TransferResultDto>.Fail(
                    404, "Solicitud no encontrada", "No existe un traspaso con ese identificador.");
        }
    }

    /// <summary>Fija la cantidad de una variante en un cubículo y registra el ADJUST del cambio.</summary>
    public async Task<ServiceResult<StockLocationDto>> AssignStockAsync(
        StockAssignDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var cubicle = await _db.Cubicles.AsNoTracking()
            .Where(item => item.Id == dto.CubicleId && item.Active)
            .Select(item => new { item.Id, item.CubicleNumber, item.Name, item.Rack.StoreId, item.Rack.RackNumber })
            .FirstOrDefaultAsync(ct);
        if (cubicle is null)
        {
            return ServiceResult<StockLocationDto>.Fail(404, "Cubículo no encontrado", "No existe un cubículo activo con ese id.");
        }

        if (!await CanUseStoreAsync(scope, cubicle.StoreId, ct))
        {
            return ServiceResult<StockLocationDto>.Fail(403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var variantExists = await _db.ClotheVariants
            .AnyAsync(variant => variant.Id == dto.ClotheVariantId && variant.Active, ct);
        if (!variantExists)
        {
            return ServiceResult<StockLocationDto>.Fail(
                404, "Variante no encontrada", "No existe una variante activa con ese id.");
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        var row = await _db.ClothesInCubicles
            .FindAsync([dto.CubicleId, dto.ClotheVariantId], ct);

        var previousQuantity = row?.Quantity ?? 0;
        var now = DateTime.UtcNow;

        if (row is null)
        {
            row = new ClothesInCubicle
            {
                CubicleId = dto.CubicleId,
                ClotheVariantId = dto.ClotheVariantId,
                Quantity = dto.Quantity,
                UpdatedAt = now
            };
            _db.ClothesInCubicles.Add(row);
        }
        else
        {
            row.Quantity = dto.Quantity;
            row.UpdatedAt = now;
        }

        // El ajuste se registra además como movimiento ADJUST, no solo como auditoría.
        var difference = dto.Quantity - previousQuantity;
        if (difference != 0)
        {
            _db.StockMovements.Add(new StockMovement
            {
                MovementType = "ADJUST",
                ClotheVariantId = dto.ClotheVariantId,
                Quantity = Math.Abs(difference),
                FromStoreId = difference < 0 ? cubicle.StoreId : null,
                FromCubicleId = difference < 0 ? dto.CubicleId : null,
                ToStoreId = difference > 0 ? cubicle.StoreId : null,
                ToCubicleId = difference > 0 ? dto.CubicleId : null,
                Reason = string.IsNullOrWhiteSpace(dto.Reason) ? DefaultAdjustReason : dto.Reason.Trim(),
                EmployeeId = user.GetEmployeeId(),
                RegistrationDate = now,
                Active = true
            });
        }

        _audit.Log(
            nameof(ClothesInCubicle),
            "UPDATE",
            $"{dto.CubicleId}-{dto.ClotheVariantId}",
            user.GetAccountId(),
            new { dto.CubicleId, dto.ClotheVariantId, Quantity = dto.Quantity, Difference = difference },
            new { Quantity = previousQuantity });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<StockLocationDto>.Ok(new StockLocationDto
        {
            CubicleId = cubicle.Id,
            CubicleName = cubicle.Name ?? cubicle.CubicleNumber,
            RackNumber = cubicle.RackNumber,
            Quantity = row.Quantity
        });
    }

    // ------------------------------------------------------------------
    // Movimientos
    // ------------------------------------------------------------------

    /// <summary>Historial paginado de movimientos de una tienda.</summary>
    public async Task<ServiceResult<PagedResult<StockMovementDto>>> GetMovementsAsync(
        int? storeId, int? clotheVariantId, string? movementType, DateTime? from, DateTime? to,
        PagedQuery query, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedStoreId = scope.ResolveStoreId(storeId);

        if (resolvedStoreId is null)
        {
            return ServiceResult<PagedResult<StockMovementDto>>.Fail(
                403, "Fuera de alcance", "Indica la tienda o usa un token con tienda asignada.");
        }

        if (!await CanUseStoreAsync(scope, resolvedStoreId.Value, ct))
        {
            return ServiceResult<PagedResult<StockMovementDto>>.Fail(
                403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var movementsQuery = _db.StockMovements.AsNoTracking()
            .Where(movement =>
                movement.Active &&
                (movement.FromStoreId == resolvedStoreId.Value || movement.ToStoreId == resolvedStoreId.Value));

        if (clotheVariantId.HasValue)
        {
            movementsQuery = movementsQuery.Where(movement => movement.ClotheVariantId == clotheVariantId.Value);
        }

        if (!string.IsNullOrWhiteSpace(movementType))
        {
            var type = movementType.Trim().ToUpperInvariant();
            movementsQuery = movementsQuery.Where(movement => movement.MovementType == type);
        }

        if (from.HasValue)
        {
            movementsQuery = movementsQuery.Where(movement => movement.RegistrationDate >= from.Value);
        }

        if (to.HasValue)
        {
            movementsQuery = movementsQuery.Where(movement => movement.RegistrationDate <= to.Value);
        }

        var total = await movementsQuery.CountAsync(ct);

        var items = await movementsQuery
            .OrderByDescending(movement => movement.RegistrationDate)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(movement => new StockMovementDto
            {
                Id = movement.Id,
                MovementType = movement.MovementType,
                ClotheVariantId = movement.ClotheVariantId,
                Sku = movement.ClotheVariant.Sku,
                ClotheName = movement.ClotheVariant.Clothe.Name,
                Quantity = movement.Quantity,
                FromCubicleId = movement.FromCubicleId,
                FromCubicleName = movement.FromCubicle != null
                    ? movement.FromCubicle.Name ?? movement.FromCubicle.CubicleNumber
                    : null,
                ToCubicleId = movement.ToCubicleId,
                ToCubicleName = movement.ToCubicle != null
                    ? movement.ToCubicle.Name ?? movement.ToCubicle.CubicleNumber
                    : null,
                Reason = movement.Reason,
                EmployeeId = movement.EmployeeId,
                EmployeeName = movement.Employee != null
                    ? movement.Employee.Person.FirstName + " " + movement.Employee.Person.FirstSurname
                    : null,
                RegistrationDate = movement.RegistrationDate
            })
            .ToListAsync(ct);

        return ServiceResult<PagedResult<StockMovementDto>>.Ok(
            new PagedResult<StockMovementDto>(items, total, query.Page, query.PageSize));
    }

    /// <summary>
    /// Registra un movimiento manual. TRANSFER mueve unidades entre cubículos y
    /// ADJUST registra una entrada o una merma; ambos actualizan el stock en la
    /// misma transacción y nunca dejan cantidades negativas.
    /// </summary>
    public async Task<ServiceResult<StockMovementDto>> CreateMovementAsync(
        CreateMovementDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var type = dto.MovementType.Trim().ToUpperInvariant();

        // Solo estos dos tipos se crean a mano; OUT lo genera la venta e IN la compra.
        if (type is not ("TRANSFER" or "ADJUST"))
        {
            return ServiceResult<StockMovementDto>.Fail(
                400, "Tipo de movimiento inválido", "Los movimientos manuales solo pueden ser TRANSFER o ADJUST.");
        }

        var variant = await _db.ClotheVariants.AsNoTracking()
            .Where(item => item.Id == dto.ClotheVariantId && item.Active)
            .Select(item => new { item.Id, item.Sku, ClotheName = item.Clothe.Name })
            .FirstOrDefaultAsync(ct);
        if (variant is null)
        {
            return ServiceResult<StockMovementDto>.Fail(
                404, "Variante no encontrada", "No existe una variante activa con ese id.");
        }

        var fromCubicle = dto.FromCubicleId.HasValue
            ? await LoadCubicleContextAsync(dto.FromCubicleId.Value, ct)
            : null;
        var toCubicle = dto.ToCubicleId.HasValue
            ? await LoadCubicleContextAsync(dto.ToCubicleId.Value, ct)
            : null;

        if ((dto.FromCubicleId.HasValue && fromCubicle is null) || (dto.ToCubicleId.HasValue && toCubicle is null))
        {
            return ServiceResult<StockMovementDto>.Fail(
                404, "Cubículo no encontrado", "Alguno de los cubículos indicados no existe o está inactivo.");
        }

        // Validación de alcance sobre cada tienda involucrada.
        foreach (var storeId in new[] { fromCubicle?.StoreId, toCubicle?.StoreId }
                     .Where(id => id.HasValue).Select(id => id!.Value).Distinct())
        {
            if (!await CanUseStoreAsync(scope, storeId, ct))
            {
                return ServiceResult<StockMovementDto>.Fail(
                    403, "Fuera de alcance", "Alguna de las tiendas del movimiento no pertenece a tu alcance.");
            }
        }

        // Un TRANSFER necesita origen y destino distintos.
        if (type == "TRANSFER")
        {
            if (fromCubicle is null || toCubicle is null)
            {
                return ServiceResult<StockMovementDto>.Fail(
                    400, "Movimiento incompleto", "Un TRANSFER necesita cubículo de origen y de destino.");
            }

            if (fromCubicle.Id == toCubicle.Id)
            {
                return ServiceResult<StockMovementDto>.Fail(
                    400, "Movimiento inválido", "El origen y el destino deben ser cubículos distintos.");
            }
        }

        // Un ADJUST se hace de un solo lado: salida (merma) o entrada.
        if (type == "ADJUST")
        {
            if ((fromCubicle is null) == (toCubicle is null))
            {
                return ServiceResult<StockMovementDto>.Fail(
                    400, "Movimiento incompleto", "Un ADJUST debe indicar solo el cubículo de origen (merma) o el de destino (entrada).");
            }

            if (fromCubicle is not null && string.IsNullOrWhiteSpace(dto.Reason))
            {
                return ServiceResult<StockMovementDto>.Fail(
                    400, "Motivo requerido", "Para registrar una merma hay que indicar el motivo.");
            }
        }

        var now = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        // Salida: se descuenta del cubículo de origen y se rechaza si no alcanza.
        if (fromCubicle is not null)
        {
            var source = await _db.ClothesInCubicles
                .FindAsync([fromCubicle.Id, dto.ClotheVariantId], ct);

            if (source is null || source.Quantity < dto.Quantity)
            {
                return ServiceResult<StockMovementDto>.Fail(
                    409, "Stock insuficiente",
                    $"El cubículo de origen solo tiene {source?.Quantity ?? 0} unidad(es) de la variante.");
            }

            source.Quantity -= dto.Quantity;
            source.UpdatedAt = now;
        }

        // Entrada: se suma al cubículo de destino, creando la fila si hace falta.
        if (toCubicle is not null)
        {
            var target = await _db.ClothesInCubicles
                .FindAsync([toCubicle.Id, dto.ClotheVariantId], ct);

            if (target is null)
            {
                _db.ClothesInCubicles.Add(new ClothesInCubicle
                {
                    CubicleId = toCubicle.Id,
                    ClotheVariantId = dto.ClotheVariantId,
                    Quantity = dto.Quantity,
                    UpdatedAt = now
                });
            }
            else
            {
                target.Quantity += dto.Quantity;
                target.UpdatedAt = now;
            }
        }

        var movement = new StockMovement
        {
            MovementType = type,
            ClotheVariantId = dto.ClotheVariantId,
            Quantity = dto.Quantity,
            FromStoreId = fromCubicle?.StoreId,
            FromCubicleId = fromCubicle?.Id,
            ToStoreId = toCubicle?.StoreId,
            ToCubicleId = toCubicle?.Id,
            Reason = string.IsNullOrWhiteSpace(dto.Reason) ? null : dto.Reason.Trim(),
            EmployeeId = user.GetEmployeeId(),
            RegistrationDate = now,
            Active = true
        };

        _db.StockMovements.Add(movement);
        await _db.SaveChangesAsync(ct);

        _audit.Log(nameof(StockMovement), "INSERT", movement.Id.ToString(), user.GetAccountId(), new
        {
            movement.MovementType,
            movement.ClotheVariantId,
            movement.Quantity,
            movement.FromCubicleId,
            movement.ToCubicleId,
            movement.Reason
        });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<StockMovementDto>.Ok(new StockMovementDto
        {
            Id = movement.Id,
            MovementType = movement.MovementType,
            ClotheVariantId = movement.ClotheVariantId,
            Sku = variant.Sku,
            ClotheName = variant.ClotheName,
            Quantity = movement.Quantity,
            FromCubicleId = movement.FromCubicleId,
            FromCubicleName = fromCubicle is null ? null : fromCubicle.Name ?? fromCubicle.Number,
            ToCubicleId = movement.ToCubicleId,
            ToCubicleName = toCubicle is null ? null : toCubicle.Name ?? toCubicle.Number,
            Reason = movement.Reason,
            EmployeeId = movement.EmployeeId,
            RegistrationDate = movement.RegistrationDate
        }, 201);
    }

    // ------------------------------------------------------------------
    // Apoyo
    // ------------------------------------------------------------------

    /// <summary>Datos mínimos de un cubículo activo (con la tienda de su estante).</summary>
    private async Task<CubicleContext?> LoadCubicleContextAsync(int cubicleId, CancellationToken ct) =>
        await _db.Cubicles.AsNoTracking()
            .Where(cubicle => cubicle.Id == cubicleId && cubicle.Active && cubicle.Rack.Active)
            .Select(cubicle => new CubicleContext(
                cubicle.Id,
                cubicle.Rack.StoreId,
                cubicle.CubicleNumber,
                cubicle.Name))
            .FirstOrDefaultAsync(ct);

    /// <summary>Comprueba que la tienda esté activa y dentro del alcance del token.</summary>
    /// <summary>Empleado de la cuenta del token (null si la cuenta no es personal de tienda).</summary>
    private async Task<int?> GetEmployeeIdAsync(ClaimsPrincipal user, CancellationToken ct)
    {
        // El token ya trae el empleado cuando la cuenta pertenece a la planilla.
        if (user.GetEmployeeId() is int claimEmployeeId)
        {
            return claimEmployeeId;
        }

        var accountId = user.GetAccountId();
        if (!accountId.HasValue)
        {
            return null;
        }

        var personId = await _db.Accounts.AsNoTracking()
            .Where(account => account.Id == accountId.Value)
            .Select(account => (int?)account.PersonId)
            .FirstOrDefaultAsync(ct);

        if (!personId.HasValue)
        {
            return null;
        }

        return await _db.Employees.AsNoTracking()
            .Where(employee => employee.PersonId == personId.Value && employee.Active)
            .Select(employee => (int?)employee.Id)
            .FirstOrDefaultAsync(ct);
    }

    private async Task<bool> CanUseStoreAsync(ScopeFilter scope, int storeId, CancellationToken ct)
    {
        var storeAreaId = await _db.Stores.AsNoTracking()
            .Where(store => store.Id == storeId && store.Active)
            .Select(store => (int?)store.WorkAreaId)
            .FirstOrDefaultAsync(ct);

        return storeAreaId.HasValue && scope.AllowsStore(storeId, storeAreaId.Value);
    }

    /// <summary>Cubículo reducido al contexto que necesita la validación de movimientos.</summary>
    private sealed record CubicleContext(int Id, int StoreId, string Number, string? Name);
}
