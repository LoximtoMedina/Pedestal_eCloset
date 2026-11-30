namespace Pedestal.Api.Infrastructure.Storage;

/// <summary>
/// Archivo de imagen guardado en un almacenamiento externo.
/// La base de datos solo conserva <see cref="FileId"/> o <see cref="Url"/>.
/// </summary>
public sealed record StoredFile(string FileId, string Url);

public interface IImageStorage
{
    /// <summary>Sube una imagen y devuelve su id y su URL pública.</summary>
    Task<StoredFile> UploadAsync(Stream content, string fileName, string contentType, CancellationToken ct = default);

    /// <summary>Elimina la imagen del almacenamiento externo.</summary>
    Task DeleteAsync(string fileId, CancellationToken ct = default);
}
