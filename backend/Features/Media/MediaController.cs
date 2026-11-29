using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Infrastructure.Storage;

namespace Pedestal.Api.Features.Media;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public sealed class MediaController : ControllerBase
{
    private const long MaxFileSizeBytes = 8 * 1024 * 1024;

    private static readonly HashSet<string> AllowedContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif"
    };

    private readonly IImageStorage _imageStorage;

    public MediaController(IImageStorage imageStorage)
    {
        _imageStorage = imageStorage;
    }

    /// <summary>Sube una imagen al almacenamiento configurado y devuelve su id y su URL pública.</summary>
    [HttpPost("images")]
    [RequestSizeLimit(MaxFileSizeBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxFileSizeBytes)]
    [ProducesResponseType(typeof(UploadImageResponseDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UploadImage(IFormFile? file, CancellationToken ct)
    {
        if (file is null || file.Length == 0)
            return Problem(statusCode: StatusCodes.Status400BadRequest,
                title: "Archivo requerido",
                detail: "Adjunta la imagen en el campo 'file' del formulario.");

        if (file.Length > MaxFileSizeBytes)
            return Problem(statusCode: StatusCodes.Status400BadRequest,
                title: "Archivo demasiado grande",
                detail: "El tamaño máximo permitido es 8 MB.");

        if (!AllowedContentTypes.Contains(file.ContentType))
            return Problem(statusCode: StatusCodes.Status400BadRequest,
                title: "Formato no permitido",
                detail: "Solo se aceptan imágenes JPEG, PNG, WebP o GIF.");

        await using var stream = file.OpenReadStream();
        var stored = await _imageStorage.UploadAsync(stream, file.FileName, file.ContentType, ct);

        return StatusCode(StatusCodes.Status201Created,
            new UploadImageResponseDto(stored.FileId, stored.Url));
    }

    /// <summary>
    /// Elimina una imagen del almacenamiento configurado. Es idempotente:
    /// responde 204 aunque el publicId ya no exista.
    /// </summary>
    [HttpDelete("images")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> DeleteImage([FromQuery] string publicId, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(publicId))
            return Problem(statusCode: StatusCodes.Status400BadRequest,
                title: "publicId requerido",
                detail: "Indica en el query string el publicId de la imagen a eliminar (por ejemplo 'pedestal/mi-imagen').");

        await _imageStorage.DeleteAsync(publicId, ct);

        return NoContent();
    }
}
