using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;
using Pedestal.Api.Features.Purchases.Dtos;
using Pedestal.Api.Rules;

namespace Pedestal.Api.Features.Purchases;

/// <summary>
/// Feature Purchases (permisos purchase.*): proveedores persona/empresa y órdenes
/// de compra con estados DRAFT → SENT → RECEIVED, o CANCELLED.
/// </summary>
public sealed class PurchasesService
{
    private static readonly string[] CancellableStatuses = ["DRAFT", "SENT"];

    private readonly PedestalDbContext _db;
    private readonly AuditService _audit;

    public PurchasesService(PedestalDbContext db, AuditService audit)
    {
        _db = db;
        _audit = audit;
    }

    // ---------------- Proveedores ----------------

    /// <summary>Listado paginado con búsqueda por nombre, documento o RTN.</summary>
    public async Task<ServiceResult<PagedResult<SupplierListItemDto>>> GetSuppliersAsync(
        ClaimsPrincipal user, PagedQuery query, bool includeInactive = false, CancellationToken ct = default)
    {
        var suppliers = _db.Suppliers
            .AsNoTracking()
            .Include(s => s.Person)
                .ThenInclude(p => p!.Phones)
            .Include(s => s.LegalEntity)
                .ThenInclude(l => l!.Phones)
            .Where(s => includeInactive || s.Active);

        var search = query.NormalizedSearch;
        if (search is not null)
        {
            var term = search.ToLowerInvariant();
            suppliers = suppliers.Where(s =>
                (s.Person != null &&
                    ((s.Person.FirstName + " " + s.Person.FirstSurname).ToLower().Contains(term) ||
                     (s.Person.DocumentId != null && s.Person.DocumentId.ToLower().Contains(term)))) ||
                (s.LegalEntity != null &&
                    (s.LegalEntity.BusinessName.ToLower().Contains(term) ||
                     (s.LegalEntity.TaxId != null && s.LegalEntity.TaxId.ToLower().Contains(term)))));
        }

        var total = await suppliers.CountAsync(ct);

        var page = await suppliers
            .OrderBy(s => s.Id)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .ToListAsync(ct);

        // Los proveedores son globales; el alcance solo limita sus compras en el detalle.
        var items = page.Select(MapSupplierListItem).ToList();
        return ServiceResult<PagedResult<SupplierListItemDto>>.Ok(
            new PagedResult<SupplierListItemDto>(items, total, query.Page, query.PageSize));
    }

