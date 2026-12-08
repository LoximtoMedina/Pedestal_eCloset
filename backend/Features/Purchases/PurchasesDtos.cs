using System.ComponentModel.DataAnnotations;

namespace Pedestal.Api.Features.Purchases.Dtos;

// ---------------- Proveedores ----------------

public sealed class SupplierListItemDto
{
    public int Id { get; set; }
    public string SupplierType { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? DocumentId { get; set; }
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public bool Active { get; set; }
}

public sealed class SupplierPriceComparisonDto
{
    public int ClotheId { get; set; }
    public string ClotheName { get; set; } = string.Empty;
    public decimal? AvgUnitCost { get; set; }
    public decimal? MinUnitCost { get; set; }
    public decimal? MaxUnitCost { get; set; }
    public int? UnitsBought { get; set; }
}

public sealed class SupplierDetailDto
{
    public int Id { get; set; }
    public string SupplierType { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;

    // Persona natural (para poder editarla sin borrar sus nombres).
    public string? FirstName { get; set; }
    public string? MiddleName { get; set; }
    public string? FirstSurname { get; set; }
    public string? SecondSurname { get; set; }

    // Persona jurídica.
    public string? BusinessName { get; set; }
    public string? TradeName { get; set; }
    public string? TaxId { get; set; }
    public string? DocumentId { get; set; }
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public string? Direction { get; set; }
    public string? City { get; set; }
    public bool Active { get; set; }

    /// <summary>Total comprado según vw_SupplierPurchases (suma de las tiendas visibles).</summary>
    public decimal TotalSpent { get; set; }

    public int OrderCount { get; set; }
    public int UnitsBought { get; set; }

    /// <summary>Comparación de precios por prenda según vw_SupplierPriceComparison.</summary>
    public List<SupplierPriceComparisonDto> PriceComparison { get; set; } = [];
}

/// <summary>Proveedor habilitado en una tienda (StoreSupplier).</summary>
public sealed class StoreSupplierDto
{
    public int StoreId { get; set; }
    public int SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public string SupplierType { get; set; } = string.Empty;
    public DateOnly AssignedDate { get; set; }
}

/// <summary>
/// Alta de proveedor: si SupplierType = N se crea o vincula una Person; si es J,
/// una LegalEntity. Cada tipo usa su bloque de campos.
/// </summary>
public sealed class SupplierCreateDto
{
    [Required, StringLength(1)]
    public string SupplierType { get; set; } = string.Empty;

    // --- Persona natural (N) ---
    [StringLength(30)]
    public string? DocumentId { get; set; }

    [StringLength(45)]
    public string? FirstName { get; set; }

    [StringLength(45)]
    public string? MiddleName { get; set; }

    [StringLength(45)]
    public string? FirstSurname { get; set; }

    [StringLength(45)]
    public string? SecondSurname { get; set; }

    // --- Persona jurídica (J) ---
    [StringLength(100)]
    public string? BusinessName { get; set; }

    [StringLength(100)]
    public string? TradeName { get; set; }

    [StringLength(30)]
    public string? TaxId { get; set; }

    // --- Contacto común ---
    [EmailAddress, StringLength(100)]
    public string? Email { get; set; }

    [StringLength(20)]
    public string? Phone { get; set; }

    [StringLength(200)]
    public string? Direction { get; set; }

    [StringLength(60)]
    public string? City { get; set; }
}

// ---------------- Órdenes de compra ----------------

public sealed class PurchaseOrderListItemDto
{
    public int Id { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public int SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public int StoreId { get; set; }
    public string StoreName { get; set; } = string.Empty;
    public DateOnly OrderDate { get; set; }
    public DateOnly? ReceivedDate { get; set; }
    public string Status { get; set; } = string.Empty;
    public decimal Total { get; set; }
    public int ItemCount { get; set; }
}

public sealed class PurchaseOrderLineDto
{
    public int Id { get; set; }
    public int ClotheVariantId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ClotheName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public decimal UnitCost { get; set; }
    public decimal SubTotal { get; set; }

    /// <summary>Unidades ya recibidas en lotes (0 mientras la orden no se reciba).</summary>
    public int ReceivedQuantity { get; set; }
}

public sealed class PurchaseOrderDetailDto
{
    public int Id { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public int SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public int StoreId { get; set; }
    public string StoreName { get; set; } = string.Empty;
    public int? EmployeeId { get; set; }
    public string? EmployeeName { get; set; }
    public DateOnly OrderDate { get; set; }
    public DateOnly? ReceivedDate { get; set; }
    public string Status { get; set; } = string.Empty;
    public decimal Total { get; set; }
    public string? Notes { get; set; }
    public DateTime RegistrationDate { get; set; }
    public List<PurchaseOrderLineDto> Lines { get; set; } = [];
}

public sealed class PurchaseOrderLineUpsertDto
{
    [Required]
    public int ClotheVariantId { get; set; }

    [Range(1, int.MaxValue)]
    public int Quantity { get; set; }

    [Range(0, double.MaxValue)]
    public decimal UnitCost { get; set; }
}

/// <summary>El total nunca lo envía el cliente: lo calcula el servicio desde las líneas.</summary>
public sealed class PurchaseOrderCreateDto
{
    [Required]
    public int SupplierId { get; set; }

    /// <summary>Tienda que recibe; si no se envía se usa la del token.</summary>
    public int? StoreId { get; set; }

    public DateOnly? OrderDate { get; set; }

    [StringLength(300)]
    public string? Notes { get; set; }

    [Required, MinLength(1)]
    public List<PurchaseOrderLineUpsertDto> Lines { get; set; } = [];
}

public sealed class ReceiveOrderLineDto
{
    [Required]
    public int PurchaseOrderDetailId { get; set; }

    [Required, StringLength(45)]
    public string BatchNumber { get; set; } = string.Empty;

    [Required]
    public int CubicleId { get; set; }

    [Range(1, int.MaxValue)]
    public int QuantityReceived { get; set; }

    public DateOnly? ElaborationDate { get; set; }
}

/// <summary>Recepción completa: una línea por cada línea de la orden.</summary>
public sealed class ReceiveOrderDto
{
    [Required, MinLength(1)]
    public List<ReceiveOrderLineDto> Lines { get; set; } = [];
}
