/* ----------------------------------------------------------------------------
   Pedestal - Vistas de reportes (vw_*)
   Se ejecuta sobre la base Pedestal_eCloset; el orden completo está en
   Ejecutar_Todo.sql y en el script único Pedestal_eCloset.sql.
   ---------------------------------------------------------------------------- */

-- =============================
-- 6. Crear las vistas
-- =============================

-- Ingresos = facturas PAID / SHIPPED / DELIVERED. Egresos = órdenes de compra RECEIVED + gastos + planillas pagadas.
-- Los promedios mensuales se calculan sobre los meses con movimiento.

-- Vistas base (las usan las demás)

-- Stock total por tienda y variante (suma de todos sus cubículos: bodega + piso de venta).
CREATE OR ALTER VIEW dbo.vw_StoreStock AS
SELECT r.Store_Id, cic.ClotheVariant_Id, SUM(cic.Quantity) AS Quantity
FROM dbo.ClothesInCubicle cic
JOIN dbo.Cubicle cu ON cu.Id = cic.Cubicle_Id
JOIN dbo.Rack r     ON r.Id = cu.Rack_Id
GROUP BY r.Store_Id, cic.ClotheVariant_Id;
GO

-- Ingresos mensuales por tienda.
CREATE OR ALTER VIEW dbo.vw_StoreIncome AS
SELECT b.Store_Id,
       DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1) AS PeriodMonth,
       SUM(b.Total) AS Income
FROM dbo.Bill b
WHERE b.Active = 1 AND b.Status IN ('PAID','SHIPPED','DELIVERED')
GROUP BY b.Store_Id, DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1);
GO

-- Detalle de egresos por tienda y origen (compras, gastos operativos, planillas).
CREATE OR ALTER VIEW dbo.vw_StoreExpenses AS
SELECT po.Store_Id, po.ReceivedDate AS ExpenseDate, N'PURCHASE' AS Source,
       CAST(N'Orden ' + po.OrderNumber AS NVARCHAR(100)) AS Detail, po.Total AS Amount
FROM dbo.PurchaseOrder po
WHERE po.Active = 1 AND po.Status = 'RECEIVED'
UNION ALL
SELECT e.Store_Id, e.ExpenseDate, N'OPERATING', CAST(ec.Name AS NVARCHAR(100)), e.Amount
FROM dbo.Expense e
JOIN dbo.ExpenseCategory ec ON ec.Id = e.ExpenseCategory_Id
WHERE e.Active = 1
UNION ALL
SELECT p.Store_Id, p.PaidDate, N'PAYROLL', CAST(N'Planilla empleado ' + CAST(p.Employee_Id AS NVARCHAR(10)) AS NVARCHAR(100)), p.GrossAmount
FROM dbo.Payroll p
WHERE p.Active = 1 AND p.PaidDate IS NOT NULL;
GO

-- Nombre legible del proveedor (persona natural o empresa).
CREATE OR ALTER VIEW dbo.vw_SupplierInfo AS
SELECT s.Id AS Supplier_Id, s.SupplierType,
       CASE WHEN s.SupplierType = 'J' THEN COALESCE(le.TradeName, le.BusinessName)
            ELSE LTRIM(RTRIM(CONCAT(p.FirstName, N' ', p.FirstSurname))) END AS SupplierName
FROM dbo.Supplier s
LEFT JOIN dbo.Person p        ON p.Id  = s.Person_Id
LEFT JOIN dbo.LegalEntity le  ON le.Id = s.LegalEntity_Id;
GO

-- Nivel tienda

