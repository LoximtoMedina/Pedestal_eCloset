/* ============================================================================
   PEDESTAL - MEJORAS DE ESQUEMA Y USUARIO DE LA APLICACIÓN
   Se ejecuta después de Pedestal_eCloset.sql durante el arranque del contenedor.
   Variables de sqlcmd: AppUser y AppPassword (las pasa docker compose).
   ============================================================================ */
SET NOCOUNT ON;
GO

/* 0) Login de la aplicación (no se usa "sa" para el API). */
USE master;
GO
IF NOT EXISTS (SELECT 1 FROM sys.sql_logins WHERE name = N'$(AppUser)')
BEGIN
    CREATE LOGIN [$(AppUser)] WITH PASSWORD = N'$(AppPassword)', CHECK_POLICY = OFF;
END
GO

USE Pedestal_eCloset;
GO
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'$(AppUser)')
BEGIN
    CREATE USER [$(AppUser)] FOR LOGIN [$(AppUser)];
END
GO
IF NOT EXISTS (
    SELECT 1
    FROM sys.database_role_members rm
    JOIN sys.database_principals r ON r.principal_id = rm.role_principal_id
    JOIN sys.database_principals u ON u.principal_id = rm.member_principal_id
    WHERE r.name = N'db_datareader' AND u.name = N'$(AppUser)')
BEGIN
    ALTER ROLE db_datareader ADD MEMBER [$(AppUser)];
END
GO
IF NOT EXISTS (
    SELECT 1
    FROM sys.database_role_members rm
    JOIN sys.database_principals r ON r.principal_id = rm.role_principal_id
    JOIN sys.database_principals u ON u.principal_id = rm.member_principal_id
    WHERE r.name = N'db_datawriter' AND u.name = N'$(AppUser)')
BEGIN
    ALTER ROLE db_datawriter ADD MEMBER [$(AppUser)];
END
GO
GRANT EXECUTE TO [$(AppUser)];
GO