    /// <summary>Proveedores habilitados en una tienda del alcance.</summary>
    public async Task<ServiceResult<List<StoreSupplierDto>>> GetStoreSuppliersAsync(
        int? storeId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var resolvedStoreId = scope.ResolveStoreId(storeId);

        if (resolvedStoreId is null)
        {
            return ServiceResult<List<StoreSupplierDto>>.Fail(
                403, "Fuera de alcance", "Indica la tienda o usa un token con tienda asignada.");
        }

        if (!await CanUseStoreAsync(scope, resolvedStoreId.Value, ct))
        {
            return ServiceResult<List<StoreSupplierDto>>.Fail(
                403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var links = await _db.StoreSuppliers.AsNoTracking()
            .Include(link => link.Supplier)
                .ThenInclude(supplier => supplier.Person)
            .Include(link => link.Supplier)
                .ThenInclude(supplier => supplier.LegalEntity)
            .Where(link =>
                link.StoreId == resolvedStoreId.Value && link.Active && link.Supplier.Active)
            .ToListAsync(ct);

        var items = links
            .Select(link => new StoreSupplierDto
            {
                StoreId = link.StoreId,
                SupplierId = link.SupplierId,
                SupplierName = SupplierName(link.Supplier),
                SupplierType = link.Supplier.SupplierType,
                AssignedDate = link.AssignedDate
            })
            .OrderBy(item => item.SupplierName)
            .ToList();

        return ServiceResult<List<StoreSupplierDto>>.Ok(items);
    }

    /// <summary>Habilita un proveedor existente en la tienda (idempotente).</summary>
    public async Task<ServiceResult<StoreSupplierDto>> AssignSupplierToStoreAsync(
        int storeId, int supplierId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        if (!await CanUseStoreAsync(scope, storeId, ct))
        {
            return ServiceResult<StoreSupplierDto>.Fail(
                403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var supplier = await _db.Suppliers
            .Include(item => item.Person)
            .Include(item => item.LegalEntity)
            .FirstOrDefaultAsync(item => item.Id == supplierId && item.Active, ct);
        if (supplier is null)
        {
            return ServiceResult<StoreSupplierDto>.Fail(
                404, "Proveedor no encontrado", "No existe un proveedor activo con ese id.");
        }

        var now = DateTime.UtcNow;
        var link = await _db.StoreSuppliers
            .FirstOrDefaultAsync(item => item.StoreId == storeId && item.SupplierId == supplierId, ct);

        if (link is null)
        {
            link = new StoreSupplier
            {
                StoreId = storeId,
                SupplierId = supplierId,
                AssignedDate = DateOnly.FromDateTime(now),
                AssignedByEmployeeId = user.GetEmployeeId(),
                RegistrationDate = now,
                Active = true
            };
            _db.StoreSuppliers.Add(link);
        }
        else
        {
            link.Active = true;
            link.AssignedDate = DateOnly.FromDateTime(now);
            link.AssignedByEmployeeId = user.GetEmployeeId();
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(StoreSupplier), "INSERT", $"{storeId}-{supplierId}",
            user.GetAccountId(), new { StoreId = storeId, SupplierId = supplierId });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<StoreSupplierDto>.Ok(new StoreSupplierDto
        {
            StoreId = storeId,
            SupplierId = supplierId,
            SupplierName = SupplierName(supplier),
            SupplierType = supplier.SupplierType,
            AssignedDate = link.AssignedDate
        }, 201);
    }

    /// <summary>Quita un proveedor de la tienda (borrado lógico, idempotente).</summary>
    public async Task<ServiceResult<bool>> RemoveSupplierFromStoreAsync(
        int storeId, int supplierId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        if (!await CanUseStoreAsync(scope, storeId, ct))
        {
            return ServiceResult<bool>.Fail(
                403, "Fuera de alcance", "La tienda no pertenece a tu alcance.");
        }

        var link = await _db.StoreSuppliers
            .FirstOrDefaultAsync(item => item.StoreId == storeId && item.SupplierId == supplierId, ct);

        if (link is null || !link.Active)
        {
            return ServiceResult<bool>.Ok(true, 204);
        }

        link.Active = false;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(StoreSupplier), "DELETE", $"{storeId}-{supplierId}",
            user.GetAccountId(), new { StoreId = storeId, SupplierId = supplierId });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, 204);
    }

    /// <summary>Detalle con contactos, total comprado y comparación de precios por prenda.</summary>
    public async Task<ServiceResult<SupplierDetailDto>> GetSupplierByIdAsync(
        ClaimsPrincipal user, int supplierId, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var supplier = await _db.Suppliers
            .AsNoTracking()
            .Include(s => s.Person)
                .ThenInclude(p => p!.Phones)
            .Include(s => s.Person)
                .ThenInclude(p => p!.Directions)
            .Include(s => s.LegalEntity)
                .ThenInclude(l => l!.Phones)
            .Include(s => s.LegalEntity)
                .ThenInclude(l => l!.Directions)
            .FirstOrDefaultAsync(s => s.Id == supplierId && s.Active, ct);

        if (supplier is null)
            return ServiceResult<SupplierDetailDto>.Fail(404, "Proveedor no encontrado", "No existe el proveedor indicado.");

        var storeIds = await AllowedStoreIdsAsync(scope, ct);

        var purchases = _db.VwSupplierPurchases
            .AsNoTracking()
            .Where(v => v.SupplierId == supplierId);

        if (storeIds is not null)
            purchases = purchases.Where(v => storeIds.Contains(v.StoreId));

        var summary = await purchases
            .GroupBy(v => v.SupplierId)
            .Select(g => new
            {
                Total = g.Sum(v => v.TotalSpent ?? 0m),
                Orders = g.Sum(v => v.OrderCount ?? 0),
                Units = g.Sum(v => v.UnitsBought ?? 0)
            })
            .FirstOrDefaultAsync(ct);

        var prices = _db.VwSupplierPriceComparisons
            .AsNoTracking()
            .Where(v => v.SupplierId == supplierId);

        if (storeIds is not null)
            prices = prices.Where(v => storeIds.Contains(v.StoreId));

        var comparison = await prices
            .OrderBy(v => v.ClotheName)
            .Select(v => new SupplierPriceComparisonDto
            {
                ClotheId = v.ClotheId,
                ClotheName = v.ClotheName,
                AvgUnitCost = v.AvgUnitCost,
                MinUnitCost = v.MinUnitCost,
                MaxUnitCost = v.MaxUnitCost,
                UnitsBought = v.UnitsBought
            })
            .ToListAsync(ct);

        var detail = MapSupplierDetail(supplier, comparison);
        detail.TotalSpent = summary?.Total ?? 0m;
        detail.OrderCount = summary?.Orders ?? 0;
        detail.UnitsBought = summary?.Units ?? 0;

        return ServiceResult<SupplierDetailDto>.Ok(detail);
    }

    /// <summary>
    /// Crea el proveedor: tipo N crea o vincula una Person (por documento); tipo J
    /// crea una LegalEntity. Teléfono y dirección quedan en la persona o empresa.
    /// </summary>
    public async Task<ServiceResult<SupplierDetailDto>> CreateSupplierAsync(
        ClaimsPrincipal user, SupplierCreateDto dto, CancellationToken ct = default)
    {
        var accountId = user.GetAccountId();
        var supplierType = dto.SupplierType.Trim().ToUpperInvariant();

        if (supplierType is not ("N" or "J"))
            return ServiceResult<SupplierDetailDto>.Fail(400, "Tipo inválido", "SupplierType debe ser N (persona) o J (empresa).");

        if (supplierType == "N" && (string.IsNullOrWhiteSpace(dto.FirstName) || string.IsNullOrWhiteSpace(dto.FirstSurname)))
            return ServiceResult<SupplierDetailDto>.Fail(400, "Datos incompletos", "Para persona natural se requieren FirstName y FirstSurname.");

        if (supplierType == "J" && string.IsNullOrWhiteSpace(dto.BusinessName))
            return ServiceResult<SupplierDetailDto>.Fail(400, "Datos incompletos", "Para persona jurídica se requiere BusinessName.");

        var now = DateTime.UtcNow;
        var email = string.IsNullOrWhiteSpace(dto.Email) ? null : dto.Email.Trim().ToLowerInvariant();
        var phone = string.IsNullOrWhiteSpace(dto.Phone) ? null : dto.Phone.Trim();
        var direction = string.IsNullOrWhiteSpace(dto.Direction) ? null : dto.Direction.Trim();
        var city = string.IsNullOrWhiteSpace(dto.City) ? null : dto.City.Trim();

        int supplierId;
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            int? personId = null;
            int? legalEntityId = null;

            if (supplierType == "N")
            {
                var documentId = string.IsNullOrWhiteSpace(dto.DocumentId) ? null : dto.DocumentId.Trim();

                // Si ya existe la persona activa con ese documento, se vincula en vez de duplicarla.
                var person = documentId is null
                    ? null
                    : await _db.People.FirstOrDefaultAsync(p => p.DocumentId == documentId && p.Active, ct);

                if (person is null)
                {
                    person = new Person
                    {
                        DocumentId = documentId,
                        FirstName = dto.FirstName!.Trim(),
                        MiddleName = string.IsNullOrWhiteSpace(dto.MiddleName) ? null : dto.MiddleName.Trim(),
                        FirstSurname = dto.FirstSurname!.Trim(),
                        SecondSurname = string.IsNullOrWhiteSpace(dto.SecondSurname) ? null : dto.SecondSurname.Trim(),
                        Email = email,
                        RegistrationDate = now,
                        Active = true
                    };

                    _db.People.Add(person);
                    await _db.SaveChangesAsync(ct);
                }

                personId = person.Id;
            }
            else
            {
                var legalEntity = new LegalEntity
                {
                    BusinessName = dto.BusinessName!.Trim(),
                    TradeName = string.IsNullOrWhiteSpace(dto.TradeName) ? null : dto.TradeName.Trim(),
                    TaxId = string.IsNullOrWhiteSpace(dto.TaxId) ? null : dto.TaxId.Trim(),
                    Email = email,
                    RegistrationDate = now,
                    Active = true
                };

                _db.LegalEntities.Add(legalEntity);
                await _db.SaveChangesAsync(ct);
                legalEntityId = legalEntity.Id;
            }

            if (phone is not null)
            {
                _db.Phones.Add(new Phone
                {
                    PersonId = personId,
                    LegalEntityId = legalEntityId,
                    Phone1 = phone,
                    RegistrationDate = now,
                    Active = true
                });
            }

            if (direction is not null)
            {
                _db.Directions.Add(new Direction
                {
                    Direction1 = direction,
                    City = city,
                    DirectionType = "WORK",
                    IsDefault = true,
                    PersonId = personId,
                    LegalEntityId = legalEntityId,
                    RegistrationDate = now,
                    Active = true
                });
            }

            var supplier = new Supplier
            {
                SupplierType = supplierType,
                PersonId = personId,
                LegalEntityId = legalEntityId,
                RegistrationDate = now,
                Active = true
            };

            _db.Suppliers.Add(supplier);
            await _db.SaveChangesAsync(ct);
            supplierId = supplier.Id;

            _audit.Log("Supplier", "INSERT", supplier.Id.ToString(), accountId, new
            {
                supplier.SupplierType,
                supplier.PersonId,
                supplier.LegalEntityId
            });

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return await GetSupplierByIdAsync(user, supplierId, ct);
    }

    /// <summary>Actualiza los datos de contacto del proveedor; el tipo no se cambia.</summary>
    public async Task<ServiceResult<SupplierDetailDto>> UpdateSupplierAsync(
        ClaimsPrincipal user, int supplierId, SupplierCreateDto dto, CancellationToken ct = default)
    {
        var accountId = user.GetAccountId();
        var now = DateTime.UtcNow;

        var supplier = await _db.Suppliers
            .Include(s => s.Person)
                .ThenInclude(p => p!.Phones)
            .Include(s => s.Person)
                .ThenInclude(p => p!.Directions)
            .Include(s => s.LegalEntity)
                .ThenInclude(l => l!.Phones)
            .Include(s => s.LegalEntity)
                .ThenInclude(l => l!.Directions)
            .FirstOrDefaultAsync(s => s.Id == supplierId && s.Active, ct);

        if (supplier is null)
            return ServiceResult<SupplierDetailDto>.Fail(404, "Proveedor no encontrado", "No existe el proveedor indicado.");

        var email = string.IsNullOrWhiteSpace(dto.Email) ? null : dto.Email.Trim().ToLowerInvariant();

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            if (supplier.Person is not null)
            {
                var person = supplier.Person;
                person.FirstName = string.IsNullOrWhiteSpace(dto.FirstName) ? person.FirstName : dto.FirstName.Trim();
                person.MiddleName = string.IsNullOrWhiteSpace(dto.MiddleName) ? null : dto.MiddleName.Trim();
                person.FirstSurname = string.IsNullOrWhiteSpace(dto.FirstSurname) ? person.FirstSurname : dto.FirstSurname.Trim();
                person.SecondSurname = string.IsNullOrWhiteSpace(dto.SecondSurname) ? null : dto.SecondSurname.Trim();
                person.Email = email ?? person.Email;
                person.UpdatedAt = now;

                ReplacePhone(person.Phones, person.Id, null, dto.Phone, now);
                ReplaceDirection(person.Directions, person.Id, null, dto.Direction, dto.City, now);
            }
            else if (supplier.LegalEntity is not null)
            {
                var legalEntity = supplier.LegalEntity;
                legalEntity.BusinessName = string.IsNullOrWhiteSpace(dto.BusinessName) ? legalEntity.BusinessName : dto.BusinessName.Trim();
                legalEntity.TradeName = string.IsNullOrWhiteSpace(dto.TradeName) ? null : dto.TradeName.Trim();
                legalEntity.TaxId = string.IsNullOrWhiteSpace(dto.TaxId) ? null : dto.TaxId.Trim();
                legalEntity.Email = email ?? legalEntity.Email;
                legalEntity.UpdatedAt = now;

                ReplacePhone(legalEntity.Phones, null, legalEntity.Id, dto.Phone, now);
                ReplaceDirection(legalEntity.Directions, null, legalEntity.Id, dto.Direction, dto.City, now);
            }

            supplier.UpdatedAt = now;

            _audit.Log("Supplier", "UPDATE", supplier.Id.ToString(), accountId, new
            {
                dto.FirstName,
                dto.FirstSurname,
                dto.BusinessName,
                Email = email
            });

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return await GetSupplierByIdAsync(user, supplierId, ct);
    }

    /// <summary>Borrado lógico del proveedor; las órdenes históricas se conservan.</summary>
    public async Task<ServiceResult<bool>> DeleteSupplierAsync(
        ClaimsPrincipal user, int supplierId, CancellationToken ct = default)
    {
        var accountId = user.GetAccountId();

        var supplier = await _db.Suppliers.FirstOrDefaultAsync(s => s.Id == supplierId && s.Active, ct);
        if (supplier is null)
            return ServiceResult<bool>.Fail(404, "Proveedor no encontrado", "No existe el proveedor indicado.");

        var hasOpenOrders = await _db.PurchaseOrders
            .AnyAsync(o => o.SupplierId == supplierId && o.Active && o.Status != "RECEIVED" && o.Status != "CANCELLED", ct);

        if (hasOpenOrders)
            return ServiceResult<bool>.Fail(409, "Proveedor con órdenes abiertas",
                "No se puede desactivar un proveedor con órdenes en DRAFT o SENT.");

        supplier.Active = false;
        supplier.UpdatedAt = DateTime.UtcNow;

        _audit.Log("Supplier", "DELETE", supplier.Id.ToString(), accountId, new { supplier.SupplierType });

        await _db.SaveChangesAsync(ct);
        return ServiceResult<bool>.Ok(true, StatusCodes.Status204NoContent);
    }

    // ---------------- Órdenes de compra ----------------

    /// <summary>Listado paginado con filtros por estado, tienda, proveedor y rango de fechas.</summary>
    public async Task<ServiceResult<PagedResult<PurchaseOrderListItemDto>>> GetOrdersAsync(
        ClaimsPrincipal user,
        PagedQuery query,
        string? status,
        int? storeId,
        int? supplierId,
        DateOnly? from,
        DateOnly? to,
        CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        var allowedStores = await AllowedStoreIdsAsync(scope, ct);

        var orders = _db.PurchaseOrders
            .AsNoTracking()
            .Include(o => o.Supplier)
                .ThenInclude(s => s!.Person)
            .Include(o => o.Supplier)
                .ThenInclude(s => s!.LegalEntity)
            .Include(o => o.Store)
            .Where(o => o.Active);

        if (allowedStores is not null)
            orders = orders.Where(o => allowedStores.Contains(o.StoreId));

        if (!string.IsNullOrWhiteSpace(status))
        {
            var normalized = status.Trim().ToUpperInvariant();
            orders = orders.Where(o => o.Status == normalized);
        }

        if (storeId.HasValue)
            orders = orders.Where(o => o.StoreId == storeId.Value);

        if (supplierId.HasValue)
            orders = orders.Where(o => o.SupplierId == supplierId.Value);

        if (from.HasValue)
            orders = orders.Where(o => o.OrderDate >= from.Value);

        if (to.HasValue)
            orders = orders.Where(o => o.OrderDate <= to.Value);

        var search = query.NormalizedSearch;
        if (search is not null)
            orders = orders.Where(o => o.OrderNumber.Contains(search));

        var total = await orders.CountAsync(ct);

        var page = await orders
            .OrderByDescending(o => o.Id)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(o => new PurchaseOrderListItemDto
            {
                Id = o.Id,
                OrderNumber = o.OrderNumber,
                SupplierId = o.SupplierId,
                SupplierName = o.Supplier.Person != null
                    ? (o.Supplier.Person.FirstName + " " + o.Supplier.Person.FirstSurname)
                    : (o.Supplier.LegalEntity != null ? o.Supplier.LegalEntity.BusinessName : string.Empty),
                StoreId = o.StoreId,
                StoreName = o.Store.Name,
                OrderDate = o.OrderDate,
                ReceivedDate = o.ReceivedDate,
                Status = o.Status,
                Total = o.Total,
                ItemCount = o.PurchaseOrderDetails.Count
            })
            .ToListAsync(ct);

        return ServiceResult<PagedResult<PurchaseOrderListItemDto>>.Ok(
            new PagedResult<PurchaseOrderListItemDto>(page, total, query.Page, query.PageSize));
    }

    /// <summary>Detalle de la orden con sus líneas y lo ya recibido por lote.</summary>
    public async Task<ServiceResult<PurchaseOrderDetailDto>> GetOrderByIdAsync(
        ClaimsPrincipal user, int orderId, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);

        var order = await _db.PurchaseOrders
            .AsNoTracking()
            .Include(o => o.Supplier)
                .ThenInclude(s => s!.Person)
            .Include(o => o.Supplier)
                .ThenInclude(s => s!.LegalEntity)
            .Include(o => o.Store)
            .Include(o => o.Employee)
                .ThenInclude(e => e!.Person)
            .Include(o => o.PurchaseOrderDetails)
                .ThenInclude(d => d.ClotheVariant)
                    .ThenInclude(v => v.Clothe)
            .Include(o => o.PurchaseOrderDetails)
                .ThenInclude(d => d.Batches)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.Active, ct);

        if (order is null)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(404, "Orden no encontrada", "No existe la orden de compra indicada.");

        if (!await CanAccessStoreAsync(scope, order.StoreId, ct))
            return ServiceResult<PurchaseOrderDetailDto>.Fail(403, "Fuera de alcance", "La orden pertenece a una tienda fuera de tu alcance.");

        return ServiceResult<PurchaseOrderDetailDto>.Ok(MapOrderDetail(order));
    }