-- [1] Ingresos vs Egresos por tienda y mes (base del balance).
CREATE OR ALTER VIEW dbo.vw_StoreBalance AS
WITH inc AS (
    SELECT Store_Id, PeriodMonth, Income FROM dbo.vw_StoreIncome
),
ex AS (
    SELECT Store_Id,
           DATEFROMPARTS(YEAR(ExpenseDate), MONTH(ExpenseDate), 1) AS PeriodMonth,
           SUM(Amount) AS Expenses
    FROM dbo.vw_StoreExpenses
    GROUP BY Store_Id, DATEFROMPARTS(YEAR(ExpenseDate), MONTH(ExpenseDate), 1)
),
m AS (
    SELECT COALESCE(i.Store_Id, e.Store_Id)       AS Store_Id,
           COALESCE(i.PeriodMonth, e.PeriodMonth) AS PeriodMonth,
           ISNULL(i.Income, 0)                    AS Income,
           ISNULL(e.Expenses, 0)                  AS Expenses
    FROM inc i
    FULL OUTER JOIN ex e ON e.Store_Id = i.Store_Id AND e.PeriodMonth = i.PeriodMonth
)
SELECT m.Store_Id, s.Name AS StoreName, s.WorkArea_Id, m.PeriodMonth,
       m.Income, m.Expenses, m.Income - m.Expenses AS Profit
FROM m
JOIN dbo.Store s ON s.Id = m.Store_Id;
GO

-- [2] Ventas por empleado y mes; MonthRank = 1 es el empleado del mes de esa tienda.
CREATE OR ALTER VIEW dbo.vw_EmployeeSales AS
WITH sales AS (
    SELECT b.Store_Id, b.Employee_Id,
           DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1) AS PeriodMonth,
           COUNT(*)     AS BillCount,
           SUM(b.Total) AS TotalSold
    FROM dbo.Bill b
    WHERE b.Active = 1 AND b.Employee_Id IS NOT NULL AND b.Status IN ('PAID','SHIPPED','DELIVERED')
    GROUP BY b.Store_Id, b.Employee_Id, DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1)
)
SELECT s.Store_Id, s.Employee_Id,
       LTRIM(RTRIM(CONCAT(p.FirstName, N' ', p.FirstSurname))) AS EmployeeName,
       s.PeriodMonth, s.BillCount, s.TotalSold,
       RANK() OVER (PARTITION BY s.Store_Id, s.PeriodMonth ORDER BY s.TotalSold DESC) AS MonthRank
FROM sales s
JOIN dbo.Employee e ON e.Id = s.Employee_Id
JOIN dbo.Person p   ON p.Id = e.Person_Id;
GO

-- [2b] Empleado del mes de cada tienda (si hay empate, aparecen todos los empatados).
CREATE OR ALTER VIEW dbo.vw_EmployeeOfTheMonth AS
SELECT Store_Id, Employee_Id, EmployeeName, PeriodMonth, BillCount, TotalSold
FROM dbo.vw_EmployeeSales
WHERE MonthRank = 1;
GO

-- [3a] Compras a proveedores: a quién se le compra más (SpendRank = 1 es el mayor).
CREATE OR ALTER VIEW dbo.vw_SupplierPurchases AS
WITH purchases AS (
    SELECT po.Store_Id, po.Supplier_Id,
           COUNT(DISTINCT po.Id) AS OrderCount,
           SUM(pod.Quantity)     AS UnitsBought,
           SUM(pod.SubTotal)     AS TotalSpent
    FROM dbo.PurchaseOrder po
    JOIN dbo.PurchaseOrderDetail pod ON pod.PurchaseOrder_Id = po.Id
    WHERE po.Active = 1 AND po.Status = 'RECEIVED'
    GROUP BY po.Store_Id, po.Supplier_Id
)
SELECT pu.Store_Id, pu.Supplier_Id, si.SupplierName, pu.OrderCount, pu.UnitsBought, pu.TotalSpent,
       RANK() OVER (PARTITION BY pu.Store_Id ORDER BY pu.TotalSpent DESC) AS SpendRank
FROM purchases pu
JOIN dbo.vw_SupplierInfo si ON si.Supplier_Id = pu.Supplier_Id;
GO

