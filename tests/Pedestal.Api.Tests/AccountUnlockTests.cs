using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Pedestal.Api.Features.Admin.Dtos;
using Pedestal.Api.Features.Auth.Dtos;

namespace Pedestal.Api.Tests;

/// <summary>
/// Desbloqueo de cuentas: lo puede hacer un jefe de tienda hacia arriba, no un
/// empleado raso, y la cuenta desbloqueada vuelve a iniciar sesión.
/// </summary>
public sealed class AccountUnlockTests : IDisposable
{
    private readonly ApiFactory _factory = new();

    public void Dispose() => _factory.Dispose();

    private static StringContent Json(object payload) =>
        new(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

    private HttpClient CreateClientFor(int accountId, params string[] roles)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", TestData.CreateToken(accountId, roles));
        return client;
    }

    [Fact]
    public async Task Supervisor_desbloquea_la_cuenta_y_el_login_vuelve_a_funcionar()
    {
        var managerId = 0;
        var blockedId = 0;

        _factory.WithDbContext(db =>
        {
            managerId = TestData.AddAccount(db, "jefe.tienda").Id;
            blockedId = TestData.AddAccount(db, "cajero.bloqueado", isLocked: true, failedAttempts: 5).Id;
        });

        var client = CreateClientFor(managerId, "StoreSupervisor");

        var response = await client.PostAsync($"/api/admin/accounts/{blockedId}/unlock", null);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<AccountUnlockDto>();
        Assert.NotNull(body);
        Assert.Equal(blockedId, body!.AccountId);
        Assert.False(body.IsLocked);
        Assert.Equal(0, body.FailedAttempts);

        var loginResponse = await client.PostAsync("/api/auth/login", Json(new
        {
            identifier = "cajero.bloqueado",
            password = TestData.Password,
            rememberMe = false
        }));

        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
    }

    [Fact]
    public async Task Staff_no_puede_desbloquear_cuentas()
    {
        var staffId = 0;
        var blockedId = 0;

        _factory.WithDbContext(db =>
        {
            staffId = TestData.AddAccount(db, "cajero.raso").Id;
            blockedId = TestData.AddAccount(db, "cajero.bloqueado", isLocked: true, failedAttempts: 5).Id;
        });

        var client = CreateClientFor(staffId, "Staff");

        var response = await client.PostAsync($"/api/admin/accounts/{blockedId}/unlock", null);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Desbloquear_una_cuenta_ya_desbloqueada_es_idempotente()
    {
        var managerId = 0;
        var activeId = 0;

        _factory.WithDbContext(db =>
        {
            managerId = TestData.AddAccount(db, "jefe.tienda").Id;
            activeId = TestData.AddAccount(db, "cajero.activo").Id;
        });

        var client = CreateClientFor(managerId, "AreaManager");

        var response = await client.PostAsync($"/api/admin/accounts/{activeId}/unlock", null);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<AccountUnlockDto>();
        Assert.False(body!.IsLocked);
        Assert.Equal(0, body.FailedAttempts);
    }

    [Fact]
    public async Task Desbloquear_una_cuenta_inexistente_devuelve_404()
    {
        var managerId = 0;
        _factory.WithDbContext(db => managerId = TestData.AddAccount(db, "jefe.tienda").Id);

        var client = CreateClientFor(managerId, "NationalManager");

        var response = await client.PostAsync("/api/admin/accounts/999999/unlock", null);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
