using System.IdentityModel.Tokens.Jwt;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Features.Auth;
using Pedestal.Api.Features.Shop;
// Descomentar conforme se creen sus clases:
using Pedestal.Api.Features.Admin;
using Pedestal.Api.Features.Dashboards;
// using Pedestal.Api.Features.Ecloset;
using Pedestal.Api.Features.Hr;
using Pedestal.Api.Features.Inventory;
using Pedestal.Api.Features.Pos;
using Pedestal.Api.Features.Products;
using Pedestal.Api.Features.Promotions;
using Pedestal.Api.Features.Purchases;
using Pedestal.Api.Features.User;
using Pedestal.Api.Infrastructure.Storage;
using Pedestal.Api.Rules;

var builder = WebApplication.CreateBuilder(args);

// --- Base de datos (EF Core) ---
// En un contenedor/servidor se usa la base externa; en local, la conexión de siempre.
var runningInServer =
    string.Equals(Environment.GetEnvironmentVariable("DOTNET_RUNNING_IN_CONTAINER"), "true", StringComparison.OrdinalIgnoreCase)
    || string.Equals(Environment.GetEnvironmentVariable("RUNNING_IN_SERVER"), "true", StringComparison.OrdinalIgnoreCase);

var serverConnection = builder.Configuration.GetConnectionString("ServerConnection");
var connectionString = runningInServer && !string.IsNullOrWhiteSpace(serverConnection)
    ? serverConnection
    : builder.Configuration.GetConnectionString("DefaultConnection");

if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(runningInServer
        ? "Falta ConnectionStrings:ServerConnection (o DefaultConnection) para el servidor."
        : "Falta ConnectionStrings:DefaultConnection.");
}

builder.Services.AddDbContext<PedestalDbContext>(options =>
    options.UseSqlServer(connectionString));

// --- CORS: orígenes permitidos desde configuración (Cors:AllowedOrigins) ---
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:5173"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

// --- Límite de intentos de login: 10 peticiones por minuto y por IP ---
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    options.AddPolicy("login", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "desconocida",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            }));

    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.ContentType = "application/problem+json";
        await context.HttpContext.Response.WriteAsJsonAsync(new ProblemDetails
        {
            Status = StatusCodes.Status429TooManyRequests,
            Title = "Demasiados intentos",
            Detail = "Esperá un minuto antes de volver a intentar iniciar sesión."
        }, token);
    };
});

// --- JWT desde User Secrets ---
var jwtSection = builder.Configuration.GetSection("Jwt");
var jwtKey = jwtSection["Key"]
    ?? throw new InvalidOperationException("Falta Jwt:Key en la configuración.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtSection["Issuer"] ?? "PedestalApi",
            ValidAudience = jwtSection["Audience"] ?? "PedestalClient",
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };

        // El JWT identifica a la cuenta; no decide si todavía puede entrar. En cada
        // petición autenticada se confirma contra la BD que la cuenta sigue activa y
        // sin bloquear, para que desactivar o bloquear a alguien corte el acceso en la
        // siguiente petición, sin esperar a que venza el token (8 h, o 168 h con
        // "recordarme"). Solo corre en peticiones con token: las rutas públicas no
        // consultan nada.
        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async context =>
            {
                var accountIdClaim = context.Principal?.FindFirst("accountId")?.Value
                    ?? context.Principal?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;

                if (!int.TryParse(accountIdClaim, out var accountId))
                {
                    context.Fail("El token no trae un identificador de cuenta válido.");
                    return;
                }

                var db = context.HttpContext.RequestServices.GetRequiredService<PedestalDbContext>();

                var canAccess = await db.Accounts
                    .AsNoTracking()
                    .AnyAsync(a => a.Id == accountId && a.Active && !a.IsLocked,
                        context.HttpContext.RequestAborted);

                if (!canAccess)
                {
                    context.Fail("La cuenta está inactiva o bloqueada.");
                }
            }
        };
    });

// --- Autorización por permiso: cada [Authorize(Policy = "inventory.read")]
//     exige el claim "permission" que emite AuthService al iniciar sesión ---
builder.Services.AddAuthorization(options =>
{
    // Desbloquear cuentas: solo jefes de tienda hacia arriba.
    options.AddPolicy(ManagementRoles.AccountUnlockPolicy, policy =>
        policy.RequireRole(ManagementRoles.All));
});
builder.Services.AddSingleton<IAuthorizationPolicyProvider, PermissionPolicyProvider>();
builder.Services.AddScoped<IAuthorizationHandler, PermissionAuthorizationHandler>();
builder.Services.AddScoped<AuditService>();
builder.Services.AddScoped<DatabaseProcedures>();

// --- Reglas compartidas entre features (cupones y stock para Shop, Pos y User) ---
builder.Services.AddScoped<CouponValidator>();
builder.Services.AddScoped<StockRules>();
builder.Services.AddScoped<BillCalculator>();
builder.Services.AddScoped<PaymentRules>();
// --- Servicios por feature (Scoped por petición HTTP) ---
builder.Services.AddScoped<ShopService>();
builder.Services.AddScoped<AuthService>();
// Descomentar conforme se creen sus clases:
builder.Services.AddScoped<AdminService>();
builder.Services.AddScoped<TableManagerService>();
builder.Services.AddScoped<DashboardsService>();
// builder.Services.AddScoped<EclosetService>();
builder.Services.AddScoped<HrService>();
builder.Services.AddScoped<InventoryService>();
builder.Services.AddScoped<PosService>();
builder.Services.AddScoped<PromotionsService>();
builder.Services.AddScoped<ProductsService>();
builder.Services.AddScoped<PurchasesService>();
builder.Services.AddScoped<UserService>();

// --- Infraestructura: almacenamiento de imágenes (Cloudinary) ---
builder.Services.Configure<CloudinaryOptions>(
    builder.Configuration.GetSection(CloudinaryOptions.SectionName));

builder.Services.AddSingleton<CloudinaryImageStorage>();
builder.Services.AddSingleton<IImageStorage>(sp => sp.GetRequiredService<CloudinaryImageStorage>());

builder.Services.AddControllers();
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();

var app = builder.Build();

app.Logger.LogInformation(
    "Pedestal: usando la base de datos {DatabaseMode}.",
    runningInServer ? "del servidor" : "local");

// Detrás de un proxy (Docker/Nginx) se respeta el esquema y la IP originales.
// En este despliegue el proxy es la propia red de Docker, por eso se confía en ella.
var forwardedHeaders = new ForwardedHeadersOptions
{
    ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
};
forwardedHeaders.KnownIPNetworks.Clear();
forwardedHeaders.KnownProxies.Clear();
app.UseForwardedHeaders(forwardedHeaders);

app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseHttpsRedirection();
}

app.UseCors("FrontendPolicy");

app.UseRateLimiter();

app.UseAuthentication();
app.UseAuthorization();

// El frontend compilado se copia a wwwroot en la imagen Docker.
var contentTypes = new FileExtensionContentTypeProvider();
contentTypes.Mappings[".webmanifest"] = "application/manifest+json";

app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = contentTypes,
    OnPrepareResponse = context =>
    {
        // El service worker debe revalidarse para recibir actualizaciones.
        if (context.File.Name.Equals("sw.js", StringComparison.OrdinalIgnoreCase))
        {
            context.Context.Response.Headers.CacheControl = "no-cache";
        }
    }
});

app.MapControllers();

// Cualquier ruta que no sea del API devuelve la SPA (React Router).
app.MapFallbackToFile("index.html");

app.Run();

// Expuesta para los tests de integración (WebApplicationFactory<Program>).
public partial class Program { }