-- [3b] Comparativo de precios entre proveedores por prenda (costo unitario promedio ponderado).
--      PriceRankDesc = 1 es el proveedor MÁS CARO; PriceRankAsc = 1 es el MÁS BARATO.
CREATE OR ALTER VIEW dbo.vw_SupplierPriceComparison AS
WITH prices AS (
    SELECT po.Store_Id, cv.Clothe_Id, po.Supplier_Id,
           SUM(pod.SubTotal) / NULLIF(SUM(pod.Quantity), 0) AS AvgUnitCost,
           MIN(pod.UnitCost) AS MinUnitCost,
           MAX(pod.UnitCost) AS MaxUnitCost,
           SUM(pod.Quantity) AS UnitsBought
    FROM dbo.PurchaseOrderDetail pod
    JOIN dbo.PurchaseOrder po  ON po.Id = pod.PurchaseOrder_Id
    JOIN dbo.ClotheVariant cv  ON cv.Id = pod.ClotheVariant_Id
    WHERE po.Active = 1 AND po.Status = 'RECEIVED'
    GROUP BY po.Store_Id, cv.Clothe_Id, po.Supplier_Id
)
SELECT pr.Store_Id, pr.Clothe_Id, c.Name AS ClotheName, pr.Supplier_Id, si.SupplierName,
       pr.AvgUnitCost, pr.MinUnitCost, pr.MaxUnitCost, pr.UnitsBought,
       RANK() OVER (PARTITION BY pr.Store_Id, pr.Clothe_Id ORDER BY pr.AvgUnitCost DESC) AS PriceRankDesc,
       RANK() OVER (PARTITION BY pr.Store_Id, pr.Clothe_Id ORDER BY pr.AvgUnitCost ASC)  AS PriceRankAsc
FROM prices pr
JOIN dbo.Clothe c           ON c.Id = pr.Clothe_Id
JOIN dbo.vw_SupplierInfo si ON si.Supplier_Id = pr.Supplier_Id;
GO

-- [4] Producto más vendido por tienda y mes (SalesRank = 1 es el más vendido en unidades).
CREATE OR ALTER VIEW dbo.vw_TopSellingProducts AS
WITH sold AS (
    SELECT b.Store_Id, cv.Clothe_Id,
           DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1) AS PeriodMonth,
           SUM(bd.Quantity) AS UnitsSold,
           SUM(bd.Total)    AS Revenue
    FROM dbo.Bill b
    JOIN dbo.BillDetails bd   ON bd.Bill_Id = b.Id
    JOIN dbo.ClotheVariant cv ON cv.Id = bd.ClotheVariant_Id
    WHERE b.Active = 1 AND b.Status IN ('PAID','SHIPPED','DELIVERED')
    GROUP BY b.Store_Id, cv.Clothe_Id, DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1)
)
SELECT so.Store_Id, so.PeriodMonth, so.Clothe_Id, c.Name AS ClotheName, t.Name AS ClotheTypeName,
       so.UnitsSold, so.Revenue,
       RANK() OVER (PARTITION BY so.Store_Id, so.PeriodMonth ORDER BY so.UnitsSold DESC) AS SalesRank
FROM sold so
JOIN dbo.Clothe c      ON c.Id = so.Clothe_Id
JOIN dbo.ClotheType t  ON t.Id = c.ClotheType_Id;
GO

-- [5] Ganancia promedio mensual de cada tienda.
CREATE OR ALTER VIEW dbo.vw_StoreAvgProfit AS
SELECT sb.Store_Id, sb.StoreName, sb.WorkArea_Id,
       COUNT(*)         AS MonthsCounted,
       SUM(sb.Income)   AS TotalIncome,
       SUM(sb.Expenses) AS TotalExpenses,
       SUM(sb.Profit)   AS TotalProfit,
       AVG(sb.Profit)   AS AvgMonthlyProfit
FROM dbo.vw_StoreBalance sb
GROUP BY sb.Store_Id, sb.StoreName, sb.WorkArea_Id;
GO

-- Nivel área

