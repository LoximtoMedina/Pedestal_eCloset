using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;
using Pedestal.Api.Features.User.Dtos;
using Pedestal.Api.Rules;
using UserEntity = Pedestal.Api.Data.Entities.User;

namespace Pedestal.Api.Features.User;

/// <summary>
/// Feature User con alcance SELF: la persona, el usuario web y las facturas salen
/// siempre de la cuenta del token. El cliente nunca envía un id de Person ni User.
/// </summary>
public sealed class UserService
{
    private static readonly string[] AddressTypes = ["HOME", "WORK", "SHIPPING", "OTHER"];
    private static readonly string[] CardTypes = ["DEBIT", "CREDIT"];
    private static readonly string[] CancellableStatuses = ["PENDING", "PAID"];
    private static readonly string[] ShippedStatuses = ["SHIPPED", "DELIVERED"];

    private readonly PedestalDbContext _db;
    private readonly AuditService _audit;
    private readonly StockRules _stockRules;

    public UserService(PedestalDbContext db, AuditService audit, StockRules stockRules)
    {
        _db = db;
        _audit = audit;
        _stockRules = stockRules;
    }

    // ---------------- Perfil ----------------

    /// <summary>Datos de la persona de la sesión más el teléfono activo y el nombre de usuario.</summary>
    public async Task<ServiceResult<ProfileDto>> GetProfileAsync(ClaimsPrincipal user, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<ProfileDto>();

        var person = await _db.People
            .AsNoTracking()
            .Include(p => p.Phones)
            .FirstOrDefaultAsync(p => p.Id == session.Account.PersonId, ct);

        if (person is null)
            return ServiceResult<ProfileDto>.Fail(404, "Perfil no encontrado", "La cuenta no tiene una persona asociada.");

        return ServiceResult<ProfileDto>.Ok(MapProfile(session, person));
    }

