using System.Text.Json;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;

namespace Pedestal.Api.Common;

/// <summary>
/// Punto único para escribir AuditLog. No guarda por sí mismo: el servicio del
/// feature lo llama antes de su SaveChanges para que la auditoría entre en la
/// misma transacción que el cambio de datos.
/// </summary>
public sealed class AuditService
{
    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull
    };

    private readonly PedestalDbContext _db;

    public AuditService(PedestalDbContext db)
    {
        _db = db;
    }

    /// <summary>Registra un INSERT, UPDATE, DELETE o LOGIN sobre una tabla.</summary>
    public void Log(
        string tableName,
        string actionType,
        string recordId,
        int? accountId,
        object? newValues = null,
        object? oldValues = null)
    {
        _db.AuditLogs.Add(new AuditLog
        {
            TableName = tableName,
            ActionType = actionType,
            RecordId = recordId,
            OldValues = Serialize(oldValues),
            NewValues = Serialize(newValues),
            AuditDate = DateTime.UtcNow,
            // Un 0 significa "sin cuenta" (procesos internos) y rompería la FK.
            AccountId = accountId is > 0 ? accountId : null
        });
    }

    /// <summary>Serializa el estado del registro; null cuando no se envía ese lado del cambio.</summary>
    private static string? Serialize(object? values) =>
        values is null ? null : JsonSerializer.Serialize(values, SerializerOptions);
}
