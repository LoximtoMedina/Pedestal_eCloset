/* ----------------------------------------------------------------------------
   Pedestal - Procedimientos almacenados (usp_*)
   Se ejecuta sobre la base Pedestal_eCloset; el orden completo está en
   Ejecutar_Todo.sql y en el script único Pedestal_eCloset.sql.
   ---------------------------------------------------------------------------- */

-- =============================
-- 9. Crear los procedimientos almacenados
-- =============================
-- balance de una tienda en un rango de fechas
CREATE OR ALTER PROCEDURE dbo.usp_StoreBalance
    @StoreId INT,
    @FromDate DATE = NULL,
    @ToDate DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @FromDate = ISNULL(@FromDate, DATEADD(month, -6, CAST(SYSUTCDATETIME() AS DATE)));
    SET @ToDate   = ISNULL(@ToDate, CAST(SYSUTCDATETIME() AS DATE));

    -- Los importes salen de las funciones fn_StoreIncome y fn_StoreExpenses,
    -- así el cálculo de ingresos/egresos vive en un solo lugar.
    DECLARE @income   DECIMAL(18,2) = dbo.fn_StoreIncome(@StoreId, @FromDate, @ToDate);
    DECLARE @expenses DECIMAL(18,2) = dbo.fn_StoreExpenses(@StoreId, @FromDate, @ToDate);

    SELECT @StoreId AS Store_Id,
           @income   AS Income,
           @expenses AS Expenses,
           @income - @expenses AS Profit;
END
GO

-- balance consolidado de un área
CREATE OR ALTER PROCEDURE dbo.usp_AreaBalance
    @AreaId INT,
    @FromDate DATE = NULL,
    @ToDate DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @FromDate = ISNULL(@FromDate, DATEADD(month, -6, CAST(SYSUTCDATETIME() AS DATE)));
    SET @ToDate   = ISNULL(@ToDate, CAST(SYSUTCDATETIME() AS DATE));

    SELECT @AreaId AS WorkArea_Id,
           ISNULL(SUM(dbo.fn_StoreIncome(st.Id, @FromDate, @ToDate)), 0)   AS Income,
           ISNULL(SUM(dbo.fn_StoreExpenses(st.Id, @FromDate, @ToDate)), 0) AS Expenses,
           ISNULL(SUM(dbo.fn_StoreIncome(st.Id, @FromDate, @ToDate)), 0)
             - ISNULL(SUM(dbo.fn_StoreExpenses(st.Id, @FromDate, @ToDate)), 0) AS Profit,
           COUNT(*) AS StoreCount
    FROM dbo.Store st
    WHERE st.WorkArea_Id = @AreaId AND st.Active = 1;
END
GO

-- balance nacional (todas las áreas)
CREATE OR ALTER PROCEDURE dbo.usp_NationalBalance
    @NationId INT = NULL,
    @FromDate DATE = NULL,
    @ToDate DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @FromDate = ISNULL(@FromDate, DATEADD(month, -6, CAST(SYSUTCDATETIME() AS DATE)));
    SET @ToDate   = ISNULL(@ToDate, CAST(SYSUTCDATETIME() AS DATE));

    SELECT ISNULL(SUM(dbo.fn_StoreIncome(st.Id, @FromDate, @ToDate)), 0)   AS Income,
           ISNULL(SUM(dbo.fn_StoreExpenses(st.Id, @FromDate, @ToDate)), 0) AS Expenses,
           ISNULL(SUM(dbo.fn_StoreIncome(st.Id, @FromDate, @ToDate)), 0)
             - ISNULL(SUM(dbo.fn_StoreExpenses(st.Id, @FromDate, @ToDate)), 0) AS Profit,
           COUNT(DISTINCT st.WorkArea_Id) AS AreaCount,
           COUNT(DISTINCT st.Id) AS StoreCount
    FROM dbo.Store st
    JOIN dbo.WorkArea wa ON wa.Id = st.WorkArea_Id
    WHERE st.Active = 1 AND (@NationId IS NULL OR wa.Nation_Id = @NationId);
END
GO

-- stock bajo el mínimo de una tienda
CREATE OR ALTER PROCEDURE dbo.usp_LowStock
    @StoreId INT
AS
BEGIN
    SET NOCOUNT ON;

    -- Talla y color se agregan aquí porque la vista trabaja a nivel de variante.
    SELECT ss.Store_Id, st.Name AS StoreName, ss.ClotheVariant_Id, ss.Sku, ss.ClotheName,
           sz.Name AS SizeName, co.Name AS ColorName,
           ss.MinStock, ss.Quantity, ss.Missing, ss.SuppliersAvailable
    FROM dbo.vw_StoreShortage ss
    JOIN dbo.Store st         ON st.Id = ss.Store_Id
    JOIN dbo.ClotheVariant cv ON cv.Id = ss.ClotheVariant_Id
    JOIN dbo.Size sz          ON sz.Id = cv.Size_Id
    JOIN dbo.Color co         ON co.Id = cv.Color_Id
    WHERE ss.Store_Id = @StoreId
    ORDER BY ss.Missing DESC;
