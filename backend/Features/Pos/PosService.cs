using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Pedestal.Api.Common;
using Pedestal.Api.Data;
using Pedestal.Api.Data.Entities;
using Pedestal.Api.Features.Pos.Dtos;
using Pedestal.Api.Rules;

namespace Pedestal.Api.Features.Pos;

public sealed class PosService
{
    private readonly PedestalDbContext _db;
    private readonly BillCalculator _billCalculator;
    private readonly PaymentRules _paymentRules;
    private readonly StockRules _stockRules;

    public PosService(
        PedestalDbContext db,
        BillCalculator billCalculator,
        PaymentRules paymentRules,
        StockRules stockRules)
    {
        _db = db;
        _billCalculator = billCalculator;
        _paymentRules = paymentRules;
        _stockRules = stockRules;
    }

    public async Task<ServiceResult<List<CashRegisterDto>>> GetRegistersAsync(
        ClaimsPrincipal user, int? requestedStoreId, CancellationToken ct = default)
    {
        var storeScope = ResolveStoreScope(user, requestedStoreId);
        if (!storeScope.IsAllowed)
            return ServiceResult<List<CashRegisterDto>>.Fail(403, "Acceso denegado", storeScope.Reason!);

        var query = _db.CashRegisters.AsNoTracking().Where(r => r.Active);
        if (storeScope.StoreId.HasValue)
            query = query.Where(r => r.StoreId == storeScope.StoreId.Value);

        var items = await query
            .OrderBy(r => r.Id)
            .Select(r => new CashRegisterDto
            {
                Id = r.Id,
                StoreId = r.StoreId,
                Name = r.Name,
                Description = r.Description,
                Active = r.Active
            })
            .ToListAsync(ct);

        return ServiceResult<List<CashRegisterDto>>.Ok(items);
    }

    public async Task<ServiceResult<CashRegisterDto>> CreateRegisterAsync(
        ClaimsPrincipal user, CashRegisterUpsertDto dto, int? requestedStoreId, CancellationToken ct = default)
    {
        if (!IsSupervisorOrHigher(user))
            return ServiceResult<CashRegisterDto>.Fail(403, "Permiso insuficiente", "Solo un supervisor o superior puede crear cajas.");

        var storeScope = ResolveStoreScope(user, requestedStoreId);
        if (!storeScope.IsAllowed || !storeScope.StoreId.HasValue)
            return ServiceResult<CashRegisterDto>.Fail(400, "Tienda requerida", "No se pudo determinar la tienda para la caja.");

        var nameNorm = dto.Name.Trim();
        var duplicate = await _db.CashRegisters.AnyAsync(r => r.StoreId == storeScope.StoreId.Value && r.Name == nameNorm, ct);
        if (duplicate)
            return ServiceResult<CashRegisterDto>.Fail(409, "Caja duplicada", "Ya existe una caja con ese nombre en la tienda.");

        var register = new CashRegister
        {
            StoreId = storeScope.StoreId.Value,
            Name = nameNorm,
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            RegistrationDate = DateTime.UtcNow,
            Active = true
        };

        _db.CashRegisters.Add(register);
        await _db.SaveChangesAsync(ct);

        return ServiceResult<CashRegisterDto>.Ok(new CashRegisterDto
        {
            Id = register.Id,
            StoreId = register.StoreId,
            Name = register.Name,
            Description = register.Description,
            Active = register.Active
        }, StatusCodes.Status201Created);
    }

    public async Task<ServiceResult<CashRegisterDto>> UpdateRegisterAsync(
        ClaimsPrincipal user, int registerId, CashRegisterUpsertDto dto, CancellationToken ct = default)
    {
        if (!IsSupervisorOrHigher(user))
            return ServiceResult<CashRegisterDto>.Fail(403, "Permiso insuficiente", "Solo un supervisor o superior puede editar cajas.");

        var register = await _db.CashRegisters.FirstOrDefaultAsync(r => r.Id == registerId, ct);
        if (register is null)
            return ServiceResult<CashRegisterDto>.Fail(404, "Caja no encontrada", "No existe la caja especificada.");

        if (!HasStoreAccess(user, register.StoreId))
            return ServiceResult<CashRegisterDto>.Fail(403, "Fuera de alcance", "No tienes acceso a la tienda de esta caja.");

        register.Name = dto.Name.Trim();
        register.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        register.Active = dto.Active;
        await _db.SaveChangesAsync(ct);

        return ServiceResult<CashRegisterDto>.Ok(new CashRegisterDto
        {
            Id = register.Id,
            StoreId = register.StoreId,
            Name = register.Name,
            Description = register.Description,
            Active = register.Active
        });
    }

