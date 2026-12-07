using System.ComponentModel.DataAnnotations;

namespace Pedestal.Api.Features.Products.Dtos;

/// <summary>Fila del listado de prendas del panel de administración.</summary>
public sealed class ProductListItemDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Brand { get; set; }
    public int ClotheTypeId { get; set; }
    public string ClotheTypeName { get; set; } = string.Empty;
    public decimal BasePrice { get; set; }
    public string? ImageFileId { get; set; }
    public int VariantCount { get; set; }
    public bool Active { get; set; }
    public DateTime RegistrationDate { get; set; }
}

/// <summary>Variante (talla y color) de una prenda.</summary>
public sealed class ProductVariantDto
{
    public int Id { get; set; }
    public int SizeId { get; set; }
    public string SizeName { get; set; } = string.Empty;
    public int ColorId { get; set; }
    public string ColorName { get; set; } = string.Empty;
    public string Sku { get; set; } = string.Empty;
    public decimal? PriceOverride { get; set; }
    public int MinStock { get; set; }
    public bool Active { get; set; }
}

/// <summary>Detalle de una prenda con sus variantes.</summary>
public sealed class ProductDetailDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Brand { get; set; }
    public string? Description { get; set; }
    public int ClotheTypeId { get; set; }
    public string ClotheTypeName { get; set; } = string.Empty;
    public decimal BasePrice { get; set; }
    public string? ImageFileId { get; set; }
    public bool Active { get; set; }
    public DateTime RegistrationDate { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public List<ProductVariantDto> Variants { get; set; } = [];
}

/// <summary>Datos para crear o editar una prenda.</summary>
public sealed class ProductUpsertDto
{
    [Required, StringLength(100)]
    public string Name { get; set; } = string.Empty;

    [StringLength(60)]
    public string? Brand { get; set; }

    [StringLength(250)]
    public string? Description { get; set; }

    [Required, Range(1, int.MaxValue)]
    public int ClotheTypeId { get; set; }

    [Range(0, double.MaxValue)]
    public decimal BasePrice { get; set; }

    /// <summary>Id del archivo en Cloudinary (Clothe.ImageFileId).</summary>
    [StringLength(200)]
    public string? ImageFileId { get; set; }
}

/// <summary>Datos para crear o editar una variante. El SKU se puede omitir.</summary>
public sealed class VariantUpsertDto
{
    [Required, Range(1, int.MaxValue)]
    public int SizeId { get; set; }

    [Required, Range(1, int.MaxValue)]
    public int ColorId { get; set; }

    [StringLength(40)]
    public string? Sku { get; set; }

    [Range(0, double.MaxValue)]
    public decimal? PriceOverride { get; set; }

    [Range(0, int.MaxValue)]
    public int MinStock { get; set; }
}

/// <summary>Opción de un catálogo (tipo, talla o color).</summary>
public sealed class CatalogOptionDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
}

/// <summary>Catálogos que necesitan los formularios de producto.</summary>
public sealed class ProductCatalogsDto
{
    public List<CatalogOptionDto> Types { get; set; } = [];
    public List<CatalogOptionDto> Sizes { get; set; } = [];
    public List<CatalogOptionDto> Colors { get; set; } = [];
}
