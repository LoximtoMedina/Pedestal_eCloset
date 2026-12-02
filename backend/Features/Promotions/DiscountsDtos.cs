using System.ComponentModel.DataAnnotations;

namespace Pedestal.Api.Features.Promotions.Dtos;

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

// Cuerpo para crear o editar un descuento, con sus objetivos en el mismo DTO.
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
