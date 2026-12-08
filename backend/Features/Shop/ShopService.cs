using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;
using Pedestal.Api.Features.Shop.Dtos;
using Pedestal.Api.Infrastructure.Payments;
using Pedestal.Api.Rules;
using UserEntity = Pedestal.Api.Data.Entities.User;

namespace Pedestal.Api.Features.Shop;

/// <summary>
/// Feature Shop: catálogo público, carrito del cliente (uno ACTIVE por usuario) y
/// checkout en línea. Precios, descuentos, IVA y cupón los resuelve BillCalculator.
/// </summary>
public sealed class ShopService
{
    /// <summary>Costo de envío en línea; hoy no hay tabla de tarifas, se deja en 0.</summary>
    private const decimal OnlineShippingCost = 0m;

    /// <summary>Nombre del método en la tabla PaymentMethod (AllowedOnline, sin tarjeta).</summary>
    private const string PayPalPaymentMethodName = "PayPal";

    private readonly PedestalDbContext _db;
    private readonly BillCalculator _billCalculator;
    private readonly PaymentRules _paymentRules;
    private readonly StockRules _stockRules;
    private readonly AuditService _audit;
    private readonly DatabaseProcedures _procedures;
    private readonly PayPalClient _paypal;
    private readonly IOptions<PayPalOptions> _paypalOptions;

    public ShopService(
        PedestalDbContext db,
        BillCalculator billCalculator,
        PaymentRules paymentRules,
        StockRules stockRules,
        AuditService audit,
        DatabaseProcedures procedures,
        PayPalClient paypal,
        IOptions<PayPalOptions> paypalOptions)
    {
        _db = db;
        _billCalculator = billCalculator;
        _paymentRules = paymentRules;
        _stockRules = stockRules;
        _audit = audit;
        _procedures = procedures;
        _paypal = paypal;
        _paypalOptions = paypalOptions;
    }

    /// <summary>Cupones vigentes del cliente para el checkout (usp_UserCoupons).</summary>
    public async Task<ServiceResult<List<AvailableCouponDto>>> GetAvailableCouponsAsync(
        ClaimsPrincipal user, CancellationToken ct = default)
    {
        var customer = await GetCustomerAsync(user, ct);
        if (customer is null)
        {
            return ServiceResult<List<AvailableCouponDto>>.Fail(
                403, "Cuenta sin cupones", "La cuenta no tiene un perfil de comprador.");
        }

        var rows = await _procedures.UserCouponsAsync(customer.Id, ct);

        var items = rows
            .Select(row => new AvailableCouponDto
            {
                Id = row.Id,
                Name = row.Name,
                Code = row.Code,
                DiscountKind = row.DiscountKind,
                Percentage = row.Percentage,
                Amount = row.Amount,
                StartDate = DateOnly.FromDateTime(row.StartDate),
                FinishDate = DateOnly.FromDateTime(row.FinishDate),
                MinPurchaseAmount = row.MinPurchaseAmount,
                UsesLeft = row.UsesLeft
            })
            .ToList();

        return ServiceResult<List<AvailableCouponDto>>.Ok(items);
    }

    // ---------------- Catálogo (anónimo) ----------------

    /// <summary>Listado paginado con precio desde y disponibilidad en la tienda virtual.</summary>
    public async Task<ServiceResult<PagedResult<ClotheListItemDto>>> GetCatalogAsync(
        CatalogFilterDto filter, CancellationToken ct = default)
    {
        var store = await GetVirtualStoreAsync(ct);
        var page = filter.Page < 1 ? 1 : filter.Page;
        var pageSize = filter.PageSize is < 1 or > PagedQuery.MaxPageSize ? 20 : filter.PageSize;

        var clothes = _db.Clothes
            .AsNoTracking()
            .Include(c => c.ClotheType)
            .Where(c => c.Active && c.ClotheType.Active);

        if (filter.ClotheTypeId.HasValue)
            clothes = clothes.Where(c => c.ClotheTypeId == filter.ClotheTypeId.Value);

        if (!string.IsNullOrWhiteSpace(filter.Brand))
        {
            var brand = filter.Brand.Trim().ToLowerInvariant();
            clothes = clothes.Where(c => c.Brand != null && c.Brand.ToLower() == brand);
        }

        if (filter.MinPrice.HasValue)
            clothes = clothes.Where(c => c.BasePrice >= filter.MinPrice.Value);

        if (filter.MaxPrice.HasValue)
            clothes = clothes.Where(c => c.BasePrice <= filter.MaxPrice.Value);

        if (filter.SizeId.HasValue)
            clothes = clothes.Where(c => c.ClotheVariants.Any(v => v.Active && v.SizeId == filter.SizeId.Value));

        if (filter.ColorId.HasValue)
            clothes = clothes.Where(c => c.ClotheVariants.Any(v => v.Active && v.ColorId == filter.ColorId.Value));

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var term = filter.Search.Trim().ToLowerInvariant();
            clothes = clothes.Where(c =>
                c.Name.ToLower().Contains(term) || (c.Brand != null && c.Brand.ToLower().Contains(term)));
        }

        var total = await clothes.CountAsync(ct);

        var pageClothes = await clothes
            .OrderBy(c => c.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var pageIds = pageClothes.Select(c => c.Id).ToList();
        var variants = await _db.ClotheVariants
            .AsNoTracking()
            .Where(v => v.Active && pageIds.Contains(v.ClotheId))
            .Select(v => new { v.Id, v.ClotheId, v.PriceOverride })
            .ToListAsync(ct);

        var stock = await GetStockAsync(store?.Id, variants.Select(v => v.Id).ToList(), ct);

        var items = pageClothes.Select(c =>
        {
            var clotheVariants = variants.Where(v => v.ClotheId == c.Id).ToList();
            var prices = clotheVariants.Select(v => v.PriceOverride ?? c.BasePrice).ToList();

            return new ClotheListItemDto
            {
                Id = c.Id,
                Name = c.Name,
                Brand = c.Brand,
                ClotheType = c.ClotheType.Name,
                PriceFrom = prices.Count == 0 ? c.BasePrice : prices.Min(),
                ImageUrl = c.ImageFileId,
                HasStock = clotheVariants.Any(v => stock.GetValueOrDefault(v.Id) > 0)
            };
        }).ToList();

        return ServiceResult<PagedResult<ClotheListItemDto>>.Ok(
            new PagedResult<ClotheListItemDto>(items, total, page, pageSize));
    }