END
GO

-- crear una solicitud de traspaso entre tiendas
CREATE OR ALTER PROCEDURE dbo.usp_RequestStockTransfer
    @ClotheVariantId INT,
    @FromStoreId INT,
    @ToStoreId INT,
    @Quantity INT,
    @RequestedByEmployeeId INT = NULL,
    @Note NVARCHAR(200) = NULL,
    @RequestId INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @RequestId = NULL;

    IF @Quantity <= 0 OR @FromStoreId = @ToStoreId
        OR NOT EXISTS (SELECT 1 FROM dbo.ClotheVariant WHERE Id = @ClotheVariantId)
        OR NOT EXISTS (SELECT 1 FROM dbo.Store WHERE Id = @FromStoreId)
        OR NOT EXISTS (SELECT 1 FROM dbo.Store WHERE Id = @ToStoreId)
        RETURN;

    DECLARE @nextNumber INT = ISNULL((SELECT MAX(Id) FROM dbo.StockTransferRequest), 0) + 1;

    INSERT INTO dbo.StockTransferRequest (RequestNumber, ClotheVariant_Id, Quantity, FromStore_Id, ToStore_Id,
                                          RequestedByEmployee_Id, Status, RequestNote, RequestedAt)
    VALUES (CONCAT(N'TR-', YEAR(SYSUTCDATETIME()), N'-', RIGHT(N'0000' + CAST(@nextNumber AS NVARCHAR(4)), 4)),
            @ClotheVariantId, @Quantity, @FromStoreId, @ToStoreId,
            @RequestedByEmployeeId, 'PENDING', @Note, SYSUTCDATETIME());

    SET @RequestId = SCOPE_IDENTITY();
END
GO

