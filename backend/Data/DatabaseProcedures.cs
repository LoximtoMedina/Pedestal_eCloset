using System.Data;
using System.Data.Common;
using Microsoft.EntityFrameworkCore;

namespace Pedestal.Api.Data;

/// <summary>Saldo de una tienda en un rango de fechas (resultado de usp_StoreBalance).</summary>
public sealed record StoreBalanceResult(int StoreId, decimal Income, decimal Expenses, decimal Profit);

/// <summary>Saldo consolidado de un área (resultado de usp_AreaBalance).</summary>
public sealed record AreaBalanceResult(
    int WorkAreaId, decimal Income, decimal Expenses, decimal Profit, int StoreCount);

/// <summary>Saldo consolidado de la empresa (resultado de usp_NationalBalance).</summary>
public sealed record NationalBalanceResult(
    decimal Income, decimal Expenses, decimal Profit, int AreaCount, int StoreCount);

/// <summary>Variante por debajo del mínimo en una tienda (resultado de usp_LowStock).</summary>
public sealed record LowStockResult(
    int StoreId, string StoreName, int ClotheVariantId, string Sku, string ClotheName,
    string SizeName, string ColorName, int Quantity, int MinStock);

/// <summary>Faltante de la tienda y si sus proveedores pueden surtirlo (usp_StoreShortage).</summary>
public sealed record ShortageResult(
    int ClotheVariantId, string Sku, string ClotheName, int MinStock, int Quantity,
    int Missing, int SuppliersAvailable, string Advice);

/// <summary>Cupón disponible del cliente (resultado de usp_UserCoupons).</summary>
public sealed record UserCouponResult(
    int Id, string Name, string Code, string DiscountKind, decimal? Percentage, decimal? Amount,
    DateTime StartDate, DateTime FinishDate, decimal MinPurchaseAmount, int? UsesLeft);

/// <summary>Resumen de planilla de una tienda (resultado de usp_PayrollSummary).</summary>
public sealed record PayrollSummaryResult(
    int StoreId, DateOnly PeriodStart, DateOnly PeriodEnd, int EmployeeCount, decimal TotalGross,
    decimal TotalDeductions, decimal TotalNet, decimal TotalPaid, decimal TotalPending);

/// <summary>
/// Acceso a los objetos programables del esquema: los diez procedimientos
/// almacenados (usp_*) y la función fn_VariantPrice. El resto de consultas del
/// aplicativo van por EF Core; lo que el script resuelve como procedimiento se
/// invoca desde aquí para no duplicar la lógica en C#.
/// </summary>
public sealed class DatabaseProcedures
{
    // Códigos de salida de usp_RespondStockTransfer.
    public const int TransferApproved = 0;
    public const int TransferRejected = 1;
    public const int TransferNotFound = 2;
    public const int TransferAlreadyResolved = 3;
    public const int TransferInsufficientStock = 4;
    public const int TransferWithoutDestination = 5;

    // Códigos de salida de usp_RegisterAttendance.
    public const int AttendanceRegistered = 0;
    public const int AttendanceWithoutCheckIn = 1;
    public const int AttendanceAlreadyRegistered = 2;
    public const int AttendanceWithoutStore = 3;
    public const int AttendanceInvalidKind = 6;

    private readonly PedestalDbContext _db;

    public DatabaseProcedures(PedestalDbContext db)
    {
        _db = db;
    }

    // ------------------------------------------------------------------
    // Funciones
    // ------------------------------------------------------------------

    /// <summary>Precio de venta vigente de una variante (fn_VariantPrice).</summary>
    public async Task<decimal> VariantPriceAsync(int clotheVariantId, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand(
                "SELECT dbo.fn_VariantPrice(@ClotheVariantId)", CommandType.Text,
                [new Arg("@ClotheVariantId", DbType.Int32, clotheVariantId)]);

            var value = await command.ExecuteScalarAsync(ct);
            return value is null or DBNull ? 0m : Convert.ToDecimal(value);
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    // ------------------------------------------------------------------
    // Procedimientos
    // ------------------------------------------------------------------

    /// <summary>Balance de una tienda (usp_StoreBalance).</summary>
    public async Task<StoreBalanceResult> StoreBalanceAsync(
        int storeId, DateOnly? from, DateOnly? to, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand("dbo.usp_StoreBalance", CommandType.StoredProcedure,
            [
                new Arg("@StoreId", DbType.Int32, storeId),
                new Arg("@FromDate", DbType.Date, ToDbValue(from)),
                new Arg("@ToDate", DbType.Date, ToDbValue(to))
            ]);

            await using var reader = await command.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct))
            {
                return new StoreBalanceResult(storeId, 0m, 0m, 0m);
            }

