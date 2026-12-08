/* ----------------------------------------------------------------------------
   Pedestal - Vistas de apoyo (faltantes y personal del día)
   Se ejecuta sobre la base Pedestal_eCloset; el orden completo está en
   Ejecutar_Todo.sql y en el script único Pedestal_eCloset.sql.
   ---------------------------------------------------------------------------- */

-- =============================
-- 7. Vistas de apoyo
-- =============================

-- Faltantes de cada tienda: variantes del catálogo de la tienda por debajo del
-- mínimo y cuántos proveedores habilitados en ella ofrecen el modelo. Si
-- SuppliersAvailable = 0 hay que buscar otro proveedor.
CREATE OR ALTER VIEW dbo.vw_StoreShortage AS
WITH storeStock AS (
    SELECT r.Store_Id, cic.ClotheVariant_Id, SUM(cic.Quantity) AS Quantity
    FROM dbo.ClothesInCubicle cic
    JOIN dbo.Cubicle cu ON cu.Id = cic.Cubicle_Id
    JOIN dbo.Rack r     ON r.Id = cu.Rack_Id
    WHERE cu.Active = 1 AND r.Active = 1
    GROUP BY r.Store_Id, cic.ClotheVariant_Id
),
supplied AS (
    SELECT DISTINCT ss.Store_Id, scl.Clothe_Id, ss.Supplier_Id
    FROM dbo.StoreSupplier ss
    JOIN dbo.Supplier s      ON s.Id = ss.Supplier_Id AND s.Active = 1
    JOIN dbo.SupplierClothe scl ON scl.Supplier_Id = ss.Supplier_Id AND scl.Active = 1
    WHERE ss.Active = 1
)
SELECT st.Id AS Store_Id, st.WorkArea_Id, cv.Id AS ClotheVariant_Id, cv.Sku,
       c.Name AS ClotheName, cv.MinStock,
       ISNULL(ss.Quantity, 0) AS Quantity,
       cv.MinStock - ISNULL(ss.Quantity, 0) AS Missing,
       (SELECT COUNT(*) FROM supplied sp
        WHERE sp.Store_Id = st.Id AND sp.Clothe_Id = c.Id) AS SuppliersAvailable
FROM dbo.Store st
JOIN dbo.StoreClothe stc ON stc.Store_Id = st.Id AND stc.Active = 1
JOIN dbo.Clothe c ON c.Id = stc.Clothe_Id AND c.Active = 1
JOIN dbo.ClotheVariant cv ON cv.Clothe_Id = c.Id AND cv.Active = 1
LEFT JOIN storeStock ss ON ss.Store_Id = st.Id AND ss.ClotheVariant_Id = cv.Id
WHERE st.Active = 1
  AND ISNULL(ss.Quantity, 0) < cv.MinStock;
GO

-- Personal de cada tienda con su marcaje del día (llegada y salida).
CREATE OR ALTER VIEW dbo.vw_StoreStaffToday AS
SELECT e.Id AS Employee_Id, ph.Store_Id, st.WorkArea_Id,
       LTRIM(RTRIM(CONCAT(p.FirstName, N' ', p.FirstSurname))) AS EmployeeName,
       pos.Name AS PositionName, r.Name AS RoleName,
       CAST(SYSUTCDATETIME() AS DATE) AS WorkDate,
       a.CheckIn, a.CheckOut, e.Salary, e.Active AS EmployeeActive
FROM dbo.Employee e
JOIN dbo.Person p                 ON p.Id = e.Person_Id
JOIN dbo.PositionHistorial ph     ON ph.Employee_Id = e.Id AND ph.LastDate IS NULL AND ph.Active = 1
JOIN dbo.Position pos             ON pos.Id = ph.Position_Id
JOIN dbo.Role r                   ON r.Id = pos.Role_Id
JOIN dbo.Store st                 ON st.Id = ph.Store_Id
LEFT JOIN dbo.Attendance a        ON a.Employee_Id = e.Id AND a.WorkDate = CAST(SYSUTCDATETIME() AS DATE) AND a.Active = 1;
GO

