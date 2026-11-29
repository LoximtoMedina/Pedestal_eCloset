using System.ComponentModel.DataAnnotations;

namespace Pedestal.Api.Features.Promotions.Dtos;

// ------------------------- Descuentos -------------------------

// Objetivo de un descuento: aplica a una prenda concreta o a un tipo de prenda, nunca a ambos.
public sealed class DiscountTargetDto
{
    // Prenda afectada por el descuento (null cuando el objetivo es por tipo).
    public int? ClotheId { get; set; }

    // Tipo de prenda afectado por el descuento (null cuando el objetivo es una prenda).
    public int? ClotheTypeId { get; set; }
}

// Descuento tal como lo devuelve la API, incluyendo su vigencia y sus objetivos.
public sealed class DiscountDto
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    // Inicio de vigencia (fecha, sin hora).
    public DateOnly StartDate { get; set; }

    // Fin de vigencia (fecha, sin hora).
    public DateOnly EndDate { get; set; }

    public decimal Percentage { get; set; }

    public bool Active { get; set; }

    public List<DiscountTargetDto> Targets { get; set; } = [];
}

// Cuerpo para crear o editar un descuento.
public sealed class DiscountUpsertDto
{
    [Required, StringLength(60, MinimumLength = 2)]
    public string Name { get; set; } = string.Empty;

    // Se exige fecha de inicio porque la columna Discounts.StartDate es NOT NULL.
    [Required]
    public DateOnly? StartDate { get; set; }

    // Se exige fecha de fin porque la columna Discounts.FinishDate es NOT NULL.
    [Required]
    public DateOnly? EndDate { get; set; }

    // Rango decimal exacto: con [Range(1, 100)] un valor como 0.6 se redondeaba y pasaba la validación.
    [Range(typeof(decimal), "1", "100", ErrorMessage = "El porcentaje de descuento debe estar entre 1 y 100.")]
    public decimal Percentage { get; set; }

    public bool Active { get; set; } = true;

    // Un descuento sin objetivos no aplica a nada, por eso se exige al menos uno.
    [MinLength(1, ErrorMessage = "El descuento debe tener al menos un objetivo (prenda o tipo de prenda).")]
    public List<DiscountTargetDto> Targets { get; set; } = [];
}

// Fila de impacto de un descuento (vw_DiscountImpact).
public sealed class DiscountImpactDto
{
    public int DiscountId { get; set; }

    public string Name { get; set; } = string.Empty;

    public decimal Percentage { get; set; }

    public DateOnly StartDate { get; set; }

    public DateOnly EndDate { get; set; }

    public bool Active { get; set; }

    // Cantidad de líneas de factura afectadas por el descuento.
    public int LinesAffected { get; set; }

    // Monto total descontado, sin contar facturas anuladas.
    public decimal TotalDiscounted { get; set; }
}

// ------------------------- Cupones -------------------------

// Cupón tal como lo devuelve la API, con su vigencia, límite y usos acumulados.
public sealed class CouponDto
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public string Code { get; set; } = string.Empty;

    // 'P' = porcentaje, 'A' = monto fijo.
    public string DiscountKind { get; set; } = string.Empty;

    public decimal? Percentage { get; set; }

    public decimal? Amount { get; set; }

    public DateOnly StartDate { get; set; }

    public DateOnly EndDate { get; set; }

    // Usos permitidos (null = ilimitado).
    public int? MaxUses { get; set; }

    // Usos registrados en facturas no anuladas.
    public int TimesUsed { get; set; }

    public decimal MinPurchaseAmount { get; set; }

    public bool Active { get; set; }
}

// Cuerpo para crear o editar un cupón.
public sealed class CouponUpsertDto
{
    [Required, StringLength(60, MinimumLength = 2)]
    public string Name { get; set; } = string.Empty;

    [Required, StringLength(30, MinimumLength = 2)]
    public string Code { get; set; } = string.Empty;

    [Required, RegularExpression("^(P|A)$", ErrorMessage = "DiscountKind debe ser 'P' (porcentaje) o 'A' (monto).")]
    public string DiscountKind { get; set; } = "P";

    // Solo se usa cuando DiscountKind es 'P'. Rango decimal exacto para no redondear valores con decimales.
    [Range(typeof(decimal), "1", "100", ErrorMessage = "El porcentaje debe estar entre 1 y 100.")]
    public decimal? Percentage { get; set; }

    // Solo se usa cuando DiscountKind es 'A'.
    [Range(0.01, double.MaxValue)]
    public decimal? Amount { get; set; }

    // Se exige fecha de inicio porque la columna Coupons.StartDate es NOT NULL.
    [Required]
    public DateOnly? StartDate { get; set; }

    // Se exige fecha de fin porque la columna Coupons.FinishDate es NOT NULL.
    [Required]
    public DateOnly? EndDate { get; set; }

    // Usos máximos permitidos (null = ilimitado).
    [Range(1, int.MaxValue)]
    public int? MaxUses { get; set; }

    [Range(0, double.MaxValue)]
    public decimal? MinPurchaseAmount { get; set; }

    public bool Active { get; set; } = true;
}

// Fila de uso de un cupón (vw_CouponUsage).
public sealed class CouponUsageDto
{
    public int CouponId { get; set; }

    public string Code { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    public DateOnly StartDate { get; set; }

    public DateOnly EndDate { get; set; }

    public bool Active { get; set; }

    public int? MaxUses { get; set; }

    public int TimesUsed { get; set; }

    // Usos restantes (null cuando el cupón es ilimitado).
    public int? UsesLeft { get; set; }

    public decimal TotalDiscounted { get; set; }
}

// Datos que envía el POS para canjear un cupón.
public sealed class CouponValidationRequestDto
{
    [Required, StringLength(30)]
    public string Code { get; set; } = string.Empty;

    [Range(0.01, double.MaxValue)]
    public decimal PurchaseAmount { get; set; }

    // Método de pago con el que se cobrará: si no permite descuentos, el cupón se rechaza.
    public int? PaymentMethodId { get; set; }
}

// Respuesta de la validación de un cupón. No es un error HTTP: el cliente decide según IsValid.
public sealed class CouponValidationResultDto
{
    public bool IsValid { get; set; }

    // Motivo del rechazo cuando IsValid es false.
    public string? Reason { get; set; }

    public int? CouponId { get; set; }

    public string Code { get; set; } = string.Empty;

    public decimal DiscountAmount { get; set; }

    // Total a pagar después de aplicar el cupón.
    public decimal FinalAmount { get; set; }
}