            return new StoreBalanceResult(
                Int(reader, "Store_Id"), Money(reader, "Income"),
                Money(reader, "Expenses"), Money(reader, "Profit"));
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>Balance consolidado de un área (usp_AreaBalance).</summary>
    public async Task<AreaBalanceResult> AreaBalanceAsync(
        int areaId, DateOnly? from, DateOnly? to, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand("dbo.usp_AreaBalance", CommandType.StoredProcedure,
            [
                new Arg("@AreaId", DbType.Int32, areaId),
                new Arg("@FromDate", DbType.Date, ToDbValue(from)),
                new Arg("@ToDate", DbType.Date, ToDbValue(to))
            ]);

            await using var reader = await command.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct))
            {
                return new AreaBalanceResult(areaId, 0m, 0m, 0m, 0);
            }

            return new AreaBalanceResult(
                Int(reader, "WorkArea_Id"), Money(reader, "Income"), Money(reader, "Expenses"),
                Money(reader, "Profit"), Int(reader, "StoreCount"));
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>Balance consolidado de la empresa (usp_NationalBalance).</summary>
    public async Task<NationalBalanceResult> NationalBalanceAsync(
        int? nationId, DateOnly? from, DateOnly? to, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand("dbo.usp_NationalBalance", CommandType.StoredProcedure,
            [
                new Arg("@NationId", DbType.Int32, nationId.HasValue ? nationId.Value : DBNull.Value),
                new Arg("@FromDate", DbType.Date, ToDbValue(from)),
                new Arg("@ToDate", DbType.Date, ToDbValue(to))
            ]);

            await using var reader = await command.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct))
            {
                return new NationalBalanceResult(0m, 0m, 0m, 0, 0);
            }

            return new NationalBalanceResult(
                Money(reader, "Income"), Money(reader, "Expenses"), Money(reader, "Profit"),
                Int(reader, "AreaCount"), Int(reader, "StoreCount"));
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>Variantes bajo el mínimo de una tienda (usp_LowStock).</summary>
    public async Task<List<LowStockResult>> LowStockAsync(int storeId, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand("dbo.usp_LowStock", CommandType.StoredProcedure,
                [new Arg("@StoreId", DbType.Int32, storeId)]);

            await using var reader = await command.ExecuteReaderAsync(ct);
            var rows = new List<LowStockResult>();

            while (await reader.ReadAsync(ct))
            {
                rows.Add(new LowStockResult(
                    Int(reader, "Store_Id"), Text(reader, "StoreName"), Int(reader, "ClotheVariant_Id"),
                    Text(reader, "Sku"), Text(reader, "ClotheName"), Text(reader, "SizeName"),
                    Text(reader, "ColorName"), Int(reader, "Quantity"), Int(reader, "MinStock")));
            }

            return rows;
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>Faltantes de la tienda con el consejo de reposición (usp_StoreShortage).</summary>
    public async Task<List<ShortageResult>> StoreShortageAsync(int storeId, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand("dbo.usp_StoreShortage", CommandType.StoredProcedure,
                [new Arg("@StoreId", DbType.Int32, storeId)]);

            await using var reader = await command.ExecuteReaderAsync(ct);
            var rows = new List<ShortageResult>();

            while (await reader.ReadAsync(ct))
            {
                rows.Add(new ShortageResult(
                    Int(reader, "ClotheVariant_Id"), Text(reader, "Sku"), Text(reader, "ClotheName"),
                    Int(reader, "MinStock"), Int(reader, "Quantity"), Int(reader, "Missing"),
                    Int(reader, "SuppliersAvailable"), Text(reader, "Advice")));
            }

            return rows;
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>Cupones vigentes del cliente (usp_UserCoupons).</summary>
    public async Task<List<UserCouponResult>> UserCouponsAsync(int userId, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand("dbo.usp_UserCoupons", CommandType.StoredProcedure,
                [new Arg("@UserId", DbType.Int32, userId)]);

            await using var reader = await command.ExecuteReaderAsync(ct);
            var rows = new List<UserCouponResult>();

            while (await reader.ReadAsync(ct))
            {
                rows.Add(new UserCouponResult(
                    Int(reader, "Id"), Text(reader, "Name"), Text(reader, "Code"),
                    Text(reader, "DiscountKind"), NullableMoney(reader, "Percentage"),
                    NullableMoney(reader, "Amount"), Date(reader, "StartDate"),
                    Date(reader, "FinishDate"), Money(reader, "MinPurchaseAmount"),
                    NullableInt(reader, "UsesLeft")));
            }

            return rows;
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>Resumen de planilla de una tienda (usp_PayrollSummary).</summary>
    public async Task<PayrollSummaryResult?> PayrollSummaryAsync(
        int storeId, DateOnly periodStart, DateOnly periodEnd, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand("dbo.usp_PayrollSummary", CommandType.StoredProcedure,
            [
                new Arg("@StoreId", DbType.Int32, storeId),
                new Arg("@PeriodStart", DbType.Date, ToDbValue(periodStart)),
                new Arg("@PeriodEnd", DbType.Date, ToDbValue(periodEnd))
            ]);

            await using var reader = await command.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct))
            {
                return null;
            }

            return new PayrollSummaryResult(
                Int(reader, "Store_Id"), DateOnly.FromDateTime(Date(reader, "PeriodStart")),
                DateOnly.FromDateTime(Date(reader, "PeriodEnd")), Int(reader, "EmployeeCount"),
                Money(reader, "TotalGross"), Money(reader, "TotalDeductions"), Money(reader, "TotalNet"),
                Money(reader, "TotalPaid"), Money(reader, "TotalPending"));
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>
    /// Crea la solicitud de traspaso (usp_RequestStockTransfer) y devuelve su Id.
    /// Null cuando el procedimiento rechaza los datos (cantidad, tiendas o variante).
    /// </summary>
    public async Task<int?> RequestStockTransferAsync(
        int clotheVariantId, int fromStoreId, int toStoreId, int quantity,
        int? requestedByEmployeeId, string? note, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand("dbo.usp_RequestStockTransfer", CommandType.StoredProcedure,
            [
                new Arg("@ClotheVariantId", DbType.Int32, clotheVariantId),
                new Arg("@FromStoreId", DbType.Int32, fromStoreId),
                new Arg("@ToStoreId", DbType.Int32, toStoreId),
                new Arg("@Quantity", DbType.Int32, quantity),
                new Arg("@RequestedByEmployeeId", DbType.Int32,
                    requestedByEmployeeId.HasValue ? requestedByEmployeeId.Value : DBNull.Value),
                new Arg("@Note", DbType.String, (object?)note ?? DBNull.Value, 200),
                new Arg("@RequestId", DbType.Int32, DBNull.Value, null, ParameterDirection.Output)
            ]);

            await command.ExecuteNonQueryAsync(ct);

            var output = command.Parameters["@RequestId"].Value;
            return output is null or DBNull ? null : Convert.ToInt32(output);
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>
    /// Aprueba o rechaza una solicitud de traspaso (usp_RespondStockTransfer).
    /// Devuelve el código de salida del procedimiento.
    /// </summary>
    public async Task<int> RespondStockTransferAsync(
        int requestId, bool accept, int? respondedByEmployeeId, string? note, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand("dbo.usp_RespondStockTransfer", CommandType.StoredProcedure,
            [
                new Arg("@RequestId", DbType.Int32, requestId),
                new Arg("@Accept", DbType.Boolean, accept),
                new Arg("@RespondedByEmployeeId", DbType.Int32,
                    respondedByEmployeeId.HasValue ? respondedByEmployeeId.Value : DBNull.Value),
                new Arg("@Note", DbType.String, (object?)note ?? DBNull.Value, 200),
                new Arg("@ResultCode", DbType.Int32, DBNull.Value, null, ParameterDirection.Output)
            ]);

            await command.ExecuteNonQueryAsync(ct);

            var output = command.Parameters["@ResultCode"].Value;
            return output is null or DBNull ? TransferNotFound : Convert.ToInt32(output);
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>
    /// Registra la llegada o la salida del día (usp_RegisterAttendance).
    /// Devuelve el código de salida del procedimiento.
    /// </summary>
    public async Task<int> RegisterAttendanceAsync(
        int employeeId, int? storeId, string kind, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand("dbo.usp_RegisterAttendance", CommandType.StoredProcedure,
            [
                new Arg("@EmployeeId", DbType.Int32, employeeId),
                new Arg("@StoreId", DbType.Int32, storeId.HasValue ? storeId.Value : DBNull.Value),
                new Arg("@Kind", DbType.String, kind, 3),
                new Arg("@ResultCode", DbType.Int32, DBNull.Value, null, ParameterDirection.Output)
            ]);

            await command.ExecuteNonQueryAsync(ct);

            var output = command.Parameters["@ResultCode"].Value;
            return output is null or DBNull ? AttendanceWithoutStore : Convert.ToInt32(output);
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    /// <summary>
    /// Tiendas y estado de una solicitud de traspaso. Permite validar el alcance
    /// del usuario antes de llamar a usp_RespondStockTransfer.
    /// </summary>
    public async Task<(int FromStoreId, int ToStoreId, string Status)?> StockTransferDetailsAsync(
        int requestId, CancellationToken ct = default)
    {
        await _db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = CreateCommand(
                @"SELECT TOP 1 FromStore_Id, ToStore_Id, Status
                  FROM dbo.StockTransferRequest WHERE Id = @RequestId AND Active = 1",
                CommandType.Text, [new Arg("@RequestId", DbType.Int32, requestId)]);

            await using var reader = await command.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct))
            {
                return null;
            }

            return (Int(reader, "FromStore_Id"), Int(reader, "ToStore_Id"), Text(reader, "Status"));
        }
        finally
        {
            await _db.Database.CloseConnectionAsync();
        }
    }

    // ------------------------------------------------------------------
    // Apoyo
    // ------------------------------------------------------------------

    /// <summary>Parámetro del comando: nombre, tipo, valor (y tamaño/dirección si aplica).</summary>
    private readonly record struct Arg(
        string Name, DbType Type, object Value, int? Size = null,
        ParameterDirection Direction = ParameterDirection.Input);

    private DbCommand CreateCommand(string commandText, CommandType commandType, IReadOnlyList<Arg> args)
    {
        var command = _db.Database.GetDbConnection().CreateCommand();
        command.CommandText = commandText;
        command.CommandType = commandType;
        command.CommandTimeout = 60;

        foreach (var arg in args)
        {
            var parameter = command.CreateParameter();
            parameter.ParameterName = arg.Name;
            parameter.DbType = arg.Type;
            parameter.Direction = arg.Direction;
            parameter.Value = arg.Value;

            if (arg.Size.HasValue)
            {
                parameter.Size = arg.Size.Value;
            }

            command.Parameters.Add(parameter);
        }

        return command;
    }

    // Las fechas viajan como DATE: se manda el día a medianoche y SQL Server lo
    // compara contra las columnas de fecha sin hora.
    private static object ToDbValue(DateOnly value) => value.ToDateTime(TimeOnly.MinValue);
    private static object ToDbValue(DateOnly? value) =>
        value.HasValue ? value.Value.ToDateTime(TimeOnly.MinValue) : DBNull.Value;

    private static string Text(DbDataReader reader, string column)
    {
        var ordinal = reader.GetOrdinal(column);
        return reader.IsDBNull(ordinal) ? string.Empty : reader.GetString(ordinal);
    }

    private static int Int(DbDataReader reader, string column)
    {
        var ordinal = reader.GetOrdinal(column);
        return reader.IsDBNull(ordinal) ? 0 : Convert.ToInt32(reader.GetValue(ordinal));
    }

    private static int? NullableInt(DbDataReader reader, string column)
    {
        var ordinal = reader.GetOrdinal(column);
        return reader.IsDBNull(ordinal) ? null : Convert.ToInt32(reader.GetValue(ordinal));
    }

    private static decimal Money(DbDataReader reader, string column)
    {
        var ordinal = reader.GetOrdinal(column);
        return reader.IsDBNull(ordinal) ? 0m : Convert.ToDecimal(reader.GetValue(ordinal));
    }

    private static decimal? NullableMoney(DbDataReader reader, string column)
    {
        var ordinal = reader.GetOrdinal(column);
        return reader.IsDBNull(ordinal) ? null : Convert.ToDecimal(reader.GetValue(ordinal));
    }

    private static DateTime Date(DbDataReader reader, string column)
    {
        var ordinal = reader.GetOrdinal(column);
        return reader.IsDBNull(ordinal) ? DateTime.MinValue : Convert.ToDateTime(reader.GetValue(ordinal));
    }
}
