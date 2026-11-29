using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Microsoft.Extensions.Options;

namespace Pedestal.Api.Infrastructure.Storage;

/// <summary>
/// Guarda las imágenes en Cloudinary (CDN).
/// Devuelve el PublicId como FileId y una URL con f_auto,q_auto (WebP/AVIF + compresión automática).
/// El cliente de Cloudinary se crea una sola vez (la clase se registra como Singleton).
/// </summary>
public sealed class CloudinaryImageStorage : IImageStorage
{
    private readonly CloudinaryOptions _options;
    private readonly ILogger<CloudinaryImageStorage> _logger;
    private readonly SemaphoreSlim _initLock = new(1, 1);
    private Cloudinary? _cloudinary;

    public CloudinaryImageStorage(
        IOptions<CloudinaryOptions> options,
        ILogger<CloudinaryImageStorage> logger)
    {
        _options = options.Value;
        _logger = logger;
    }

    public async Task<StoredFile> UploadAsync(Stream content, string fileName, string contentType, CancellationToken ct = default)
    {
        var cloudinary = await GetClientAsync(ct);

        var uploadParams = new ImageUploadParams
        {
            File = new FileDescription(SanitizeFileName(fileName), content),
            Folder = string.IsNullOrWhiteSpace(_options.Folder) ? null : _options.Folder.Trim('/'),
            UseFilename = true,
            UniqueFilename = false,
            Overwrite = false
        };

        var result = await cloudinary.UploadAsync(uploadParams, ct);
        if (result.Error is not null)
            throw new InvalidOperationException($"Cloudinary rechazó la imagen: {result.Error.Message}");

        var url = cloudinary.Api.UrlImgUp
            .Secure(true)
            .Transform(new Transformation().FetchFormat("auto").Quality("auto"))
            .BuildUrl(result.PublicId);

        _logger.LogInformation("Imagen {PublicId} subida a Cloudinary.", result.PublicId);

        return new StoredFile(result.PublicId, url);
    }

    public async Task DeleteAsync(string fileId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(fileId))
            return;

        var cloudinary = await GetClientAsync(ct);
        // Invalidate = true purga la copia del CDN; sin esto la URL sigue sirviendo desde caché.
        var result = await cloudinary.DestroyAsync(
            new DeletionParams(fileId) { ResourceType = ResourceType.Image, Invalidate = true });

        if (result.Result is not ("ok" or "not found"))
            _logger.LogWarning("Cloudinary no pudo borrar {PublicId}: {Result}", fileId, result.Result);
    }

    private async Task<Cloudinary> GetClientAsync(CancellationToken ct)
    {
        if (_cloudinary is not null)
            return _cloudinary;

        await _initLock.WaitAsync(ct);
        try
        {
            if (_cloudinary is not null)
                return _cloudinary;

            if (string.IsNullOrWhiteSpace(_options.CloudName) ||
                string.IsNullOrWhiteSpace(_options.ApiKey) ||
                string.IsNullOrWhiteSpace(_options.ApiSecret))
                throw new InvalidOperationException(
                    "Faltan Cloudinary:CloudName, Cloudinary:ApiKey o Cloudinary:ApiSecret. Configúralos en User Secrets.");

            var account = new Account(_options.CloudName, _options.ApiKey, _options.ApiSecret);
            _cloudinary = new Cloudinary(account) { Api = { Secure = true } };

            return _cloudinary;
        }
        finally
        {
            _initLock.Release();
        }
    }

    /// <summary>Nombre único y seguro; se recorta para que la URL no exceda NVARCHAR(200).</summary>
    private static string SanitizeFileName(string fileName)
    {
        var name = Path.GetFileName(fileName);
        if (string.IsNullOrWhiteSpace(name))
            name = "imagen";

        foreach (var invalid in Path.GetInvalidFileNameChars())
            name = name.Replace(invalid, '_');

        name = name.Replace(' ', '_');

        return $"{Guid.NewGuid():N}_{(name.Length > 80 ? name[^80..] : name)}";
    }
}
