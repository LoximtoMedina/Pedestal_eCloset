using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;

namespace Pedestal.Api.Rules;

/// <summary>Una línea a calcular: variante y cantidad.</summary>
public sealed record BillLineInput(int ClotheVariantId, int Quantity);

/// <summary>Resultado por línea, listo para BillDetails, AppliedDiscounts y AppliedTaxes.</summary>
public sealed record BillLineCalculation(
    int ClotheVariantId,
    string Sku,
    string ClotheName,
    int ClotheTypeId,
    int Quantity,
    decimal UnitPrice,
    decimal SubTotal,
    int? DiscountId,
    decimal DiscountPercent,
    decimal DiscountAmount,
    decimal CouponAmount,
    int? TaxId,
    decimal TaxPercent,
    decimal TaxAmount,
    decimal Total);

/// <summary>Totales de la factura calculados por el servidor.</summary>
public sealed record BillCalculation(
    IReadOnlyList<BillLineCalculation> Lines,
    decimal SubTotal,
    decimal DiscountTotal,
    decimal CouponTotal,
    decimal TaxTotal,
    decimal ShippingTotal,
    decimal Total,
    int? CouponId,
    string? CouponCode);

/// <summary>
/// Regla compartida de facturación: la usan Shop (checkout) y Pos (venta en tienda).
/// Toma el precio efectivo, aplica el descuento vigente por prenda o tipo, reparte el
/// cupón sobre la base imponible, calcula el IVA sobre el monto ya descontado y suma
/// el envío. Nunca escribe en la base de datos.
/// </summary>
public sealed class BillCalculator
{
    private readonly PedestalDbContext _db;
    private readonly CouponValidator _couponValidator;

    public BillCalculator(PedestalDbContext db, CouponValidator couponValidator)
    {
        _db = db;
        _couponValidator = couponValidator;
    }