    /// <summary>Crea la orden en DRAFT; el total sale de las líneas, nunca del cliente.</summary>
    public async Task<ServiceResult<PurchaseOrderDetailDto>> CreateOrderAsync(
        ClaimsPrincipal user, PurchaseOrderCreateDto dto, CancellationToken ct = default)
    {
        var accountId = user.GetAccountId();
        var employeeId = user.GetEmployeeId();
        var scope = ScopeFilter.From(user);

        var store = await ResolveStoreAsync(scope, dto.StoreId, ct);
        if (store is null)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(403, "Tienda no válida",
                "No se pudo determinar una tienda activa dentro de tu alcance.");

        var supplier = await _db.Suppliers
            .FirstOrDefaultAsync(s => s.Id == dto.SupplierId && s.Active, ct);

        if (supplier is null)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(404, "Proveedor no encontrado", "No existe el proveedor indicado.");

        var linesResult = await BuildLinesAsync(dto.Lines, ct);
        if (!linesResult.IsSuccess)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(
                linesResult.StatusCode, linesResult.ErrorTitle!, linesResult.ErrorDetail!);

        var lines = linesResult.Data!;
        var now = DateTime.UtcNow;
        var orderId = 0;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            var order = new PurchaseOrder
            {
                OrderNumber = await GenerateOrderNumberAsync(store.Id, now, ct),
                SupplierId = supplier.Id,
                StoreId = store.Id,
                EmployeeId = employeeId,
                OrderDate = dto.OrderDate ?? DateOnly.FromDateTime(now),
                Status = "DRAFT",
                Total = lines.Sum(l => l.SubTotal),
                Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim(),
                RegistrationDate = now,
                Active = true
            };

            _db.PurchaseOrders.Add(order);
            await _db.SaveChangesAsync(ct);
            orderId = order.Id;

            foreach (var line in lines)
            {
                _db.PurchaseOrderDetails.Add(new PurchaseOrderDetail
                {
                    PurchaseOrderId = order.Id,
                    ClotheVariantId = line.ClotheVariantId,
                    Quantity = line.Quantity,
                    UnitCost = line.UnitCost
                });
            }

            _audit.Log("PurchaseOrder", "INSERT", order.Id.ToString(), accountId, new
            {
                order.OrderNumber,
                order.SupplierId,
                order.StoreId,
                order.Total,
                Items = lines.Count
            });

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return await GetOrderByIdAsync(user, orderId, ct);
    }

