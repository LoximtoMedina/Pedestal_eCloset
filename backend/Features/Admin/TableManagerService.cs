using System.Data;
using System.Data.Common;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Features.Admin.Dtos;

namespace Pedestal.Api.Features.Admin;

/// <summary>
/// Gestor CRUD genérico de las tablas de catálogo y configuración. Lee el esquema
/// real de SQL Server para armar el formulario y ejecuta altas, cambios y bajas
/// con parámetros. Las tablas transaccionales (facturas, movimientos, auditoría)
/// quedan fuera de la lista porque sus reglas de negocio viven en sus módulos.
/// </summary>
public sealed class TableManagerService
{
    // Tablas editables desde el gestor, con el nombre que ve el administrador.
    private static readonly (string Table, string Label)[] AllowedTables =
    [
        ("Nation", "Países"),
        ("WorkArea", "Áreas de trabajo"),
        ("Store", "Tiendas"),
        ("Role", "Roles"),
        ("Permission", "Permisos"),
        ("Position", "Cargos"),
        ("ClotheType", "Tipos de prenda"),
        ("Size", "Tallas"),
        ("Color", "Colores"),
        ("ExpenseCategory", "Categorías de egreso"),
        ("PaymentMethod", "Métodos de pago"),
        ("LegalEntity", "Entidades legales"),
        ("Supplier", "Proveedores"),
        ("Outfit", "Outfits"),
        ("Cubicle", "Cubículos"),
        ("Rack", "Estantes"),
        ("Discounts", "Descuentos"),
        ("DiscountTarget", "Destinos de descuento"),
        ("Coupons", "Cupones"),
        ("Taxes", "Impuestos"),
    ];

    private const int DefaultPageSize = 25;

    private readonly PedestalDbContext _db;

    public TableManagerService(PedestalDbContext db)
    {
        _db = db;
    }

    // ------------------------------------------------------------------
    // Catálogo de tablas
    // ------------------------------------------------------------------

    /// <summary>Tablas editables que existen en la base y cuántas columnas tienen.</summary>
    public async Task<ServiceResult<List<TableCatalogItemDto>>> GetTablesAsync(CancellationToken ct = default)
    {
        var connection = await OpenAsync(ct);

        var existing = new List<TableCatalogItemDto>();

        foreach (var (table, label) in AllowedTables)
        {
            var columns = await LoadColumnsAsync(connection, table, ct);
            if (columns.Count == 0)
                continue;

            existing.Add(new TableCatalogItemDto
            {
                Name = table,
                Label = label,
                ColumnCount = columns.Count
            });
        }

        return ServiceResult<List<TableCatalogItemDto>>.Ok(existing);
    }

    // ------------------------------------------------------------------
    // Consulta de filas
    // ------------------------------------------------------------------

