using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;

namespace Pedestal.Api.Tests;

/// <summary>
/// Levanta la API real (pipeline completo: rate limiting, JWT y la validación de
/// cuenta del OnTokenValidated) sobre EF Core InMemory en vez de SQL Server. Cada
/// instancia usa una base propia, así los tests no comparten estado.
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public const string JwtKey = "clave-de-pruebas-integracion-0123456789abcdef";
    public const string JwtIssuer = "PedestalApi";
    public const string JwtAudience = "PedestalClient";

    private readonly string _databaseName = $"pedestal-tests-{Guid.NewGuid():N}";

    // Program.cs lee Jwt:Key antes de app.Build(), así que la configuración tiene
    // que estar en el entorno antes de que arranque el host del test.
    static ApiFactory()
    {
        Environment.SetEnvironmentVariable("Jwt__Key", JwtKey);
        Environment.SetEnvironmentVariable("Jwt__Issuer", JwtIssuer);
        Environment.SetEnvironmentVariable("Jwt__Audience", JwtAudience);
        Environment.SetEnvironmentVariable(
            "ConnectionStrings__DefaultConnection",
            "Server=(localdb);Database=PedestalTests;Trusted_Connection=True;");

        // Sin un puerto https no hay redirección 307, que haría que HttpClient
        // descartara el header Authorization al seguirla.
        Environment.SetEnvironmentVariable("ASPNETCORE_URLS", "http://localhost");
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting(WebHostDefaults.ServerUrlsKey, "http://localhost");

        builder.ConfigureServices(services =>
        {
            // El arranque real registra el proveedor SqlServer; se quitan sus
            // descriptores para que el contexto use InMemory.
            var providerDescriptors = services
                .Where(descriptor => descriptor.ServiceType.FullName is { } name
                    && (name.Contains("DbContextOptions")
                        || name.Contains("IDbContextOptionsConfiguration")))
                .ToList();

            foreach (var descriptor in providerDescriptors)
            {
                services.Remove(descriptor);
            }

            services.AddDbContext<PedestalDbContext>(
                options => options.UseInMemoryDatabase(_databaseName));
        });
    }

    /// <summary>Ejecuta un cambio directo sobre la base del test (seed o mutación).</summary>
    public void WithDbContext(Action<PedestalDbContext> action)
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PedestalDbContext>();
        action(db);
        db.SaveChanges();
    }
}

/// <summary>Datos y tokens de prueba compartidos por los tests.</summary>
internal static class TestData
{
    public const string Password = "Pedestal.Prueba2026";

    /// <summary>Cuenta activa con persona asociada y contraseña conocida.</summary>
    public static Account AddAccount(
        PedestalDbContext db,
        string username,
        bool isLocked = false,
        int failedAttempts = 0)
    {
        var person = new Person
        {
            DocumentId = Guid.NewGuid().ToString("N")[..13],
            FirstName = "Ana",
            FirstSurname = "Prueba",
            Email = $"{username}@pedestal.test",
            RegistrationDate = DateTime.UtcNow,
            Active = true
        };

        db.People.Add(person);
        db.SaveChanges();

        var account = new Account
        {
            PersonId = person.Id,
            Username = username,
            PasswordHash = new PasswordHasher<string>().HashPassword(username, Password),
            IsLocked = isLocked,
            FailedAttempts = failedAttempts,
            RegistrationDate = DateTime.UtcNow,
            Active = true
        };

        db.Accounts.Add(account);
        db.SaveChanges();

        return account;
    }

    /// <summary>Token firmado con la misma clave de la API, para probar autorización por rol.</summary>
    public static string CreateToken(int accountId, params string[] roles)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, accountId.ToString()),
            new("accountId", accountId.ToString()),
            new(JwtRegisteredClaimNames.UniqueName, $"cuenta{accountId}"),
            new(JwtRegisteredClaimNames.Email, $"cuenta{accountId}@pedestal.test")
        };

        foreach (var role in roles)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        var token = new JwtSecurityToken(
            issuer: ApiFactory.JwtIssuer,
            audience: ApiFactory.JwtAudience,
            claims: claims,
            expires: DateTime.UtcNow.AddHours(1),
            signingCredentials: new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(ApiFactory.JwtKey)),
                SecurityAlgorithms.HmacSha256));

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
