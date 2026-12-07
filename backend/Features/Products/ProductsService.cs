using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;
using Pedestal.Api.Features.Products.Dtos;
using Pedestal.Api.Rules;

namespace Pedestal.Api.Features.Products;

/// <summary>
/// CRUD de prendas y sus variantes (Clothe y ClotheVariant) para el panel de
/// administración. El controlador solo valida el DTO y traduce el resultado.
/// </summary>
public sealed class ProductsService
{
    private readonly PedestalDbContext _db;
    private readonly AuditService _audit;

    public ProductsService(PedestalDbContext db, AuditService audit)
    {
        _db = db;
        _audit = audit;
    }

    // ------------------------------------------------------------------
    // Catálogos y consultas
    // ------------------------------------------------------------------

    /// <summary>Tipos de prenda, tallas y colores activos para los formularios.</summary>
    public async Task<ServiceResult<ProductCatalogsDto>> GetCatalogsAsync(CancellationToken ct = default)
    {
        var catalogs = new ProductCatalogsDto
        {
            Types = await _db.ClotheTypes.AsNoTracking()
                .Where(type => type.Active)
                .OrderBy(type => type.Name)
                .Select(type => new CatalogOptionDto { Id = type.Id, Name = type.Name })
                .ToListAsync(ct),

            Sizes = await _db.Sizes.AsNoTracking()
                .Where(size => size.Active)
                .OrderBy(size => size.SortOrder)
                .Select(size => new CatalogOptionDto { Id = size.Id, Name = size.Name })
                .ToListAsync(ct),

            Colors = await _db.Colors.AsNoTracking()
                .Where(color => color.Active)
                .OrderBy(color => color.Name)
                .Select(color => new CatalogOptionDto { Id = color.Id, Name = color.Name })
                .ToListAsync(ct)
        };

        return ServiceResult<ProductCatalogsDto>.Ok(catalogs);
    }

    /// <summary>Listado paginado de prendas con su tipo y la cantidad de variantes.</summary>
    public async Task<ServiceResult<PagedResult<ProductListItemDto>>> GetProductsAsync(
        PagedQuery query, bool includeInactive, CancellationToken ct = default)
    {
        var productsQuery = _db.Clothes.AsNoTracking();

        if (!includeInactive)
        {
            productsQuery = productsQuery.Where(clothe => clothe.Active);
        }

        var search = query.NormalizedSearch;
        if (search is not null)
        {
            productsQuery = productsQuery.Where(clothe =>
                clothe.Name.Contains(search) ||
                (clothe.Brand != null && clothe.Brand.Contains(search)));
        }

        var total = await productsQuery.CountAsync(ct);

        var items = await productsQuery
            .OrderBy(clothe => clothe.Name)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(clothe => new ProductListItemDto
            {
                Id = clothe.Id,
                Name = clothe.Name,
                Brand = clothe.Brand,
                ClotheTypeId = clothe.ClotheTypeId,
                ClotheTypeName = clothe.ClotheType.Name,
                BasePrice = clothe.BasePrice,
                ImageFileId = clothe.ImageFileId,
                VariantCount = clothe.ClotheVariants.Count(variant => variant.Active),
                Active = clothe.Active,
                RegistrationDate = clothe.RegistrationDate
            })
            .ToListAsync(ct);

        return ServiceResult<PagedResult<ProductListItemDto>>.Ok(
            new PagedResult<ProductListItemDto>(items, total, query.Page, query.PageSize));
    }

    /// <summary>Detalle de una prenda con todas sus variantes activas.</summary>
    public async Task<ServiceResult<ProductDetailDto>> GetProductAsync(int productId, CancellationToken ct = default)
    {
        var product = await _db.Clothes.AsNoTracking()
            .Where(clothe => clothe.Id == productId)
            .Select(clothe => new ProductDetailDto
            {
                Id = clothe.Id,
                Name = clothe.Name,
                Brand = clothe.Brand,
                Description = clothe.Description,
                ClotheTypeId = clothe.ClotheTypeId,
                ClotheTypeName = clothe.ClotheType.Name,
                BasePrice = clothe.BasePrice,
                ImageFileId = clothe.ImageFileId,
                Active = clothe.Active,
                RegistrationDate = clothe.RegistrationDate,
                UpdatedAt = clothe.UpdatedAt,
                Variants = clothe.ClotheVariants
                    .Where(variant => variant.Active)
                    .OrderBy(variant => variant.Size.SortOrder)
                    .ThenBy(variant => variant.Color.Name)
                    .Select(variant => new ProductVariantDto
                    {
                        Id = variant.Id,
                        SizeId = variant.SizeId,
                        SizeName = variant.Size.Name,
                        ColorId = variant.ColorId,
                        ColorName = variant.Color.Name,
                        Sku = variant.Sku,
                        PriceOverride = variant.PriceOverride,
                        MinStock = variant.MinStock,
                        Active = variant.Active
                    })
                    .ToList()
            })
            .FirstOrDefaultAsync(ct);

        if (product is null)
        {
            return ServiceResult<ProductDetailDto>.Fail(
                404, "Producto no encontrado", "No existe una prenda con ese id.");
        }

        return ServiceResult<ProductDetailDto>.Ok(product);
    }