-- [7] Ingresos vs Egresos de cada tienda del área (para el gráfico de columnas; filtrar por WorkArea_Id).
CREATE OR ALTER VIEW dbo.vw_AreaStoreBalance AS
SELECT sb.WorkArea_Id, wa.Name AS AreaName, sb.Store_Id, sb.StoreName,
       sb.PeriodMonth, sb.Income, sb.Expenses, sb.Profit
FROM dbo.vw_StoreBalance sb
JOIN dbo.WorkArea wa ON wa.Id = sb.WorkArea_Id;
GO

-- Balance consolidado de cada área por mes (suma de sus tiendas).
CREATE OR ALTER VIEW dbo.vw_AreaBalance AS
SELECT WorkArea_Id, AreaName, PeriodMonth,
       SUM(Income) AS Income, SUM(Expenses) AS Expenses, SUM(Profit) AS Profit
FROM dbo.vw_AreaStoreBalance
GROUP BY WorkArea_Id, AreaName, PeriodMonth;
GO

-- [8] Ganancia promedio del área: por mes del área y por tienda del área.
CREATE OR ALTER VIEW dbo.vw_AreaAvgProfit AS
SELECT ab.WorkArea_Id, ab.AreaName,
       COUNT(*)         AS MonthsCounted,
       AVG(ab.Profit)   AS AvgMonthlyProfit,
       (SELECT AVG(sap.AvgMonthlyProfit)
        FROM dbo.vw_StoreAvgProfit sap
        WHERE sap.WorkArea_Id = ab.WorkArea_Id) AS AvgMonthlyProfitPerStore
FROM dbo.vw_AreaBalance ab
GROUP BY ab.WorkArea_Id, ab.AreaName;
GO

-- Nivel nacional

-- [9] Ingresos vs Egresos de cada área (gráfico de columnas): usar vw_AreaBalance.

-- Balance de toda la empresa por mes (suma de las áreas).
CREATE OR ALTER VIEW dbo.vw_CompanyBalance AS
SELECT PeriodMonth,
       SUM(Income) AS Income, SUM(Expenses) AS Expenses, SUM(Profit) AS Profit
FROM dbo.vw_AreaBalance
GROUP BY PeriodMonth;
GO

-- [10] Ganancia promedio de las áreas, con ranking y promedio general por área.
CREATE OR ALTER VIEW dbo.vw_NationalAreaAvgProfit AS
SELECT WorkArea_Id, AreaName, MonthsCounted, AvgMonthlyProfit, AvgMonthlyProfitPerStore,
       RANK() OVER (ORDER BY AvgMonthlyProfit DESC) AS ProfitRank,
       AVG(AvgMonthlyProfit) OVER ()                AS CompanyAvgPerArea
FROM dbo.vw_AreaAvgProfit;
GO

-- VISTAS ADICIONALES (gestión empresarial)

-- Desglose de egresos por tienda, mes y origen ("en qué se gasta").
CREATE OR ALTER VIEW dbo.vw_StoreExpenseBreakdown AS
SELECT Store_Id,
       DATEFROMPARTS(YEAR(ExpenseDate), MONTH(ExpenseDate), 1) AS PeriodMonth,
       Source, Detail, SUM(Amount) AS Amount
FROM dbo.vw_StoreExpenses
GROUP BY Store_Id, DATEFROMPARTS(YEAR(ExpenseDate), MONTH(ExpenseDate), 1), Source, Detail;
GO

-- Pérdidas de inventario (mermas): ajustes de SALIDA valorados al costo promedio de compra.
-- Convención: StockMovement tipo ADJUST con FromStore_Id y sin ToStore_Id = merma/pérdida.
-- No se restan en vw_StoreBalance porque el costo de la mercadería ya está en las compras.
CREATE OR ALTER VIEW dbo.vw_InventoryLosses AS
WITH cost AS (
    SELECT pod.ClotheVariant_Id,
           SUM(pod.SubTotal) / NULLIF(SUM(pod.Quantity), 0) AS AvgUnitCost
    FROM dbo.PurchaseOrderDetail pod
    JOIN dbo.PurchaseOrder po ON po.Id = pod.PurchaseOrder_Id
    WHERE po.Status = 'RECEIVED'
    GROUP BY pod.ClotheVariant_Id
)
SELECT sm.FromStore_Id AS Store_Id,
       DATEFROMPARTS(YEAR(sm.RegistrationDate), MONTH(sm.RegistrationDate), 1) AS PeriodMonth,
       sm.ClotheVariant_Id,
       SUM(sm.Quantity) AS UnitsLost,
       SUM(sm.Quantity * ISNULL(c.AvgUnitCost, 0)) AS LossValue