    /// <summary>
    /// Prendas de la tienda virtual con un descuento vigente, ordenadas por el mayor porcentaje.
    /// Alimenta el carrusel de ofertas de la portada.
    /// </summary>
    public async Task<ServiceResult<List<ShopOfferDto>>> GetOffersAsync(int take, CancellationToken ct = default)
    {
        var store = await GetVirtualStoreAsync(ct);
        var limit = take is < 1 or > 24 ? 8 : take;
        var today = DateTime.Now;

        // descuentos vigentes con las prendas y tipos de prenda a los que apuntan
        var discounts = await _db.Discounts
            .AsNoTracking()
            .Include(d => d.DiscountTargets)
            .Where(d => d.Active && d.StartDate <= today && d.FinishDate >= today)
            .ToListAsync(ct);

        var clotheDiscounts = new Dictionary<int, decimal>();
        var typeDiscounts = new Dictionary<int, decimal>();

        foreach (var discount in discounts)
        {
            foreach (var target in discount.DiscountTargets)
            {
                if (target.ClotheId.HasValue)
                    KeepBestPercentage(clotheDiscounts, target.ClotheId.Value, discount.Percentage);

                if (target.ClotheTypeId.HasValue)
                    KeepBestPercentage(typeDiscounts, target.ClotheTypeId.Value, discount.Percentage);
            }
        }

        if (clotheDiscounts.Count == 0 && typeDiscounts.Count == 0)
            return ServiceResult<List<ShopOfferDto>>.Ok([]);

        var clothes = await _db.Clothes
            .AsNoTracking()
            .Include(c => c.ClotheType)
            .Where(c => c.Active && c.ClotheType.Active)
            .ToListAsync(ct);

        var candidates = clothes
            .Where(c => clotheDiscounts.ContainsKey(c.Id) || typeDiscounts.ContainsKey(c.ClotheTypeId))
            .ToList();

        if (candidates.Count == 0)
            return ServiceResult<List<ShopOfferDto>>.Ok([]);

        var candidateIds = candidates.Select(c => c.Id).ToList();
        var variants = await _db.ClotheVariants
            .AsNoTracking()
            .Where(v => v.Active && candidateIds.Contains(v.ClotheId))
            .Select(v => new { v.Id, v.ClotheId, v.PriceOverride })
            .ToListAsync(ct);

        var stock = await GetStockAsync(store?.Id, variants.Select(v => v.Id).ToList(), ct);

        var offers = candidates
            .Select(c =>
            {
                var percentage = Math.Max(
                    clotheDiscounts.GetValueOrDefault(c.Id),
                    typeDiscounts.GetValueOrDefault(c.ClotheTypeId));

                var clotheVariants = variants.Where(v => v.ClotheId == c.Id).ToList();
                var prices = clotheVariants.Select(v => v.PriceOverride ?? c.BasePrice).ToList();
                var price = prices.Count == 0 ? c.BasePrice : prices.Min();

                return new ShopOfferDto
                {
                    Id = c.Id,
                    Name = c.Name,
                    Brand = c.Brand,
                    ClotheType = c.ClotheType.Name,
                    ImageUrl = c.ImageFileId,
                    Price = price,
                    Percentage = percentage,
                    FinalPrice = decimal.Round(price * (100m - percentage) / 100m, 2),
                    HasStock = clotheVariants.Any(v => stock.GetValueOrDefault(v.Id) > 0)
                };
            })
            .Where(offer => offer.HasStock && offer.Percentage > 0m)
            .OrderByDescending(offer => offer.Percentage)
            .ThenBy(offer => offer.Name)
            .Take(limit)
            .ToList();

        return ServiceResult<List<ShopOfferDto>>.Ok(offers);
    }

    // Guarda el mayor porcentaje que aplique a una prenda o a un tipo de prenda.
    private static void KeepBestPercentage(Dictionary<int, decimal> map, int key, decimal percentage)
    {
        if (!map.TryGetValue(key, out var current) || percentage > current)
        {
            map[key] = percentage;
        }
    }

    /// <summary>Detalle de una prenda con sus variantes y la disponibilidad de la tienda virtual.</summary>
    public async Task<ServiceResult<ClotheDetailDto>> GetClotheByIdAsync(int clotheId, CancellationToken ct = default)
    {
        var store = await GetVirtualStoreAsync(ct);

        var clothe = await _db.Clothes
            .AsNoTracking()
            .Include(c => c.ClotheType)
            .Include(c => c.ClotheVariants)
                .ThenInclude(v => v.Size)
            .Include(c => c.ClotheVariants)
                .ThenInclude(v => v.Color)
            .FirstOrDefaultAsync(c => c.Id == clotheId && c.Active, ct);

        if (clothe is null)
            return ServiceResult<ClotheDetailDto>.Fail(404, "Prenda no encontrada", "No existe la prenda indicada.");

        var variants = clothe.ClotheVariants.Where(v => v.Active).ToList();
        var stock = await GetStockAsync(store?.Id, variants.Select(v => v.Id).ToList(), ct);
        var prices = variants.Select(v => v.PriceOverride ?? clothe.BasePrice).ToList();

        return ServiceResult<ClotheDetailDto>.Ok(new ClotheDetailDto
        {
            Id = clothe.Id,
            Name = clothe.Name,
            Brand = clothe.Brand,
            Description = clothe.Description,
            ClotheTypeId = clothe.ClotheTypeId,
            ClotheType = clothe.ClotheType.Name,
            ImageUrl = clothe.ImageFileId,
            PriceFrom = prices.Count == 0 ? clothe.BasePrice : prices.Min(),
            Variants = variants
                .OrderBy(v => v.Size?.SortOrder ?? 0)
                .ThenBy(v => v.Color?.Name)
                .Select(v => new VariantDto
                {
                    Id = v.Id,
                    Sku = v.Sku,
                    SizeId = v.SizeId,
                    SizeName = v.Size?.Name ?? string.Empty,
                    ColorId = v.ColorId,
                    ColorName = v.Color?.Name ?? string.Empty,
                    HexCode = v.Color?.HexCode,
                    Price = v.PriceOverride ?? clothe.BasePrice,
                    Available = stock.GetValueOrDefault(v.Id)
                })
                .ToList()
        });
    }