/* 1) Catálogo por tienda: qué modelos vende cada tienda. */
IF OBJECT_ID(N'dbo.StoreClothe', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StoreClothe (
        Store_Id          INT NOT NULL,
        Clothe_Id         INT NOT NULL,
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_StoreClothe_RegistrationDate DEFAULT SYSUTCDATETIME(),
        Active            BIT NOT NULL CONSTRAINT DF_StoreClothe_Active DEFAULT 1,
        CONSTRAINT PK_StoreClothe PRIMARY KEY (Store_Id, Clothe_Id),
        CONSTRAINT FK_StoreClothe_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_StoreClothe_Clothe FOREIGN KEY (Clothe_Id) REFERENCES dbo.Clothe (Id)
    );
END
GO

/* 2) Catálogo por proveedor: qué modelos ofrece cada proveedor. */
IF OBJECT_ID(N'dbo.SupplierClothe', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SupplierClothe (
        Supplier_Id       INT NOT NULL,
        Clothe_Id         INT NOT NULL,
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_SupplierClothe_RegistrationDate DEFAULT SYSUTCDATETIME(),
        Active            BIT NOT NULL CONSTRAINT DF_SupplierClothe_Active DEFAULT 1,
        CONSTRAINT PK_SupplierClothe PRIMARY KEY (Supplier_Id, Clothe_Id),
        CONSTRAINT FK_SupplierClothe_Supplier FOREIGN KEY (Supplier_Id) REFERENCES dbo.Supplier (Id),
        CONSTRAINT FK_SupplierClothe_Clothe FOREIGN KEY (Clothe_Id) REFERENCES dbo.Clothe (Id)
    );
END
GO

/* 3) Semilla del catálogo de tiendas:
      - la tienda virtual vende todo el catálogo activo;
      - las tiendas físicas arrancan con lo que tienen en cubículos y lo comprado. */
INSERT INTO dbo.StoreClothe (Store_Id, Clothe_Id)
SELECT s.Id, c.Id
FROM dbo.Store s
CROSS JOIN dbo.Clothe c
WHERE s.Active = 1
  AND c.Active = 1
  AND s.StoreType = 'VIRTUAL'
  AND NOT EXISTS (SELECT 1 FROM dbo.StoreClothe sc
                  WHERE sc.Store_Id = s.Id AND sc.Clothe_Id = c.Id);

INSERT INTO dbo.StoreClothe (Store_Id, Clothe_Id)
SELECT DISTINCT r.Store_Id, cv.Clothe_Id
FROM dbo.ClothesInCubicle cic
JOIN dbo.Cubicle cu ON cu.Id = cic.Cubicle_Id
JOIN dbo.Rack r ON r.Id = cu.Rack_Id
JOIN dbo.ClotheVariant cv ON cv.Id = cic.ClotheVariant_Id
JOIN dbo.Store s ON s.Id = r.Store_Id AND s.Active = 1
JOIN dbo.Clothe c ON c.Id = cv.Clothe_Id AND c.Active = 1
WHERE s.StoreType <> 'VIRTUAL'
  AND NOT EXISTS (SELECT 1 FROM dbo.StoreClothe sc
                  WHERE sc.Store_Id = r.Store_Id AND sc.Clothe_Id = cv.Clothe_Id);

INSERT INTO dbo.StoreClothe (Store_Id, Clothe_Id)
SELECT DISTINCT po.Store_Id, cv.Clothe_Id
FROM dbo.PurchaseOrder po
JOIN dbo.PurchaseOrderDetail pod ON pod.PurchaseOrder_Id = po.Id
JOIN dbo.ClotheVariant cv ON cv.Id = pod.ClotheVariant_Id
JOIN dbo.Store s ON s.Id = po.Store_Id AND s.Active = 1
JOIN dbo.Clothe c ON c.Id = cv.Clothe_Id AND c.Active = 1
WHERE s.StoreType <> 'VIRTUAL'
  AND NOT EXISTS (SELECT 1 FROM dbo.StoreClothe sc
                  WHERE sc.Store_Id = po.Store_Id AND sc.Clothe_Id = cv.Clothe_Id);
GO

/* 4) Semilla del catálogo de proveedores: lo que históricamente surtió. */
INSERT INTO dbo.SupplierClothe (Supplier_Id, Clothe_Id)
SELECT DISTINCT po.Supplier_Id, cv.Clothe_Id
FROM dbo.PurchaseOrder po
JOIN dbo.PurchaseOrderDetail pod ON pod.PurchaseOrder_Id = po.Id
JOIN dbo.ClotheVariant cv ON cv.Id = pod.ClotheVariant_Id
JOIN dbo.Supplier sup ON sup.Id = po.Supplier_Id AND sup.Active = 1
JOIN dbo.Clothe c ON c.Id = cv.Clothe_Id AND c.Active = 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.SupplierClothe sc
                  WHERE sc.Supplier_Id = po.Supplier_Id AND sc.Clothe_Id = cv.Clothe_Id);
GO

/* 5) Vista de faltantes: solo modelos del catálogo de la tienda y cobertura
      contada contra los proveedores habilitados en ella. */
CREATE OR ALTER VIEW dbo.vw_StoreShortage AS
WITH storeStock AS (
    SELECT r.Store_Id, cic.ClotheVariant_Id, SUM(cic.Quantity) AS Quantity
    FROM dbo.ClothesInCubicle cic
    JOIN dbo.Cubicle cu ON cu.Id = cic.Cubicle_Id
    JOIN dbo.Rack r ON r.Id = cu.Rack_Id
    WHERE cu.Active = 1 AND r.Active = 1
    GROUP BY r.Store_Id, cic.ClotheVariant_Id
),
supplied AS (
    SELECT DISTINCT ss.Store_Id, scl.Clothe_Id, ss.Supplier_Id
    FROM dbo.StoreSupplier ss
    JOIN dbo.Supplier s ON s.Id = ss.Supplier_Id AND s.Active = 1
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

/* 6) Permisos de la aplicación: despedir y desactivar tiendas según alcance. */
INSERT INTO dbo.RolePermission (Role_Id, Permission_Id)
SELECT r.Id, p.Id
FROM dbo.Role r
JOIN dbo.Permission p ON p.Code IN ('hr.delete', 'store.delete')
WHERE (
        (r.Name = 'AreaManager' AND p.Code IN ('hr.delete', 'store.delete'))
     OR (r.Name = 'StoreSupervisor' AND p.Code = 'hr.delete')
     OR (r.Name = 'NationalManager' AND p.Code IN ('hr.delete', 'store.delete'))
      )
  AND NOT EXISTS (SELECT 1 FROM dbo.RolePermission rp
                  WHERE rp.Role_Id = r.Id AND rp.Permission_Id = p.Id);
GO

/* 7) Permisos SQL sobre las tablas nuevas (el Admin ya tiene CONTROL). */
GRANT SELECT ON dbo.StoreClothe TO role_pedestal_staff;
GRANT SELECT ON dbo.SupplierClothe TO role_pedestal_staff;
GRANT SELECT, INSERT, UPDATE ON dbo.StoreClothe TO role_pedestal_store_supervisor;
GRANT SELECT, INSERT, UPDATE ON dbo.StoreClothe TO role_pedestal_area_manager;
GRANT SELECT, INSERT, UPDATE ON dbo.StoreClothe TO role_pedestal_national_manager;
GRANT SELECT, INSERT, UPDATE ON dbo.SupplierClothe TO role_pedestal_area_manager;
GRANT SELECT, INSERT, UPDATE ON dbo.SupplierClothe TO role_pedestal_national_manager;
GO

PRINT 'Mejoras aplicadas.';
GO
