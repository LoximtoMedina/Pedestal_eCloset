using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;
using Pedestal.Api.Features.Shop.Dtos;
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

    private readonly PedestalDbContext _db;
    private readonly BillCalculator _billCalculator;
    private readonly PaymentRules _paymentRules;
    private readonly StockRules _stockRules;
    private readonly AuditService _audit;
    private readonly DatabaseProcedures _procedures;

    public ShopService(
        PedestalDbContext db,
        BillCalculator billCalculator,
        PaymentRules paymentRules,
        StockRules stockRules,
        AuditService audit,
        DatabaseProcedures procedures)
    {
        _db = db;
        _billCalculator = billCalculator;
        _paymentRules = paymentRules;
        _stockRules = stockRules;
        _audit = audit;
        _procedures = procedures;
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

        // Los filtros múltiples llegan en listas; los simples siguen funcionando.
        var typeIds = ParseIds(filter.ClotheTypeIds);
        if (typeIds.Length == 0 && filter.ClotheTypeId.HasValue)
            typeIds = [filter.ClotheTypeId.Value];

        var brands = ParseValues(filter.Brands, '|');
        if (brands.Length == 0 && !string.IsNullOrWhiteSpace(filter.Brand))
            brands = [filter.Brand.Trim().ToLowerInvariant()];

        var sizeIds = ParseIds(filter.SizeIds);
        if (sizeIds.Length == 0 && filter.SizeId.HasValue)
            sizeIds = [filter.SizeId.Value];

        var colorIds = ParseIds(filter.ColorIds);
        if (colorIds.Length == 0 && filter.ColorId.HasValue)
            colorIds = [filter.ColorId.Value];

        if (typeIds.Length > 0)
            clothes = clothes.Where(c => typeIds.Contains(c.ClotheTypeId));

        if (brands.Length > 0)
            clothes = clothes.Where(c => c.Brand != null && brands.Contains(c.Brand.ToLower()));

        // El precio que ve el cliente es el menor de sus variantes activas.
        if (filter.MinPrice.HasValue)
            clothes = clothes.Where(c =>
                c.ClotheVariants.Where(v => v.Active).Min(v => v.PriceOverride ?? c.BasePrice) >= filter.MinPrice.Value);

        if (filter.MaxPrice.HasValue)
            clothes = clothes.Where(c =>
                c.ClotheVariants.Where(v => v.Active).Min(v => v.PriceOverride ?? c.BasePrice) <= filter.MaxPrice.Value);

        // Talla y color se combinan en la misma variante cuando ambos están activos.
        var filterSizes = sizeIds.Length > 0;
        var filterColors = colorIds.Length > 0;
        if (filterSizes || filterColors)
        {
            clothes = clothes.Where(c => c.ClotheVariants.Any(v =>
                v.Active &&
                (!filterSizes || sizeIds.Contains(v.SizeId)) &&
                (!filterColors || colorIds.Contains(v.ColorId))));
        }

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var term = filter.Search.Trim().ToLowerInvariant();
            clothes = clothes.Where(c =>
                c.Name.ToLower().Contains(term) || (c.Brand != null && c.Brand.ToLower().Contains(term)));
        }

        var total = await clothes.CountAsync(ct);

        // El orden se resuelve en SQL para que "Cargar más" mantenga el orden global.
        var sort = (filter.Sort ?? "popular").Trim().ToLowerInvariant();
        var ordered = sort switch
        {
            "newest" => clothes.OrderByDescending(c => c.Id),
            "price-asc" => clothes.OrderBy(c =>
                c.ClotheVariants.Where(v => v.Active).Min(v => v.PriceOverride ?? c.BasePrice)),
            "price-desc" => clothes.OrderByDescending(c =>
                c.ClotheVariants.Where(v => v.Active).Min(v => v.PriceOverride ?? c.BasePrice)),
            "name-asc" => clothes.OrderBy(c => c.Name),
            "name-desc" => clothes.OrderByDescending(c => c.Name),
            _ => clothes.OrderBy(c => c.Id)
        };

        var pageClothes = await ordered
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

    // Convierte "1,2,3" en una lista de ids válidos y sin repetidos.
    private static int[] ParseIds(string? value) =>
        ParseValues(value, ',')
            .Select(part => int.TryParse(part, out var id) ? id : 0)
            .Where(id => id > 0)
            .Distinct()
            .ToArray();

    // Separa los valores de un filtro múltiple y normaliza las marcas.
    private static string[] ParseValues(string? value, char separator) =>
        string.IsNullOrWhiteSpace(value)
            ? []
            : value.Split(separator, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(part => part.ToLowerInvariant())
                .Distinct()
                .ToArray();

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

        var prices = await _db.ClotheVariants
            .AsNoTracking()
            .Where(v => v.Active && v.Clothe.Active)
            .GroupBy(v => 1)
            .Select(g => new
            {
                Min = g.Min(v => v.PriceOverride ?? v.Clothe.BasePrice),
                Max = g.Max(v => v.PriceOverride ?? v.Clothe.BasePrice)
            })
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
        var context = await BuildCheckoutContextAsync(user, dto, ct);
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
        var context = await BuildCheckoutContextAsync(user, dto, ct);
        if (!context.IsSuccess)
            return ServiceResult<BillSummaryDto>.Fail(
                context.StatusCode, context.ErrorTitle!, context.ErrorDetail!);

        var checkout = context.Data!;
        var accountId = user.GetAccountId();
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
                lines, dto.CouponCode, checkout.PaymentMethod.Id, OnlineShippingCost, true, ct);

            if (!calculation.IsSuccess)
                return ServiceResult<BillSummaryDto>.Fail(
                    calculation.StatusCode, calculation.ErrorTitle!, calculation.ErrorDetail!);

            var billCalculation = calculation.Data!;

            var payments = new List<PaymentInput>
            {
                new(checkout.PaymentMethod.Id, billCalculation.Total, checkout.Card.Id)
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

            var paymentReference = $"PAY-{bill.Id}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";

            _db.BillHasPaymentMethods.Add(new BillHasPaymentMethod
            {
                BillId = bill.Id,
                PaymentMethodId = checkout.PaymentMethod.Id,
                PaymentCardId = checkout.Card.Id,
                PaidAmount = billCalculation.Total,
                PaymentReference = paymentReference,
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
                PaymentReference = paymentReference,
                ShipmentStatus = "PREPARING"
            }, StatusCodes.Status201Created);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    // ---------------- Apoyo ----------------

    /// <summary>
    /// Valida sesión de comprador, carrito con líneas, tienda virtual, dirección de
    /// envío, tarjeta y método de pago en línea antes de calcular o cobrar.
    /// </summary>
    private async Task<ServiceResult<CheckoutContext>> BuildCheckoutContextAsync(
        ClaimsPrincipal user, CheckoutRequestDto dto, CancellationToken ct)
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
            .FirstOrDefaultAsync(d => d.Id == dto.DirectionId && d.PersonId == customer.PersonId && d.Active, ct);

        if (direction is null)
            return ServiceResult<CheckoutContext>.Fail(404, "Dirección no encontrada",
                "La dirección de envío no existe o no pertenece a tu cuenta.");

        var now = DateTime.UtcNow;
        var card = await _db.PaymentCards
            .FirstOrDefaultAsync(c => c.Id == dto.CardId && c.UserId == customer.Id && c.Active, ct);

        if (card is null)
            return ServiceResult<CheckoutContext>.Fail(404, "Tarjeta no encontrada",
                "La tarjeta indicada no existe o no pertenece a tu cuenta.");

        if (card.ExpirationDate < DateOnly.FromDateTime(now))
            return ServiceResult<CheckoutContext>.Fail(409, "Tarjeta vencida", "La tarjeta indicada está vencida.");

        // En línea se cobra con la primera forma de pago habilitada que exige tarjeta.
        var paymentMethod = await _db.PaymentMethods
            .AsNoTracking()
            .Where(pm => pm.Active && pm.AllowedOnline && pm.RequiresCard)
            .OrderBy(pm => pm.Id)
            .FirstOrDefaultAsync(ct);

        if (paymentMethod is null)
            return ServiceResult<CheckoutContext>.Fail(409, "Pago en línea no configurado",
                "No hay un método de pago con tarjeta habilitado para compras en línea.");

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

    private sealed record CheckoutContext(
        Cart Cart,
        Store Store,
        Direction Direction,
        PaymentCard Card,
        PaymentMethod PaymentMethod,
        UserEntity Customer);
}