    /// <summary>Valores disponibles para los filtros del catálogo.</summary>
    public async Task<ServiceResult<CatalogFiltersDto>> GetFiltersAsync(CancellationToken ct = default)
    {
        var types = await _db.ClotheTypes
            .AsNoTracking()
            .Where(t => t.Active && t.Clothes.Any(c => c.Active))
            .OrderBy(t => t.Name)
            .Select(t => new CatalogOptionDto { Id = t.Id, Name = t.Name })
            .ToListAsync(ct);

        var brands = await _db.Clothes
            .AsNoTracking()
            .Where(c => c.Active && c.Brand != null && c.Brand != "")
            .Select(c => c.Brand!)
            .Distinct()
            .OrderBy(b => b)
            .ToListAsync(ct);

        var sizes = await _db.Sizes
            .AsNoTracking()
            .Where(s => s.Active)
            .OrderBy(s => s.SortOrder)
            .Select(s => new CatalogOptionDto { Id = s.Id, Name = s.Name })
            .ToListAsync(ct);

        var colors = await _db.Colors
            .AsNoTracking()
            .Where(c => c.Active)
            .OrderBy(c => c.Name)
            .Select(c => new CatalogColorDto { Id = c.Id, Name = c.Name, HexCode = c.HexCode })
            .ToListAsync(ct);

        var prices = await _db.Clothes
            .AsNoTracking()
            .Where(c => c.Active)
            .GroupBy(c => 1)
            .Select(g => new { Min = g.Min(c => c.BasePrice), Max = g.Max(c => c.BasePrice) })
            .FirstOrDefaultAsync(ct);

        return ServiceResult<CatalogFiltersDto>.Ok(new CatalogFiltersDto
        {
            Types = types,
            Brands = brands,
            Sizes = sizes,
            Colors = colors,
            MinPrice = prices?.Min ?? 0m,
            MaxPrice = prices?.Max ?? 0m
        });
    }

    // ---------------- Carrito (Customer) ----------------

    /// <summary>Carrito ACTIVE del usuario; si no tiene, devuelve uno vacío.</summary>
    public async Task<ServiceResult<CartDto>> GetCartAsync(ClaimsPrincipal user, CancellationToken ct = default)
    {
        var customer = await GetCustomerAsync(user, ct);
        if (customer is null)
            return ServiceResult<CartDto>.Fail(403, "Cuenta sin carrito", "La cuenta no tiene un perfil de comprador.");

        var cart = await LoadCartAsync(customer.Id, ct);
        return ServiceResult<CartDto>.Ok(await MapCartAsync(cart, ct));
    }

    /// <summary>Agrega una variante (crea el carrito ACTIVE si no existe) y valida stock.</summary>
    public async Task<ServiceResult<CartDto>> AddCartItemAsync(
        ClaimsPrincipal user, AddCartItemDto dto, CancellationToken ct = default)
    {
        var customer = await GetCustomerAsync(user, ct);
        if (customer is null)
            return ServiceResult<CartDto>.Fail(403, "Cuenta sin carrito", "La cuenta no tiene un perfil de comprador.");

        var store = await GetVirtualStoreAsync(ct);
        if (store is null)
            return ServiceResult<CartDto>.Fail(409, "Tienda virtual no configurada",
                "No hay una tienda con tipo VIRTUAL activa para vender en línea.");

        var variant = await _db.ClotheVariants
            .AsNoTracking()
            .Include(v => v.Clothe)
            .FirstOrDefaultAsync(v => v.Id == dto.ClotheVariantId && v.Active && v.Clothe.Active, ct);

        if (variant is null)
            return ServiceResult<CartDto>.Fail(404, "Variante no encontrada", "No existe la variante indicada.");

        var cart = await LoadCartAsync(customer.Id, ct);

        if (cart is null)
        {
            cart = new Cart
            {
                UserId = customer.Id,
                Status = "ACTIVE",
                RegistrationDate = DateTime.UtcNow
            };

            _db.Carts.Add(cart);
            await _db.SaveChangesAsync(ct);
        }

        var detail = cart.CartDetails.FirstOrDefault(d => d.ClotheVariantId == dto.ClotheVariantId);
        var newQuantity = (detail?.Quantity ?? 0) + dto.Quantity;

        var stock = await GetStockAsync(store.Id, [dto.ClotheVariantId], ct);
        var available = stock.GetValueOrDefault(dto.ClotheVariantId);
        if (available < newQuantity)
            return ServiceResult<CartDto>.Fail(409, "Stock insuficiente",
                $"Solo hay {available} unidades disponibles de esta variante.");

        if (detail is null)
        {
            _db.CartDetails.Add(new CartDetail
            {
                CartId = cart.Id,
                ClotheVariantId = dto.ClotheVariantId,
                Quantity = dto.Quantity,
                AddedDate = DateTime.UtcNow
            });
        }
        else
        {
            detail.Quantity = newQuantity;
        }

        cart.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        // Se relee el carrito sin tracking: la línea recién insertada no tiene
        // cargada su variante y MapCartAsync la necesita para armar el DTO.
        var saved = await LoadCartAsync(customer.Id, ct, asNoTracking: true);
        return ServiceResult<CartDto>.Ok(await MapCartAsync(saved, ct));
    }