FROM dbo.StockMovement sm
LEFT JOIN cost c ON c.ClotheVariant_Id = sm.ClotheVariant_Id
WHERE sm.Active = 1 AND sm.MovementType = 'ADJUST'
  AND sm.FromStore_Id IS NOT NULL AND sm.ToStore_Id IS NULL
GROUP BY sm.FromStore_Id, DATEFROMPARTS(YEAR(sm.RegistrationDate), MONTH(sm.RegistrationDate), 1), sm.ClotheVariant_Id;
GO

-- Ventas por talla y color (para decidir qué reabastecer).
CREATE OR ALTER VIEW dbo.vw_VariantSales AS
SELECT b.Store_Id,
       DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1) AS PeriodMonth,
       cv.Id AS ClotheVariant_Id, cv.Sku, c.Name AS ClotheName, sz.Name AS SizeName, co.Name AS ColorName,
       SUM(bd.Quantity) AS UnitsSold, SUM(bd.Total) AS Revenue
FROM dbo.Bill b
JOIN dbo.BillDetails bd   ON bd.Bill_Id = b.Id
JOIN dbo.ClotheVariant cv ON cv.Id = bd.ClotheVariant_Id
JOIN dbo.Clothe c         ON c.Id = cv.Clothe_Id
JOIN dbo.Size sz          ON sz.Id = cv.Size_Id
JOIN dbo.Color co         ON co.Id = cv.Color_Id
WHERE b.Active = 1 AND b.Status IN ('PAID','SHIPPED','DELIVERED')
GROUP BY b.Store_Id, DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1),
         cv.Id, cv.Sku, c.Name, sz.Name, co.Name;
GO

-- Alerta de stock bajo: variantes cuyo stock en la tienda es menor o igual al mínimo definido.
CREATE OR ALTER VIEW dbo.vw_LowStock AS
SELECT ss.Store_Id, st.Name AS StoreName, ss.ClotheVariant_Id, cv.Sku,
       c.Name AS ClotheName, sz.Name AS SizeName, co.Name AS ColorName,
       ss.Quantity, cv.MinStock
FROM dbo.vw_StoreStock ss
JOIN dbo.Store st         ON st.Id = ss.Store_Id
JOIN dbo.ClotheVariant cv ON cv.Id = ss.ClotheVariant_Id
JOIN dbo.Clothe c         ON c.Id = cv.Clothe_Id
JOIN dbo.Size sz          ON sz.Id = cv.Size_Id
JOIN dbo.Color co         ON co.Id = cv.Color_Id
WHERE cv.Active = 1 AND ss.Quantity <= cv.MinStock;
GO

-- Ventas por canal (tienda física vs en línea) por tienda y mes.
CREATE OR ALTER VIEW dbo.vw_SalesByChannel AS
SELECT b.Store_Id,
       DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1) AS PeriodMonth,
       b.Channel, COUNT(*) AS BillCount, SUM(b.Total) AS Total
FROM dbo.Bill b
WHERE b.Active = 1 AND b.Status IN ('PAID','SHIPPED','DELIVERED')
GROUP BY b.Store_Id, DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1), b.Channel;
GO

-- Ingresos por método de pago (efectivo vs tarjeta; respeta los pagos mixtos).
CREATE OR ALTER VIEW dbo.vw_PaymentMethodBreakdown AS
SELECT b.Store_Id,
       DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1) AS PeriodMonth,
       pm.Id AS PaymentMethod_Id, pm.Name AS PaymentMethodName,
       COUNT(*) AS PaymentCount, SUM(bp.PaidAmount) AS PaidTotal