-- aceptar o rechazar una solicitud de traspaso.
-- @ResultCode: 0 = aprobada, 1 = rechazada, 2 = no existe, 3 = ya resuelta,
--              4 = stock insuficiente, 5 = la tienda destino no tiene cubículos.
CREATE OR ALTER PROCEDURE dbo.usp_RespondStockTransfer
    @RequestId INT,
    @Accept BIT,
    @RespondedByEmployeeId INT = NULL,
    @Note NVARCHAR(200) = NULL,
    @ResultCode INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @ResultCode = 2;

    DECLARE @variantId INT, @fromStore INT, @toStore INT, @quantity INT, @status NVARCHAR(10);

    SELECT @variantId = ClotheVariant_Id, @fromStore = FromStore_Id, @toStore = ToStore_Id,
           @quantity = Quantity, @status = Status
    FROM dbo.StockTransferRequest
    WHERE Id = @RequestId AND Active = 1;

    IF @variantId IS NULL RETURN;

    IF @status <> 'PENDING'
    BEGIN
        SET @ResultCode = 3;
        RETURN;
    END

    IF @Accept = 0
    BEGIN
        UPDATE dbo.StockTransferRequest
        SET Status = 'REJECTED', RespondedByEmployee_Id = @RespondedByEmployeeId,
            ResponseNote = @Note, RespondedAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @RequestId;

        SET @ResultCode = 1;
        RETURN;
    END

    -- El cubículo destino se resuelve ANTES de mover stock: si la tienda no tiene
    -- dónde recibir, no se descuenta nada.
    DECLARE @destCubicle INT =
        (SELECT TOP 1 cu.Id
         FROM dbo.Cubicle cu
         JOIN dbo.Rack r ON r.Id = cu.Rack_Id
         WHERE r.Store_Id = @toStore AND cu.Active = 1
         ORDER BY cu.Id);

    IF @destCubicle IS NULL
    BEGIN
        SET @ResultCode = 5;
        RETURN;
    END

    DECLARE @available INT =
        (SELECT ISNULL(SUM(cic.Quantity), 0)
         FROM dbo.ClothesInCubicle cic
         JOIN dbo.Cubicle cu ON cu.Id = cic.Cubicle_Id
         JOIN dbo.Rack r     ON r.Id = cu.Rack_Id
         WHERE r.Store_Id = @fromStore AND cic.ClotheVariant_Id = @variantId);

    IF @available < @quantity
    BEGIN
        SET @ResultCode = 4;
        RETURN;
    END

    DECLARE @remaining INT = @quantity;
    DECLARE @moved INT = 0;
    DECLARE @cubicleId INT, @cubicleQty INT, @take INT;

    WHILE @remaining > 0
    BEGIN
        SET @cubicleId = NULL;

        SELECT TOP 1 @cubicleId = cic.Cubicle_Id, @cubicleQty = cic.Quantity
        FROM dbo.ClothesInCubicle cic
        JOIN dbo.Cubicle cu ON cu.Id = cic.Cubicle_Id
        JOIN dbo.Rack r     ON r.Id = cu.Rack_Id
        WHERE r.Store_Id = @fromStore AND cic.ClotheVariant_Id = @variantId AND cic.Quantity > 0
        ORDER BY cic.Quantity DESC;

        IF @cubicleId IS NULL BREAK;

        SET @take = CASE WHEN @remaining < @cubicleQty THEN @remaining ELSE @cubicleQty END;

        UPDATE dbo.ClothesInCubicle
        SET Quantity = Quantity - @take, UpdatedAt = SYSUTCDATETIME()
        WHERE Cubicle_Id = @cubicleId AND ClotheVariant_Id = @variantId;

        SET @moved = @moved + @take;
        SET @remaining = @remaining - @take;
    END

    -- Salvaguarda: si otra venta consumió el stock entre la validación y el descuento,
    -- se devuelve lo ya descontado y la solicitud queda pendiente.
    IF @remaining > 0
    BEGIN
        DECLARE @refundCubicle INT =
            (SELECT TOP 1 cic.Cubicle_Id
             FROM dbo.ClothesInCubicle cic
             JOIN dbo.Cubicle cu ON cu.Id = cic.Cubicle_Id
             JOIN dbo.Rack r     ON r.Id = cu.Rack_Id
             WHERE r.Store_Id = @fromStore AND cic.ClotheVariant_Id = @variantId
             ORDER BY cic.Cubicle_Id);

        IF @refundCubicle IS NOT NULL AND @moved > 0
            UPDATE dbo.ClothesInCubicle
            SET Quantity = Quantity + @moved, UpdatedAt = SYSUTCDATETIME()
            WHERE Cubicle_Id = @refundCubicle AND ClotheVariant_Id = @variantId;

        SET @ResultCode = 4;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM dbo.ClothesInCubicle WHERE Cubicle_Id = @destCubicle AND ClotheVariant_Id = @variantId)
        UPDATE dbo.ClothesInCubicle
        SET Quantity = Quantity + @quantity, UpdatedAt = SYSUTCDATETIME()
        WHERE Cubicle_Id = @destCubicle AND ClotheVariant_Id = @variantId;
    ELSE
        INSERT INTO dbo.ClothesInCubicle (Cubicle_Id, ClotheVariant_Id, Quantity)
        VALUES (@destCubicle, @variantId, @quantity);

    INSERT INTO dbo.StockMovement (MovementType, ClotheVariant_Id, Quantity, FromStore_Id, ToStore_Id,
                                   Reason, Employee_Id, RegistrationDate)
    VALUES ('TRANSFER', @variantId, @quantity, @fromStore, @toStore,
            N'Traspaso aprobado', @RespondedByEmployeeId, SYSUTCDATETIME());

    UPDATE dbo.StockTransferRequest
    SET Status = 'APPROVED', RespondedByEmployee_Id = @RespondedByEmployeeId,
        ResponseNote = @Note, RespondedAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
    WHERE Id = @RequestId;

    SET @ResultCode = 0;
END
GO

