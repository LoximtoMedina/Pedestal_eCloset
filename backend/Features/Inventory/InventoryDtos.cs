using System.ComponentModel.DataAnnotations;

namespace Pedestal.Api.Features.Inventory.Dtos;

/// <summary>Cubículo de un estante con la cantidad de prendas que guarda.</summary>
public sealed class CubicleDto
{
    public int Id { get; set; }
    public int RackId { get; set; }
    public string CubicleNumber { get; set; } = string.Empty;
    public string? Name { get; set; }
    public string? Description { get; set; }
    public bool Active { get; set; }
    public int TotalQuantity { get; set; }
}

/// <summary>Estante con sus cubículos: el árbol que arma la pantalla de racks.</summary>
public sealed class RackDto
{
    public int Id { get; set; }
    public int StoreId { get; set; }
    public string RackNumber { get; set; } = string.Empty;
    public string Zone { get; set; } = string.Empty;
    public string? Name { get; set; }
    public string? Description { get; set; }
    public bool Active { get; set; }
    public List<CubicleDto> Cubicles { get; set; } = [];
}

/// <summary>Datos para crear o editar un estante.</summary>
public sealed class RackUpsertDto
{
    [Required, Range(1, int.MaxValue)]
    public int StoreId { get; set; }

    [Required, StringLength(20)]
    public string RackNumber { get; set; } = string.Empty;

    [Required, StringLength(50)]
    public string Zone { get; set; } = string.Empty;

    [StringLength(100)]
    public string? Name { get; set; }

    [StringLength(250)]
    public string? Description { get; set; }
}

/// <summary>Datos para crear o editar un cubículo.</summary>
public sealed class CubicleUpsertDto
{
    [Required, StringLength(20)]
    public string CubicleNumber { get; set; } = string.Empty;

    [StringLength(100)]
    public string? Name { get; set; }

    [StringLength(250)]
    public string? Description { get; set; }
}

/// <summary>Cantidad de una variante dentro de un cubículo concreto.</summary>
public sealed class StockLocationDto
{
    public int CubicleId { get; set; }
    public string CubicleName { get; set; } = string.Empty;
    public string RackNumber { get; set; } = string.Empty;
    public int Quantity { get; set; }
}

/// <summary>Fila de stock: una por variante, con el desglose por cubículo.</summary>
public sealed class StockItemDto
{
    public int ClotheVariantId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ClotheName { get; set; } = string.Empty;
    public string SizeName { get; set; } = string.Empty;
    public string ColorName { get; set; } = string.Empty;
    public int TotalQuantity { get; set; }
    public int MinStock { get; set; }
    public bool LowStock { get; set; }
    public List<StockLocationDto> Locations { get; set; } = [];
}

/// <summary>Alerta de stock bajo calculada con vw_LowStock.</summary>
public sealed class LowStockItemDto
{
    public int StoreId { get; set; }
    public string StoreName { get; set; } = string.Empty;
    public int ClotheVariantId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ClotheName { get; set; } = string.Empty;
    public string SizeName { get; set; } = string.Empty;
    public string ColorName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public int MinStock { get; set; }
}

/// <summary>Fija la cantidad de una variante en un cubículo.</summary>
public sealed class StockAssignDto
{
    [Required, Range(1, int.MaxValue)]
    public int ClotheVariantId { get; set; }

    [Required, Range(1, int.MaxValue)]
    public int CubicleId { get; set; }

    [Required, Range(0, int.MaxValue)]
    public int Quantity { get; set; }

    /// <summary>Motivo del ajuste que se guarda en el StockMovement ADJUST.</summary>
    [StringLength(250)]
    public string? Reason { get; set; }
}

/// <summary>Movimiento de inventario ya registrado.</summary>
public sealed class StockMovementDto
{
    public int Id { get; set; }
    public string MovementType { get; set; } = string.Empty;
    public int ClotheVariantId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ClotheName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public int? FromCubicleId { get; set; }
    public string? FromCubicleName { get; set; }
    public int? ToCubicleId { get; set; }
    public string? ToCubicleName { get; set; }
    public string? Reason { get; set; }
    public int? EmployeeId { get; set; }
    public string? EmployeeName { get; set; }
    public DateTime RegistrationDate { get; set; }
}

/// <summary>
/// Movimiento manual: TRANSFER (entre cubículos/tiendas) o ADJUST (entrada o
/// merma). Las salidas por venta y las entradas por compra las crean sus features.
/// </summary>
public sealed class CreateMovementDto
{
    [Required, StringLength(20)]
    public string MovementType { get; set; } = string.Empty;

    [Required, Range(1, int.MaxValue)]
    public int ClotheVariantId { get; set; }

    [Required, Range(1, int.MaxValue)]
    public int Quantity { get; set; }

    /// <summary>Cubículo de origen: obligatorio en TRANSFER y en una merma (ADJUST de salida).</summary>
    public int? FromCubicleId { get; set; }

    /// <summary>Cubículo de destino: obligatorio en TRANSFER y en una entrada (ADJUST de entrada).</summary>
    public int? ToCubicleId { get; set; }

    /// <summary>Motivo del ajuste; obligatorio para registrar una merma.</summary>
    [StringLength(250)]
    public string? Reason { get; set; }
}

/// <summary>Faltante de una tienda con la recomendación de reposición (usp_StoreShortage).</summary>
public sealed class ShortageItemDto
{
    public int ClotheVariantId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ClotheName { get; set; } = string.Empty;
    public int MinStock { get; set; }
    public int Quantity { get; set; }
    public int Missing { get; set; }
    public int SuppliersAvailable { get; set; }
    public string Advice { get; set; } = string.Empty;
}

/// <summary>Datos para pedir un traspaso entre dos tiendas del alcance.</summary>
public sealed class RequestTransferDto
{
    public int ClotheVariantId { get; set; }
    public int FromStoreId { get; set; }
    public int ToStoreId { get; set; }
    public int Quantity { get; set; }
    public string? Note { get; set; }
}

/// <summary>Respuesta a una solicitud de traspaso pendiente.</summary>
public sealed class RespondTransferDto
{
    public bool Accept { get; set; }
    public string? Note { get; set; }
}

/// <summary>Resultado de crear o responder un traspaso (usp_RequestStockTransfer / usp_RespondStockTransfer).</summary>
public sealed class TransferResultDto
{
    public int RequestId { get; set; }
    public string Status { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
}

/// <summary>Fila del tablero de traspasos de una tienda.</summary>
public sealed class TransferListItemDto
{
    public int Id { get; set; }
    public string RequestNumber { get; set; } = string.Empty;
    public int ClotheVariantId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ClotheName { get; set; } = string.Empty;
    public string SizeName { get; set; } = string.Empty;
    public string ColorName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public int FromStoreId { get; set; }
    public string FromStoreName { get; set; } = string.Empty;
    public int ToStoreId { get; set; }
    public string ToStoreName { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string? RequestNote { get; set; }
    public string? ResponseNote { get; set; }
    public DateTime RequestedAt { get; set; }
    public DateTime? RespondedAt { get; set; }
}

/// <summary>Solicitudes que la tienda pidió y las que otras tiendas le pidieron.</summary>
public sealed class TransferBoardDto
{
    public int StoreId { get; set; }
    public string StoreName { get; set; } = string.Empty;
    public List<TransferListItemDto> Outgoing { get; set; } = [];
    public List<TransferListItemDto> Incoming { get; set; } = [];
}