    public async Task<ServiceResult<ShiftSummaryDto>> OpenShiftAsync(
        ClaimsPrincipal user, OpenShiftDto dto, CancellationToken ct = default)
    {
        var employeeId = GetClaimInt(user, "employeeId");
        if (!employeeId.HasValue)
            return ServiceResult<ShiftSummaryDto>.Fail(403, "Empleado requerido", "La sesión no tiene un empleado asociado.");

        var register = await _db.CashRegisters.FirstOrDefaultAsync(r => r.Id == dto.CashRegisterId && r.Active, ct);
        if (register is null)
            return ServiceResult<ShiftSummaryDto>.Fail(404, "Caja no encontrada", "La caja no existe o está inactiva.");

        if (!HasStoreAccess(user, register.StoreId))
            return ServiceResult<ShiftSummaryDto>.Fail(403, "Fuera de alcance", "La caja pertenece a otra tienda.");

        var existingOpen = await _db.CashShifts.AnyAsync(s =>
            s.Status == "OPEN" &&
            (s.EmployeeId == employeeId.Value || s.CashRegisterId == register.Id), ct);

        if (existingOpen)
            return ServiceResult<ShiftSummaryDto>.Fail(409, "Turno abierto existente", "El empleado o la caja ya tienen un turno OPEN.");

        var shift = new CashShift
        {
            CashRegisterId = register.Id,
            EmployeeId = employeeId.Value,
            OpenedAt = DateTime.UtcNow,
            OpeningAmount = dto.OpeningAmount,
            Status = "OPEN"
        };

        _db.CashShifts.Add(shift);
        await _db.SaveChangesAsync(ct);

        return await GetShiftSummaryAsync(shift.Id, ct);
    }

    public async Task<ServiceResult<ShiftSummaryDto>> CloseShiftAsync(
        ClaimsPrincipal user, int shiftId, CloseShiftDto dto, CancellationToken ct = default)
    {
        var shift = await _db.CashShifts.FirstOrDefaultAsync(s => s.Id == shiftId, ct);
        if (shift is null)
            return ServiceResult<ShiftSummaryDto>.Fail(404, "Turno no encontrado", "No existe el turno indicado.");

        var register = await _db.CashRegisters.FirstOrDefaultAsync(r => r.Id == shift.CashRegisterId, ct);
        if (register is null || !HasStoreAccess(user, register.StoreId))
            return ServiceResult<ShiftSummaryDto>.Fail(403, "Fuera de alcance", "No tienes acceso a este turno.");

        if (!string.Equals(shift.Status, "OPEN", StringComparison.OrdinalIgnoreCase))
            return ServiceResult<ShiftSummaryDto>.Fail(409, "Estado inválido", "Solo se puede cerrar un turno en estado OPEN.");

        shift.ClosingAmount = dto.ClosingAmount;
        shift.ClosedAt = DateTime.UtcNow;
        shift.Status = "CLOSED";

        await _db.SaveChangesAsync(ct);

        return await GetShiftSummaryAsync(shift.Id, ct);
    }

    public async Task<ServiceResult<ShiftSummaryDto?>> GetCurrentShiftAsync(
        ClaimsPrincipal user, CancellationToken ct = default)
    {
        var employeeId = GetClaimInt(user, "employeeId");
        if (!employeeId.HasValue)
            return ServiceResult<ShiftSummaryDto?>.Fail(403, "Empleado requerido", "La sesión no tiene un empleado asociado.");

        var shift = await _db.CashShifts
            .AsNoTracking()
            .Where(s => s.EmployeeId == employeeId.Value && s.Status == "OPEN")
            .OrderByDescending(s => s.Id)
            .FirstOrDefaultAsync(ct);

        if (shift is null)
            return ServiceResult<ShiftSummaryDto?>.Ok(null);

        var summary = await GetShiftSummaryAsync(shift.Id, ct);
        return summary.IsSuccess
            ? ServiceResult<ShiftSummaryDto?>.Ok(summary.Data)
            : ServiceResult<ShiftSummaryDto?>.Fail(summary.StatusCode, summary.ErrorTitle!, summary.ErrorDetail!);
    }