-- marcar entrada o salida del día.
-- @Kind: IN = llegada, OUT = salida.
-- @ResultCode: 0 = marcado, 1 = no hay marcaje de entrada, 2 = ya estaba marcado,
--              3 = empleado sin tienda, 6 = @Kind inválido.
CREATE OR ALTER PROCEDURE dbo.usp_RegisterAttendance
    @EmployeeId INT,
    @StoreId INT = NULL,
    @Kind NVARCHAR(3) = 'IN',
    @ResultCode INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @ResultCode = 3;

    SET @Kind = UPPER(LTRIM(RTRIM(@Kind)));

    IF @Kind NOT IN ('IN', 'OUT')
    BEGIN
        SET @ResultCode = 6;
        RETURN;
    END

    DECLARE @today DATE = CAST(SYSUTCDATETIME() AS DATE);
    DECLARE @store INT = @StoreId;

    IF @store IS NULL
        SELECT TOP 1 @store = Store_Id
        FROM dbo.PositionHistorial
        WHERE Employee_Id = @EmployeeId AND LastDate IS NULL AND Active = 1 AND Store_Id IS NOT NULL;

    IF @store IS NULL RETURN;

    IF @Kind = 'IN'
    BEGIN
        IF EXISTS (SELECT 1 FROM dbo.Attendance WHERE Employee_Id = @EmployeeId AND WorkDate = @today)
        BEGIN
            SET @ResultCode = 2;
            RETURN;
        END

        INSERT INTO dbo.Attendance (Employee_Id, Store_Id, WorkDate, CheckIn)
        VALUES (@EmployeeId, @store, @today, SYSUTCDATETIME());

        SET @ResultCode = 0;
        RETURN;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Attendance WHERE Employee_Id = @EmployeeId AND WorkDate = @today)
    BEGIN
        SET @ResultCode = 1;
        RETURN;
    END

    -- No se pisa una salida ya registrada (evita que un doble clic mueva la hora).
    IF EXISTS (SELECT 1 FROM dbo.Attendance
               WHERE Employee_Id = @EmployeeId AND WorkDate = @today AND CheckOut IS NOT NULL)
    BEGIN
        SET @ResultCode = 2;
        RETURN;
    END

    UPDATE dbo.Attendance
    SET CheckOut = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
    WHERE Employee_Id = @EmployeeId AND WorkDate = @today;

    SET @ResultCode = 0;
END
GO

-- resumen de planilla de una tienda en un período
CREATE OR ALTER PROCEDURE dbo.usp_PayrollSummary
    @StoreId INT,
    @PeriodStart DATE,
    @PeriodEnd DATE
AS
BEGIN
    SET NOCOUNT ON;

    SELECT @StoreId AS Store_Id,
           @PeriodStart AS PeriodStart,
           @PeriodEnd AS PeriodEnd,
           COUNT(*) AS EmployeeCount,
           ISNULL(SUM(p.GrossAmount), 0) AS TotalGross,
           ISNULL(SUM(p.Deductions), 0) AS TotalDeductions,
           ISNULL(SUM(p.NetAmount), 0) AS TotalNet,
           ISNULL(SUM(CASE WHEN p.PaidDate IS NOT NULL THEN p.NetAmount END), 0) AS TotalPaid,
           ISNULL(SUM(CASE WHEN p.PaidDate IS NULL THEN p.NetAmount END), 0) AS TotalPending
    FROM dbo.Payroll p
    WHERE p.Active = 1
      AND p.Store_Id = @StoreId
      AND p.PeriodStart >= @PeriodStart
      AND p.PeriodEnd <= @PeriodEnd;
END
GO

-- cupones disponibles de un usuario (para el selector del checkout)
CREATE OR ALTER PROCEDURE dbo.usp_UserCoupons
    @UserId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT cp.Id, cp.Name, cp.Code, cp.DiscountKind, cp.Percentage, cp.Amount,
           cp.StartDate, cp.FinishDate, cp.MinPurchaseAmount,
           CASE WHEN cp.MaxUses IS NULL THEN NULL ELSE cp.MaxUses - ISNULL(used.TimesUsed, 0) END AS UsesLeft
    FROM dbo.UserCoupon uc
    JOIN dbo.Coupons cp ON cp.Id = uc.Coupons_Id
    OUTER APPLY (
        SELECT COUNT(*) AS TimesUsed
        FROM dbo.Bill_has_Coupons bc
        JOIN dbo.Bill b ON b.Id = bc.Bill_Id AND b.Status <> 'CANCELLED'
        WHERE bc.Coupons_Id = cp.Id
    ) used
    WHERE uc.User_Id = @UserId
      AND uc.Active = 1
      AND cp.Active = 1
      AND CAST(SYSUTCDATETIME() AS DATE) BETWEEN CAST(cp.StartDate AS DATE) AND CAST(cp.FinishDate AS DATE)
      AND (cp.MaxUses IS NULL OR cp.MaxUses > ISNULL(used.TimesUsed, 0))
    ORDER BY cp.FinishDate, cp.Name;
END
GO

-- lo que le falta a una tienda y si sus proveedores pueden surtirlo
CREATE OR ALTER PROCEDURE dbo.usp_StoreShortage
    @StoreId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT ss.ClotheVariant_Id, ss.Sku, ss.ClotheName, ss.MinStock, ss.Quantity,
           ss.Missing, ss.SuppliersAvailable,
           CASE WHEN ss.SuppliersAvailable = 0
                THEN N'Ningún proveedor de la tienda ofrece este producto'
                ELSE N'Hay proveedores que pueden surtirlo' END AS Advice
    FROM dbo.vw_StoreShortage ss
    WHERE ss.Store_Id = @StoreId
    ORDER BY ss.SuppliersAvailable, ss.Missing DESC;
END
GO