    /// <summary>Reemplaza las líneas de una orden en DRAFT y recalcula el total.</summary>
    public async Task<ServiceResult<PurchaseOrderDetailDto>> UpdateOrderAsync(
        ClaimsPrincipal user, int orderId, PurchaseOrderCreateDto dto, CancellationToken ct = default)
    {
        var accountId = user.GetAccountId();
        var scope = ScopeFilter.From(user);

        var order = await _db.PurchaseOrders
            .Include(o => o.PurchaseOrderDetails)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.Active, ct);

        if (order is null)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(404, "Orden no encontrada", "No existe la orden de compra indicada.");

        if (!await CanAccessStoreAsync(scope, order.StoreId, ct))
            return ServiceResult<PurchaseOrderDetailDto>.Fail(403, "Fuera de alcance", "La orden pertenece a una tienda fuera de tu alcance.");

        if (!string.Equals(order.Status, "DRAFT", StringComparison.OrdinalIgnoreCase))
            return ServiceResult<PurchaseOrderDetailDto>.Fail(409, "Estado inválido",
                $"Solo se puede editar una orden en DRAFT; la actual está en {order.Status}.");

        var supplier = await _db.Suppliers.FirstOrDefaultAsync(s => s.Id == dto.SupplierId && s.Active, ct);
        if (supplier is null)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(404, "Proveedor no encontrado", "No existe el proveedor indicado.");