    /// <summary>
    /// Actualiza nombres, correo y teléfono. El documento de identidad no se toca:
    /// si se cambiara, dejaría de servir como llave del cliente.
    /// </summary>
    public async Task<ServiceResult<ProfileDto>> UpdateProfileAsync(
        ClaimsPrincipal user, UpdateProfileDto dto, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<ProfileDto>();

        var person = await _db.People.FirstOrDefaultAsync(p => p.Id == session.Account.PersonId, ct);
        if (person is null)
            return ServiceResult<ProfileDto>.Fail(404, "Perfil no encontrado", "La cuenta no tiene una persona asociada.");

        var email = string.IsNullOrWhiteSpace(dto.Email) ? null : dto.Email.Trim().ToLowerInvariant();

        // El correo es único entre personas activas (CHECK de la tabla + regla de negocio).
        if (email is not null)
        {
            var duplicated = await _db.People.AnyAsync(
                p => p.Active && p.Id != person.Id && p.Email != null && p.Email.ToLower() == email, ct);

            if (duplicated)
                return ServiceResult<ProfileDto>.Fail(409, "Correo duplicado", "Ya existe una persona activa con ese correo.");
        }

        var now = DateTime.UtcNow;
        var before = new
        {
            person.FirstName,
            person.MiddleName,
            person.FirstSurname,
            person.SecondSurname,
            person.Email
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            person.FirstName = dto.FirstName.Trim();
            person.MiddleName = string.IsNullOrWhiteSpace(dto.MiddleName) ? null : dto.MiddleName.Trim();
            person.FirstSurname = dto.FirstSurname.Trim();
            person.SecondSurname = string.IsNullOrWhiteSpace(dto.SecondSurname) ? null : dto.SecondSurname.Trim();
            person.Email = email;
            person.UpdatedAt = now;

            // El teléfono se reemplaza solo cuando cambió: se desactivan los anteriores.
            var phone = string.IsNullOrWhiteSpace(dto.Phone) ? null : dto.Phone.Trim();
            if (phone is not null)
            {
                var activePhones = await _db.Phones
                    .Where(ph => ph.PersonId == person.Id && ph.Active)
                    .OrderByDescending(ph => ph.Id)
                    .ToListAsync(ct);

                if (!string.Equals(activePhones.FirstOrDefault()?.Phone1, phone, StringComparison.Ordinal))
                {
                    foreach (var oldPhone in activePhones)
                        oldPhone.Active = false;

                    _db.Phones.Add(new Phone
                    {
                        PersonId = person.Id,
                        Phone1 = phone,
                        RegistrationDate = now,
                        Active = true
                    });
                }
            }

            _audit.Log("Person", "UPDATE", person.Id.ToString(), session.Account.Id,
                new { person.FirstName, person.MiddleName, person.FirstSurname, person.SecondSurname, person.Email, Phone = phone },
                before);

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return await GetProfileAsync(user, ct);
    }

    // ---------------- Direcciones ----------------

    /// <summary>Direcciones activas de la persona, con la predeterminada primero.</summary>
    public async Task<ServiceResult<List<AddressDto>>> GetAddressesAsync(ClaimsPrincipal user, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<List<AddressDto>>();

        var addresses = await _db.Directions
            .AsNoTracking()
            .Where(d => d.PersonId == session.Account.PersonId && d.Active)
            .OrderByDescending(d => d.IsDefault)
            .ThenByDescending(d => d.Id)
            .Select(d => new AddressDto
            {
                Id = d.Id,
                Direction = d.Direction1,
                City = d.City,
                DirectionType = d.DirectionType,
                IsDefault = d.IsDefault
            })
            .ToListAsync(ct);

        return ServiceResult<List<AddressDto>>.Ok(addresses);
    }

    /// <summary>Crea la dirección; si es la primera o viene marcada, pasa a ser la predeterminada.</summary>
    public async Task<ServiceResult<AddressDto>> CreateAddressAsync(
        ClaimsPrincipal user, AddressUpsertDto dto, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<AddressDto>();

        var directionType = NormalizeAddressType(dto.DirectionType);
        if (directionType is null)
            return ServiceResult<AddressDto>.Fail(400, "Tipo inválido", "DirectionType debe ser HOME, WORK, SHIPPING u OTHER.");

        var personId = session.Account.PersonId;
        var now = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            // Una sola predeterminada por persona: la nueva la desmarca de las demás.
            var hasAddresses = await _db.Directions.AnyAsync(d => d.PersonId == personId && d.Active, ct);
            var makeDefault = dto.IsDefault || !hasAddresses;

            if (makeDefault)
                await ClearDefaultAddressAsync(personId, null, ct);

            var address = new Direction
            {
                Direction1 = dto.Direction.Trim(),
                City = string.IsNullOrWhiteSpace(dto.City) ? null : dto.City.Trim(),
                DirectionType = directionType,
                IsDefault = makeDefault,
                PersonId = personId,
                RegistrationDate = now,
                Active = true
            };

            _db.Directions.Add(address);
            _audit.Log("Directions", "INSERT", "pending", session.Account.Id, new
            {
                address.Direction1,
                address.City,
                address.DirectionType,
                address.IsDefault
            });

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            return ServiceResult<AddressDto>.Ok(MapAddress(address), StatusCodes.Status201Created);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    /// <summary>Actualiza una dirección propia; si no existe o es de otra persona devuelve 404.</summary>
    public async Task<ServiceResult<AddressDto>> UpdateAddressAsync(
        ClaimsPrincipal user, int addressId, AddressUpsertDto dto, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<AddressDto>();

        var directionType = NormalizeAddressType(dto.DirectionType);
        if (directionType is null)
            return ServiceResult<AddressDto>.Fail(400, "Tipo inválido", "DirectionType debe ser HOME, WORK, SHIPPING u OTHER.");

        var personId = session.Account.PersonId;
        var address = await _db.Directions
            .FirstOrDefaultAsync(d => d.Id == addressId && d.PersonId == personId && d.Active, ct);

        if (address is null)
            return ServiceResult<AddressDto>.Fail(404, "Dirección no encontrada", "No existe la dirección indicada para tu cuenta.");

        var before = new { address.Direction1, address.City, address.DirectionType, address.IsDefault };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            if (dto.IsDefault && !address.IsDefault)
                await ClearDefaultAddressAsync(personId, address.Id, ct);

            address.Direction1 = dto.Direction.Trim();
            address.City = string.IsNullOrWhiteSpace(dto.City) ? null : dto.City.Trim();
            address.DirectionType = directionType;
            address.IsDefault = dto.IsDefault || address.IsDefault;

            _audit.Log("Directions", "UPDATE", address.Id.ToString(), session.Account.Id,
                new { address.Direction1, address.City, address.DirectionType, address.IsDefault }, before);

            await _db.SaveChangesAsync(ct);

            // Nunca se queda sin predeterminada: si esta dejó de serlo, se promueve otra.
            await EnsureDefaultAddressAsync(personId, address.Id, ct);
            await _db.SaveChangesAsync(ct);

            await tx.CommitAsync(ct);

            return ServiceResult<AddressDto>.Ok(MapAddress(address));
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    /// <summary>Borrado lógico; si era la predeterminada, se promueve la más reciente que quede.</summary>
    public async Task<ServiceResult<bool>> DeleteAddressAsync(
        ClaimsPrincipal user, int addressId, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<bool>();

        var personId = session.Account.PersonId;
        var address = await _db.Directions
            .FirstOrDefaultAsync(d => d.Id == addressId && d.PersonId == personId && d.Active, ct);

        if (address is null)
            return ServiceResult<bool>.Fail(404, "Dirección no encontrada", "No existe la dirección indicada para tu cuenta.");

        var wasDefault = address.IsDefault;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            address.Active = false;
            address.IsDefault = false;

            _audit.Log("Directions", "DELETE", address.Id.ToString(), session.Account.Id,
                new { address.Direction1, address.City }, null);

            await _db.SaveChangesAsync(ct);

            if (wasDefault)
            {
                await EnsureDefaultAddressAsync(personId, address.Id, ct);
                await _db.SaveChangesAsync(ct);
            }

            await tx.CommitAsync(ct);
            return ServiceResult<bool>.Ok(true, StatusCodes.Status204NoContent);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    // ---------------- Tarjetas ----------------

    /// <summary>Tarjetas activas del usuario web, siempre enmascaradas (solo Last4).</summary>
    public async Task<ServiceResult<List<CardDto>>> GetCardsAsync(ClaimsPrincipal user, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<List<CardDto>>();

        if (session.Customer is null)
            return ServiceResult<List<CardDto>>.Ok([]);

        var cards = await _db.PaymentCards
            .AsNoTracking()
            .Where(c => c.UserId == session.Customer.Id && c.Active)
            .OrderByDescending(c => c.IsDefault)
            .ThenByDescending(c => c.Id)
            .Select(c => new CardDto
            {
                Id = c.Id,
                HolderName = c.HolderName,
                Brand = c.Brand,
                CardType = c.CardType,
                Last4 = c.Last4,
                ExpirationDate = c.ExpirationDate,
                IsDefault = c.IsDefault
            })
            .ToListAsync(ct);

        return ServiceResult<List<CardDto>>.Ok(cards);
    }

    /// <summary>Guarda la tarjeta con los datos enmascarados: nunca el número completo ni el CVV.</summary>
    public async Task<ServiceResult<CardDto>> CreateCardAsync(
        ClaimsPrincipal user, CardCreateDto dto, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<CardDto>();

        if (session.Customer is null)
            return ServiceResult<CardDto>.Fail(404, "Usuario no encontrado", "La cuenta no tiene un perfil de comprador.");

        var cardType = NormalizeCardType(dto.CardType);
        if (cardType is null)
            return ServiceResult<CardDto>.Fail(400, "Tipo inválido", "CardType debe ser DEBIT o CREDIT.");

        if (dto.ExpirationDate <= DateOnly.FromDateTime(DateTime.UtcNow))
            return ServiceResult<CardDto>.Fail(400, "Tarjeta vencida", "La fecha de vencimiento debe ser futura.");

        var userId = session.Customer.Id;
        var now = DateTime.UtcNow;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            // Una sola predeterminada por usuario; la primera tarjeta siempre lo es.
            var hasCards = await _db.PaymentCards.AnyAsync(c => c.UserId == userId && c.Active, ct);
            var makeDefault = dto.IsDefault || !hasCards;

            if (makeDefault)
                await ClearDefaultCardAsync(userId, null, ct);

            var card = new PaymentCard
            {
                UserId = userId,
                HolderName = dto.HolderName.Trim(),
                Brand = dto.Brand.Trim(),
                CardType = cardType,
                Last4 = dto.Last4.Trim(),
                ExpirationDate = dto.ExpirationDate,
                IsDefault = makeDefault,
                RegistrationDate = now,
                Active = true
            };

            _db.PaymentCards.Add(card);
            _audit.Log("PaymentCard", "INSERT", "pending", session.Account.Id, new
            {
                card.HolderName,
                card.Brand,
                card.CardType,
                card.Last4,
                card.IsDefault
            });

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            return ServiceResult<CardDto>.Ok(MapCard(card), StatusCodes.Status201Created);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    /// <summary>Actualiza titular, vencimiento y predeterminada; marca y últimos 4 no cambian.</summary>
    public async Task<ServiceResult<CardDto>> UpdateCardAsync(
        ClaimsPrincipal user, int cardId, CardUpdateDto dto, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<CardDto>();

        if (session.Customer is null)
            return ServiceResult<CardDto>.Fail(404, "Usuario no encontrado", "La cuenta no tiene un perfil de comprador.");

        if (dto.ExpirationDate <= DateOnly.FromDateTime(DateTime.UtcNow))
            return ServiceResult<CardDto>.Fail(400, "Tarjeta vencida", "La fecha de vencimiento debe ser futura.");

        var userId = session.Customer.Id;
        var card = await _db.PaymentCards
            .FirstOrDefaultAsync(c => c.Id == cardId && c.UserId == userId && c.Active, ct);

        if (card is null)
            return ServiceResult<CardDto>.Fail(404, "Tarjeta no encontrada", "No existe la tarjeta indicada para tu cuenta.");

        var before = new { card.HolderName, card.ExpirationDate, card.IsDefault };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            if (dto.IsDefault && !card.IsDefault)
                await ClearDefaultCardAsync(userId, card.Id, ct);

            card.HolderName = dto.HolderName.Trim();
            card.ExpirationDate = dto.ExpirationDate;
            card.IsDefault = dto.IsDefault || card.IsDefault;

            _audit.Log("PaymentCard", "UPDATE", card.Id.ToString(), session.Account.Id,
                new { card.HolderName, card.ExpirationDate, card.IsDefault }, before);

            await _db.SaveChangesAsync(ct);

            await EnsureDefaultCardAsync(userId, card.Id, ct);
            await _db.SaveChangesAsync(ct);

            await tx.CommitAsync(ct);
            return ServiceResult<CardDto>.Ok(MapCard(card));
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    /// <summary>Borrado lógico; si era la predeterminada, se promueve la más reciente que quede.</summary>
    public async Task<ServiceResult<bool>> DeleteCardAsync(
        ClaimsPrincipal user, int cardId, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<bool>();

        if (session.Customer is null)
            return ServiceResult<bool>.Fail(404, "Usuario no encontrado", "La cuenta no tiene un perfil de comprador.");

        var userId = session.Customer.Id;
        var card = await _db.PaymentCards
            .FirstOrDefaultAsync(c => c.Id == cardId && c.UserId == userId && c.Active, ct);

        if (card is null)
            return ServiceResult<bool>.Fail(404, "Tarjeta no encontrada", "No existe la tarjeta indicada para tu cuenta.");

        var wasDefault = card.IsDefault;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            card.Active = false;
            card.IsDefault = false;

            _audit.Log("PaymentCard", "DELETE", card.Id.ToString(), session.Account.Id,
                new { card.Brand, card.Last4 }, null);

            await _db.SaveChangesAsync(ct);

            if (wasDefault)
            {
                await EnsureDefaultCardAsync(userId, card.Id, ct);
                await _db.SaveChangesAsync(ct);
            }

            await tx.CommitAsync(ct);
            return ServiceResult<bool>.Ok(true, StatusCodes.Status204NoContent);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    // ---------------- Pedidos ----------------

    /// <summary>Facturas de la persona de la sesión, paginadas y ordenadas de la más nueva a la más vieja.</summary>
    public async Task<ServiceResult<PagedResult<OrderListItemDto>>> GetOrdersAsync(
        ClaimsPrincipal user, PagedQuery query, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<PagedResult<OrderListItemDto>>();

        var personId = session.Account.PersonId;
        var bills = _db.Bills
            .AsNoTracking()
            .Where(b => b.PersonId == personId && b.Active);

        var search = query.NormalizedSearch;
        if (search is not null)
            bills = bills.Where(b => b.BillCode.Contains(search) || b.Status.Contains(search));

        var total = await bills.CountAsync(ct);

        var items = await bills
            .OrderByDescending(b => b.Id)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(b => new OrderListItemDto
            {
                BillId = b.Id,
                BillCode = b.BillCode,
                Channel = b.Channel,
                Status = b.Status,
                RegistrationDate = b.RegistrationDate,
                Total = b.Total,
                ItemCount = b.BillDetails.Count,
                ShipmentStatus = b.Shipment == null ? null : b.Shipment.Status
            })
            .ToListAsync(ct);

        return ServiceResult<PagedResult<OrderListItemDto>>.Ok(
            new PagedResult<OrderListItemDto>(items, total, query.Page, query.PageSize));
    }

    /// <summary>Detalle del pedido con líneas, pagos y envío; si no es del usuario devuelve 404.</summary>
    public async Task<ServiceResult<OrderDetailDto>> GetOrderByIdAsync(
        ClaimsPrincipal user, int billId, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<OrderDetailDto>();

        var personId = session.Account.PersonId;

        var bill = await _db.Bills
            .AsNoTracking()
            .Include(b => b.BillDetails)
                .ThenInclude(d => d.ClotheVariant)
                    .ThenInclude(v => v.Clothe)
            .Include(b => b.BillHasPaymentMethods)
                .ThenInclude(bp => bp.PaymentMethod)
            .Include(b => b.Shipment)
                .ThenInclude(s => s!.Direction)
            .FirstOrDefaultAsync(b => b.Id == billId && b.PersonId == personId && b.Active, ct);

        if (bill is null)
            return ServiceResult<OrderDetailDto>.Fail(404, "Pedido no encontrado", "No existe el pedido indicado para tu cuenta.");

        return ServiceResult<OrderDetailDto>.Ok(MapOrderDetail(bill));
    }

    /// <summary>
    /// Cancela un pedido PENDING o PAID que todavía no salió. Repone el stock en la
    /// misma transacción y marca el envío como devuelto.
    /// </summary>
    public async Task<ServiceResult<OrderDetailDto>> CancelOrderAsync(
        ClaimsPrincipal user, int billId, CancellationToken ct = default)
    {
        var session = await GetSessionAsync(user, ct);
        if (session.Account is null)
            return SessionExpired<OrderDetailDto>();

        var personId = session.Account.PersonId;

        var bill = await _db.Bills
            .Include(b => b.BillDetails)
            .Include(b => b.Shipment)
            .FirstOrDefaultAsync(b => b.Id == billId && b.PersonId == personId && b.Active, ct);

        if (bill is null)
            return ServiceResult<OrderDetailDto>.Fail(404, "Pedido no encontrado", "No existe el pedido indicado para tu cuenta.");

        if (!CancellableStatuses.Contains(bill.Status, StringComparer.OrdinalIgnoreCase))
            return ServiceResult<OrderDetailDto>.Fail(409, "Estado inválido",
                $"Solo se puede cancelar un pedido PENDING o PAID; el actual es {bill.Status}.");

        if (bill.Shipment is not null && ShippedStatuses.Contains(bill.Shipment.Status, StringComparer.OrdinalIgnoreCase))
            return ServiceResult<OrderDetailDto>.Fail(409, "Pedido ya enviado",
                "El pedido ya fue enviado o entregado, así que no se puede cancelar.");

        var now = DateTime.UtcNow;
        var previousStatus = bill.Status;

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            bill.Status = "CANCELLED";
            bill.UpdatedAt = now;

            if (bill.Shipment is not null)
            {
                bill.Shipment.Status = "RETURNED";
                bill.Shipment.UpdatedAt = now;
            }

            await _stockRules.RestoreBillStockAsync(bill, null, $"CANCEL_ORDER_{bill.BillCode}", now, ct);

            _audit.Log("Bill", "UPDATE", bill.Id.ToString(), session.Account.Id,
                new { bill.Status }, new { Status = previousStatus });

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return await GetOrderByIdAsync(user, billId, ct);
    }

    // ---------------- Apoyo ----------------

    /// <summary>Cuenta activa del token y, si existe, su perfil de comprador (tabla User).</summary>
    private async Task<Session> GetSessionAsync(ClaimsPrincipal user, CancellationToken ct)
    {
        var accountId = user.GetAccountId();
        if (!accountId.HasValue)
            return new Session(null, null);

        var account = await _db.Accounts
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == accountId.Value && a.Active, ct);

        if (account is null)
            return new Session(null, null);

        var customer = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.PersonId == account.PersonId && u.Active, ct);

        return new Session(account, customer);
    }

    private async Task ClearDefaultAddressAsync(int personId, int? exceptId, CancellationToken ct)
    {
        var defaults = await _db.Directions
            .Where(d => d.PersonId == personId && d.Active && d.IsDefault && d.Id != exceptId)
            .ToListAsync(ct);

        foreach (var direction in defaults)
            direction.IsDefault = false;
    }

    private async Task EnsureDefaultAddressAsync(int personId, int? exceptId, CancellationToken ct)
    {
        var hasDefault = await _db.Directions
            .AnyAsync(d => d.PersonId == personId && d.Active && d.IsDefault, ct);

        if (hasDefault)
            return;

        var replacement = await _db.Directions
            .Where(d => d.PersonId == personId && d.Active && d.Id != exceptId)
            .OrderByDescending(d => d.Id)
            .FirstOrDefaultAsync(ct);

        if (replacement is not null)
            replacement.IsDefault = true;
    }

    private async Task ClearDefaultCardAsync(int userId, int? exceptId, CancellationToken ct)
    {
        var defaults = await _db.PaymentCards
            .Where(c => c.UserId == userId && c.Active && c.IsDefault && c.Id != exceptId)
            .ToListAsync(ct);

        foreach (var card in defaults)
            card.IsDefault = false;
    }

    private async Task EnsureDefaultCardAsync(int userId, int? exceptId, CancellationToken ct)
    {
        var hasDefault = await _db.PaymentCards
            .AnyAsync(c => c.UserId == userId && c.Active && c.IsDefault, ct);

        if (hasDefault)
            return;

        var replacement = await _db.PaymentCards
            .Where(c => c.UserId == userId && c.Active && c.Id != exceptId)
            .OrderByDescending(c => c.Id)
            .FirstOrDefaultAsync(ct);

        if (replacement is not null)
            replacement.IsDefault = true;
    }

    private static string? NormalizeAddressType(string value)
    {
        var upper = value.Trim().ToUpperInvariant();
        return AddressTypes.Contains(upper) ? upper : null;
    }

    private static string? NormalizeCardType(string value)
    {
        var upper = value.Trim().ToUpperInvariant();
        return CardTypes.Contains(upper) ? upper : null;
    }

    private static ProfileDto MapProfile(Session session, Person person) => new()
    {
        AccountId = session.Account!.Id,
        UserId = session.Customer?.Id,
        Username = session.Account!.Username,
        DocumentId = person.DocumentId,
        FirstName = person.FirstName,
        MiddleName = person.MiddleName,
        FirstSurname = person.FirstSurname,
        SecondSurname = person.SecondSurname,
        Email = person.Email,
        Phone = person.Phones
            .Where(ph => ph.Active)
            .OrderByDescending(ph => ph.Id)
            .FirstOrDefault()?.Phone1,
        RegistrationDate = person.RegistrationDate
    };

    private static AddressDto MapAddress(Direction address) => new()
    {
        Id = address.Id,
        Direction = address.Direction1,
        City = address.City,
        DirectionType = address.DirectionType,
        IsDefault = address.IsDefault
    };

    private static CardDto MapCard(PaymentCard card) => new()
    {
        Id = card.Id,
        HolderName = card.HolderName,
        Brand = card.Brand,
        CardType = card.CardType,
        Last4 = card.Last4,
        ExpirationDate = card.ExpirationDate,
        IsDefault = card.IsDefault
    };

    private static OrderDetailDto MapOrderDetail(Bill bill) => new()
    {
        BillId = bill.Id,
        BillCode = bill.BillCode,
        Channel = bill.Channel,
        Status = bill.Status,
        RegistrationDate = bill.RegistrationDate,
        SubTotal = bill.SubTotal,
        DiscountTotal = bill.DiscountTotal,
        CouponTotal = bill.CouponTotal,
        TaxTotal = bill.TaxTotal,
        ShippingTotal = bill.ShippingTotal,
        Total = bill.Total,
        Lines = bill.BillDetails.Select(d => new OrderLineDto
        {
            ClotheVariantId = d.ClotheVariantId,
            Sku = d.ClotheVariant?.Sku ?? string.Empty,
            ClotheName = d.ClotheVariant?.Clothe?.Name ?? string.Empty,
            Quantity = d.Quantity,
            UnitPrice = d.UnitPrice,
            SubTotal = d.SubTotal ?? Math.Round(d.Quantity * d.UnitPrice, 2),
            DiscountAmount = d.DiscountAmount,
            TaxAmount = d.TaxAmount,
            Total = d.Total ?? Math.Round(d.Quantity * d.UnitPrice - d.DiscountAmount + d.TaxAmount, 2)
        }).ToList(),
        Payments = bill.BillHasPaymentMethods.Select(bp => new OrderPaymentDto
        {
            PaymentMethodId = bp.PaymentMethodId,
            PaymentMethodName = bp.PaymentMethod?.Name ?? string.Empty,
            PaidAmount = bp.PaidAmount,
            PaymentReference = bp.PaymentReference ?? string.Empty
        }).ToList(),
        Shipment = bill.Shipment is null ? null : new ShipmentDto
        {
            Status = bill.Shipment.Status,
            Carrier = bill.Shipment.Carrier,
            TrackingNumber = bill.Shipment.TrackingNumber,
            ShippingCost = bill.Shipment.ShippingCost,
            ShippedDate = bill.Shipment.ShippedDate,
            DeliveredDate = bill.Shipment.DeliveredDate,
            Direction = bill.Shipment.Direction?.Direction1 ?? string.Empty,
            City = bill.Shipment.Direction?.City
        }
    };

    private static ServiceResult<T> SessionExpired<T>() =>
        ServiceResult<T>.Fail(401, "Sesión no válida", "La sesión no tiene una cuenta activa asociada.");

    private sealed record Session(Account? Account, UserEntity? Customer);
}
