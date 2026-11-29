namespace Pedestal.Api.Infrastructure.Storage;

/// <summary>
/// Configuración de Cloudinary (sección "Cloudinary").
/// En desarrollo va en User Secrets, nunca en appsettings.json.
/// </summary>
public sealed class CloudinaryOptions
{
    public const string SectionName = "Cloudinary";

    /// <summary>Cloud name del producto, por ejemplo "xarxiz9c".</summary>
    public string CloudName { get; set; } = string.Empty;

    /// <summary>API Key de la cuenta de Cloudinary.</summary>
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>API Secret de la cuenta de Cloudinary (solo en el servidor).</summary>
    public string ApiSecret { get; set; } = string.Empty;

    /// <summary>Carpeta lógica en Cloudinary, por ejemplo "pedestal". Opcional.</summary>
    public string Folder { get; set; } = "pedestal";
}
