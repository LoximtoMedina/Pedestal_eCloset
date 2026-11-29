using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;

namespace Pedestal.Api.Rules;

/// <summary>
/// Regla compartida de stock: repone las cantidades de una factura anulada en el
/// cubículo de la tienda del documento y deja el rastro en StockMovement.
/// La usan Pos (anulación en tienda) y User (cancelación de un pedido).
/// </summary>
public sealed class StockRules
{
    private readonly PedestalDbContext _db;

    public StockRules(PedestalDbContext db)
    {
        _db = db;
    }

    /// <summary>
    /// Devuelve al stock todas las líneas de la factura. Debe llamarse dentro de la
    /// transacción que anula y con Bill.BillDetails cargadas.
    /// </summary>
    public async Task RestoreBillStockAsync(
        Bill bill,
        int? employeeId,
        string reason,
        DateTime now,
        CancellationToken ct = default)
    {
        foreach (var detail in bill.BillDetails)
        {
            // Se repone en el primer cubículo de la tienda del documento; si la variante
            // no tiene cubículo, el movimiento queda solo con la tienda como destino.
            var targetCubicle = await _db.ClothesInCubicles
                .Include(cic => cic.Cubicle)
                    .ThenInclude(c => c!.Rack)
                .Where(cic => cic.ClotheVariantId == detail.ClotheVariantId &&
                              cic.Cubicle != null &&
                              cic.Cubicle.Rack != null &&
                              cic.Cubicle.Rack.StoreId == bill.StoreId)
                .OrderBy(cic => cic.CubicleId)
                .FirstOrDefaultAsync(ct);

            if (targetCubicle is not null)
            {
                targetCubicle.Quantity += detail.Quantity;
                targetCubicle.UpdatedAt = now;
            }

            _db.StockMovements.Add(new StockMovement
            {
                ClotheVariantId = detail.ClotheVariantId,
                ToStoreId = bill.StoreId,
                ToCubicleId = targetCubicle?.CubicleId,
                BillDetailsId = detail.Id,
                EmployeeId = employeeId,
                Quantity = detail.Quantity,
                MovementType = "IN",
                Reason = reason,
                RegistrationDate = now,
                Active = true
            });
        }
    }
}