    // ------------------------------------------------------------------
    // Prendas
    // ------------------------------------------------------------------

    /// <summary>Registra una prenda nueva; el nombre no se repite entre las activas.</summary>
    public async Task<ServiceResult<ProductDetailDto>> CreateProductAsync(
        ProductUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<ProductDetailDto>.Fail(
                403, "Fuera de alcance", "Solo los roles globales administran el catálogo de productos.");
        }

        var type = await _db.ClotheTypes.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == dto.ClotheTypeId && item.Active, ct);
        if (type is null)
        {
            return ServiceResult<ProductDetailDto>.Fail(
                404, "Tipo no encontrado", "El tipo de prenda indicado no existe o está inactivo.");
        }

        var name = dto.Name.Trim();

        var duplicated = await _db.Clothes.AnyAsync(clothe => clothe.Name == name, ct);
        if (duplicated)
        {
            return ServiceResult<ProductDetailDto>.Fail(
                409, "Producto duplicado", "Ya existe una prenda con ese nombre.");
        }

        var clothe = new Clothe
        {
            Name = name,
            ClotheTypeId = type.Id,
            Brand = string.IsNullOrWhiteSpace(dto.Brand) ? null : dto.Brand.Trim(),
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            BasePrice = dto.BasePrice,
            ImageFileId = string.IsNullOrWhiteSpace(dto.ImageFileId) ? null : dto.ImageFileId.Trim(),
            RegistrationDate = DateTime.UtcNow,
            Active = true
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.Clothes.Add(clothe);
        await _db.SaveChangesAsync(ct);

        // La auditoría necesita el Id que acaba de asignar la base de datos.
        _audit.Log(
            nameof(Clothe),
            "INSERT",
            clothe.Id.ToString(),
            user.GetAccountId(),
            new { clothe.Name, clothe.Brand, clothe.ClotheTypeId, clothe.BasePrice, clothe.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return await GetProductAsync(clothe.Id, ct);
    }

    /// <summary>Actualiza los datos de una prenda existente.</summary>
    public async Task<ServiceResult<ProductDetailDto>> UpdateProductAsync(
        int productId, ProductUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<ProductDetailDto>.Fail(
                403, "Fuera de alcance", "Solo los roles globales administran el catálogo de productos.");
        }

        var clothe = await _db.Clothes
            .FirstOrDefaultAsync(item => item.Id == productId, ct);
        if (clothe is null)
        {
            return ServiceResult<ProductDetailDto>.Fail(
                404, "Producto no encontrado", "No existe una prenda con ese id.");
        }

        var type = await _db.ClotheTypes.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == dto.ClotheTypeId && item.Active, ct);
        if (type is null)
        {
            return ServiceResult<ProductDetailDto>.Fail(
                404, "Tipo no encontrado", "El tipo de prenda indicado no existe o está inactivo.");
        }

        var name = dto.Name.Trim();

        var duplicated = await _db.Clothes
            .AnyAsync(other => other.Id != productId && other.Name == name, ct);
        if (duplicated)
        {
            return ServiceResult<ProductDetailDto>.Fail(
                409, "Producto duplicado", "Ya existe otra prenda con ese nombre.");
        }

        var previous = new { clothe.Name, clothe.Brand, clothe.ClotheTypeId, clothe.BasePrice };

        clothe.Name = name;
        clothe.ClotheTypeId = type.Id;
        clothe.Brand = string.IsNullOrWhiteSpace(dto.Brand) ? null : dto.Brand.Trim();
        clothe.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        clothe.BasePrice = dto.BasePrice;
        clothe.ImageFileId = string.IsNullOrWhiteSpace(dto.ImageFileId) ? null : dto.ImageFileId.Trim();
        clothe.UpdatedAt = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(
            nameof(Clothe),
            "UPDATE",
            clothe.Id.ToString(),
            user.GetAccountId(),
            new { clothe.Name, clothe.Brand, clothe.ClotheTypeId, clothe.BasePrice, clothe.Active },
            previous);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return await GetProductAsync(clothe.Id, ct);
    }

    /// <summary>Borrado lógico de la prenda y de sus variantes.</summary>
    public async Task<ServiceResult<bool>> DeactivateProductAsync(
        int productId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<bool>.Fail(
                403, "Fuera de alcance", "Solo los roles globales administran el catálogo de productos.");
        }

        var clothe = await _db.Clothes
            .Include(item => item.ClotheVariants)
            .FirstOrDefaultAsync(item => item.Id == productId, ct);
        if (clothe is null)
        {
            return ServiceResult<bool>.Fail(404, "Producto no encontrado", "No existe una prenda con ese id.");
        }

        var now = DateTime.UtcNow;
        clothe.Active = false;
        clothe.UpdatedAt = now;

        foreach (var variant in clothe.ClotheVariants.Where(variant => variant.Active))
        {
            variant.Active = false;
            variant.UpdatedAt = now;
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(Clothe), "DELETE", clothe.Id.ToString(), user.GetAccountId(),
            new { clothe.Name, clothe.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, 204);
    }

    // ------------------------------------------------------------------
    // Variantes
    // ------------------------------------------------------------------

    /// <summary>Agrega una variante (talla + color) a una prenda activa.</summary>
    public async Task<ServiceResult<ProductVariantDto>> CreateVariantAsync(
        int productId, VariantUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<ProductVariantDto>.Fail(
                403, "Fuera de alcance", "Solo los roles globales administran el catálogo de productos.");
        }

        var clothe = await _db.Clothes
            .FirstOrDefaultAsync(item => item.Id == productId && item.Active, ct);
        if (clothe is null)
        {
            return ServiceResult<ProductVariantDto>.Fail(
                404, "Producto no encontrado", "No existe una prenda activa con ese id.");
        }

        var size = await _db.Sizes.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == dto.SizeId && item.Active, ct);
        var color = await _db.Colors.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == dto.ColorId && item.Active, ct);
        if (size is null || color is null)
        {
            return ServiceResult<ProductVariantDto>.Fail(
                404, "Talla o color inválido", "La talla y el color deben existir y estar activos.");
        }

        // Una prenda no repite la misma combinación de talla y color.
        var duplicated = await _db.ClotheVariants.AnyAsync(variant =>
            variant.ClotheId == productId && variant.SizeId == size.Id && variant.ColorId == color.Id, ct);
        if (duplicated)
        {
            return ServiceResult<ProductVariantDto>.Fail(
                409, "Variante duplicada", "La prenda ya tiene esa combinación de talla y color.");
        }

        // SKU explícito o generado a partir de la prenda, la talla y el color.
        var sku = string.IsNullOrWhiteSpace(dto.Sku)
            ? $"CLV-{productId}-{size.Id}-{color.Id}"
            : dto.Sku.Trim().ToUpperInvariant();

        var skuTaken = await _db.ClotheVariants.AnyAsync(variant => variant.Sku == sku, ct);
        if (skuTaken)
        {
            return ServiceResult<ProductVariantDto>.Fail(
                409, "SKU duplicado", "Ya existe una variante con ese SKU.");
        }

        var newVariant = new ClotheVariant
        {
            ClotheId = productId,
            SizeId = size.Id,
            ColorId = color.Id,
            Sku = sku,
            PriceOverride = dto.PriceOverride,
            MinStock = dto.MinStock,
            RegistrationDate = DateTime.UtcNow,
            Active = true
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _db.ClotheVariants.Add(newVariant);
        await _db.SaveChangesAsync(ct);

        _audit.Log(
            nameof(ClotheVariant),
            "INSERT",
            newVariant.Id.ToString(),
            user.GetAccountId(),
            new { newVariant.ClotheId, newVariant.Sku, newVariant.SizeId, newVariant.ColorId, newVariant.MinStock });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<ProductVariantDto>.Ok(new ProductVariantDto
        {
            Id = newVariant.Id,
            SizeId = size.Id,
            SizeName = size.Name,
            ColorId = color.Id,
            ColorName = color.Name,
            Sku = newVariant.Sku,
            PriceOverride = newVariant.PriceOverride,
            MinStock = newVariant.MinStock,
            Active = newVariant.Active
        }, 201);
    }

    /// <summary>Actualiza el SKU, el precio propio y el stock mínimo de una variante.</summary>
    public async Task<ServiceResult<ProductVariantDto>> UpdateVariantAsync(
        int productId, int variantId, VariantUpsertDto dto, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<ProductVariantDto>.Fail(
                403, "Fuera de alcance", "Solo los roles globales administran el catálogo de productos.");
        }

        var variant = await _db.ClotheVariants
            .Include(item => item.Size)
            .Include(item => item.Color)
            .FirstOrDefaultAsync(item => item.Id == variantId && item.ClotheId == productId, ct);
        if (variant is null)
        {
            return ServiceResult<ProductVariantDto>.Fail(
                404, "Variante no encontrada", "La prenda no tiene una variante con ese id.");
        }

        var size = await _db.Sizes.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == dto.SizeId && item.Active, ct);
        var color = await _db.Colors.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == dto.ColorId && item.Active, ct);
        if (size is null || color is null)
        {
            return ServiceResult<ProductVariantDto>.Fail(
                404, "Talla o color inválido", "La talla y el color deben existir y estar activos.");
        }

        var duplicated = await _db.ClotheVariants.AnyAsync(other =>
            other.Id != variantId &&
            other.ClotheId == productId &&
            other.SizeId == size.Id &&
            other.ColorId == color.Id, ct);
        if (duplicated)
        {
            return ServiceResult<ProductVariantDto>.Fail(
                409, "Variante duplicada", "La prenda ya tiene esa combinación de talla y color.");
        }

        var sku = string.IsNullOrWhiteSpace(dto.Sku) ? variant.Sku : dto.Sku.Trim().ToUpperInvariant();

        var skuTaken = await _db.ClotheVariants
            .AnyAsync(other => other.Id != variantId && other.Sku == sku, ct);
        if (skuTaken)
        {
            return ServiceResult<ProductVariantDto>.Fail(
                409, "SKU duplicado", "Ya existe otra variante con ese SKU.");
        }

        var previous = new { variant.Sku, variant.SizeId, variant.ColorId, variant.PriceOverride, variant.MinStock };

        variant.SizeId = size.Id;
        variant.ColorId = color.Id;
        variant.Sku = sku;
        variant.PriceOverride = dto.PriceOverride;
        variant.MinStock = dto.MinStock;
        variant.UpdatedAt = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(
            nameof(ClotheVariant),
            "UPDATE",
            variant.Id.ToString(),
            user.GetAccountId(),
            new { variant.Sku, variant.SizeId, variant.ColorId, variant.PriceOverride, variant.MinStock },
            previous);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<ProductVariantDto>.Ok(new ProductVariantDto
        {
            Id = variant.Id,
            SizeId = size.Id,
            SizeName = size.Name,
            ColorId = color.Id,
            ColorName = color.Name,
            Sku = variant.Sku,
            PriceOverride = variant.PriceOverride,
            MinStock = variant.MinStock,
            Active = variant.Active
        });
    }

    /// <summary>Borrado lógico de una variante.</summary>
    public async Task<ServiceResult<bool>> DeactivateVariantAsync(
        int productId, int variantId, ClaimsPrincipal user, CancellationToken ct = default)
    {
        var scope = ScopeFilter.From(user);
        if (!scope.IsGlobal)
        {
            return ServiceResult<bool>.Fail(
                403, "Fuera de alcance", "Solo los roles globales administran el catálogo de productos.");
        }

        var variant = await _db.ClotheVariants
            .FirstOrDefaultAsync(item => item.Id == variantId && item.ClotheId == productId, ct);
        if (variant is null)
        {
            return ServiceResult<bool>.Fail(
                404, "Variante no encontrada", "La prenda no tiene una variante con ese id.");
        }

        variant.Active = false;
        variant.UpdatedAt = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        _audit.Log(nameof(ClotheVariant), "DELETE", variant.Id.ToString(), user.GetAccountId(),
            new { variant.Sku, variant.Active });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ServiceResult<bool>.Ok(true, 204);
    }
}
