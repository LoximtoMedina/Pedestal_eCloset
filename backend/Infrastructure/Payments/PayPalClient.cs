using System.Globalization;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using Pedestal.Api.Common;

namespace Pedestal.Api.Infrastructure.Payments;

/// <summary>Orden creada en PayPal: solo el id, porque el monto lo calcula el servidor.</summary>
public sealed record PayPalOrderInfo(string OrderId);

/// <summary>Captura confirmada por PayPal, con su referencia para la factura.</summary>
public sealed record PayPalCaptureInfo(string CaptureId, decimal Amount, string Currency, string Status);

/// <summary>
/// Cliente mínimo del API REST de PayPal (v2): token, crear orden y capturarla.
/// El Secret nunca sale del servidor; el navegador solo usa el Client ID.
/// </summary>
public sealed class PayPalClient
{
    private const string NotConfiguredDetail =
        "Faltan PayPal:ClientId, PayPal:Secret o PayPal:ExchangeRate.";

    private readonly HttpClient _http;
    private readonly PayPalOptions _options;

    public PayPalClient(HttpClient http, IOptions<PayPalOptions> options)
    {
        _http = http;
        _options = options.Value;
    }

    /// <summary>Crea una orden con intent CAPTURE por el monto indicado.</summary>
    public async Task<ServiceResult<PayPalOrderInfo>> CreateOrderAsync(
        decimal amountUsd, string reference, CancellationToken ct = default)
    {
        if (!_options.IsConfigured)
            return ServiceResult<PayPalOrderInfo>.Fail(503, "PayPal no configurado", NotConfiguredDetail);

        var token = await GetTokenAsync(ct);
        if (!token.IsSuccess)
            return ServiceResult<PayPalOrderInfo>.Fail(token.StatusCode, token.ErrorTitle!, token.ErrorDetail!);

        var body = new
        {
            intent = "CAPTURE",
            purchase_units = new[]
            {
                new
                {
                    reference_id = reference,
                    description = "Pedido PEDESTAL",
                    amount = new
                    {
                        currency_code = _options.Currency,
                        value = Money(amountUsd)
                    }
                }
            }
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, $"{_options.BaseUrl}/v2/checkout/orders")
        {
            Content = JsonContent.Create(body)
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token.Data);

        var order = await SendAsync(request, "PayPal rechazó la orden", ct);
        if (!order.IsSuccess)
            return ServiceResult<PayPalOrderInfo>.Fail(order.StatusCode, order.ErrorTitle!, order.ErrorDetail!);

        var orderId = order.Data.TryGetProperty("id", out var id) ? id.GetString() : null;

        return string.IsNullOrWhiteSpace(orderId)
            ? ServiceResult<PayPalOrderInfo>.Fail(502, "PayPal no creó la orden",
                "El API no devolvió el id de la orden.")
            : ServiceResult<PayPalOrderInfo>.Ok(new PayPalOrderInfo(orderId!));
    }

    /// <summary>Captura la orden aprobada por el comprador y devuelve su referencia.</summary>
    public async Task<ServiceResult<PayPalCaptureInfo>> CaptureOrderAsync(
        string orderId, CancellationToken ct = default)
    {
        if (!_options.IsConfigured)
            return ServiceResult<PayPalCaptureInfo>.Fail(503, "PayPal no configurado", NotConfiguredDetail);

        var token = await GetTokenAsync(ct);
        if (!token.IsSuccess)
            return ServiceResult<PayPalCaptureInfo>.Fail(token.StatusCode, token.ErrorTitle!, token.ErrorDetail!);

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"{_options.BaseUrl}/v2/checkout/orders/{Uri.EscapeDataString(orderId)}/capture")
        {
            Content = new StringContent("{}", Encoding.UTF8, "application/json")
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token.Data);

        var capture = await SendAsync(request, "PayPal rechazó la captura", ct);
        if (!capture.IsSuccess)
            return ServiceResult<PayPalCaptureInfo>.Fail(
                capture.StatusCode, capture.ErrorTitle!, capture.ErrorDetail!);

        var status = capture.Data.TryGetProperty("status", out var state)
            ? state.GetString() ?? string.Empty
            : string.Empty;

        var captureId = string.Empty;
        var amount = 0m;
        var currency = _options.Currency;

        if (FirstCapture(capture.Data) is { } first)
        {
            captureId = first.TryGetProperty("id", out var cid) ? cid.GetString() ?? string.Empty : string.Empty;

            if (first.TryGetProperty("amount", out var capturedAmount))
            {
                amount = ParseAmount(capturedAmount);

                var code = ReadCurrency(capturedAmount);
                if (!string.IsNullOrWhiteSpace(code))
                    currency = code;
            }
        }

