/* ----------------------------------------------------------------------------
   Pedestal - Funciones escalares (fn_*)
   Se ejecuta sobre la base Pedestal_eCloset; el orden completo está en
   Ejecutar_Todo.sql y en el script único Pedestal_eCloset.sql.
   ---------------------------------------------------------------------------- */

-- =============================
-- 8. Crear las funciones
-- =============================

-- Precio de venta vigente de una variante: su precio propio (PriceOverride) o,
-- si no tiene, el precio base del modelo de prenda. NULL si la variante no existe.
CREATE OR ALTER FUNCTION dbo.fn_VariantPrice (@ClotheVariantId INT)
RETURNS DECIMAL(18,2)
AS
BEGIN
    RETURN (
        SELECT ISNULL(cv.PriceOverride, c.BasePrice)
        FROM dbo.ClotheVariant cv
        JOIN dbo.Clothe c ON c.Id = cv.Clothe_Id
        WHERE cv.Id = @ClotheVariantId
    );
END
GO

-- Unidades de una variante disponibles en una tienda: suma de todos sus
-- cubículos (bodega + piso de venta). Devuelve 0 si no hay ninguna.
CREATE OR ALTER FUNCTION dbo.fn_StoreStock (@StoreId INT, @ClotheVariantId INT)
RETURNS INT
AS
BEGIN
    RETURN (
        SELECT ISNULL(SUM(cic.Quantity), 0)
        FROM dbo.ClothesInCubicle cic
        JOIN dbo.Cubicle cu ON cu.Id = cic.Cubicle_Id
        JOIN dbo.Rack r     ON r.Id = cu.Rack_Id
        WHERE r.Store_Id = @StoreId AND cic.ClotheVariant_Id = @ClotheVariantId
    );
END
GO

-- Ingresos de una tienda en un rango de fechas: facturas PAID / SHIPPED / DELIVERED.
-- Se usa desde usp_StoreBalance, usp_AreaBalance y usp_NationalBalance.
CREATE OR ALTER FUNCTION dbo.fn_StoreIncome (@StoreId INT, @FromDate DATE, @ToDate DATE)
RETURNS DECIMAL(18,2)
AS
BEGIN
    RETURN (
        SELECT ISNULL(SUM(b.Total), 0)
        FROM dbo.Bill b
        WHERE b.Active = 1
          AND b.Status IN ('PAID','SHIPPED','DELIVERED')
          AND b.Store_Id = @StoreId
          AND CAST(b.RegistrationDate AS DATE) BETWEEN @FromDate AND @ToDate
    );
END
GO

-- Egresos de una tienda en un rango: compras RECEIVED + gastos operativos + planilla pagada.
CREATE OR ALTER FUNCTION dbo.fn_StoreExpenses (@StoreId INT, @FromDate DATE, @ToDate DATE)
RETURNS DECIMAL(18,2)
AS
BEGIN
    RETURN (
        SELECT ISNULL(SUM(x.Amount), 0)
        FROM (
            SELECT po.Total AS Amount FROM dbo.PurchaseOrder po
            WHERE po.Active = 1 AND po.Status = 'RECEIVED' AND po.Store_Id = @StoreId
              AND po.ReceivedDate BETWEEN @FromDate AND @ToDate
            UNION ALL
            SELECT e.Amount FROM dbo.Expense e
            WHERE e.Active = 1 AND e.Store_Id = @StoreId
              AND e.ExpenseDate BETWEEN @FromDate AND @ToDate
            UNION ALL
            SELECT p.GrossAmount FROM dbo.Payroll p
            WHERE p.Active = 1 AND p.PaidDate IS NOT NULL AND p.Store_Id = @StoreId
              AND p.PaidDate BETWEEN @FromDate AND @ToDate
        ) x
    );
END
GO

-- Total comprado por una persona en toda la empresa (facturas no anuladas).
-- La usan el dashboard de mejores clientes y el perfil del cliente.
CREATE OR ALTER FUNCTION dbo.fn_CustomerSpent (@PersonId INT)
RETURNS DECIMAL(18,2)
AS
BEGIN
    RETURN (
        SELECT ISNULL(SUM(b.Total), 0)
        FROM dbo.Bill b
        WHERE b.Active = 1
          AND b.Status <> 'CANCELLED'
          AND b.Person_Id = @PersonId
    );
END
GO