    public async Task<ServiceResult<List<ShiftSummaryDto>>> GetShiftsHistoryAsync(
        ClaimsPrincipal user, int? requestedStoreId, CancellationToken ct = default)
    {
        if (!IsSupervisorOrHigher(user))
            return ServiceResult<List<ShiftSummaryDto>>.Fail(403, "Permiso insuficiente", "Solo un supervisor o superior puede ver el historial de turnos.");

        var storeScope = ResolveStoreScope(user, requestedStoreId);
        if (!storeScope.IsAllowed)
            return ServiceResult<List<ShiftSummaryDto>>.Fail(403, "Acceso denegado", storeScope.Reason!);

        var query = _db.VwCashShiftSummaries.AsNoTracking();
        if (storeScope.StoreId.HasValue)
            query = query.Where(v => v.StoreId == storeScope.StoreId.Value);

        var rows = await query.OrderByDescending(v => v.CashShiftId).Take(100).ToListAsync(ct);

        var list = rows.Select(MapShiftSummary).ToList();
        return ServiceResult<List<ShiftSummaryDto>>.Ok(list);
    }

    public async Task<ServiceResult<List<PosProductDto>>> SearchProductsAsync(
        ClaimsPrincipal user, string? queryText, int? requestedStoreId, CancellationToken ct = default)
    {
        var storeScope = ResolveStoreScope(user, requestedStoreId);
        if (!storeScope.IsAllowed || !storeScope.StoreId.HasValue)
            return ServiceResult<List<PosProductDto>>.Fail(400, "Tienda requerida", "No se pudo determinar la tienda.");

        var term = (queryText ?? string.Empty).Trim().ToLowerInvariant();

        var stockByVariant = await _db.VwStoreStocks
            .AsNoTracking()
            .Where(s => s.StoreId == storeScope.StoreId.Value)
            .ToDictionaryAsync(s => s.ClotheVariantId, s => s.Quantity ?? 0, ct);

        var variants = await _db.ClotheVariants
            .AsNoTracking()
            .Include(v => v.Clothe)
            .Include(v => v.Size)
            .Include(v => v.Color)
            .Where(v => v.Active && v.Clothe != null && v.Clothe.Active)
            .ToListAsync(ct);

        var results = variants
            .Where(v => string.IsNullOrEmpty(term) ||
                         v.Sku.ToLowerInvariant().Contains(term) ||
                         v.Clothe!.Name.ToLowerInvariant().Contains(term))
            .Select(v => new PosProductDto
            {
                ClotheVariantId = v.Id,
                ClotheId = v.ClotheId,
                Sku = v.Sku,
                ClotheName = v.Clothe!.Name,
                SizeName = v.Size?.Name,
                ColorName = v.Color?.Name,
                UnitPrice = v.PriceOverride ?? v.Clothe.BasePrice,
                AvailableStock = stockByVariant.TryGetValue(v.Id, out var qty) ? qty : 0,
                ImageUrl = v.Clothe.ImageFileId
            })
            .ToList();

        return ServiceResult<List<PosProductDto>>.Ok(results);
    }

    public async Task<ServiceResult<List<CustomerSearchResultDto>>> SearchCustomersAsync(
        string? queryText, CancellationToken ct = default)
    {
        var term = (queryText ?? string.Empty).Trim().ToLowerInvariant();

        var people = await _db.People
            .AsNoTracking()
            .Include(p => p.Phones)
            .Where(p => p.Active)
            .ToListAsync(ct);

        var list = people
            .Where(p =>
            {
                if (string.IsNullOrEmpty(term)) return true;
                var docMatch = p.DocumentId != null && p.DocumentId.ToLowerInvariant().Contains(term);
                var nameMatch = ($"{p.FirstName} {p.FirstSurname}").ToLowerInvariant().Contains(term);
                var phoneMatch = p.Phones.Any(ph => ph.Active && ph.Phone1.ToLowerInvariant().Contains(term));
                return docMatch || nameMatch || phoneMatch;
            })
            .Take(30)
            .Select(p => new CustomerSearchResultDto
            {
                PersonId = p.Id,
                DocumentId = p.DocumentId,
                FullName = $"{p.FirstName} {p.FirstSurname}".Trim(),
                Email = p.Email,
                Phone = p.Phones.FirstOrDefault(ph => ph.Active)?.Phone1
            })
            .ToList();

        return ServiceResult<List<CustomerSearchResultDto>>.Ok(list);
    }

