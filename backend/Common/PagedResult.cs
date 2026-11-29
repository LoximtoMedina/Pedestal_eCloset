namespace Pedestal.Api.Common;

/// <summary>
/// Respuesta común de todos los listados paginados: la página pedida y el
/// total de registros que cumplen el filtro (para dibujar el paginador).
/// </summary>
public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);

/// <summary>
/// Parámetros de paginación y búsqueda que reciben los listados. Los límites
/// se aplican al asignar para que el cliente nunca pida páginas inválidas.
/// </summary>
public sealed class PagedQuery
{
    public const int MaxPageSize = 100;
    private const int DefaultPageSize = 20;

    private int _page = 1;
    private int _pageSize = DefaultPageSize;

    /// <summary>Número de página, empezando en 1.</summary>
    public int Page
    {
        get => _page;
        set => _page = value < 1 ? 1 : value;
    }

    /// <summary>Tamaño de página; se acota a un máximo de 100 filas.</summary>
    public int PageSize
    {
        get => _pageSize;
        set => _pageSize = value switch
        {
            < 1 => DefaultPageSize,
            > MaxPageSize => MaxPageSize,
            _ => value
        };
    }

    /// <summary>Texto libre para filtrar el listado.</summary>
    public string? Search { get; set; }

    /// <summary>Búsqueda ya recortada, o null cuando no se pidió filtrar.</summary>
    public string? NormalizedSearch =>
        string.IsNullOrWhiteSpace(Search) ? null : Search.Trim();

    /// <summary>Filas que hay que saltar según la página pedida.</summary>
    public int Skip => (Page - 1) * PageSize;
}
