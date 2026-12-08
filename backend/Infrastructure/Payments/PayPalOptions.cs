namespace Pedestal.Api.Infrastructure.Payments;

/// <summary>
/// Configuración de PayPal (sección "PayPal"). El ClientId y el Secret van en
/// User Secrets o en appsettings.Development.json, nunca en appsettings.json.
/// La tienda cobra en lempiras y PayPal no admite HNL, así que el checkout
/// convierte el total a <see cref="Currency"/> con <see cref="ExchangeRate"/>.
/// </summary>
public sealed class PayPalOptions
{
    public const string SectionName = "PayPal";

    /// <summary>Muestra la opción de PayPal en el checkout cuando hay credenciales.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>Client ID de la app REST (público: viaja al navegador).</summary>
    public string ClientId { get; set; } = string.Empty;

    /// <summary>Secret de la app REST. Solo se usa en el servidor.</summary>
    public string Secret { get; set; } = string.Empty;

    /// <summary>"sandbox" (por defecto) o "live".</summary>
    public string Mode { get; set; } = "sandbox";

    /// <summary>Moneda con la que se cobra; la cuenta Business está en USD.</summary>
    public string Currency { get; set; } = "USD";

    /// <summary>Lempiras por dólar usadas para convertir el total del pedido.</summary>
    public decimal ExchangeRate { get; set; }

    public bool IsLive => string.Equals(Mode?.Trim(), "live", StringComparison.OrdinalIgnoreCase);

    /// <summary>URL del API de PayPal; sandbox por defecto.</summary>
    public string BaseUrl => IsLive
        ? "https://api-m.paypal.com"
        : "https://api-m.sandbox.paypal.com";

    public bool HasCredentials =>
        !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(Secret);

    /// <summary>Se puede crear y capturar órdenes con esta configuración.</summary>
    public bool IsConfigured => Enabled && HasCredentials && ExchangeRate > 0m;
}