    public async Task<ServiceResult<CustomerSearchResultDto>> CreateQuickCustomerAsync(
        QuickCustomerCreateDto dto, CancellationToken ct = default)
    {
        var doc = dto.DocumentId.Trim();
        var exists = await _db.People.AnyAsync(p => p.DocumentId == doc && p.Active, ct);
        if (exists)
            return ServiceResult<CustomerSearchResultDto>.Fail(409, "Documento duplicado", "Ya existe una persona activa con ese documento.");

        var now = DateTime.UtcNow;
        var person = new Person
        {
            DocumentId = doc,
            FirstName = dto.FirstName.Trim(),
            MiddleName = string.IsNullOrWhiteSpace(dto.MiddleName) ? null : dto.MiddleName.Trim(),
            FirstSurname = dto.FirstSurname.Trim(),
            SecondSurname = string.IsNullOrWhiteSpace(dto.SecondSurname) ? null : dto.SecondSurname.Trim(),
            Email = string.IsNullOrWhiteSpace(dto.Email) ? null : dto.Email.Trim().ToLowerInvariant(),
            RegistrationDate = now,
            Active = true
        };

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            _db.People.Add(person);
            await _db.SaveChangesAsync(ct);

            if (!string.IsNullOrWhiteSpace(dto.Phone))
            {
                _db.Phones.Add(new Phone
                {
                    PersonId = person.Id,
                    Phone1 = dto.Phone.Trim(),
                    RegistrationDate = now,
                    Active = true
                });
                await _db.SaveChangesAsync(ct);
            }

            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return ServiceResult<CustomerSearchResultDto>.Ok(new CustomerSearchResultDto
        {
            PersonId = person.Id,
            DocumentId = person.DocumentId,
            FullName = $"{person.FirstName} {person.FirstSurname}".Trim(),
            Email = person.Email,
            Phone = string.IsNullOrWhiteSpace(dto.Phone) ? null : dto.Phone.Trim()
        }, StatusCodes.Status201Created);
    }

