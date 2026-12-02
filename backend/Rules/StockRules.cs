using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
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

    /// <summary>Una línea de stock: variante y cantidad.</summary>
    public sealed record StockLine(int ClotheVariantId, int Quantity);

    /// <summary>
    /// Comprueba que la tienda tenga stock suficiente para todas las líneas (usa
    /// vw_StoreStock). Devuelve 409 con la variante que falta cuando no alcanza.
    /// </summary>
    public async Task<ServiceResult<bool>> EnsureAvailableAsync(
        int storeId, IReadOnlyList<StockLine> lines, CancellationToken ct = default)
    {
        foreach (var line in lines)
        {
            var available = await _db.VwStoreStocks
                .AsNoTracking()
                .Where(s => s.StoreId == storeId && s.ClotheVariantId == line.ClotheVariantId)
                .Select(s => s.Quantity ?? 0)
                .FirstOrDefaultAsync(ct);

            if (available < line.Quantity)
                return ServiceResult<bool>.Fail(409, "Stock insuficiente",
                    $"La variante {line.ClotheVariantId} solo tiene {available} unidades en la tienda.");
        }

        return ServiceResult<bool>.Ok(true);
    }

    /// <summary>
    /// Descuenta el stock de la tienda cubículo por cubículo y registra un movimiento
    /// OUT por cada tramo. Debe llamarse dentro de la transacción de la venta.
    /// </summary>
    public async Task<ServiceResult<bool>> DeductAsync(
        int storeId,
        IReadOnlyList<StockLine> lines,
        int? employeeId,
        string reason,
        DateTime now,
        CancellationToken ct = default)
    {
        foreach (var line in lines)
        {
            var cubicles = await _db.ClothesInCubicles
                .Include(cic => cic.Cubicle)
                    .ThenInclude(c => c!.Rack)
                .Where(cic => cic.ClotheVariantId == line.ClotheVariantId &&
                              cic.Quantity > 0 &&
                              cic.Cubicle != null &&
                              cic.Cubicle.Rack != null &&
                              cic.Cubicle.Rack.StoreId == storeId)
                .OrderByDescending(cic => cic.Quantity)
                .ToListAsync(ct);

            var available = cubicles.Sum(c => c.Quantity);
            if (available < line.Quantity)
                return ServiceResult<bool>.Fail(409, "Stock insuficiente",
                    $"La variante {line.ClotheVariantId} solo tiene {available} unidades en la tienda.");

            var remaining = line.Quantity;
            foreach (var cubicle in cubicles)
            {
                if (remaining == 0)
                    break;

                var take = Math.Min(cubicle.Quantity, remaining);
                cubicle.Quantity -= take;
                cubicle.UpdatedAt = now;
                remaining -= take;

                _db.StockMovements.Add(new StockMovement
                {
                    ClotheVariantId = line.ClotheVariantId,
                    FromStoreId = storeId,
                    FromCubicleId = cubicle.CubicleId,
                    EmployeeId = employeeId,
                    Quantity = take,
                    MovementType = "OUT",
                    Reason = reason,
                    RegistrationDate = now,
                    Active = true
                });
            }
        }

        return ServiceResult<bool>.Ok(true);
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
