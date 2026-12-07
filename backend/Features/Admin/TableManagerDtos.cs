namespace Pedestal.Api.Features.Admin.Dtos;

/// <summary>Tabla disponible en el gestor genérico (TableCatalogItemDto).</summary>
public sealed class TableCatalogItemDto
{
    public string Name { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public int ColumnCount { get; set; }
}

/// <summary>Columna de una tabla con su tipo y banderas de clave (TableColumnDto).</summary>
public sealed class TableColumnDto
{
    public string Name { get; set; } = string.Empty;
    public string DataType { get; set; } = string.Empty;
    public bool Nullable { get; set; }
    public bool IsPrimaryKey { get; set; }
    public bool IsIdentity { get; set; }
    public int? MaxLength { get; set; }
    /// <summary>Tabla referenciada cuando la columna es llave foránea.</summary>
    public string? ReferencesTable { get; set; }
    public string? ReferencesColumn { get; set; }
}

/// <summary>
/// Página de filas de una tabla. Cada fila es un diccionario columna → valor en
/// texto, para que el frontend pinte cualquier tabla sin conocer su forma.
/// </summary>
public sealed class TableRowsDto
{
    public string Name { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public List<TableColumnDto> Columns { get; set; } = [];
    public List<Dictionary<string, string?>> Rows { get; set; } = [];
    public int Total { get; set; }
    public int Page { get; set; }
    public int PageSize { get; set; }
}

/// <summary>Opción de una llave foránea para el selector (TableOptionDto).</summary>
public sealed class TableOptionDto
{
    public string Value { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
}

/// <summary>Valores de una fila para alta o edición (TableRowUpsertDto).</summary>
public sealed class TableRowUpsertDto
{
    public Dictionary<string, string?> Values { get; set; } = [];
}
