using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;

namespace Pedestal.Api.Rules;

/// <summary>
/// Resultado de validar un cupón antes de cobrar. Cuando no aplica se devuelve
/// IsValid = false con el motivo; no es un error de la API.
/// </summary>
public sealed record CouponValidation(
    bool IsValid,
    int? CouponId,
    string Code,
    decimal DiscountAmount,
    decimal FinalAmount,
    string? Reason);

/// <summary>
/// Regla compartida de cupones: la usan Promotions (POST coupons/validate),
/// Shop (checkout) y Pos (venta en tienda). Valida vigencia, MaxUses contra
/// vw_CouponUsage, compra mínima y que el método de pago permita descuentos.
/// </summary>
public sealed class CouponValidator
{
    private readonly PedestalDbContext _db;

    public CouponValidator(PedestalDbContext db)
    {
        _db = db;
    }

    /// <summary>
    /// Valida el cupón para un monto de compra y un método de pago opcional.
    /// Devuelve el descuento calculado o el motivo del rechazo.
    /// </summary>
    /// <param name="lockCoupon">
    /// true cuando la validación corre dentro de la transacción de una venta (Pos):
    /// bloquea la fila del cupón para que dos cajas no lean el mismo conteo de usos.
    /// </param>
    public async Task<CouponValidation> ValidateAsync(
        string code,
        decimal purchaseAmount,
        int? paymentMethodId,
        CancellationToken ct = default,
        bool lockCoupon = false)
    {
        var normalizedCode = NormalizeCode(code);

        var coupon = lockCoupon
            ? await LockCouponAsync(normalizedCode, ct)
            : await _db.Coupons
                .AsNoTracking()
                .FirstOrDefaultAsync(c => c.Code == normalizedCode, ct);

        if (coupon is null || !coupon.Active)
            return Invalid(normalizedCode, null, "El cupón no existe o no está activo.");

        // Vigencia por fecha (día completo), comparando en UTC.
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var startDate = DateOnly.FromDateTime(coupon.StartDate);
        var endDate = DateOnly.FromDateTime(coupon.FinishDate);

        if (today < startDate)
            return Invalid(normalizedCode, coupon.Id, $"El cupón estará vigente a partir del {startDate:dd/MM/yyyy}.");

        if (today > endDate)
            return Invalid(normalizedCode, coupon.Id, $"El cupón venció el {endDate:dd/MM/yyyy}.");

        // Límite de usos: el conteo sale de la vista y no incluye facturas anuladas.
        if (coupon.MaxUses.HasValue)
        {
            var usage = await _db.VwCouponUsages
                .AsNoTracking()
                .FirstOrDefaultAsync(v => v.CouponsId == coupon.Id, ct);

            var timesUsed = usage?.TimesUsed ?? 0;
            if (timesUsed >= coupon.MaxUses.Value)
                return Invalid(normalizedCode, coupon.Id, $"El cupón alcanzó su límite de {coupon.MaxUses.Value} usos.");
        }

        // El método de pago debe existir, estar activo y permitir descuentos.
        if (paymentMethodId.HasValue)
        {
            var method = await _db.PaymentMethods
                .AsNoTracking()
                .FirstOrDefaultAsync(pm => pm.Id == paymentMethodId.Value, ct);

            if (method is null || !method.Active)
                return Invalid(normalizedCode, coupon.Id, "El método de pago indicado no existe o está inactivo.");

            if (!method.ApplyDiscounts)
                return Invalid(normalizedCode, coupon.Id, $"El método de pago '{method.Name}' no permite descuentos.");
        }

        // Compra mínima configurada en el cupón.
        if (coupon.MinPurchaseAmount > 0m && purchaseAmount < coupon.MinPurchaseAmount)
            return Invalid(normalizedCode, coupon.Id,
                $"El monto mínimo de compra para este cupón es {coupon.MinPurchaseAmount:0.00}.");

        // Cálculo del descuento según el tipo de cupón.
        decimal discountAmount;
        if (string.Equals(coupon.DiscountKind, "P", StringComparison.OrdinalIgnoreCase))
        {
            var percentage = coupon.Percentage ?? 0m;
            discountAmount = decimal.Round(purchaseAmount * (percentage / 100m), 2, MidpointRounding.AwayFromZero);
        }
        else
        {
            var amount = coupon.Amount ?? 0m;
            // Un descuento por monto nunca puede superar el total de la compra.
            discountAmount = amount < purchaseAmount ? amount : purchaseAmount;
        }

        return new CouponValidation(
            true,
            coupon.Id,
            normalizedCode,
            discountAmount,
            decimal.Round(purchaseAmount - discountAmount, 2, MidpointRounding.AwayFromZero),
            null);
    }

    /// <summary>
    /// Lee el cupón con UPDLOCK + HOLDLOCK dentro de la transacción del llamador: la
    /// segunda venta del mismo cupón espera al commit de la primera, así el conteo de
    /// vw_CouponUsage ya incluye su uso y MaxUses no se puede exceder.
    /// </summary>
    private Task<Coupon?> LockCouponAsync(string normalizedCode, CancellationToken ct) =>
        _db.Coupons
            .FromSql($@"SELECT Id, Name, Code, DiscountKind, Percentage, Amount, StartDate, FinishDate,
                                           MaxUses, MinPurchaseAmount, RegistrationDate, Active
                                    FROM dbo.Coupons WITH (UPDLOCK, HOLDLOCK)
                                    WHERE Code = {normalizedCode}")
            .AsNoTracking()
            .FirstOrDefaultAsync(ct);

    /// <summary>Respuesta estándar de cupón no aplicable (sin error HTTP).</summary>
    private static CouponValidation Invalid(string code, int? couponId, string reason) =>
        new(false, couponId, code, 0m, 0m, reason);

    /// <summary>Código normalizado: sin espacios y en mayúsculas.</summary>
    private static string NormalizeCode(string code) => code.Trim().ToUpperInvariant();
}
