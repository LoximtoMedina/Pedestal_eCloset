using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Pedestal.Api.Features.Auth.Dtos;

namespace Pedestal.Api.Tests;

/// <summary>Login y /me: camino feliz, credenciales inválidas y cuenta bloqueada.</summary>
public sealed class AuthEndpointsTests : IDisposable
{
    private readonly ApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private HttpClient CreateClient() => _factory.CreateClient();

    private static StringContent Json(object payload) =>
        new(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

    private static Task<HttpResponseMessage> LoginAsync(HttpClient client, string identifier, string password) =>
        client.PostAsync("/api/auth/login", Json(new
        {
            identifier,
            password,
            rememberMe = false
        }));

    private async Task<(HttpClient Client, int AccountId)> CreateClientWithAccountAsync(string username = "usuario.prueba")
    {
        var accountId = 0;
        _factory.WithDbContext(db => accountId = TestData.AddAccount(db, username).Id);

        return (CreateClient(), accountId);
    }

    [Fact]
    public async Task Login_con_credenciales_validas_devuelve_200_con_token()
    {
        var (client, accountId) = await CreateClientWithAccountAsync();

        var response = await LoginAsync(client, "usuario.prueba", TestData.Password);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<AuthResponseDto>();
        Assert.NotNull(body);
        Assert.False(string.IsNullOrWhiteSpace(body!.Token));
        Assert.True(body.ExpiresAt > DateTime.UtcNow);
        Assert.Equal(accountId, body.User.AccountId);
        Assert.Equal("usuario.prueba", body.User.Username);
    }

    [Fact]
    public async Task Login_con_contrasena_incorrecta_devuelve_401()
    {
        var (client, _) = await CreateClientWithAccountAsync();

        var response = await LoginAsync(client, "usuario.prueba", "contrasena.mala");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);

        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal("Credenciales inválidas", problem!.Title);
    }

    [Fact]
    public async Task Login_con_cuenta_bloqueada_devuelve_401_sin_revelar_el_bloqueo()
    {
        var blockedId = 0;
        _factory.WithDbContext(db =>
            blockedId = TestData.AddAccount(db, "usuario.bloqueado", isLocked: true, failedAttempts: 5).Id);

        var client = CreateClient();

        var blockedResponse = await LoginAsync(client, "usuario.bloqueado", TestData.Password);

        // Mismo 401 y mismo título que unas credenciales inválidas: no se puede
        // deducir que la cuenta existe ni que está bloqueada.
        Assert.Equal(HttpStatusCode.Unauthorized, blockedResponse.StatusCode);
        var blockedProblem = await blockedResponse.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal("Credenciales inválidas", blockedProblem!.Title);

        var wrongPasswordResponse = await LoginAsync(client, "usuario.bloqueado", "contrasena.mala");
        var wrongPasswordProblem = await wrongPasswordResponse.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal(wrongPasswordProblem!.Title, blockedProblem.Title);
        Assert.Equal(wrongPasswordProblem.Detail, blockedProblem.Detail);
        Assert.True(blockedId > 0);
    }

    [Fact]
    public async Task Me_con_token_valido_devuelve_200()
    {
        var (client, accountId) = await CreateClientWithAccountAsync();

        var loginResponse = await LoginAsync(client, "usuario.prueba", TestData.Password);
        var login = await loginResponse.Content.ReadFromJsonAsync<AuthResponseDto>();

        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", login!.Token);

        var response = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var session = await response.Content.ReadFromJsonAsync<SessionUserDto>();
        Assert.NotNull(session);
        Assert.Equal(accountId, session!.AccountId);
        Assert.Equal("usuario.prueba", session.Username);
    }

    [Fact]
    public async Task Me_devuelve_401_si_la_cuenta_se_bloquea_despues_del_login()
    {
        var (client, accountId) = await CreateClientWithAccountAsync();

        var loginResponse = await LoginAsync(client, "usuario.prueba", TestData.Password);
        var login = await loginResponse.Content.ReadFromJsonAsync<AuthResponseDto>();

        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", login!.Token);

        var beforeLock = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, beforeLock.StatusCode);

        // La cuenta se bloquea con el token todavía vivo: la siguiente petición
        // debe caer aunque el JWT siga vigente.
        _factory.WithDbContext(db =>
        {
            var account = db.Accounts.Single(item => item.Id == accountId);
            account.IsLocked = true;
            db.SaveChanges();
        });

        var afterLock = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, afterLock.StatusCode);
    }

    [Fact]
    public async Task Me_sin_token_devuelve_401()
    {
        var client = CreateClient();

        var response = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