    /// <summary>
    /// Venta en tienda: exige turno abierto, calcula con BillCalculator (descuentos
    /// vigentes, cupón e IVA), valida los pagos con PaymentRules (permite mixto),
    /// descuenta stock de la tienda y devuelve los datos del recibo.
    /// </summary>
    public async Task<ServiceResult<ReceiptDto>> CreateBillAsync(
        ClaimsPrincipal user, PosSaleRequestDto dto, CancellationToken ct = default)
    {
        var employeeId = GetClaimInt(user, "employeeId");
        if (!employeeId.HasValue)
            return ServiceResult<ReceiptDto>.Fail(403, "Empleado requerido", "Solo un empleado en sesión puede registrar ventas POS.");

        var openShift = await _db.CashShifts
            .FirstOrDefaultAsync(s => s.EmployeeId == employeeId.Value && s.Status == "OPEN", ct);

        if (openShift is null)
            return ServiceResult<ReceiptDto>.Fail(409, "Turno cerrado", "Debe abrir un turno de caja antes de registrar una venta.");

        var register = await _db.CashRegisters
            .FirstOrDefaultAsync(r => r.Id == openShift.CashRegisterId && r.Active, ct);

        if (register is null)
            return ServiceResult<ReceiptDto>.Fail(404, "Caja no encontrada", "No se encontró la caja del turno.");

        var storeId = register.StoreId;
        if (!HasStoreAccess(user, storeId))
            return ServiceResult<ReceiptDto>.Fail(403, "Fuera de alcance", "No tienes acceso a la tienda del turno.");

        int customerPersonId;
        if (dto.PersonId.HasValue)
        {
            var personExists = await _db.People.AnyAsync(p => p.Id == dto.PersonId.Value && p.Active, ct);
            if (!personExists)
                return ServiceResult<ReceiptDto>.Fail(404, "Cliente no encontrado", "El cliente indicado no existe.");
            customerPersonId = dto.PersonId.Value;
        }
        else
        {
            var fallbackPersonId = await _db.People.Where(p => p.Active).Select(p => p.Id).FirstOrDefaultAsync(ct);
            if (fallbackPersonId == 0)
                return ServiceResult<ReceiptDto>.Fail(400, "Cliente requerido", "Debe indicar un cliente válido (PersonId).");
            customerPersonId = fallbackPersonId;
        }

        // BillDetails tiene índice único (Bill_Id, ClotheVariant_Id): una línea por variante.
        if (dto.Lines.Select(l => l.ClotheVariantId).Distinct().Count() != dto.Lines.Count)
            return ServiceResult<ReceiptDto>.Fail(400, "Líneas duplicadas",
                "Cada variante debe aparecer una sola vez; unifica las cantidades en una línea.");

        var now = DateTime.UtcNow;
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            var stockLines = dto.Lines
                .Select(l => new StockRules.StockLine(l.ClotheVariantId, l.Quantity))
                .ToList();

            var stock = await _stockRules.EnsureAvailableAsync(storeId, stockLines, ct);
            if (!stock.IsSuccess)
                return ServiceResult<ReceiptDto>.Fail(stock.StatusCode, stock.ErrorTitle!, stock.ErrorDetail!);

            // El primer método de pago decide si el cupón aplica (ApplyDiscounts).
            var paymentMethodId = dto.Payments[0].PaymentMethodId;

            // lockCoupon dentro de la transacción para no exceder MaxUses en ventas simultáneas.
            var calculation = await _billCalculator.CalculateAsync(
                dto.Lines.Select(l => new BillLineInput(l.ClotheVariantId, l.Quantity)).ToList(),
                dto.CouponCode,
                paymentMethodId,
                shippingCost: 0m,
                lockCoupon: true,
                ct);

            if (!calculation.IsSuccess)
                return ServiceResult<ReceiptDto>.Fail(calculation.StatusCode, calculation.ErrorTitle!, calculation.ErrorDetail!);

            var billCalculation = calculation.Data!;

            // Pagos mixtos permitidos. En tienda no hay usuario web: la tarjeta se
            // valida por existencia y vigencia (userId null), no por pertenencia.
            var paymentInputs = dto.Payments
                .Select(p => new PaymentInput(p.PaymentMethodId, p.Amount, p.PaymentCardId))
                .ToList();

            var paymentValidation = await _paymentRules.ValidateAsync(
                paymentInputs, billCalculation.Total, online: false, userId: null, ct);

            if (!paymentValidation.IsSuccess)
                return ServiceResult<ReceiptDto>.Fail(
                    paymentValidation.StatusCode, paymentValidation.ErrorTitle!, paymentValidation.ErrorDetail!);

            var billCode = $"POS-{storeId}-{now:yyyyMMddHHmmss}-{Random.Shared.Next(100, 999)}";
            var bill = new Bill
            {
                BillCode = billCode,
                PersonId = customerPersonId,
                EmployeeId = employeeId.Value,
                CashShiftId = openShift.Id,
                StoreId = storeId,
                Channel = "INSTORE",
                Status = "PAID",
                SubTotal = billCalculation.SubTotal,
                DiscountTotal = billCalculation.DiscountTotal,
                CouponTotal = billCalculation.CouponTotal,
                ShippingTotal = billCalculation.ShippingTotal,
                TaxTotal = billCalculation.TaxTotal,
                Total = billCalculation.Total,
                RegistrationDate = now,
                Active = true
            };

            _db.Bills.Add(bill);
            await _db.SaveChangesAsync(ct);

            // Cupón aplicado: se guarda en la tabla puente con el monto descontado.
            if (billCalculation.CouponId.HasValue && billCalculation.CouponTotal > 0m)
            {
                _db.BillHasCoupons.Add(new BillHasCoupon
                {
                    BillId = bill.Id,
                    CouponsId = billCalculation.CouponId.Value,
                    AppliedAmount = billCalculation.CouponTotal
                });
            }

            var receiptLines = new List<ReceiptLineDto>();

            foreach (var line in billCalculation.Lines)
            {
                // El cupón no se mezcla con el descuento de la línea: así el detalle no lo
                // cuenta dos veces, porque vive en Bill.CouponTotal y Bill_has_Coupons.
                var detail = new BillDetail
                {
                    BillId = bill.Id,
                    ClotheVariantId = line.ClotheVariantId,
                    Quantity = line.Quantity,
                    UnitPrice = line.UnitPrice,
                    DiscountAmount = line.DiscountAmount,
                    TaxAmount = line.TaxAmount
                    // SubTotal y Total son columnas calculadas: las llena SQL Server.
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

                receiptLines.Add(new ReceiptLineDto
                {
                    ClotheVariantId = line.ClotheVariantId,
                    Sku = line.Sku,
                    ClotheName = line.ClotheName,
                    Quantity = line.Quantity,
                    UnitPrice = line.UnitPrice,
                    SubTotal = line.SubTotal,
                    DiscountAmount = line.DiscountAmount,
                    TaxAmount = line.TaxAmount,
                    Total = line.Total
                });
            }

            // Salidas de stock de la tienda registradas como movimiento OUT.
            var deducted = await _stockRules.DeductAsync(
                storeId, stockLines, employeeId.Value, "POS_SALE", now, ct);

            if (!deducted.IsSuccess)
                return ServiceResult<ReceiptDto>.Fail(deducted.StatusCode, deducted.ErrorTitle!, deducted.ErrorDetail!);

            var methodIds = dto.Payments.Select(p => p.PaymentMethodId).Distinct().ToList();
            var methods = await _db.PaymentMethods
                .AsNoTracking()
                .Where(pm => methodIds.Contains(pm.Id))
                .ToDictionaryAsync(pm => pm.Id, ct);

            var receiptPayments = new List<ReceiptPaymentDto>();

            foreach (var pay in dto.Payments)
            {
                var methodName = methods.TryGetValue(pay.PaymentMethodId, out var method)
                    ? method.Name
                    : string.Empty;

                var reference = string.IsNullOrWhiteSpace(pay.PaymentReference)
                    ? $"PAY-{bill.Id}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}"
                    : pay.PaymentReference.Trim();

                _db.BillHasPaymentMethods.Add(new BillHasPaymentMethod
                {
                    BillId = bill.Id,
                    PaymentMethodId = pay.PaymentMethodId,
                    PaymentCardId = pay.PaymentCardId,
                    PaidAmount = pay.Amount,
                    PaymentReference = reference,
                    RegistrationDate = now
                });

                receiptPayments.Add(new ReceiptPaymentDto
                {
                    PaymentMethodId = pay.PaymentMethodId,
                    PaymentMethodName = methodName,
                    PaidAmount = pay.Amount,
                    PaymentReference = reference
                });
            }

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            var person = await _db.People.AsNoTracking().FirstOrDefaultAsync(p => p.Id == customerPersonId, ct);
            var customerName = person is null ? "Cliente" : $"{person.FirstName} {person.FirstSurname}".Trim();

            return ServiceResult<ReceiptDto>.Ok(new ReceiptDto
            {
                BillId = bill.Id,
                BillCode = bill.BillCode,
                StoreId = storeId,
                CashShiftId = openShift.Id,
                EmployeeId = employeeId.Value,
                PersonId = customerPersonId,
                CustomerName = customerName,
                Channel = bill.Channel,
                Status = bill.Status,
                RegistrationDate = bill.RegistrationDate,
                SubTotal = bill.SubTotal,
                DiscountTotal = bill.DiscountTotal,
                CouponTotal = bill.CouponTotal,
                TaxTotal = bill.TaxTotal,
                Total = bill.Total,
                Lines = receiptLines,
                Payments = receiptPayments
            }, StatusCodes.Status201Created);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    public async Task<ServiceResult<List<ReceiptDto>>> GetBillsAsync(
        ClaimsPrincipal user, int? requestedStoreId, CancellationToken ct = default)
    {
        var storeScope = ResolveStoreScope(user, requestedStoreId);
        if (!storeScope.IsAllowed)
            return ServiceResult<List<ReceiptDto>>.Fail(403, "Acceso denegado", storeScope.Reason!);

        var query = _db.Bills
            .AsNoTracking()
            .Include(b => b.Person)
            .Where(b => b.Active && b.Channel == "INSTORE");

        if (storeScope.StoreId.HasValue)
            query = query.Where(b => b.StoreId == storeScope.StoreId.Value);

        var bills = await query.OrderByDescending(b => b.Id).Take(100).ToListAsync(ct);

        var items = bills.Select(b => new ReceiptDto
        {
            BillId = b.Id,
            BillCode = b.BillCode,
            StoreId = b.StoreId,
            CashShiftId = b.CashShiftId,
            EmployeeId = b.EmployeeId,
            PersonId = b.PersonId,
            CustomerName = b.Person is null ? string.Empty : $"{b.Person.FirstName} {b.Person.FirstSurname}".Trim(),
            Channel = b.Channel,
            Status = b.Status,
            RegistrationDate = b.RegistrationDate,
            SubTotal = b.SubTotal,
            DiscountTotal = b.DiscountTotal,
            CouponTotal = b.CouponTotal,
            TaxTotal = b.TaxTotal,
            Total = b.Total
        }).ToList();

        return ServiceResult<List<ReceiptDto>>.Ok(items);
    }

    public async Task<ServiceResult<ReceiptDto>> GetBillByIdAsync(
        ClaimsPrincipal user, int billId, CancellationToken ct = default)
    {
        var bill = await _db.Bills
            .AsNoTracking()
            .Include(b => b.Person)
            .Include(b => b.BillDetails)
                .ThenInclude(d => d.ClotheVariant)
                    .ThenInclude(v => v.Clothe)
            .Include(b => b.BillHasPaymentMethods)
                .ThenInclude(bp => bp.PaymentMethod)
            .FirstOrDefaultAsync(b => b.Id == billId && b.Active, ct);

        if (bill is null)
            return ServiceResult<ReceiptDto>.Fail(404, "Factura no encontrada", "No existe la factura solicitada.");

        if (!HasStoreAccess(user, bill.StoreId))
            return ServiceResult<ReceiptDto>.Fail(403, "Fuera de alcance", "No tienes acceso a esta factura.");

        return ServiceResult<ReceiptDto>.Ok(new ReceiptDto
        {
            BillId = bill.Id,
            BillCode = bill.BillCode,
            StoreId = bill.StoreId,
            CashShiftId = bill.CashShiftId,
            EmployeeId = bill.EmployeeId,
            PersonId = bill.PersonId,
            CustomerName = bill.Person is null ? string.Empty : $"{bill.Person.FirstName} {bill.Person.FirstSurname}".Trim(),
            Channel = bill.Channel,
            Status = bill.Status,
            RegistrationDate = bill.RegistrationDate,
            SubTotal = bill.SubTotal,
            DiscountTotal = bill.DiscountTotal,
            CouponTotal = bill.CouponTotal,
            TaxTotal = bill.TaxTotal,
            Total = bill.Total,
            Lines = bill.BillDetails.Select(d => new ReceiptLineDto
            {
                ClotheVariantId = d.ClotheVariantId,
                Sku = d.ClotheVariant?.Sku ?? string.Empty,
                ClotheName = d.ClotheVariant?.Clothe?.Name ?? string.Empty,
                Quantity = d.Quantity,
                UnitPrice = d.UnitPrice,
                SubTotal = d.SubTotal ?? Math.Round(d.Quantity * d.UnitPrice, 2),
                DiscountAmount = d.DiscountAmount,
                TaxAmount = d.TaxAmount,
                Total = d.Total ?? Math.Round((d.Quantity * d.UnitPrice - d.DiscountAmount) + d.TaxAmount, 2)
            }).ToList(),
            Payments = bill.BillHasPaymentMethods.Select(bp => new ReceiptPaymentDto
            {
                PaymentMethodId = bp.PaymentMethodId,
                PaymentMethodName = bp.PaymentMethod?.Name ?? string.Empty,
                PaidAmount = bp.PaidAmount,
                PaymentReference = bp.PaymentReference
            }).ToList()
        });
    }

    public async Task<ServiceResult<ReceiptDto>> CancelBillAsync(
        ClaimsPrincipal user, int billId, CancellationToken ct = default)
    {
        if (!IsSupervisorOrHigher(user))
            return ServiceResult<ReceiptDto>.Fail(403, "Permiso insuficiente", "Solo un supervisor o superior puede anular facturas.");

        var employeeId = GetClaimInt(user, "employeeId");
        var bill = await _db.Bills
            .Include(b => b.BillDetails)
            .FirstOrDefaultAsync(b => b.Id == billId && b.Active, ct);

        if (bill is null)
            return ServiceResult<ReceiptDto>.Fail(404, "Factura no encontrada", "No existe la factura indicada.");

        if (!HasStoreAccess(user, bill.StoreId))
            return ServiceResult<ReceiptDto>.Fail(403, "Fuera de alcance", "No tienes acceso a la tienda de esta factura.");

        if (string.Equals(bill.Status, "CANCELLED", StringComparison.OrdinalIgnoreCase))
            return ServiceResult<ReceiptDto>.Fail(409, "Ya anulada", "La factura ya se encuentra en estado CANCELLED.");

        var now = DateTime.UtcNow;
        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        try
        {
            bill.Status = "CANCELLED";

            await _stockRules.RestoreBillStockAsync(
                bill, employeeId, $"CANCEL_BILL_{bill.BillCode}", now, ct);

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return await GetBillByIdAsync(user, bill.Id, ct);
    }

    private async Task<ServiceResult<ShiftSummaryDto>> GetShiftSummaryAsync(int shiftId, CancellationToken ct)
    {
        var row = await _db.VwCashShiftSummaries
            .AsNoTracking()
            .FirstOrDefaultAsync(v => v.CashShiftId == shiftId, ct);

        if (row is null)
            return ServiceResult<ShiftSummaryDto>.Fail(404, "Turno no encontrado", "No se encontró el resumen del turno.");

        return ServiceResult<ShiftSummaryDto>.Ok(MapShiftSummary(row));
    }

    private static ShiftSummaryDto MapShiftSummary(VwCashShiftSummary row) => new()
    {
        CashShiftId = row.CashShiftId,
        StoreId = row.StoreId,
        CashRegisterId = row.CashRegisterId,
        CashRegisterName = row.CashRegisterName,
        EmployeeId = row.EmployeeId,
        EmployeeName = row.EmployeeName ?? string.Empty,
        OpenedAt = row.OpenedAt,
        ClosedAt = row.ClosedAt,
        Status = row.Status,
        OpeningAmount = row.OpeningAmount,
        CashSales = row.CashSales,
        CardSales = row.CardSales,
        ExpectedCash = row.ExpectedCash ?? 0m,
        ClosingAmount = row.ClosingAmount,
        CashDifference = row.CashDifference
    };

    private static (bool IsAllowed, int? StoreId, string? Reason) ResolveStoreScope(ClaimsPrincipal user, int? requestedStoreId)
    {
        var roles = GetRoles(user);
        var tokenStoreId = GetClaimInt(user, "storeId");

        if (roles.Contains("Admin") || roles.Contains("NationalManager"))
            return (true, requestedStoreId ?? tokenStoreId, null);

        if (roles.Contains("AreaManager"))
        {
            if (requestedStoreId.HasValue && tokenStoreId.HasValue && requestedStoreId.Value != tokenStoreId.Value)
                return (false, null, "Tienda fuera de alcance para el rol actual.");

            return (true, requestedStoreId ?? tokenStoreId, null);
        }

        if (!tokenStoreId.HasValue)
            return (false, null, "El token no contiene storeId asignado.");

        if (requestedStoreId.HasValue && requestedStoreId.Value != tokenStoreId.Value)
            return (false, null, "No puedes consultar otra tienda distinta a la asignada en tu token.");

        return (true, tokenStoreId.Value, null);
    }

    private static bool HasStoreAccess(ClaimsPrincipal user, int targetStoreId)
    {
        var roles = GetRoles(user);
        if (roles.Contains("Admin") || roles.Contains("NationalManager") || roles.Contains("AreaManager"))
            return true;

        var tokenStoreId = GetClaimInt(user, "storeId");
        return tokenStoreId.HasValue && tokenStoreId.Value == targetStoreId;
    }

    private static bool IsSupervisorOrHigher(ClaimsPrincipal user)
    {
        var roles = GetRoles(user);
        return roles.Contains("StoreSupervisor") || roles.Contains("AreaManager") ||
               roles.Contains("NationalManager") || roles.Contains("Admin");
    }

    private static HashSet<string> GetRoles(ClaimsPrincipal user) =>
        user.FindAll(ClaimTypes.Role)
            .Concat(user.FindAll("role"))
            .Select(c => c.Value)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

    private static int? GetClaimInt(ClaimsPrincipal user, string claimType)
    {
        var raw = user.FindFirstValue(claimType);
        return int.TryParse(raw, out var value) ? value : null;
    }
}