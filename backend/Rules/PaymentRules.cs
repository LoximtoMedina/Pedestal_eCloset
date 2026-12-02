using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;

namespace Pedestal.Api.Rules;

/// <summary>Un pago propuesto: método, monto y tarjeta cuando el método la exige.</summary>
public sealed record PaymentInput(int PaymentMethodId, decimal Amount, int? PaymentCardId);

/// <summary>
/// Regla compartida de pagos: la suma debe igualar el total de la factura. En línea
/// el pago es 100% con tarjeta del usuario, vigente y de un método habilitado online.
/// La usan Shop (checkout) y, para validar métodos, Pos.
/// </summary>
public sealed class PaymentRules
{
    private readonly PedestalDbContext _db;

    public PaymentRules(PedestalDbContext db)
    {
        _db = db;
    }

    /// <summary>
    /// Valida pagos contra el total. Devuelve 400/404/409 con el motivo cuando no cuadra.
    /// </summary>
    public async Task<ServiceResult<bool>> ValidateAsync(
        IReadOnlyList<PaymentInput> payments,
        decimal total,
        bool online,
        int? userId = null,
        CancellationToken ct = default)
    {
        if (payments.Count == 0)
            return ServiceResult<bool>.Fail(400, "Pago requerido", "La factura necesita al menos un pago.");

        if (payments.Any(p => p.Amount <= 0m))
            return ServiceResult<bool>.Fail(400, "Monto inválido", "Cada pago debe ser mayor que cero.");

        var paidSum = Math.Round(payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);
        if (paidSum != Math.Round(total, 2, MidpointRounding.AwayFromZero))
            return ServiceResult<bool>.Fail(409, "Pago inválido",
                $"La suma de pagos ({paidSum}) debe igualar el total de la factura ({total}).");

        // En línea debe ser un único pago con tarjeta.
        if (online && payments.Count != 1)
            return ServiceResult<bool>.Fail(400, "Pago en línea inválido",
                "El checkout en línea se paga con una sola tarjeta.");

        var methodIds = payments.Select(p => p.PaymentMethodId).Distinct().ToList();
        var methods = await _db.PaymentMethods
            .AsNoTracking()
            .Where(pm => methodIds.Contains(pm.Id))
            .ToDictionaryAsync(pm => pm.Id, ct);

        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        foreach (var payment in payments)
        {
            if (!methods.TryGetValue(payment.PaymentMethodId, out var method) || !method.Active)
                return ServiceResult<bool>.Fail(404, "Método de pago inválido",
                    $"No existe el método de pago {payment.PaymentMethodId}.");

            if (online && !method.AllowedOnline)
                return ServiceResult<bool>.Fail(409, "Método no permitido",
                    $"El método '{method.Name}' no está habilitado para compras en línea.");

            if (!online && !method.AllowedInStore)
                return ServiceResult<bool>.Fail(409, "Método no permitido",
                    $"El método '{method.Name}' no está habilitado en tienda.");

            if (!method.RequiresCard)
                continue;

            if (!payment.PaymentCardId.HasValue)
                return ServiceResult<bool>.Fail(400, "Tarjeta requerida",
                    $"El método '{method.Name}' exige una tarjeta registrada.");

            var card = await _db.PaymentCards
                .AsNoTracking()
                .FirstOrDefaultAsync(c => c.Id == payment.PaymentCardId.Value && c.Active, ct);

            // La tarjeta debe ser del usuario de la sesión, nunca de otra persona.
            if (card is null || (userId.HasValue && card.UserId != userId.Value))
                return ServiceResult<bool>.Fail(404, "Tarjeta no encontrada",
                    "La tarjeta indicada no existe o no pertenece a tu cuenta.");

            if (card.ExpirationDate < today)
                return ServiceResult<bool>.Fail(409, "Tarjeta vencida",
                    "La tarjeta indicada está vencida.");
        }

        return ServiceResult<bool>.Ok(true);
    }
}