        return string.IsNullOrWhiteSpace(captureId)
            ? ServiceResult<PayPalCaptureInfo>.Fail(502, "Pago sin referencia",
                "PayPal no devolvió el id de la captura.")
            : ServiceResult<PayPalCaptureInfo>.Ok(new PayPalCaptureInfo(captureId, amount, currency, status));
    }

    /// <summary>Token OAuth con client credentials; se pide por operación.</summary>
    private async Task<ServiceResult<string>> GetTokenAsync(CancellationToken ct)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"{_options.BaseUrl}/v1/oauth2/token")
        {
            Content = new FormUrlEncodedContent([new KeyValuePair<string, string>("grant_type", "client_credentials")])
        };

        var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{_options.ClientId}:{_options.Secret}"));
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic", basic);

        var response = await SendAsync(request, "PayPal no autenticó", ct);
        if (!response.IsSuccess)
            return ServiceResult<string>.Fail(response.StatusCode, response.ErrorTitle!, response.ErrorDetail!);

        var accessToken = response.Data.TryGetProperty("access_token", out var value)
            ? value.GetString()
            : null;

        return string.IsNullOrWhiteSpace(accessToken)
            ? ServiceResult<string>.Fail(502, "PayPal no autenticó", "El API no devolvió access_token.")
            : ServiceResult<string>.Ok(accessToken!);
    }

    /// <summary>Envía la petición y devuelve su JSON, o el error de PayPal ya traducido.</summary>
    private async Task<ServiceResult<JsonElement>> SendAsync(
        HttpRequestMessage request, string rejectionTitle, CancellationToken ct)
    {
        try
        {
            using var response = await _http.SendAsync(request, ct);
            var payload = await response.Content.ReadAsStringAsync(ct);

            if (!response.IsSuccessStatusCode)
                return ServiceResult<JsonElement>.Fail(502, rejectionTitle, DescribeError(payload));

            using var json = JsonDocument.Parse(payload);
            return ServiceResult<JsonElement>.Ok(json.RootElement.Clone());
        }
        catch (JsonException)
        {
            return ServiceResult<JsonElement>.Fail(502, "Respuesta inválida de PayPal",
                "No se pudo leer la respuesta de PayPal.");
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            return ServiceResult<JsonElement>.Fail(502, "PayPal no respondió",
                "No se pudo conectar con PayPal. Intenta de nuevo.");
        }
    }

    /// <summary>Monto en el formato que exige el API: dos decimales con punto.</summary>
    private static string Money(decimal amount) =>
        amount.ToString("0.00", CultureInfo.InvariantCulture);

    /// <summary>Primera captura de la respuesta, si PayPal la incluye.</summary>
    private static JsonElement? FirstCapture(JsonElement root) =>
        root.TryGetProperty("purchase_units", out var units) &&
        units.ValueKind == JsonValueKind.Array && units.GetArrayLength() > 0 &&
        units[0].TryGetProperty("payments", out var payments) &&
        payments.TryGetProperty("captures", out var captures) &&
        captures.ValueKind == JsonValueKind.Array && captures.GetArrayLength() > 0
            ? captures[0]
            : null;

    private static decimal ParseAmount(JsonElement amount)
    {
        if (!amount.TryGetProperty("value", out var value))
            return 0m;

        // PayPal manda el monto como texto ("10.00"), pero por si acaso llega número.
        var text = value.ValueKind == JsonValueKind.Number ? value.GetRawText() : value.GetString();

        return decimal.TryParse(text, NumberStyles.Number, CultureInfo.InvariantCulture, out var parsed)
            ? parsed
            : 0m;
    }

    private static string ReadCurrency(JsonElement amount) =>
        amount.TryGetProperty("currency_code", out var code) ? code.GetString() ?? string.Empty : string.Empty;

    /// <summary>Mensaje legible del error de PayPal (name + message).</summary>
    private static string DescribeError(string payload)
    {
        try
        {
            using var json = JsonDocument.Parse(payload);
            var root = json.RootElement;

            var name = root.TryGetProperty("name", out var n) ? n.GetString() : null;
            var message = root.TryGetProperty("message", out var m) ? m.GetString() : null;

            var text = string.Join(" · ", new[] { name, message }.Where(part => !string.IsNullOrWhiteSpace(part)));
            return string.IsNullOrWhiteSpace(text) ? "PayPal devolvió un error inesperado." : text;
        }
        catch (JsonException)
        {
            return "PayPal devolvió un error inesperado.";
        }
    }
}
