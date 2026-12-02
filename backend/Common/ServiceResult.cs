namespace Pedestal.Api.Common;

/// <summary>
/// Resultado uniforme de un servicio: o trae datos con el código de éxito que
/// eligió el controlador, o trae el error que se traduce a ProblemDetails.
/// </summary>
public sealed record ServiceResult<T>(
    bool IsSuccess,
    int StatusCode,
    string? ErrorTitle,
    string? ErrorDetail,
    T? Data = default)
{
    /// <summary>Construye una respuesta exitosa con el código HTTP indicado.</summary>
    public static ServiceResult<T> Ok(T data, int statusCode = 200) =>
        new(true, statusCode, null, null, data);

    /// <summary>Construye una respuesta de error (400/401/403/404/409).</summary>
    public static ServiceResult<T> Fail(int statusCode, string title, string detail) =>
        new(false, statusCode, title, detail);
}