    /// <summary>Cambia la cantidad de una línea del carrito propio.</summary>
    public async Task<ServiceResult<CartDto>> UpdateCartItemAsync(
        ClaimsPrincipal user, int itemId, UpdateCartItemDto dto, CancellationToken ct = default)
    {
        var customer = await GetCustomerAsync(user, ct);
        if (customer is null)
            return ServiceResult<CartDto>.Fail(403, "Cuenta sin carrito", "La cuenta no tiene un perfil de comprador.");

        var cart = await LoadCartAsync(customer.Id, ct);
        var detail = cart?.CartDetails.FirstOrDefault(d => d.Id == itemId);

        if (cart is null || detail is null)
            return ServiceResult<CartDto>.Fail(404, "Línea no encontrada", "No existe esa línea en tu carrito.");

        var store = await GetVirtualStoreAsync(ct);
        if (store is null)
            return ServiceResult<CartDto>.Fail(409, "Tienda virtual no configurada",
                "No hay una tienda con tipo VIRTUAL activa para vender en línea.");

        var stock = await GetStockAsync(store.Id, [detail.ClotheVariantId], ct);
        var available = stock.GetValueOrDefault(detail.ClotheVariantId);
        if (available < dto.Quantity)
            return ServiceResult<CartDto>.Fail(409, "Stock insuficiente",
                $"Solo hay {available} unidades disponibles de esta variante.");

        detail.Quantity = dto.Quantity;
        cart.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return ServiceResult<CartDto>.Ok(await MapCartAsync(cart, ct));
    }

    /// <summary>Quita una línea del carrito propio.</summary>
    public async Task<ServiceResult<CartDto>> RemoveCartItemAsync(
        ClaimsPrincipal user, int itemId, CancellationToken ct = default)
    {
        var customer = await GetCustomerAsync(user, ct);
        if (customer is null)
            return ServiceResult<CartDto>.Fail(403, "Cuenta sin carrito", "La cuenta no tiene un perfil de comprador.");

        var cart = await LoadCartAsync(customer.Id, ct);
        var detail = cart?.CartDetails.FirstOrDefault(d => d.Id == itemId);

        if (cart is null || detail is null)
            return ServiceResult<CartDto>.Fail(404, "Línea no encontrada", "No existe esa línea en tu carrito.");

        _db.CartDetails.Remove(detail);
        cart.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return ServiceResult<CartDto>.Ok(await MapCartAsync(cart, ct));
    }

    /// <summary>Abandona el carrito ACTIVE (DELETE cart).</summary>
    public async Task<ServiceResult<bool>> AbandonCartAsync(ClaimsPrincipal user, CancellationToken ct = default)
    {
        var customer = await GetCustomerAsync(user, ct);
        if (customer is null)
            return ServiceResult<bool>.Fail(403, "Cuenta sin carrito", "La cuenta no tiene un perfil de comprador.");

        var cart = await LoadCartAsync(customer.Id, ct);
        if (cart is null)
            return ServiceResult<bool>.Ok(true, StatusCodes.Status204NoContent);

        cart.Status = "ABANDONED";
        cart.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return ServiceResult<bool>.Ok(true, StatusCodes.Status204NoContent);
    }

    // ---------------- Checkout (Customer) ----------------

    /// <summary>Totales del carrito con cupón y envío, sin guardar nada.</summary>
    public async Task<ServiceResult<CheckoutPreviewDto>> PreviewCheckoutAsync(
        ClaimsPrincipal user, CheckoutRequestDto dto, CancellationToken ct = default)
    {
        var context = await BuildCheckoutContextAsync(
            user, dto.DirectionId, dto.CardId, ResolvePayment(dto.Method), ct);

        if (!context.IsSuccess)
            return ServiceResult<CheckoutPreviewDto>.Fail(
                context.StatusCode, context.ErrorTitle!, context.ErrorDetail!);

        var checkout = context.Data!;
        var lines = checkout.Cart.CartDetails
            .Select(d => new BillLineInput(d.ClotheVariantId, d.Quantity))
            .ToList();

        var calculation = await _billCalculator.CalculateAsync(
            lines, dto.CouponCode, checkout.PaymentMethod.Id, OnlineShippingCost, false, ct);

        if (!calculation.IsSuccess)
            return ServiceResult<CheckoutPreviewDto>.Fail(
                calculation.StatusCode, calculation.ErrorTitle!, calculation.ErrorDetail!);

        return ServiceResult<CheckoutPreviewDto>.Ok(MapPreview(calculation.Data!));
    }

    /// <summary>
    /// Checkout en una transacción: revalida stock y cupón, crea la factura ONLINE con
    /// líneas, descuentos, impuestos, cupón, pago y envío, descuenta stock, convierte el
    /// carrito y agrega lo comprado al guardarropa.
    /// </summary>
    public async Task<ServiceResult<BillSummaryDto>> CheckoutAsync(
        ClaimsPrincipal user, CheckoutRequestDto dto, CancellationToken ct = default)
    {
        var context = await BuildCheckoutContextAsync(
            user, dto.DirectionId, dto.CardId, ResolvePayment(dto.Method), ct);

        if (!context.IsSuccess)
            return ServiceResult<BillSummaryDto>.Fail(
                context.StatusCode, context.ErrorTitle!, context.ErrorDetail!);

        return await PersistCheckoutAsync(
            context.Data!, user.GetAccountId(), dto.CouponCode, null, null, ct);
    }

