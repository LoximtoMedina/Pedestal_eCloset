using System.ComponentModel.DataAnnotations;

namespace Pedestal.Api.Features.User.Dtos;

// --- Perfil del cliente (alcance SELF: siempre la persona de la sesión) ---

public sealed class ProfileDto
{
    public int AccountId { get; set; }
    public int? UserId { get; set; }
    public string Username { get; set; } = string.Empty;
    public string? DocumentId { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string? MiddleName { get; set; }
    public string FirstSurname { get; set; } = string.Empty;
    public string? SecondSurname { get; set; }
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public DateTime RegistrationDate { get; set; }
}

/// <summary>El documento de identidad no se actualiza: solo nombres, teléfono y correo.</summary>
public sealed class UpdateProfileDto
{
    [Required, StringLength(45)]
    public string FirstName { get; set; } = string.Empty;

    [StringLength(45)]
    public string? MiddleName { get; set; }

    [Required, StringLength(45)]
    public string FirstSurname { get; set; } = string.Empty;

    [StringLength(45)]
    public string? SecondSurname { get; set; }

    [EmailAddress, StringLength(100)]
    public string? Email { get; set; }

    [StringLength(20)]
    public string? Phone { get; set; }
}

// --- Direcciones ---

public sealed class AddressDto
{
    public int Id { get; set; }
    public string Direction { get; set; } = string.Empty;
    public string? City { get; set; }
    public string DirectionType { get; set; } = string.Empty;
    public bool IsDefault { get; set; }
}

public sealed class AddressUpsertDto
{
    [Required, StringLength(200)]
    public string Direction { get; set; } = string.Empty;

    [StringLength(60)]
    public string? City { get; set; }

    /// <summary>HOME, WORK, SHIPPING u OTHER (CHECK de la tabla Directions).</summary>
    [Required, StringLength(10)]
    public string DirectionType { get; set; } = "SHIPPING";

    public bool IsDefault { get; set; }
}

// --- Tarjetas: nunca se guarda el número completo ni el CVV ---

public sealed class CardDto
{
    public int Id { get; set; }
    public string HolderName { get; set; } = string.Empty;
    public string Brand { get; set; } = string.Empty;
    public string CardType { get; set; } = string.Empty;
    public string Last4 { get; set; } = string.Empty;
    public DateOnly ExpirationDate { get; set; }
    public bool IsDefault { get; set; }

    /// <summary>Número enmascarado listo para la pantalla.</summary>
    public string MaskedNumber => $"**** **** **** {Last4}";
}

public sealed class CardCreateDto
{
    [Required, StringLength(60)]
    public string HolderName { get; set; } = string.Empty;

    [Required, StringLength(30)]
    public string Brand { get; set; } = string.Empty;

    /// <summary>DEBIT o CREDIT (CHECK de la tabla PaymentCard).</summary>
    [Required, StringLength(6)]
    public string CardType { get; set; } = string.Empty;

    [Required, RegularExpression("^[0-9]{4}$", ErrorMessage = "Last4 debe tener exactamente 4 dígitos.")]
    public string Last4 { get; set; } = string.Empty;

    public DateOnly ExpirationDate { get; set; }

    public bool IsDefault { get; set; }
}

public sealed class CardUpdateDto
{
    [Required, StringLength(60)]
    public string HolderName { get; set; } = string.Empty;

    public DateOnly ExpirationDate { get; set; }

    public bool IsDefault { get; set; }
}

// --- Pedidos (facturas de la persona de la sesión) ---

public sealed class OrderListItemDto
{
    public int BillId { get; set; }
    public string BillCode { get; set; } = string.Empty;
    public string Channel { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public DateTime RegistrationDate { get; set; }
    public decimal Total { get; set; }
    public int ItemCount { get; set; }
    public string? ShipmentStatus { get; set; }
}

public sealed class OrderLineDto
{
    public int ClotheVariantId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string ClotheName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal SubTotal { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal Total { get; set; }
}

public sealed class OrderPaymentDto
{
    public int PaymentMethodId { get; set; }
    public string PaymentMethodName { get; set; } = string.Empty;
    public decimal PaidAmount { get; set; }
    public string PaymentReference { get; set; } = string.Empty;
}

public sealed class ShipmentDto
{
    public string Status { get; set; } = string.Empty;
    public string? Carrier { get; set; }
    public string? TrackingNumber { get; set; }
    public decimal ShippingCost { get; set; }
    public DateOnly? ShippedDate { get; set; }
    public DateOnly? DeliveredDate { get; set; }
    public string Direction { get; set; } = string.Empty;
    public string? City { get; set; }
}

public sealed class OrderDetailDto
{
    public int BillId { get; set; }
    public string BillCode { get; set; } = string.Empty;
    public string Channel { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public DateTime RegistrationDate { get; set; }
    public decimal SubTotal { get; set; }
    public decimal DiscountTotal { get; set; }
    public decimal CouponTotal { get; set; }
    public decimal TaxTotal { get; set; }
    public decimal ShippingTotal { get; set; }
    public decimal Total { get; set; }
    public List<OrderLineDto> Lines { get; set; } = [];
    public List<OrderPaymentDto> Payments { get; set; } = [];
    public ShipmentDto? Shipment { get; set; }
}
