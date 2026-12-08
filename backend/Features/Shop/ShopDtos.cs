using System.ComponentModel.DataAnnotations;

namespace Pedestal.Api.Features.Shop.Dtos;

// ---------------- Catálogo ----------------

public sealed class CatalogFilterDto
{
    public int? ClotheTypeId { get; set; }
    public string? Brand { get; set; }
    public int? SizeId { get; set; }
    public int? ColorId { get; set; }
    public decimal? MinPrice { get; set; }
    public decimal? MaxPrice { get; set; }
    public string? Search { get; set; }

    /// <summary>popular | newest | price-asc | price-desc | name-asc | name-desc.</summary>
    public string? Sort { get; set; }

    /// <summary>Tipos de prenda separados por coma (filtro múltiple del catálogo).</summary>
    public string? ClotheTypeIds { get; set; }

    /// <summary>Marcas separadas por barra vertical (filtro múltiple del catálogo).</summary>
    public string? Brands { get; set; }

    /// <summary>Tallas separadas por coma (filtro múltiple del catálogo).</summary>
    public string? SizeIds { get; set; }

    /// <summary>Colores separados por coma (filtro múltiple del catálogo).</summary>
    public string? ColorIds { get; set; }

    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}

public sealed class ClotheListItemDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Brand { get; set; }
    public string ClotheType { get; set; } = string.Empty;

    /// <summary>Precio efectivo más bajo entre las variantes activas.</summary>
    public decimal PriceFrom { get; set; }

    /// <summary>Valor guardado en Clothe.ImageFileId (URL o publicId de Cloudinary).</summary>
    public string? ImageUrl { get; set; }

    public bool HasStock { get; set; }
}

public sealed class VariantDto
{
    public int Id { get; set; }
    public string Sku { get; set; } = string.Empty;
    public int SizeId { get; set; }
    public string SizeName { get; set; } = string.Empty;
    public int ColorId { get; set; }
    public string ColorName { get; set; } = string.Empty;
    public string? HexCode { get; set; }
    public decimal Price { get; set; }
    public int Available { get; set; }
}

public sealed class ClotheDetailDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Brand { get; set; }
    public string? Description { get; set; }
    public int ClotheTypeId { get; set; }
    public string ClotheType { get; set; } = string.Empty;
    public string? ImageUrl { get; set; }
    public decimal PriceFrom { get; set; }
    public List<VariantDto> Variants { get; set; } = [];
}

public sealed class CatalogOptionDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
}

public sealed class CatalogColorDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? HexCode { get; set; }
}

/// <summary>Valores disponibles para armar los filtros del catálogo.</summary>
public sealed class CatalogFiltersDto
{
    public List<CatalogOptionDto> Types { get; set; } = [];
    public List<string> Brands { get; set; } = [];
    public List<CatalogOptionDto> Sizes { get; set; } = [];
    public List<CatalogColorDto> Colors { get; set; } = [];
    public decimal MinPrice { get; set; }
    public decimal MaxPrice { get; set; }
}

// ---------------- Ofertas ----------------

/// <summary>Prenda con descuento vigente para el carrusel de la portada (ShopOfferDto).</summary>
public sealed class ShopOfferDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Brand { get; set; }
    public string ClotheType { get; set; } = string.Empty;
    public string? ImageUrl { get; set; }
    /// <summary>Precio más bajo entre las variantes activas, antes del descuento.</summary>
    public decimal Price { get; set; }
    /// <summary>Mayor porcentaje de descuento vigente que aplica a la prenda.</summary>
    public decimal Percentage { get; set; }
    public decimal FinalPrice { get; set; }
    public bool HasStock { get; set; }
}

// ---------------- Carrito ----------------

public sealed class CartItemDto
{
    public int Id { get; set; }
    public int ClotheVariantId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ClotheName { get; set; } = string.Empty;
    public string SizeName { get; set; } = string.Empty;
    public string ColorName { get; set; } = string.Empty;
    public string? HexCode { get; set; }
    public string? ImageUrl { get; set; }
    public decimal UnitPrice { get; set; }
    public int Quantity { get; set; }
    public decimal LineTotal { get; set; }
    public int AvailableStock { get; set; }
}

public sealed class CartDto
{
    public int? CartId { get; set; }
    public List<CartItemDto> Items { get; set; } = [];
    public int ItemCount { get; set; }
    public decimal SubTotal { get; set; }
}

public sealed class AddCartItemDto
{
    [Required]
    public int ClotheVariantId { get; set; }

    [Range(1, int.MaxValue)]
    public int Quantity { get; set; }
}

public sealed class UpdateCartItemDto
{
    [Range(1, int.MaxValue)]
    public int Quantity { get; set; }
}

// ---------------- Checkout ----------------

public sealed class CheckoutRequestDto
{
    [Required]
    public int CardId { get; set; }

    [Required]
    public int DirectionId { get; set; }

    [StringLength(30)]
    public string? CouponCode { get; set; }
}

public sealed class CheckoutLineDto
{
    public int ClotheVariantId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ClotheName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal CouponAmount { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal Total { get; set; }
}

public sealed class CheckoutPreviewDto
{
    public List<CheckoutLineDto> Lines { get; set; } = [];
    public decimal SubTotal { get; set; }
    public decimal DiscountTotal { get; set; }
    public decimal CouponTotal { get; set; }
    public decimal TaxTotal { get; set; }
    public decimal ShippingTotal { get; set; }
    public decimal Total { get; set; }
    public string? CouponCode { get; set; }
}

/// <summary>Resumen de la factura generada por el checkout.</summary>
public sealed class BillSummaryDto
{
    public int BillId { get; set; }
    public string BillCode { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public DateTime RegistrationDate { get; set; }
    public decimal SubTotal { get; set; }
    public decimal DiscountTotal { get; set; }
    public decimal CouponTotal { get; set; }
    public decimal TaxTotal { get; set; }
    public decimal ShippingTotal { get; set; }
    public decimal Total { get; set; }
    public string PaymentReference { get; set; } = string.Empty;
    public string ShipmentStatus { get; set; } = string.Empty;
}

/// <summary>Cupón vigente del cliente para el selector del checkout (usp_UserCoupons).</summary>
public sealed class AvailableCouponDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string DiscountKind { get; set; } = string.Empty;
    public decimal? Percentage { get; set; }
    public decimal? Amount { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly FinishDate { get; set; }
    public decimal MinPurchaseAmount { get; set; }
    public int? UsesLeft { get; set; }
}