        var linesResult = await BuildLinesAsync(dto.Lines, ct);
        if (!linesResult.IsSuccess)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(
                linesResult.StatusCode, linesResult.ErrorTitle!, linesResult.ErrorDetail!);

        var lines = linesResult.Data!;
        var now = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            order.SupplierId = supplier.Id;
            order.OrderDate = dto.OrderDate ?? order.OrderDate;
            order.Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();
            order.Total = lines.Sum(l => l.SubTotal);
            order.UpdatedAt = now;

            // Las líneas se borran primero para no chocar con la restricción única
            // (PurchaseOrder_Id, ClotheVariant_Id) al volver a insertar las mismas variantes.
            _db.PurchaseOrderDetails.RemoveRange(order.PurchaseOrderDetails);
            await _db.SaveChangesAsync(ct);

            foreach (var line in lines)
            {
                _db.PurchaseOrderDetails.Add(new PurchaseOrderDetail
                {
                    PurchaseOrderId = order.Id,
                    ClotheVariantId = line.ClotheVariantId,
                    Quantity = line.Quantity,
                    UnitCost = line.UnitCost
                });
            }

            _audit.Log("PurchaseOrder", "UPDATE", order.Id.ToString(), accountId, new
            {
                order.SupplierId,
                order.Total,
                Items = lines.Count
            });

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return await GetOrderByIdAsync(user, orderId, ct);
    }

    /// <summary>DRAFT → SENT. Cualquier otro estado devuelve 409.</summary>
    public async Task<ServiceResult<PurchaseOrderDetailDto>> SendOrderAsync(
        ClaimsPrincipal user, int orderId, CancellationToken ct = default)
    {
        var accountId = user.GetAccountId();
        var scope = ScopeFilter.From(user);

        var order = await _db.PurchaseOrders.FirstOrDefaultAsync(o => o.Id == orderId && o.Active, ct);
        if (order is null)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(404, "Orden no encontrada", "No existe la orden de compra indicada.");

        if (!await CanAccessStoreAsync(scope, order.StoreId, ct))
            return ServiceResult<PurchaseOrderDetailDto>.Fail(403, "Fuera de alcance", "La orden pertenece a una tienda fuera de tu alcance.");

        if (!string.Equals(order.Status, "DRAFT", StringComparison.OrdinalIgnoreCase))
            return ServiceResult<PurchaseOrderDetailDto>.Fail(409, "Estado inválido",
                $"Solo se puede enviar una orden en DRAFT; la actual está en {order.Status}.");

        order.Status = "SENT";
        order.UpdatedAt = DateTime.UtcNow;

        _audit.Log("PurchaseOrder", "UPDATE", order.Id.ToString(), accountId, new { order.Status }, new { Status = "DRAFT" });

        await _db.SaveChangesAsync(ct);
        return await GetOrderByIdAsync(user, orderId, ct);
    }

    /// <summary>DRAFT o SENT → CANCELLED; una orden recibida no se puede cancelar.</summary>
    public async Task<ServiceResult<PurchaseOrderDetailDto>> CancelOrderAsync(
        ClaimsPrincipal user, int orderId, CancellationToken ct = default)
    {
        var accountId = user.GetAccountId();
        var scope = ScopeFilter.From(user);

        var order = await _db.PurchaseOrders.FirstOrDefaultAsync(o => o.Id == orderId && o.Active, ct);
        if (order is null)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(404, "Orden no encontrada", "No existe la orden de compra indicada.");

        if (!await CanAccessStoreAsync(scope, order.StoreId, ct))
            return ServiceResult<PurchaseOrderDetailDto>.Fail(403, "Fuera de alcance", "La orden pertenece a una tienda fuera de tu alcance.");

        if (!CancellableStatuses.Contains(order.Status, StringComparer.OrdinalIgnoreCase))
            return ServiceResult<PurchaseOrderDetailDto>.Fail(409, "Estado inválido",
                $"Solo se puede cancelar una orden en DRAFT o SENT; la actual está en {order.Status}.");

        var previousStatus = order.Status;
        order.Status = "CANCELLED";
        order.UpdatedAt = DateTime.UtcNow;

        _audit.Log("PurchaseOrder", "UPDATE", order.Id.ToString(), accountId, new { order.Status }, new { Status = previousStatus });

        await _db.SaveChangesAsync(ct);
        return await GetOrderByIdAsync(user, orderId, ct);
    }

    /// <summary>
    /// Recepción en una transacción: un Batch por línea, stock en el cubículo indicado
    /// y StockMovement tipo IN con el lote. Solo desde SENT y con las líneas completas.
    /// </summary>
    public async Task<ServiceResult<PurchaseOrderDetailDto>> ReceiveOrderAsync(
        ClaimsPrincipal user, int orderId, ReceiveOrderDto dto, CancellationToken ct = default)
    {
        var accountId = user.GetAccountId();
        var employeeId = user.GetEmployeeId();
        var scope = ScopeFilter.From(user);

        var order = await _db.PurchaseOrders
            .Include(o => o.PurchaseOrderDetails)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.Active, ct);

        if (order is null)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(404, "Orden no encontrada", "No existe la orden de compra indicada.");

        if (!await CanAccessStoreAsync(scope, order.StoreId, ct))
            return ServiceResult<PurchaseOrderDetailDto>.Fail(403, "Fuera de alcance", "La orden pertenece a una tienda fuera de tu alcance.");

        if (!string.Equals(order.Status, "SENT", StringComparison.OrdinalIgnoreCase))
            return ServiceResult<PurchaseOrderDetailDto>.Fail(409, "Estado inválido",
                $"Solo se puede recibir una orden en SENT; la actual está en {order.Status}.");

        // Cada línea de la orden debe venir una sola vez y completa.
        if (dto.Lines.Count != order.PurchaseOrderDetails.Count)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(400, "Recepción incompleta",
                "Debe enviar una línea de recepción por cada línea de la orden.");

        if (dto.Lines.Select(l => l.PurchaseOrderDetailId).Distinct().Count() != dto.Lines.Count)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(400, "Línea duplicada",
                "Hay líneas de orden repetidas en la recepción.");

        var batches = dto.Lines.Select(l => l.BatchNumber.Trim()).ToList();
        if (batches.Distinct(StringComparer.OrdinalIgnoreCase).Count() != batches.Count)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(409, "Lote duplicado",
                "El número de lote debe ser único en la recepción.");

        var existingBatch = await _db.Batches.AnyAsync(b => batches.Contains(b.BatchNumber), ct);
        if (existingBatch)
            return ServiceResult<PurchaseOrderDetailDto>.Fail(409, "Lote duplicado", "Alguno de los números de lote ya existe.");

        var now = DateTime.UtcNow;
        var today = DateOnly.FromDateTime(now);

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            foreach (var received in dto.Lines)
            {
                var detail = order.PurchaseOrderDetails
                    .FirstOrDefault(d => d.Id == received.PurchaseOrderDetailId);

                if (detail is null)
                    return ServiceResult<PurchaseOrderDetailDto>.Fail(400, "Línea inválida",
                        $"La línea {received.PurchaseOrderDetailId} no pertenece a la orden.");

                if (received.QuantityReceived != detail.Quantity)
                    return ServiceResult<PurchaseOrderDetailDto>.Fail(400, "Cantidad inválida",
                        $"La línea {detail.Id} debe recibirse completa ({detail.Quantity} unidades).");

                // El cubículo debe existir, estar activo y pertenecer a la tienda de la orden.
                var cubicle = await _db.Cubicles
                    .Include(c => c.Rack)
                    .FirstOrDefaultAsync(c => c.Id == received.CubicleId && c.Active, ct);

                if (cubicle is null || cubicle.Rack is null || cubicle.Rack.StoreId != order.StoreId)
                    return ServiceResult<PurchaseOrderDetailDto>.Fail(400, "Cubículo inválido",
                        $"El cubículo {received.CubicleId} no pertenece a la tienda de la orden.");

                var batch = new Batch
                {
                    BatchNumber = received.BatchNumber.Trim(),
                    PurchaseOrderDetailId = detail.Id,
                    Quantity = received.QuantityReceived,
                    Stock = received.QuantityReceived,
                    ElaborationDate = received.ElaborationDate,
                    RegistrationDate = now,
                    Active = true
                };

                _db.Batches.Add(batch);
                await _db.SaveChangesAsync(ct);

                // Stock real por ubicación: se suma en el cubículo (o se crea la fila).
                var stock = await _db.ClothesInCubicles
                    .FirstOrDefaultAsync(cic => cic.CubicleId == cubicle.Id && cic.ClotheVariantId == detail.ClotheVariantId, ct);

                if (stock is null)
                {
                    _db.ClothesInCubicles.Add(new ClothesInCubicle
                    {
                        CubicleId = cubicle.Id,
                        ClotheVariantId = detail.ClotheVariantId,
                        Quantity = received.QuantityReceived,
                        UpdatedAt = now
                    });
                }
                else
                {
                    stock.Quantity += received.QuantityReceived;
                    stock.UpdatedAt = now;
                }

                _db.StockMovements.Add(new StockMovement
                {
                    ClotheVariantId = detail.ClotheVariantId,
                    ToStoreId = order.StoreId,
                    ToCubicleId = cubicle.Id,
                    BatchId = batch.Id,
                    EmployeeId = employeeId,
                    Quantity = received.QuantityReceived,
                    MovementType = "IN",
                    Reason = $"PURCHASE_{order.OrderNumber}",
                    RegistrationDate = now,
                    Active = true
                });
            }

            order.Status = "RECEIVED";
            order.ReceivedDate = today;
            order.UpdatedAt = now;

            _audit.Log("PurchaseOrder", "UPDATE", order.Id.ToString(), accountId, new
            {
                order.Status,
                order.ReceivedDate,
                Batches = batches.Count
            }, new { Status = "SENT" });

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return await GetOrderByIdAsync(user, orderId, ct);
    }

    // ---------------- Apoyo ----------------

    /// <summary>Líneas validadas y con subtotal calculado por el servidor.</summary>
    private async Task<ServiceResult<List<ValidatedLine>>> BuildLinesAsync(
        List<PurchaseOrderLineUpsertDto> lines, CancellationToken ct)
    {
        if (lines.Select(l => l.ClotheVariantId).Distinct().Count() != lines.Count)
            return ServiceResult<List<ValidatedLine>>.Fail(400, "Línea duplicada",
                "Cada variante puede aparecer una sola vez en la orden.");

        var variantIds = lines.Select(l => l.ClotheVariantId).ToList();
        var variants = await _db.ClotheVariants
            .AsNoTracking()
            .Where(v => variantIds.Contains(v.Id) && v.Active)
            .Select(v => v.Id)
            .ToListAsync(ct);

        var missing = variantIds.Except(variants).ToList();
        if (missing.Count > 0)
            return ServiceResult<List<ValidatedLine>>.Fail(404, "Variante no encontrada",
                $"No existen variantes activas con los ids: {string.Join(", ", missing)}.");

        var validated = lines
            .Select(l => new ValidatedLine(l.ClotheVariantId, l.Quantity, l.UnitCost, Math.Round(l.Quantity * l.UnitCost, 2)))
            .ToList();

        return ServiceResult<List<ValidatedLine>>.Ok(validated);
    }

    /// <summary>Store del alcance: respeta la tienda pedida si está permitida.</summary>
    private async Task<Store?> ResolveStoreAsync(ScopeFilter scope, int? requestedStoreId, CancellationToken ct)
    {
        var storeId = scope.ResolveStoreId(requestedStoreId);
        if (!storeId.HasValue)
            return null;

        var store = await _db.Stores.FirstOrDefaultAsync(s => s.Id == storeId.Value && s.Active, ct);
        if (store is null)
            return null;

        return scope.AllowsStore(store.Id, store.WorkAreaId) ? store : null;
    }

    /// <summary>Tiendas visibles para el alcance; null cuando el rol ve toda la empresa.</summary>
    private async Task<int[]?> AllowedStoreIdsAsync(ScopeFilter scope, CancellationToken ct)
    {
        if (scope.IsGlobal)
            return null;

        if (scope.Scope == DataScope.Area && scope.AreaId.HasValue)
        {
            return await _db.Stores
                .Where(s => s.Active && s.WorkAreaId == scope.AreaId.Value)
                .Select(s => s.Id)
                .ToArrayAsync(ct);
        }

        return scope.StoreId.HasValue ? [scope.StoreId.Value] : [];
    }

    private async Task<bool> CanAccessStoreAsync(ScopeFilter scope, int storeId, CancellationToken ct)
    {
        var store = await _db.Stores.AsNoTracking().FirstOrDefaultAsync(s => s.Id == storeId, ct);
        return store is not null && scope.AllowsStore(store.Id, store.WorkAreaId);
    }

    /// <summary>Número de orden único: OC-&lt;tienda&gt;-&lt;fecha&gt;-&lt;aleatorio&gt;.</summary>
    private async Task<string> GenerateOrderNumberAsync(int storeId, DateTime now, CancellationToken ct)
    {
        for (var attempt = 0; attempt < 5; attempt++)
        {
            var candidate = $"OC-{storeId}-{now:yyyyMMddHHmmss}-{Random.Shared.Next(100, 999)}";
            var exists = await _db.PurchaseOrders.AnyAsync(o => o.OrderNumber == candidate, ct);
            if (!exists)
                return candidate;
        }

        return $"OC-{storeId}-{now:yyyyMMddHHmmss}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";
    }

    private void ReplacePhone(
        IEnumerable<Phone> currentPhones, int? personId, int? legalEntityId, string? phone, DateTime now)
    {
        if (string.IsNullOrWhiteSpace(phone))
            return;

        var normalized = phone.Trim();
        var active = currentPhones.Where(p => p.Active).OrderByDescending(p => p.Id).ToList();

        // Si no cambió el número no se toca el teléfono existente.
        if (string.Equals(active.FirstOrDefault()?.Phone1, normalized, StringComparison.Ordinal))
            return;

        foreach (var old in active)
            old.Active = false;

        _db.Phones.Add(new Phone
        {
            PersonId = personId,
            LegalEntityId = legalEntityId,
            Phone1 = normalized,
            RegistrationDate = now,
            Active = true
        });
    }

    private void ReplaceDirection(
        IEnumerable<Direction> currentDirections, int? personId, int? legalEntityId,
        string? direction, string? city, DateTime now)
    {
        if (string.IsNullOrWhiteSpace(direction))
            return;

        var active = currentDirections.Where(d => d.Active).OrderByDescending(d => d.Id).FirstOrDefault();

        // Se reutiliza la dirección vigente en lugar de acumular filas.
        if (active is not null)
        {
            active.Direction1 = direction.Trim();
            active.City = string.IsNullOrWhiteSpace(city) ? active.City : city.Trim();
            return;
        }

        _db.Directions.Add(new Direction
        {
            Direction1 = direction.Trim(),
            City = string.IsNullOrWhiteSpace(city) ? null : city.Trim(),
            DirectionType = "WORK",
            IsDefault = true,
            PersonId = personId,
            LegalEntityId = legalEntityId,
            RegistrationDate = now,
            Active = true
        });
    }

    /// <summary>Valida que la tienda exista, esté activa y caiga en el alcance del token.</summary>
    private async Task<bool> CanUseStoreAsync(ScopeFilter scope, int storeId, CancellationToken ct)
    {
        var storeAreaId = await _db.Stores.AsNoTracking()
            .Where(store => store.Id == storeId && store.Active)
            .Select(store => (int?)store.WorkAreaId)
            .FirstOrDefaultAsync(ct);

        return storeAreaId.HasValue && scope.AllowsStore(storeId, storeAreaId.Value);
    }

    private static SupplierListItemDto MapSupplierListItem(Supplier supplier) => new()
    {
        Id = supplier.Id,
        SupplierType = supplier.SupplierType,
        Name = SupplierName(supplier),
        DocumentId = supplier.Person?.DocumentId ?? supplier.LegalEntity?.TaxId,
        Email = supplier.Person?.Email ?? supplier.LegalEntity?.Email,
        Phone = supplier.Person?.Phones.Where(p => p.Active).OrderByDescending(p => p.Id).FirstOrDefault()?.Phone1
                ?? supplier.LegalEntity?.Phones.Where(p => p.Active).OrderByDescending(p => p.Id).FirstOrDefault()?.Phone1,
        Active = supplier.Active
    };

    private static SupplierDetailDto MapSupplierDetail(Supplier supplier, List<SupplierPriceComparisonDto> comparison)
    {
        var direction = supplier.Person?.Directions.Where(d => d.Active).OrderByDescending(d => d.Id).FirstOrDefault()
                        ?? supplier.LegalEntity?.Directions.Where(d => d.Active).OrderByDescending(d => d.Id).FirstOrDefault();

        return new SupplierDetailDto
        {
            Id = supplier.Id,
            SupplierType = supplier.SupplierType,
            Name = SupplierName(supplier),
            FirstName = supplier.Person?.FirstName,
            MiddleName = supplier.Person?.MiddleName,
            FirstSurname = supplier.Person?.FirstSurname,
            SecondSurname = supplier.Person?.SecondSurname,
            BusinessName = supplier.LegalEntity?.BusinessName,
            TradeName = supplier.LegalEntity?.TradeName,
            DocumentId = supplier.Person?.DocumentId,
            TaxId = supplier.LegalEntity?.TaxId,
            Email = supplier.Person?.Email ?? supplier.LegalEntity?.Email,
            Phone = supplier.Person?.Phones.Where(p => p.Active).OrderByDescending(p => p.Id).FirstOrDefault()?.Phone1
                    ?? supplier.LegalEntity?.Phones.Where(p => p.Active).OrderByDescending(p => p.Id).FirstOrDefault()?.Phone1,
            Direction = direction?.Direction1,
            City = direction?.City,
            Active = supplier.Active,
            PriceComparison = comparison
        };
    }

    private static string SupplierName(Supplier supplier) =>
        supplier.Person is not null
            ? $"{supplier.Person.FirstName} {supplier.Person.FirstSurname}".Trim()
            : supplier.LegalEntity?.BusinessName ?? string.Empty;

    private static PurchaseOrderDetailDto MapOrderDetail(PurchaseOrder order) => new()
    {
        Id = order.Id,
        OrderNumber = order.OrderNumber,
        SupplierId = order.SupplierId,
        SupplierName = SupplierName(order.Supplier),
        StoreId = order.StoreId,
        StoreName = order.Store?.Name ?? string.Empty,
        EmployeeId = order.EmployeeId,
        EmployeeName = order.Employee?.Person is null
            ? null
            : $"{order.Employee.Person.FirstName} {order.Employee.Person.FirstSurname}".Trim(),
        OrderDate = order.OrderDate,
        ReceivedDate = order.ReceivedDate,
        Status = order.Status,
        Total = order.Total,
        Notes = order.Notes,
        RegistrationDate = order.RegistrationDate,
        Lines = order.PurchaseOrderDetails.Select(d => new PurchaseOrderLineDto
        {
            Id = d.Id,
            ClotheVariantId = d.ClotheVariantId,
            Sku = d.ClotheVariant?.Sku ?? string.Empty,
            ClotheName = d.ClotheVariant?.Clothe?.Name ?? string.Empty,
            Quantity = d.Quantity,
            UnitCost = d.UnitCost,
            SubTotal = d.SubTotal ?? Math.Round(d.Quantity * d.UnitCost, 2),
            ReceivedQuantity = d.Batches.Sum(b => b.Quantity)
        }).ToList()
    };

    private sealed record ValidatedLine(int ClotheVariantId, int Quantity, decimal UnitCost, decimal SubTotal);
}