    /// <summary>
    /// Calcula la factura sin guardar nada. Devuelve 400 si las líneas son inválidas,
    /// 404 si alguna variante no existe y 409 con el motivo si el cupón no aplica.
    /// </summary>
    public async Task<ServiceResult<BillCalculation>> CalculateAsync(
        IReadOnlyList<BillLineInput> lines,
        string? couponCode = null,
        int? paymentMethodId = null,
        decimal shippingCost = 0m,
        bool lockCoupon = false,
        CancellationToken ct = default)
    {
        if (lines.Count == 0)
            return ServiceResult<BillCalculation>.Fail(400, "Factura vacía", "Se requiere al menos una línea para calcular la factura.");

        if (lines.Any(l => l.Quantity <= 0))
            return ServiceResult<BillCalculation>.Fail(400, "Cantidad inválida", "Todas las cantidades deben ser mayores que cero.");

        var variantIds = lines.Select(l => l.ClotheVariantId).Distinct().ToList();

        var variants = await _db.ClotheVariants
            .AsNoTracking()
            .Include(v => v.Clothe)
            .Where(v => variantIds.Contains(v.Id) && v.Active && v.Clothe.Active)
            .ToListAsync(ct);

        var missing = variantIds.Except(variants.Select(v => v.Id)).ToList();
        if (missing.Count > 0)
            return ServiceResult<BillCalculation>.Fail(404, "Variante no encontrada",
                $"No existen variantes activas con los ids: {string.Join(", ", missing)}.");

        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        // Descuentos vigentes hoy, con sus objetivos (prenda o tipo de prenda).
        var discounts = await _db.Discounts
            .AsNoTracking()
            .Include(d => d.DiscountTargets)
            .Where(d => d.Active &&
                        d.StartDate <= today.ToDateTime(TimeOnly.MaxValue) &&
                        d.FinishDate >= today.ToDateTime(TimeOnly.MinValue))
            .ToListAsync(ct);

        // Impuesto vigente: el primero activo (hoy solo hay ISV).
        var tax = await _db.Taxes
            .AsNoTracking()
            .Where(t => t.Active)
            .OrderBy(t => t.Id)
            .FirstOrDefaultAsync(ct);

        var taxPercent = tax?.Percentage ?? 0m;
        var taxRate = taxPercent / 100m;

        var pendingLines = new List<(int VariantId, string Sku, string ClotheName, int ClotheTypeId,
            int Quantity, decimal UnitPrice, decimal SubTotal, int? DiscountId, decimal DiscountPercent, decimal DiscountAmount)>();
        var subTotal = 0m;
        var discountTotal = 0m;

        foreach (var line in lines)
        {
            var variant = variants.First(v => v.Id == line.ClotheVariantId);
            var unitPrice = variant.PriceOverride ?? variant.Clothe.BasePrice;
            var lineSubTotal = Math.Round(unitPrice * line.Quantity, 2, MidpointRounding.AwayFromZero);

            // Un solo descuento por línea: el de mayor porcentaje entre los que apliquen.
            var applicable = discounts
                .Where(d => d.DiscountTargets.Any(t =>
                    t.ClotheId == variant.ClotheId || t.ClotheTypeId == variant.Clothe.ClotheTypeId))
                .OrderByDescending(d => d.Percentage)
                .FirstOrDefault();

            var discountAmount = applicable is null
                ? 0m
                : Math.Min(
                    Math.Round(lineSubTotal * (applicable.Percentage / 100m), 2, MidpointRounding.AwayFromZero),
                    lineSubTotal);

            subTotal += lineSubTotal;
            discountTotal += discountAmount;

            pendingLines.Add((variant.Id, variant.Sku, variant.Clothe.Name, variant.Clothe.ClotheTypeId,
                line.Quantity, unitPrice, lineSubTotal,
                applicable?.Id, applicable?.Percentage ?? 0m, discountAmount));
        }

        subTotal = Math.Round(subTotal, 2, MidpointRounding.AwayFromZero);
        discountTotal = Math.Round(discountTotal, 2, MidpointRounding.AwayFromZero);

        // El cupón se valida sobre la base ya descontada por líneas.
        var couponTotal = 0m;
        int? couponId = null;
        string? normalizedCouponCode = null;

        if (!string.IsNullOrWhiteSpace(couponCode))
        {
            var validation = await _couponValidator.ValidateAsync(
                couponCode, Math.Round(subTotal - discountTotal, 2), paymentMethodId, ct, lockCoupon);

            if (!validation.IsValid)
                return ServiceResult<BillCalculation>.Fail(409, "Cupón no aplicable", validation.Reason!);

            couponTotal = validation.DiscountAmount;
            couponId = validation.CouponId;
            normalizedCouponCode = validation.Code;
        }

        // El cupón reduce la base imponible: se reparte entre las líneas y luego se
        // calcula el IVA sobre el monto descontado (la última línea absorbe el redondeo).
        var calculated = new List<BillLineCalculation>();
        var couponPending = couponTotal;
        var taxTotal = 0m;

        for (var i = 0; i < pendingLines.Count; i++)
        {
            var l = pendingLines[i];
            var isLastLine = i == pendingLines.Count - 1;

            var lineCoupon = isLastLine || subTotal == 0m
                ? couponPending
                : Math.Round(couponTotal * l.SubTotal / subTotal, 2, MidpointRounding.AwayFromZero);

            couponPending -= lineCoupon;

            var lineTax = Math.Round(
                (l.SubTotal - l.DiscountAmount - lineCoupon) * taxRate, 2, MidpointRounding.AwayFromZero);

            var lineTotal = Math.Round(
                l.SubTotal - l.DiscountAmount - lineCoupon + lineTax, 2, MidpointRounding.AwayFromZero);

            taxTotal += lineTax;

            calculated.Add(new BillLineCalculation(
                l.VariantId,
                l.Sku,
                l.ClotheName,
                l.ClotheTypeId,
                l.Quantity,
                l.UnitPrice,
                l.SubTotal,
                l.DiscountId,
                l.DiscountPercent,
                l.DiscountAmount,
                lineCoupon,
                tax?.Id,
                taxPercent,
                lineTax,
                lineTotal));
        }

        taxTotal = Math.Round(taxTotal, 2, MidpointRounding.AwayFromZero);

        var total = Math.Round(
            subTotal - discountTotal - couponTotal + taxTotal + shippingCost, 2, MidpointRounding.AwayFromZero);

        return ServiceResult<BillCalculation>.Ok(new BillCalculation(
            calculated,
            subTotal,
            discountTotal,
            Math.Round(couponTotal, 2, MidpointRounding.AwayFromZero),
            taxTotal,
            Math.Round(shippingCost, 2, MidpointRounding.AwayFromZero),
            total,
            couponId,
            normalizedCouponCode));
    }
}
