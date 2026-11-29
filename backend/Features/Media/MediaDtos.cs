namespace Pedestal.Api.Features.Media;

/// <summary>
/// Datos que devuelve la API al subir una imagen.
/// En la base de datos se guarda <see cref="FileId"/> o <see cref="Url"/> (no el archivo).
/// </summary>
public sealed record UploadImageResponseDto(string FileId, string Url);