    /// <summary>Página de filas de la tabla pedida, con el esquema de sus columnas.</summary>
    public async Task<ServiceResult<TableRowsDto>> GetRowsAsync(
        string table,
        int page,
        int pageSize,
        string? search,
        CancellationToken ct = default)
    {
        var label = LabelOf(table);
        if (label is null)
            return ServiceResult<TableRowsDto>.Fail(404, "Tabla no disponible", "La tabla solicitada no está en el gestor.");

        var connection = await OpenAsync(ct);
        var columns = await LoadColumnsAsync(connection, table, ct);

        if (columns.Count == 0)
            return ServiceResult<TableRowsDto>.Fail(404, "Tabla inexistente", "La tabla no existe en la base de datos.");

        var currentPage = page < 1 ? 1 : page;
        var currentSize = pageSize is < 1 or > 200 ? DefaultPageSize : pageSize;

        var filters = BuildSearch(columns, search);
        var primaryKey = columns.FirstOrDefault(column => column.IsPrimaryKey)?.Name;

        var total = await CountAsync(connection, table, filters, ct);

        using var command = connection.CreateCommand();
        command.CommandText =
            $"SELECT * FROM [{table}]{filters.Sql} " +
            $"ORDER BY {(primaryKey is null ? "(SELECT NULL)" : $"[{primaryKey}]")} " +
            "OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY";
        AddParameter(command, "@offset", (currentPage - 1) * currentSize);
        AddParameter(command, "@limit", currentSize);
        filters.Apply(command);

        var rows = new List<Dictionary<string, string?>>();

        using (var reader = await command.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct))
            {
                var row = new Dictionary<string, string?>();

                for (var index = 0; index < reader.FieldCount; index++)
                {
                    var value = await reader.IsDBNullAsync(index, ct) ? null : reader.GetValue(index);
                    row[reader.GetName(index)] = ToText(value);
                }

                rows.Add(row);
            }
        }

        return ServiceResult<TableRowsDto>.Ok(new TableRowsDto
        {
            Name = table,
            Label = label,
            Columns = columns,
            Rows = rows,
            Total = total,
            Page = currentPage,
            PageSize = currentSize
        });
    }

    /// <summary>
    /// Opciones de una columna que es llave foránea: las filas existentes de la
    /// tabla referenciada, para elegirlas en el formulario en vez de escribir el id.
    /// </summary>
    public async Task<ServiceResult<List<TableOptionDto>>> GetColumnOptionsAsync(
        string table,
        string column,
        CancellationToken ct = default)
    {
        if (LabelOf(table) is null)
            return ServiceResult<List<TableOptionDto>>.Fail(404, "Tabla no disponible", "La tabla solicitada no está en el gestor.");

        var connection = await OpenAsync(ct);
        var columns = await LoadColumnsAsync(connection, table, ct);
        var target = columns.FirstOrDefault(item => string.Equals(item.Name, column, StringComparison.OrdinalIgnoreCase));

        if (target?.ReferencesTable is null || target.ReferencesColumn is null)
            return ServiceResult<List<TableOptionDto>>.Fail(400, "No es llave foránea", "La columna no referencia a otra tabla.");

        var referenced = await LoadColumnsAsync(connection, target.ReferencesTable, ct);
        var primaryKey = referenced.FirstOrDefault(item => item.IsPrimaryKey);

        if (primaryKey is null)
            return ServiceResult<List<TableOptionDto>>.Fail(409, "Sin clave primaria", "La tabla referenciada no tiene una clave simple.");

        // etiqueta legible: la primera columna de texto de la tabla referenciada
        var display = referenced.FirstOrDefault(item =>
            !item.IsPrimaryKey && item.DataType is "nvarchar" or "varchar" or "char" or "nchar")
            ?? primaryKey;

        var options = new List<TableOptionDto>();

        using var command = connection.CreateCommand();
        command.CommandText = display.Name == primaryKey.Name
            ? $"SELECT TOP 500 [{primaryKey.Name}] FROM [{target.ReferencesTable}] ORDER BY [{primaryKey.Name}]"
            : $"SELECT TOP 500 [{primaryKey.Name}], [{display.Name}] FROM [{target.ReferencesTable}] ORDER BY [{display.Name}]";

        using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var value = ToText(reader.GetValue(0)) ?? string.Empty;
            options.Add(new TableOptionDto
            {
                Value = value,
                Label = reader.FieldCount > 1 ? ToText(reader.GetValue(1)) ?? value : value
            });
        }

        return ServiceResult<List<TableOptionDto>>.Ok(options);
    }

    // ------------------------------------------------------------------
    // Altas, cambios y bajas
    // ------------------------------------------------------------------

    /// <summary>Inserta una fila con los valores recibidos y devuelve la tabla recargada.</summary>
    public async Task<ServiceResult<TableRowsDto>> InsertRowAsync(
        string table,
        TableRowUpsertDto dto,
        CancellationToken ct = default)
    {
        var label = LabelOf(table);
        if (label is null)
            return ServiceResult<TableRowsDto>.Fail(404, "Tabla no disponible", "La tabla solicitada no está en el gestor.");

        var connection = await OpenAsync(ct);
        var columns = await LoadColumnsAsync(connection, table, ct);

        // la identidad y la clave se generan en la base: no se envían en el alta
        var usable = columns
            .Where(column => !column.IsIdentity)
            .Where(column => dto.Values.ContainsKey(column.Name))
            .ToList();

        if (usable.Count == 0)
            return ServiceResult<TableRowsDto>.Fail(400, "Sin datos", "Envíe al menos una columna editable.");

        using var command = connection.CreateCommand();
        var names = string.Join(", ", usable.Select(column => $"[{column.Name}]"));
        var parameters = string.Join(", ", usable.Select((_, index) => $"@p{index}"));
        command.CommandText = $"INSERT INTO [{table}] ({names}) VALUES ({parameters})";

        for (var index = 0; index < usable.Count; index++)
        {
            AddParameter(command, $"@p{index}", dto.Values[usable[index].Name]);
        }

        try
        {
            await command.ExecuteNonQueryAsync(ct);
        }
        catch (DbException exception)
        {
            return ServiceResult<TableRowsDto>.Fail(409, "No se pudo guardar", exception.Message);
        }

        return await GetRowsAsync(table, 1, DefaultPageSize, null, ct);
    }

    /// <summary>Actualiza una fila por su clave y devuelve la tabla recargada.</summary>
    public async Task<ServiceResult<TableRowsDto>> UpdateRowAsync(
        string table,
        string id,
        TableRowUpsertDto dto,
        CancellationToken ct = default)
    {
        var label = LabelOf(table);
        if (label is null)
            return ServiceResult<TableRowsDto>.Fail(404, "Tabla no disponible", "La tabla solicitada no está en el gestor.");

        var connection = await OpenAsync(ct);
        var columns = await LoadColumnsAsync(connection, table, ct);
        var primaryKey = columns.FirstOrDefault(column => column.IsPrimaryKey);

        if (primaryKey is null)
            return ServiceResult<TableRowsDto>.Fail(409, "Sin clave primaria", "La tabla no tiene una clave simple para editar filas.");

        var usable = columns
            .Where(column => !column.IsIdentity && !column.IsPrimaryKey)
            .Where(column => dto.Values.ContainsKey(column.Name))
            .ToList();

        if (usable.Count == 0)
            return ServiceResult<TableRowsDto>.Fail(400, "Sin datos", "Envíe al menos una columna editable.");

        using var command = connection.CreateCommand();
        var assignments = usable.Select((column, index) => $"[{column.Name}] = @p{index}");
        command.CommandText =
            $"UPDATE [{table}] SET {string.Join(", ", assignments)} WHERE [{primaryKey.Name}] = @id";

        for (var index = 0; index < usable.Count; index++)
        {
            AddParameter(command, $"@p{index}", dto.Values[usable[index].Name]);
        }

        AddParameter(command, "@id", id);

        try
        {
            var affected = await command.ExecuteNonQueryAsync(ct);
            if (affected == 0)
                return ServiceResult<TableRowsDto>.Fail(404, "Fila inexistente", "No se encontró la fila indicada.");
        }
        catch (DbException exception)
        {
            return ServiceResult<TableRowsDto>.Fail(409, "No se pudo guardar", exception.Message);
        }

        return await GetRowsAsync(table, 1, DefaultPageSize, null, ct);
    }

    /// <summary>Borra una fila por su clave; la base rechaza el borrado si tiene dependencias.</summary>
    public async Task<ServiceResult<bool>> DeleteRowAsync(
        string table,
        string id,
        CancellationToken ct = default)
    {
        if (LabelOf(table) is null)
            return ServiceResult<bool>.Fail(404, "Tabla no disponible", "La tabla solicitada no está en el gestor.");

        var connection = await OpenAsync(ct);
        var columns = await LoadColumnsAsync(connection, table, ct);
        var primaryKey = columns.FirstOrDefault(column => column.IsPrimaryKey);

        if (primaryKey is null)
            return ServiceResult<bool>.Fail(409, "Sin clave primaria", "La tabla no tiene una clave simple para borrar filas.");

        using var command = connection.CreateCommand();
        command.CommandText = $"DELETE FROM [{table}] WHERE [{primaryKey.Name}] = @id";
        AddParameter(command, "@id", id);

        try
        {
            var affected = await command.ExecuteNonQueryAsync(ct);
            if (affected == 0)
                return ServiceResult<bool>.Fail(404, "Fila inexistente", "No se encontró la fila indicada.");
        }
        catch (DbException exception)
        {
            return ServiceResult<bool>.Fail(409, "No se pudo borrar", exception.Message);
        }

        return ServiceResult<bool>.Ok(true);
    }

    // ------------------------------------------------------------------
    // Ayudantes de esquema y SQL
    // ------------------------------------------------------------------

    private static string? LabelOf(string table) =>
        AllowedTables
            .FirstOrDefault(entry => string.Equals(entry.Table, table, StringComparison.OrdinalIgnoreCase))
            .Label;

    private async Task<DbConnection> OpenAsync(CancellationToken ct)
    {
        var connection = _db.Database.GetDbConnection();

        if (connection.State != ConnectionState.Open)
            await connection.OpenAsync(ct);

        return connection;
    }

    // Columnas reales de la tabla, con clave primaria e identidad.
    private static async Task<List<TableColumnDto>> LoadColumnsAsync(
        DbConnection connection,
        string table,
        CancellationToken ct)
    {
        var primaryKeys = await LoadPrimaryKeysAsync(connection, table, ct);
        var foreignKeys = await LoadForeignKeysAsync(connection, table, ct);
        var columns = new List<TableColumnDto>();

        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT c.COLUMN_NAME, c.DATA_TYPE, c.IS_NULLABLE, c.CHARACTER_MAXIMUM_LENGTH,
                   COLUMNPROPERTY(OBJECT_ID(c.TABLE_NAME), c.COLUMN_NAME, 'IsIdentity') AS IsIdentity
            FROM INFORMATION_SCHEMA.COLUMNS c
            WHERE c.TABLE_NAME = @table
            ORDER BY c.ORDINAL_POSITION
            """;
        AddParameter(command, "@table", table);

        using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var name = reader.GetString(0);
            var reference = foreignKeys.TryGetValue(name, out var found) ? found : (null, null);

            columns.Add(new TableColumnDto
            {
                Name = name,
                DataType = reader.GetString(1),
                Nullable = reader.GetString(2).Equals("YES", StringComparison.OrdinalIgnoreCase),
                MaxLength = await reader.IsDBNullAsync(3, ct) ? null : Convert.ToInt32(reader.GetValue(3)),
                IsIdentity = !await reader.IsDBNullAsync(4, ct) && Convert.ToInt32(reader.GetValue(4)) == 1,
                IsPrimaryKey = primaryKeys.Contains(name, StringComparer.OrdinalIgnoreCase),
                ReferencesTable = reference.Item1,
                ReferencesColumn = reference.Item2
            });
        }

        return columns;
    }

    // Llaves foráneas de la tabla: columna local → tabla y columna referenciadas.
    private static async Task<Dictionary<string, (string? Table, string? Column)>> LoadForeignKeysAsync(
        DbConnection connection,
        string table,
        CancellationToken ct)
    {
        var keys = new Dictionary<string, (string? Table, string? Column)>(StringComparer.OrdinalIgnoreCase);

        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT kcu.COLUMN_NAME, ccu.TABLE_NAME, ccu.COLUMN_NAME
            FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu
            INNER JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
                ON rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
            INNER JOIN INFORMATION_SCHEMA.CONSTRAINT_COLUMN_USAGE ccu
                ON ccu.CONSTRAINT_NAME = rc.UNIQUE_CONSTRAINT_NAME
            WHERE kcu.TABLE_NAME = @table
            """;
        AddParameter(command, "@table", table);

        using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            keys[reader.GetString(0)] = (reader.GetString(1), reader.GetString(2));
        }

        return keys;
    }

    private static async Task<HashSet<string>> LoadPrimaryKeysAsync(
        DbConnection connection,
        string table,
        CancellationToken ct)
    {
        var keys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT k.COLUMN_NAME
            FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t
            INNER JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
                ON k.CONSTRAINT_NAME = t.CONSTRAINT_NAME
            WHERE t.TABLE_NAME = @table AND t.CONSTRAINT_TYPE = 'PRIMARY KEY'
            """;
        AddParameter(command, "@table", table);

        using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            keys.Add(reader.GetString(0));
        }

        return keys;
    }

    // Filtro de búsqueda de texto sobre las columnas de caracteres.
    private static SearchFilter BuildSearch(List<TableColumnDto> columns, string? search)
    {
        var textColumns = columns
            .Where(column => column.DataType is "nvarchar" or "varchar" or "nchar" or "char" or "text" or "ntext")
            .Select(column => column.Name)
            .ToList();

        if (string.IsNullOrWhiteSpace(search) || textColumns.Count == 0)
            return new SearchFilter(string.Empty, null);

        var clauses = string.Join(" OR ", textColumns.Select(column => $"CAST([{column}] AS nvarchar(max)) LIKE @search"));
        return new SearchFilter($" WHERE ({clauses})", $"%{search.Trim()}%");
    }

    private static async Task<int> CountAsync(
        DbConnection connection,
        string table,
        SearchFilter filters,
        CancellationToken ct)
    {
        using var command = connection.CreateCommand();
        command.CommandText = $"SELECT COUNT(*) FROM [{table}]{filters.Sql}";
        filters.Apply(command);

        var value = await command.ExecuteScalarAsync(ct);
        return value is null or DBNull ? 0 : Convert.ToInt32(value);
    }

    private static void AddParameter(DbCommand command, string name, object? value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value switch
        {
            null => DBNull.Value,
            string text when text.Length == 0 => DBNull.Value,
            _ => value
        };
        command.Parameters.Add(parameter);
    }

    private static string? ToText(object? value) => value switch
    {
        null => null,
        DateTime date => date.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
        DateOnly date => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        bool flag => flag ? "1" : "0",
        byte[] bytes => Convert.ToBase64String(bytes),
        IFormattable formattable => formattable.ToString(null, CultureInfo.InvariantCulture),
        _ => value.ToString()
    };

    // Filtro de búsqueda reutilizable entre la consulta y el conteo.
    private sealed record SearchFilter(string Sql, string? SearchTerm)
    {
        public void Apply(DbCommand command)
        {
            if (SearchTerm is not null)
                AddParameter(command, "@search", SearchTerm);
        }
    }
}