FROM dbo.Bill_has_PaymentMethod bp
JOIN dbo.Bill b           ON b.Id = bp.Bill_Id
JOIN dbo.PaymentMethod pm ON pm.Id = bp.PaymentMethod_Id
WHERE b.Active = 1 AND b.Status IN ('PAID','SHIPPED','DELIVERED')
GROUP BY b.Store_Id, DATEFROMPARTS(YEAR(b.RegistrationDate), MONTH(b.RegistrationDate), 1), pm.Id, pm.Name;
GO

-- Mejores clientes (CRM): total gastado, número de compras y última compra.
CREATE OR ALTER VIEW dbo.vw_TopCustomers AS
WITH spend AS (
    SELECT b.Person_Id, COUNT(*) AS BillCount, SUM(b.Total) AS TotalSpent, MAX(b.RegistrationDate) AS LastPurchaseDate
    FROM dbo.Bill b
    WHERE b.Active = 1 AND b.Status IN ('PAID','SHIPPED','DELIVERED')
    GROUP BY b.Person_Id
)
SELECT sp.Person_Id,
       LTRIM(RTRIM(CONCAT(p.FirstName, N' ', p.FirstSurname))) AS CustomerName,
       sp.BillCount, sp.TotalSpent, sp.LastPurchaseDate,
       RANK() OVER (ORDER BY sp.TotalSpent DESC) AS SpendRank
FROM spend sp
JOIN dbo.Person p ON p.Id = sp.Person_Id;
GO

-- Uso de cupones: veces usado, total descontado y usos restantes (sin contar facturas anuladas).
CREATE OR ALTER VIEW dbo.vw_CouponUsage AS
SELECT cp.Id AS Coupons_Id, cp.Code, cp.Name, cp.StartDate, cp.FinishDate, cp.Active, cp.MaxUses,
       COUNT(b.Id) AS TimesUsed,
       ISNULL(SUM(CASE WHEN b.Id IS NOT NULL THEN bc.AppliedAmount END), 0) AS TotalDiscounted,
       CASE WHEN cp.MaxUses IS NULL THEN NULL ELSE cp.MaxUses - COUNT(b.Id) END AS UsesLeft
FROM dbo.Coupons cp
LEFT JOIN dbo.Bill_has_Coupons bc ON bc.Coupons_Id = cp.Id
LEFT JOIN dbo.Bill b              ON b.Id = bc.Bill_Id AND b.Status <> 'CANCELLED'
GROUP BY cp.Id, cp.Code, cp.Name, cp.StartDate, cp.FinishDate, cp.Active, cp.MaxUses;
GO

-- Impacto de descuentos: líneas de factura afectadas y monto total descontado.
CREATE OR ALTER VIEW dbo.vw_DiscountImpact AS
SELECT d.Id AS Discounts_Id, d.Name, d.Percentage, d.StartDate, d.FinishDate, d.Active,
       COUNT(b.Id) AS LinesAffected,
       ISNULL(SUM(CASE WHEN b.Id IS NOT NULL THEN ad.Amount END), 0) AS TotalDiscounted
FROM dbo.Discounts d
LEFT JOIN dbo.AppliedDiscounts ad ON ad.Discounts_Id = d.Id
LEFT JOIN dbo.BillDetails bd      ON bd.Id = ad.BillDetails_Id
LEFT JOIN dbo.Bill b              ON b.Id = bd.Bill_Id AND b.Status <> 'CANCELLED'
GROUP BY d.Id, d.Name, d.Percentage, d.StartDate, d.FinishDate, d.Active;
GO