    /// <summary>
    /// Crea la factura ONLINE en una transacción: revalida stock y cupón, arma líneas,
    /// descuentos, impuestos, cupón, pago y envío, descuenta stock, convierte el carrito
    /// y agrega lo comprado al guardarropa. La usan el checkout con tarjeta y PayPal.
    /// </summary>
    private async Task<ServiceResult<BillSummaryDto>> PersistCheckoutAsync(
        CheckoutContext checkout,
        int? accountId,
        string? couponCode,
        string? paymentReference,
        decimal? expectedUsd,
        CancellationToken ct)
    {
        var now = DateTime.UtcNow;

        var lines = checkout.Cart.CartDetails
            .Select(d => new BillLineInput(d.ClotheVariantId, d.Quantity))
            .ToList();

        var stockLines = lines
            .Select(l => new StockRules.StockLine(l.ClotheVariantId, l.Quantity))
            .ToList();

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            var stock = await _stockRules.EnsureAvailableAsync(checkout.Store.Id, stockLines, ct);
            if (!stock.IsSuccess)
                return ServiceResult<BillSummaryDto>.Fail(stock.StatusCode, stock.ErrorTitle!, stock.ErrorDetail!);

            // lockCoupon: el cupón se bloquea dentro de la transacción para no exceder MaxUses.
            var calculation = await _billCalculator.CalculateAsync(
                lines, couponCode, checkout.PaymentMethod.Id, OnlineShippingCost, true, ct);

            if (!calculation.IsSuccess)
                return ServiceResult<BillSummaryDto>.Fail(
                    calculation.StatusCode, calculation.ErrorTitle!, calculation.ErrorDetail!);

            var billCalculation = calculation.Data!;

            // PayPal: lo cobrado debe coincidir con el total vigente del carrito.
            if (expectedUsd.HasValue &&
                ToUsd(billCalculation.Total, _paypalOptions.Value.ExchangeRate) != expectedUsd.Value)
                return ServiceResult<BillSummaryDto>.Fail(409, "El total cambió",
                    "El monto del pedido cambió desde que abriste PayPal. Vuelve a intentarlo.");

            var payments = new List<PaymentInput>
            {
                new(checkout.PaymentMethod.Id, billCalculation.Total, checkout.Card?.Id)
            };

            var paymentValidation = await _paymentRules.ValidateAsync(
                payments, billCalculation.Total, online: true, checkout.Customer.Id, ct);

            if (!paymentValidation.IsSuccess)
                return ServiceResult<BillSummaryDto>.Fail(
                    paymentValidation.StatusCode, paymentValidation.ErrorTitle!, paymentValidation.ErrorDetail!);

            var bill = new Bill
            {
                BillCode = await GenerateBillCodeAsync(now, ct),
                PersonId = checkout.Customer.PersonId,
                StoreId = checkout.Store.Id,
                Channel = "ONLINE",
                Status = "PAID",
                SubTotal = billCalculation.SubTotal,
                DiscountTotal = billCalculation.DiscountTotal,
                CouponTotal = billCalculation.CouponTotal,
                TaxTotal = billCalculation.TaxTotal,
                ShippingTotal = billCalculation.ShippingTotal,
                Total = billCalculation.Total,
                RegistrationDate = now,
                Active = true
            };

            _db.Bills.Add(bill);
            await _db.SaveChangesAsync(ct);

            foreach (var line in billCalculation.Lines)
            {
                var detail = new BillDetail
                {
                    BillId = bill.Id,
                    ClotheVariantId = line.ClotheVariantId,
                    Quantity = line.Quantity,
                    UnitPrice = line.UnitPrice,
                    DiscountAmount = line.DiscountAmount,
                    TaxAmount = line.TaxAmount
                };

                _db.BillDetails.Add(detail);
                await _db.SaveChangesAsync(ct);

                // Descuento e impuesto con el % vigente al momento de la venta.
                if (line.DiscountId.HasValue && line.DiscountAmount > 0m)
                {
                    _db.AppliedDiscounts.Add(new AppliedDiscount
                    {
                        BillDetailsId = detail.Id,
                        DiscountsId = line.DiscountId.Value,
                        Percentage = line.DiscountPercent,
                        Amount = line.DiscountAmount
                    });
                }

                if (line.TaxId.HasValue && line.TaxAmount > 0m)
                {
                    _db.AppliedTaxes.Add(new AppliedTaxis
                    {
                        BillDetailsId = detail.Id,
                        TaxesId = line.TaxId.Value,
                        Percentage = line.TaxPercent,
                        Amount = line.TaxAmount
                    });
                }
            }

            if (billCalculation.CouponId.HasValue && billCalculation.CouponTotal > 0m)
            {
                _db.BillHasCoupons.Add(new BillHasCoupon
                {
                    BillId = bill.Id,
                    CouponsId = billCalculation.CouponId.Value,
                    AppliedAmount = billCalculation.CouponTotal
                });
            }

            var reference = paymentReference ?? $"PAY-{bill.Id}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";

            _db.BillHasPaymentMethods.Add(new BillHasPaymentMethod
            {
                BillId = bill.Id,
                PaymentMethodId = checkout.PaymentMethod.Id,
                PaymentCardId = checkout.Card?.Id,
                PaidAmount = billCalculation.Total,
                PaymentReference = reference,
                RegistrationDate = now
            });

            _db.Shipments.Add(new Shipment
            {
                BillId = bill.Id,
                DirectionId = checkout.Direction.Id,
                Status = "PREPARING",
                ShippingCost = billCalculation.ShippingTotal,
                RegistrationDate = now,
                Active = true
            });

            // Stock: salidas de la tienda virtual registradas como movimiento OUT.
            var deducted = await _stockRules.DeductAsync(
                checkout.Store.Id, stockLines, null, $"ONLINE_{bill.BillCode}", now, ct);

            if (!deducted.IsSuccess)
                return ServiceResult<BillSummaryDto>.Fail(deducted.StatusCode, deducted.ErrorTitle!, deducted.ErrorDetail!);

            // El carrito queda CONVERTED y apuntando a su factura.
            checkout.Cart.Status = "CONVERTED";
            checkout.Cart.BillId = bill.Id;
            checkout.Cart.UpdatedAt = now;

            // Lo comprado entra al guardarropa del usuario con origen PURCHASED.
            foreach (var detail in checkout.Cart.CartDetails)
            {
                var variant = detail.ClotheVariant;
                _db.UserClothes.Add(new UserClothe
                {
                    UserId = checkout.Customer.Id,
                    ClotheVariantId = detail.ClotheVariantId,
                    ClotheTypeId = variant.Clothe.ClotheTypeId,
                    Name = variant.Clothe.Name,
                    Origin = "PURCHASED",
                    RegistrationDate = now,
                    Active = true
                });
            }

            _audit.Log("Bill", "INSERT", bill.Id.ToString(), accountId, new
            {
                bill.BillCode,
                bill.Channel,
                bill.Total,
                Items = billCalculation.Lines.Count,
                bill.CouponTotal
            });

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            return ServiceResult<BillSummaryDto>.Ok(new BillSummaryDto
            {
                BillId = bill.Id,
                BillCode = bill.BillCode,
                Status = bill.Status,
                RegistrationDate = bill.RegistrationDate,
                SubTotal = bill.SubTotal,
                DiscountTotal = bill.DiscountTotal,
                CouponTotal = bill.CouponTotal,
                TaxTotal = bill.TaxTotal,
                ShippingTotal = bill.ShippingTotal,
                Total = bill.Total,
                PaymentReference = reference,
                ShipmentStatus = "PREPARING"
            }, StatusCodes.Status201Created);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    // ---------------- PayPal ----------------

    /// <summary>Configuración pública que necesita el navegador para cargar el SDK.</summary>
    public ServiceResult<PayPalConfigDto> GetPayPalConfig()
    {
        var options = _paypalOptions.Value;

        return ServiceResult<PayPalConfigDto>.Ok(new PayPalConfigDto
        {
            Enabled = options.IsConfigured,
            ClientId = options.ClientId,
            Currency = options.Currency,
            ExchangeRate = options.ExchangeRate,
            Sandbox = !options.IsLive
        });
    }

    /// <summary>
    /// Calcula el total en el servidor y crea la orden de PayPal en dólares. No se
    /// confía en montos del navegador: el carrito, el cupón y el stock los resuelve
    /// el backend, igual que en el checkout con tarjeta.
    /// </summary>
    public async Task<ServiceResult<PayPalOrderDto>> CreatePayPalOrderAsync(
        ClaimsPrincipal user, PayPalOrderRequestDto dto, CancellationToken ct = default)
    {
        var options = _paypalOptions.Value;
        if (!options.IsConfigured)
            return ServiceResult<PayPalOrderDto>.Fail(503, "PayPal no configurado",
                "Faltan PayPal:ClientId, PayPal:Secret o PayPal:ExchangeRate.");

        var context = await BuildCheckoutContextAsync(
            user, dto.DirectionId, null, CheckoutPayment.PayPal, ct);

        if (!context.IsSuccess)
            return ServiceResult<PayPalOrderDto>.Fail(
                context.StatusCode, context.ErrorTitle!, context.ErrorDetail!);

        var checkout = context.Data!;
        var lines = checkout.Cart.CartDetails
            .Select(d => new BillLineInput(d.ClotheVariantId, d.Quantity))
            .ToList();

        var calculation = await _billCalculator.CalculateAsync(
            lines, dto.CouponCode, checkout.PaymentMethod.Id, OnlineShippingCost, false, ct);

        if (!calculation.IsSuccess)
            return ServiceResult<PayPalOrderDto>.Fail(
                calculation.StatusCode, calculation.ErrorTitle!, calculation.ErrorDetail!);

        var totalLps = calculation.Data!.Total;
        var totalUsd = ToUsd(totalLps, options.ExchangeRate);

        if (totalUsd <= 0m)
            return ServiceResult<PayPalOrderDto>.Fail(409, "Monto inválido",
                "El total del pedido no se puede cobrar con PayPal.");

        var reference = $"PEDESTAL-{checkout.Cart.Id}-{DateTime.UtcNow:yyyyMMddHHmmss}";
        var order = await _paypal.CreateOrderAsync(totalUsd, reference, ct);

        if (!order.IsSuccess)
            return ServiceResult<PayPalOrderDto>.Fail(
                order.StatusCode, order.ErrorTitle!, order.ErrorDetail!);

        return ServiceResult<PayPalOrderDto>.Ok(new PayPalOrderDto { OrderId = order.Data!.OrderId });
    }

    /// <summary>
    /// Captura la orden aprobada en PayPal y, solo entonces, crea la factura con la
    /// referencia de la captura. Si el total cambió desde que se abrió PayPal, se
    /// rechaza el pedido antes de facturar.
    /// </summary>
    public async Task<ServiceResult<BillSummaryDto>> CapturePayPalAsync(
        ClaimsPrincipal user, PayPalCaptureRequestDto dto, CancellationToken ct = default)
    {
        var options = _paypalOptions.Value;
        if (!options.IsConfigured)
            return ServiceResult<BillSummaryDto>.Fail(503, "PayPal no configurado",
                "Faltan PayPal:ClientId, PayPal:Secret o PayPal:ExchangeRate.");

        if (string.IsNullOrWhiteSpace(dto.OrderId))
            return ServiceResult<BillSummaryDto>.Fail(400, "Orden requerida",
                "Falta el identificador de la orden de PayPal.");

        var context = await BuildCheckoutContextAsync(
            user, dto.DirectionId, null, CheckoutPayment.PayPal, ct);

        if (!context.IsSuccess)
            return ServiceResult<BillSummaryDto>.Fail(
                context.StatusCode, context.ErrorTitle!, context.ErrorDetail!);

        var capture = await _paypal.CaptureOrderAsync(dto.OrderId.Trim(), ct);
        if (!capture.IsSuccess)
            return ServiceResult<BillSummaryDto>.Fail(
                capture.StatusCode, capture.ErrorTitle!, capture.ErrorDetail!);

        if (!string.Equals(capture.Data!.Status, "COMPLETED", StringComparison.OrdinalIgnoreCase))
            return ServiceResult<BillSummaryDto>.Fail(409, "Pago no completado",
                $"PayPal devolvió el estado '{capture.Data.Status}'.");

        if (!string.Equals(capture.Data.Currency, options.Currency, StringComparison.OrdinalIgnoreCase))
            return ServiceResult<BillSummaryDto>.Fail(409, "Moneda distinta",
                $"Se esperaba un cobro en {options.Currency} y PayPal devolvió {capture.Data.Currency}.");

        return await PersistCheckoutAsync(
            context.Data!, user.GetAccountId(), dto.CouponCode,
            $"PP-{capture.Data.CaptureId}", capture.Data.Amount, ct);
    }

    // ---------------- Apoyo ----------------

    /// <summary>
    /// Valida sesión de comprador, carrito con líneas, tienda virtual, dirección de
    /// envío y método de pago antes de calcular o cobrar. Con tarjeta exige una tarjeta
    /// del usuario vigente; con PayPal no pide tarjeta.
    /// </summary>
    private async Task<ServiceResult<CheckoutContext>> BuildCheckoutContextAsync(
        ClaimsPrincipal user, int directionId, int? cardId, CheckoutPayment payment, CancellationToken ct)
    {
        var customer = await GetCustomerAsync(user, ct);
        if (customer is null)
            return ServiceResult<CheckoutContext>.Fail(403, "Cuenta sin carrito",
                "La cuenta no tiene un perfil de comprador.");

        var cart = await LoadCartAsync(customer.Id, ct);
        if (cart is null || cart.CartDetails.Count == 0)
            return ServiceResult<CheckoutContext>.Fail(409, "Carrito vacío",
                "Agrega al menos una prenda antes de pagar.");

        var store = await GetVirtualStoreAsync(ct);
        if (store is null)
            return ServiceResult<CheckoutContext>.Fail(409, "Tienda virtual no configurada",
                "No hay una tienda con tipo VIRTUAL activa para vender en línea.");

        var direction = await _db.Directions
            .FirstOrDefaultAsync(d => d.Id == directionId && d.PersonId == customer.PersonId && d.Active, ct);

        if (direction is null)
            return ServiceResult<CheckoutContext>.Fail(404, "Dirección no encontrada",
                "La dirección de envío no existe o no pertenece a tu cuenta.");

        PaymentCard? card = null;
        PaymentMethod? paymentMethod;

        if (payment == CheckoutPayment.PayPal)
        {
            // PayPal no exige tarjeta: el comprador paga con su saldo o su tarjeta
            // dentro de PayPal, así que aquí solo se registra el método.
            paymentMethod = await _db.PaymentMethods
                .AsNoTracking()
                .FirstOrDefaultAsync(pm => pm.Active && pm.AllowedOnline && pm.Name == PayPalPaymentMethodName, ct);

            if (paymentMethod is null)
                return ServiceResult<CheckoutContext>.Fail(409, "PayPal no configurado",
                    "Falta el método de pago 'PayPal' habilitado para compras en línea.");
        }
        else
        {
            if (!cardId.HasValue)
                return ServiceResult<CheckoutContext>.Fail(400, "Tarjeta requerida",
                    "Elige una tarjeta para pagar.");

            var now = DateTime.UtcNow;
            card = await _db.PaymentCards
                .FirstOrDefaultAsync(c => c.Id == cardId.Value && c.UserId == customer.Id && c.Active, ct);

            if (card is null)
                return ServiceResult<CheckoutContext>.Fail(404, "Tarjeta no encontrada",
                    "La tarjeta indicada no existe o no pertenece a tu cuenta.");

            if (card.ExpirationDate < DateOnly.FromDateTime(now))
                return ServiceResult<CheckoutContext>.Fail(409, "Tarjeta vencida", "La tarjeta indicada está vencida.");

            // En línea se cobra con la primera forma de pago habilitada que exige tarjeta.
            paymentMethod = await _db.PaymentMethods
                .AsNoTracking()
                .Where(pm => pm.Active && pm.AllowedOnline && pm.RequiresCard)
                .OrderBy(pm => pm.Id)
                .FirstOrDefaultAsync(ct);

            if (paymentMethod is null)
                return ServiceResult<CheckoutContext>.Fail(409, "Pago en línea no configurado",
                    "No hay un método de pago con tarjeta habilitado para compras en línea.");
        }

        return ServiceResult<CheckoutContext>.Ok(
            new CheckoutContext(cart, store, direction, card, paymentMethod, customer));
    }

    /// <summary>
    /// Usuario web (tabla User) de la cuenta del token. Las cuentas de cliente lo
    /// tienen desde el registro; a las de administración se les crea la primera vez
    /// para que también puedan comprar en línea.
    /// </summary>
    private async Task<UserEntity?> GetCustomerAsync(ClaimsPrincipal user, CancellationToken ct)
    {
        var accountId = user.GetAccountId();
        if (!accountId.HasValue)
            return null;

        var account = await _db.Accounts
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == accountId.Value && a.Active, ct);

        if (account is null)
            return null;

        var customer = await _db.Users
            .FirstOrDefaultAsync(u => u.PersonId == account.PersonId, ct);

        if (customer is not null)
        {
            if (customer.Active)
                return customer;

            customer.Active = true;
            customer.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
            return customer;
        }

        // Solo los roles de comprador y administración entran a la tienda.
        var canBuy = await _db.AccountRoles
            .AsNoTracking()
            .AnyAsync(ar => ar.AccountId == account.Id &&
                (ar.Role.Name == "Customer" || ar.Role.Name == "Admin"), ct);

        if (!canBuy)
            return null;

        var now = DateTime.UtcNow;
        customer = new UserEntity
        {
            PersonId = account.PersonId,
            RegistrationDate = now,
            UpdatedAt = now,
            Active = true
        };

        _db.Users.Add(customer);

        try
        {
            await _db.SaveChangesAsync(ct);
            return customer;
        }
        catch (DbUpdateException)
        {
            // Otra petición simultánea creó el perfil (UQ_User_Person).
            _db.Entry(customer).State = EntityState.Detached;

            return await _db.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.PersonId == account.PersonId, ct);
        }
    }

    /// <summary>Carrito ACTIVE del usuario con líneas, variante, prenda, talla y color.</summary>
    private async Task<Cart?> LoadCartAsync(int userId, CancellationToken ct, bool asNoTracking = false)
    {
        var query = asNoTracking ? _db.Carts.AsNoTracking() : _db.Carts.AsQueryable();

        return await query
            .Include(c => c.CartDetails)
                .ThenInclude(d => d.ClotheVariant)
                    .ThenInclude(v => v.Clothe)
            .Include(c => c.CartDetails)
                .ThenInclude(d => d.ClotheVariant)
                    .ThenInclude(v => v.Size)
            .Include(c => c.CartDetails)
                .ThenInclude(d => d.ClotheVariant)
                    .ThenInclude(v => v.Color)
            .FirstOrDefaultAsync(c => c.UserId == userId && c.Status == "ACTIVE", ct);
    }

    /// <summary>Tienda virtual activa que hace de almacén para las ventas en línea.</summary>
    private async Task<Store?> GetVirtualStoreAsync(CancellationToken ct) =>
        await _db.Stores
            .AsNoTracking()
            .Where(s => s.Active && s.StoreType == "VIRTUAL")
            .OrderBy(s => s.Id)
            .FirstOrDefaultAsync(ct);

    /// <summary>Stock por variante en la tienda indicada (vw_StoreStock).</summary>
    private async Task<Dictionary<int, int>> GetStockAsync(int? storeId, List<int> variantIds, CancellationToken ct)
    {
        if (!storeId.HasValue || variantIds.Count == 0)
            return [];

        var rows = await _db.VwStoreStocks
            .AsNoTracking()
            .Where(s => s.StoreId == storeId.Value && variantIds.Contains(s.ClotheVariantId))
            .Select(s => new { s.ClotheVariantId, Quantity = s.Quantity ?? 0 })
            .ToListAsync(ct);

        return rows.ToDictionary(r => r.ClotheVariantId, r => r.Quantity);
    }

    /// <summary>Carrito listo para la pantalla, con stock y totales de línea.</summary>
    private async Task<CartDto> MapCartAsync(Cart? cart, CancellationToken ct)
    {
        if (cart is null || cart.CartDetails.Count == 0)
            return new CartDto();

        var store = await GetVirtualStoreAsync(ct);
        var variantIds = cart.CartDetails.Select(d => d.ClotheVariantId).ToList();
        var stock = await GetStockAsync(store?.Id, variantIds, ct);

        var items = cart.CartDetails
            .OrderBy(d => d.Id)
            .Select(d =>
            {
                var variant = d.ClotheVariant;
                var unitPrice = variant.PriceOverride ?? variant.Clothe.BasePrice;

                return new CartItemDto
                {
                    Id = d.Id,
                    ClotheVariantId = d.ClotheVariantId,
                    Sku = variant.Sku,
                    ClotheName = variant.Clothe.Name,
                    SizeName = variant.Size?.Name ?? string.Empty,
                    ColorName = variant.Color?.Name ?? string.Empty,
                    HexCode = variant.Color?.HexCode,
                    ImageUrl = variant.Clothe.ImageFileId,
                    UnitPrice = unitPrice,
                    Quantity = d.Quantity,
                    LineTotal = Math.Round(unitPrice * d.Quantity, 2),
                    AvailableStock = stock.GetValueOrDefault(d.ClotheVariantId)
                };
            })
            .ToList();

        return new CartDto
        {
            CartId = cart.Id,
            Items = items,
            ItemCount = items.Sum(i => i.Quantity),
            SubTotal = Math.Round(items.Sum(i => i.LineTotal), 2)
        };
    }

    private static CheckoutPreviewDto MapPreview(BillCalculation calculation) => new()
    {
        Lines = calculation.Lines.Select(l => new CheckoutLineDto
        {
            ClotheVariantId = l.ClotheVariantId,
            Sku = l.Sku,
            ClotheName = l.ClotheName,
            Quantity = l.Quantity,
            UnitPrice = l.UnitPrice,
            DiscountAmount = l.DiscountAmount,
            CouponAmount = l.CouponAmount,
            TaxAmount = l.TaxAmount,
            Total = l.Total
        }).ToList(),
        SubTotal = calculation.SubTotal,
        DiscountTotal = calculation.DiscountTotal,
        CouponTotal = calculation.CouponTotal,
        TaxTotal = calculation.TaxTotal,
        ShippingTotal = calculation.ShippingTotal,
        Total = calculation.Total,
        CouponCode = calculation.CouponCode
    };

    /// <summary>Código de factura en línea único: WEB-&lt;fecha&gt;-&lt;aleatorio&gt;.</summary>
    private async Task<string> GenerateBillCodeAsync(DateTime now, CancellationToken ct)
    {
        for (var attempt = 0; attempt < 5; attempt++)
        {
            var candidate = $"WEB-{now:yyyyMMddHHmmss}-{Random.Shared.Next(100, 999)}";
            var exists = await _db.Bills.AnyAsync(b => b.BillCode == candidate, ct);
            if (!exists)
                return candidate;
        }

        return $"WEB-{now:yyyyMMddHHmmss}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";
    }

    /// <summary>Lempiras a dólares con el tipo de cambio configurado.</summary>
    private static decimal ToUsd(decimal totalLps, decimal exchangeRate) =>
        exchangeRate <= 0m ? 0m : Math.Round(totalLps / exchangeRate, 2, MidpointRounding.AwayFromZero);

    /// <summary>"paypal" activa el cobro con PayPal; cualquier otro valor usa tarjeta.</summary>
    private static CheckoutPayment ResolvePayment(string? method) =>
        string.Equals(method?.Trim(), "paypal", StringComparison.OrdinalIgnoreCase)
            ? CheckoutPayment.PayPal
            : CheckoutPayment.Card;

    /// <summary>Método con el que se cobra el checkout.</summary>
    private enum CheckoutPayment { Card, PayPal }

    private sealed record CheckoutContext(
        Cart Cart,
        Store Store,
        Direction Direction,
        PaymentCard? Card,
        PaymentMethod PaymentMethod,
        UserEntity Customer);
}
