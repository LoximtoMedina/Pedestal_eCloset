using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Common;
using Pedestal.Api.Features.Admin.Dtos;

namespace Pedestal.Api.Features.Admin;

/// <summary>
/// Gestor CRUD genérico de las tablas de catálogo (api/admin/tables). El
/// administrador elige la tabla y el frontend arma el formulario con el esquema
/// real; el servicio valida la tabla contra su lista blanca.
/// </summary>
[ApiController]
[Route("api/admin/tables")]
[Authorize]
public sealed class TablesController : ControllerBase
{
    private readonly TableManagerService _tableManager;

    public TablesController(TableManagerService tableManager)
    {
        _tableManager = tableManager;
    }

    /// <summary>Tablas editables disponibles en el gestor.</summary>
    [HttpGet]
    [Authorize(Policy = PermissionCodes.SecurityRead)]
    [ProducesResponseType(typeof(List<TableCatalogItemDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetTables(CancellationToken ct)
    {
        var result = await _tableManager.GetTablesAsync(ct);
        return this.ToActionResult(result);
    }

    /// <summary>Filas de una tabla con el esquema de sus columnas, paginadas.</summary>
    [HttpGet("{table}")]
    [Authorize(Policy = PermissionCodes.SecurityRead)]
    [ProducesResponseType(typeof(TableRowsDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetRows(
        [FromRoute] string table,
        [FromQuery] int page,
        [FromQuery] int pageSize,
        [FromQuery] string? search,
        CancellationToken ct)
    {
        var result = await _tableManager.GetRowsAsync(table, page, pageSize, search, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Opciones de una columna que es llave foránea (filas existentes de la tabla referenciada).</summary>
    [HttpGet("{table}/options/{column}")]
    [Authorize(Policy = PermissionCodes.SecurityRead)]
    [ProducesResponseType(typeof(List<TableOptionDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> GetOptions(
        [FromRoute] string table,
        [FromRoute] string column,
        CancellationToken ct)
    {
        var result = await _tableManager.GetColumnOptionsAsync(table, column, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Inserta una fila con los valores enviados.</summary>
    [HttpPost("{table}")]
    [Authorize(Policy = PermissionCodes.SecurityCreate)]
    [ProducesResponseType(typeof(TableRowsDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Insert(
        [FromRoute] string table,
        [FromBody] TableRowUpsertDto dto,
        CancellationToken ct)
    {
        var result = await _tableManager.InsertRowAsync(table, dto, ct);
        return this.ToActionResult(result, StatusCodes.Status201Created);
    }

    /// <summary>Actualiza la fila indicada por su clave primaria.</summary>
    [HttpPut("{table}/{id}")]
    [Authorize(Policy = PermissionCodes.SecurityUpdate)]
    [ProducesResponseType(typeof(TableRowsDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(
        [FromRoute] string table,
        [FromRoute] string id,
        [FromBody] TableRowUpsertDto dto,
        CancellationToken ct)
    {
        var result = await _tableManager.UpdateRowAsync(table, id, dto, ct);
        return this.ToActionResult(result);
    }

    /// <summary>Borra la fila indicada; la base rechaza el borrado si tiene dependencias.</summary>
    [HttpDelete("{table}/{id}")]
    [Authorize(Policy = PermissionCodes.SecurityDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(
        [FromRoute] string table,
        [FromRoute] string id,
        CancellationToken ct)
    {
        var result = await _tableManager.DeleteRowAsync(table, id, ct);
        return this.ToActionResult(result, StatusCodes.Status204NoContent);
    }
}