-- Resumen de cada turno de caja: ventas en efectivo y con tarjeta, efectivo esperado vs contado.
CREATE OR ALTER VIEW dbo.vw_CashShiftSummary AS
SELECT cs.Id AS CashShift_Id, cr.Store_Id, cr.Id AS CashRegister_Id, cr.Name AS CashRegisterName,
       cs.Employee_Id,
       LTRIM(RTRIM(CONCAT(p.FirstName, N' ', p.FirstSurname))) AS EmployeeName,
       cs.OpenedAt, cs.ClosedAt, cs.Status, cs.OpeningAmount,
       ISNULL(SUM(CASE WHEN pm.RequiresCard = 0 THEN bp.PaidAmount END), 0) AS CashSales,
       ISNULL(SUM(CASE WHEN pm.RequiresCard = 1 THEN bp.PaidAmount END), 0) AS CardSales,
       cs.OpeningAmount + ISNULL(SUM(CASE WHEN pm.RequiresCard = 0 THEN bp.PaidAmount END), 0) AS ExpectedCash,
       cs.ClosingAmount,
       cs.ClosingAmount - (cs.OpeningAmount + ISNULL(SUM(CASE WHEN pm.RequiresCard = 0 THEN bp.PaidAmount END), 0)) AS CashDifference
FROM dbo.CashShift cs
JOIN dbo.CashRegister cr ON cr.Id = cs.CashRegister_Id
JOIN dbo.Employee e      ON e.Id = cs.Employee_Id
JOIN dbo.Person p        ON p.Id = e.Person_Id
LEFT JOIN dbo.Bill b                     ON b.CashShift_Id = cs.Id AND b.Active = 1 AND b.Status IN ('PAID','SHIPPED','DELIVERED')
LEFT JOIN dbo.Bill_has_PaymentMethod bp  ON bp.Bill_Id = b.Id
LEFT JOIN dbo.PaymentMethod pm           ON pm.Id = bp.PaymentMethod_Id
GROUP BY cs.Id, cr.Store_Id, cr.Id, cr.Name, cs.Employee_Id, p.FirstName, p.FirstSurname,
         cs.OpenedAt, cs.ClosedAt, cs.Status, cs.OpeningAmount, cs.ClosingAmount;
GO


-- Permisos de cada rol sobre las VISTAS (se otorgan aquí porque las vistas ya existen)
CREATE TABLE #Grants (RoleName SYSNAME NOT NULL, PermissionName NVARCHAR(10) NOT NULL, ObjectName SYSNAME NOT NULL);
INSERT INTO #Grants (RoleName, PermissionName, ObjectName) VALUES
    (N'role_pedestal_customer', N'SELECT', N'vw_StoreStock'),
    (N'role_pedestal_staff', N'SELECT', N'vw_StoreStock'),
    (N'role_pedestal_staff', N'SELECT', N'vw_LowStock'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_StoreIncome'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_StoreExpenses'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_StoreBalance'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_EmployeeSales'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_EmployeeOfTheMonth'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_SupplierInfo'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_SupplierPurchases'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_SupplierPriceComparison'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_TopSellingProducts'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_StoreAvgProfit'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_StoreExpenseBreakdown'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_InventoryLosses'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_VariantSales'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_SalesByChannel'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_PaymentMethodBreakdown'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_TopCustomers'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_CouponUsage'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_DiscountImpact'),
    (N'role_pedestal_area_manager', N'SELECT', N'vw_AreaStoreBalance'),
    (N'role_pedestal_area_manager', N'SELECT', N'vw_AreaBalance'),
    (N'role_pedestal_area_manager', N'SELECT', N'vw_AreaAvgProfit'),
    (N'role_pedestal_national_manager', N'SELECT', N'vw_CompanyBalance'),
    (N'role_pedestal_national_manager', N'SELECT', N'vw_NationalAreaAvgProfit'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'vw_CashShiftSummary');

DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql += N'GRANT ' + PermissionName + N' ON dbo.' + QUOTENAME(ObjectName) + N' TO ' + QUOTENAME(RoleName) + N';' + NCHAR(10)
FROM #Grants;
EXEC sys.sp_executesql @sql;
DROP TABLE #Grants;
GO

SELECT t.name AS Tabla, SUM(p.rows) AS Filas
FROM sys.tables t
JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1)
GROUP BY t.name

GO

