/* ----------------------------------------------------------------------------
   Pedestal - Roles de SQL Server y sus permisos
   Se ejecuta sobre la base Pedestal_eCloset; el orden completo está en
   Ejecutar_Todo.sql y en el script único Pedestal_eCloset.sql.
   ---------------------------------------------------------------------------- */

-- =============================
-- 4. Crear los roles
-- =============================

-- Roles de SQL Server (son distintos de la tabla Role, que usa el backend para los usuarios de la aplicación).
-- Jerarquía: cada rol HEREDA los permisos del nivel de abajo (Staff < Supervisor < Área < Nacional < Admin).
-- El alcance por tienda/área (qué filas ve cada quien) lo aplica el backend con Store_Id / WorkArea_Id.
-- Eliminar filas de verdad (DELETE) solo lo puede el Admin; los demás desactivan con Active = 0.

IF DATABASE_PRINCIPAL_ID(N'role_pedestal_customer') IS NULL
    CREATE ROLE role_pedestal_customer;
IF DATABASE_PRINCIPAL_ID(N'role_pedestal_staff') IS NULL
    CREATE ROLE role_pedestal_staff;
IF DATABASE_PRINCIPAL_ID(N'role_pedestal_inventory_manager') IS NULL
    CREATE ROLE role_pedestal_inventory_manager;
IF DATABASE_PRINCIPAL_ID(N'role_pedestal_cashier') IS NULL
    CREATE ROLE role_pedestal_cashier;
IF DATABASE_PRINCIPAL_ID(N'role_pedestal_image_consultant') IS NULL
    CREATE ROLE role_pedestal_image_consultant;
IF DATABASE_PRINCIPAL_ID(N'role_pedestal_cleaner') IS NULL
    CREATE ROLE role_pedestal_cleaner;
IF DATABASE_PRINCIPAL_ID(N'role_pedestal_store_supervisor') IS NULL
    CREATE ROLE role_pedestal_store_supervisor;
IF DATABASE_PRINCIPAL_ID(N'role_pedestal_area_manager') IS NULL
    CREATE ROLE role_pedestal_area_manager;
IF DATABASE_PRINCIPAL_ID(N'role_pedestal_national_manager') IS NULL
    CREATE ROLE role_pedestal_national_manager;
IF DATABASE_PRINCIPAL_ID(N'role_pedestal_admin') IS NULL
    CREATE ROLE role_pedestal_admin;
GO

-- Los cuatro roles de personal de tienda heredan del rol base de staff.
IF NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_staff') AND member_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_inventory_manager'))
    ALTER ROLE role_pedestal_staff ADD MEMBER role_pedestal_inventory_manager;
IF NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_staff') AND member_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_cashier'))
    ALTER ROLE role_pedestal_staff ADD MEMBER role_pedestal_cashier;
IF NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_staff') AND member_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_image_consultant'))
    ALTER ROLE role_pedestal_staff ADD MEMBER role_pedestal_image_consultant;
IF NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_staff') AND member_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_cleaner'))
    ALTER ROLE role_pedestal_staff ADD MEMBER role_pedestal_cleaner;
GO

-- Herencia entre niveles (el rol de arriba es miembro del de abajo)
IF NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_staff') AND member_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_store_supervisor'))
    ALTER ROLE role_pedestal_staff ADD MEMBER role_pedestal_store_supervisor;
IF NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_store_supervisor') AND member_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_area_manager'))
    ALTER ROLE role_pedestal_store_supervisor ADD MEMBER role_pedestal_area_manager;
IF NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_area_manager') AND member_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_national_manager'))
    ALTER ROLE role_pedestal_area_manager ADD MEMBER role_pedestal_national_manager;
IF NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_national_manager') AND member_principal_id = DATABASE_PRINCIPAL_ID(N'role_pedestal_admin'))
    ALTER ROLE role_pedestal_national_manager ADD MEMBER role_pedestal_admin;
GO

-- Admin (dueño): acceso total a la base de datos, sin excepción.
DECLARE @grantAdmin NVARCHAR(200) = N'GRANT CONTROL ON DATABASE::' + QUOTENAME(DB_NAME()) + N' TO role_pedestal_admin;';
EXEC sys.sp_executesql @grantAdmin;
GO

-- Permisos de cada rol sobre las TABLAS (los permisos sobre las vistas están al final del paso 6)
CREATE TABLE #Grants (RoleName SYSNAME NOT NULL, PermissionName NVARCHAR(10) NOT NULL, ObjectName SYSNAME NOT NULL);
INSERT INTO #Grants (RoleName, PermissionName, ObjectName) VALUES
    (N'role_pedestal_customer', N'SELECT', N'ClotheType'),
    (N'role_pedestal_customer', N'SELECT', N'Clothe'),
    (N'role_pedestal_customer', N'SELECT', N'Size'),
    (N'role_pedestal_customer', N'SELECT', N'Color'),
    (N'role_pedestal_customer', N'SELECT', N'ClotheVariant'),
    (N'role_pedestal_customer', N'SELECT', N'Taxes'),
    (N'role_pedestal_customer', N'SELECT', N'Discounts'),
    (N'role_pedestal_customer', N'SELECT', N'DiscountTarget'),
    (N'role_pedestal_customer', N'SELECT', N'PaymentMethod'),
    (N'role_pedestal_customer', N'SELECT', N'User'),
    (N'role_pedestal_customer', N'SELECT', N'Person'),
    (N'role_pedestal_customer', N'SELECT', N'Phones'),
    (N'role_pedestal_customer', N'SELECT', N'Directions'),
    (N'role_pedestal_customer', N'SELECT', N'Bill'),
    (N'role_pedestal_customer', N'SELECT', N'BillDetails'),
    (N'role_pedestal_customer', N'SELECT', N'AppliedTaxes'),
    (N'role_pedestal_customer', N'SELECT', N'AppliedDiscounts'),
    (N'role_pedestal_customer', N'SELECT', N'Bill_has_Coupons'),
    (N'role_pedestal_customer', N'SELECT', N'Bill_has_PaymentMethod'),
    (N'role_pedestal_customer', N'SELECT', N'Cart'),
    (N'role_pedestal_customer', N'SELECT', N'CartDetail'),
    (N'role_pedestal_customer', N'SELECT', N'PaymentCard'),
    (N'role_pedestal_customer', N'SELECT', N'UserClothes'),
    (N'role_pedestal_customer', N'SELECT', N'Outfit'),
    (N'role_pedestal_customer', N'SELECT', N'Outfit_has_UserClothes'),
    (N'role_pedestal_customer', N'INSERT', N'Person'),
    (N'role_pedestal_customer', N'INSERT', N'Account'),
    (N'role_pedestal_customer', N'INSERT', N'User'),
    (N'role_pedestal_customer', N'INSERT', N'Phones'),
    (N'role_pedestal_customer', N'INSERT', N'Directions'),
    (N'role_pedestal_customer', N'INSERT', N'Cart'),
    (N'role_pedestal_customer', N'INSERT', N'CartDetail'),
    (N'role_pedestal_customer', N'INSERT', N'PaymentCard'),
    (N'role_pedestal_customer', N'INSERT', N'Bill'),
    (N'role_pedestal_customer', N'INSERT', N'BillDetails'),
    (N'role_pedestal_customer', N'INSERT', N'AppliedTaxes'),
    (N'role_pedestal_customer', N'INSERT', N'AppliedDiscounts'),
    (N'role_pedestal_customer', N'INSERT', N'Bill_has_Coupons'),
    (N'role_pedestal_customer', N'INSERT', N'Bill_has_PaymentMethod'),
    (N'role_pedestal_customer', N'INSERT', N'UserClothes'),
    (N'role_pedestal_customer', N'INSERT', N'Outfit'),
    (N'role_pedestal_customer', N'INSERT', N'Outfit_has_UserClothes'),
    (N'role_pedestal_customer', N'UPDATE', N'Person'),
    (N'role_pedestal_customer', N'UPDATE', N'Phones'),
    (N'role_pedestal_customer', N'UPDATE', N'Directions'),
    (N'role_pedestal_customer', N'UPDATE', N'Cart'),
    (N'role_pedestal_customer', N'UPDATE', N'CartDetail'),
    (N'role_pedestal_customer', N'UPDATE', N'PaymentCard'),
    (N'role_pedestal_customer', N'UPDATE', N'UserClothes'),
    (N'role_pedestal_customer', N'UPDATE', N'Outfit'),
    (N'role_pedestal_customer', N'DELETE', N'CartDetail'),
    (N'role_pedestal_customer', N'DELETE', N'Outfit_has_UserClothes'),
    (N'role_pedestal_staff', N'SELECT', N'ClotheType'),
    (N'role_pedestal_staff', N'SELECT', N'Clothe'),
    (N'role_pedestal_staff', N'SELECT', N'Size'),
    (N'role_pedestal_staff', N'SELECT', N'Color'),
    (N'role_pedestal_staff', N'SELECT', N'ClotheVariant'),
    (N'role_pedestal_staff', N'SELECT', N'Store'),
    (N'role_pedestal_staff', N'SELECT', N'Rack'),
    (N'role_pedestal_staff', N'SELECT', N'Cubicle'),
    (N'role_pedestal_staff', N'SELECT', N'ClothesInCubicle'),
    (N'role_pedestal_staff', N'SELECT', N'Taxes'),
    (N'role_pedestal_staff', N'SELECT', N'Discounts'),
    (N'role_pedestal_staff', N'SELECT', N'DiscountTarget'),
    (N'role_pedestal_staff', N'SELECT', N'Coupons'),
    (N'role_pedestal_staff', N'SELECT', N'PaymentMethod'),
    (N'role_pedestal_staff', N'SELECT', N'Person'),
    (N'role_pedestal_staff', N'SELECT', N'Phones'),
    (N'role_pedestal_staff', N'SELECT', N'Directions'),
    (N'role_pedestal_staff', N'SELECT', N'Bill'),
    (N'role_pedestal_staff', N'SELECT', N'BillDetails'),
    (N'role_pedestal_staff', N'SELECT', N'AppliedTaxes'),
    (N'role_pedestal_staff', N'SELECT', N'AppliedDiscounts'),
    (N'role_pedestal_staff', N'SELECT', N'Bill_has_Coupons'),
    (N'role_pedestal_staff', N'SELECT', N'Bill_has_PaymentMethod'),
    (N'role_pedestal_staff', N'INSERT', N'Person'),
    (N'role_pedestal_staff', N'INSERT', N'Phones'),
    (N'role_pedestal_staff', N'INSERT', N'Directions'),
    (N'role_pedestal_staff', N'INSERT', N'Bill'),
    (N'role_pedestal_staff', N'INSERT', N'BillDetails'),
    (N'role_pedestal_staff', N'INSERT', N'AppliedTaxes'),
    (N'role_pedestal_staff', N'INSERT', N'AppliedDiscounts'),
    (N'role_pedestal_staff', N'INSERT', N'Bill_has_Coupons'),
    (N'role_pedestal_staff', N'INSERT', N'Bill_has_PaymentMethod'),
    (N'role_pedestal_staff', N'INSERT', N'StockMovement'),
    (N'role_pedestal_staff', N'UPDATE', N'Person'),
    (N'role_pedestal_staff', N'UPDATE', N'Phones'),
    (N'role_pedestal_staff', N'UPDATE', N'Directions'),
    (N'role_pedestal_staff', N'UPDATE', N'ClothesInCubicle'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'StockMovement'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'Batch'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'PurchaseOrder'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'PurchaseOrderDetail'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'Supplier'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'LegalEntity'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'Expense'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'ExpenseCategory'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'Payroll'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'Employee'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'PositionHistorial'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'Position'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'WorkArea'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'Rack'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'Cubicle'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'ClothesInCubicle'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'Batch'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'PurchaseOrder'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'PurchaseOrderDetail'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'Expense'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'Rack'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'Cubicle'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'Batch'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'PurchaseOrder'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'PurchaseOrderDetail'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'Expense'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'Bill'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'StockMovement'),
    (N'role_pedestal_area_manager', N'INSERT', N'Employee'),
    (N'role_pedestal_area_manager', N'INSERT', N'PositionHistorial'),
    (N'role_pedestal_area_manager', N'INSERT', N'Payroll'),
    (N'role_pedestal_area_manager', N'INSERT', N'Supplier'),
    (N'role_pedestal_area_manager', N'INSERT', N'LegalEntity'),
    (N'role_pedestal_area_manager', N'INSERT', N'ExpenseCategory'),
    (N'role_pedestal_area_manager', N'INSERT', N'Discounts'),
    (N'role_pedestal_area_manager', N'INSERT', N'DiscountTarget'),
    (N'role_pedestal_area_manager', N'INSERT', N'Coupons'),
    (N'role_pedestal_area_manager', N'UPDATE', N'Store'),
    (N'role_pedestal_area_manager', N'UPDATE', N'Employee'),
    (N'role_pedestal_area_manager', N'UPDATE', N'PositionHistorial'),
    (N'role_pedestal_area_manager', N'UPDATE', N'Payroll'),
    (N'role_pedestal_area_manager', N'UPDATE', N'Supplier'),
    (N'role_pedestal_area_manager', N'UPDATE', N'LegalEntity'),
    (N'role_pedestal_area_manager', N'UPDATE', N'ExpenseCategory'),
    (N'role_pedestal_area_manager', N'UPDATE', N'Discounts'),
    (N'role_pedestal_area_manager', N'UPDATE', N'DiscountTarget'),
    (N'role_pedestal_area_manager', N'UPDATE', N'Coupons'),
    (N'role_pedestal_national_manager', N'SELECT', N'Role'),
    (N'role_pedestal_national_manager', N'SELECT', N'Permission'),
    (N'role_pedestal_national_manager', N'SELECT', N'RolePermission'),
    (N'role_pedestal_national_manager', N'SELECT', N'AuditLog'),
    (N'role_pedestal_national_manager', N'INSERT', N'Store'),
    (N'role_pedestal_national_manager', N'INSERT', N'WorkArea'),
    (N'role_pedestal_national_manager', N'INSERT', N'Position'),
    (N'role_pedestal_national_manager', N'INSERT', N'Taxes'),
    (N'role_pedestal_national_manager', N'INSERT', N'PaymentMethod'),
    (N'role_pedestal_national_manager', N'INSERT', N'ClotheType'),
    (N'role_pedestal_national_manager', N'INSERT', N'Clothe'),
    (N'role_pedestal_national_manager', N'INSERT', N'Size'),
    (N'role_pedestal_national_manager', N'INSERT', N'Color'),
    (N'role_pedestal_national_manager', N'INSERT', N'ClotheVariant'),
    (N'role_pedestal_national_manager', N'UPDATE', N'WorkArea'),
    (N'role_pedestal_national_manager', N'UPDATE', N'Position'),
    (N'role_pedestal_national_manager', N'UPDATE', N'Taxes'),
    (N'role_pedestal_national_manager', N'UPDATE', N'PaymentMethod'),
    (N'role_pedestal_national_manager', N'UPDATE', N'ClotheType'),
    (N'role_pedestal_national_manager', N'UPDATE', N'Clothe'),
    (N'role_pedestal_national_manager', N'UPDATE', N'Size'),
    (N'role_pedestal_national_manager', N'UPDATE', N'Color'),
    (N'role_pedestal_national_manager', N'UPDATE', N'ClotheVariant'),
    (N'role_pedestal_staff', N'SELECT', N'CashRegister'),
    (N'role_pedestal_staff', N'SELECT', N'CashShift'),
    (N'role_pedestal_staff', N'INSERT', N'CashShift'),
    (N'role_pedestal_staff', N'UPDATE', N'CashShift'),
    (N'role_pedestal_staff', N'SELECT', N'Shipment'),
    (N'role_pedestal_customer', N'SELECT', N'Shipment'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'CashRegister'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'CashRegister'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'Shipment'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'Shipment'),
    (N'role_pedestal_national_manager', N'SELECT', N'AccountRole'),
    (N'role_pedestal_national_manager', N'INSERT', N'AccountRole'),
    (N'role_pedestal_national_manager', N'UPDATE', N'AccountRole'),
    (N'role_pedestal_staff', N'SELECT', N'Nation'),
    (N'role_pedestal_staff', N'SELECT', N'Attendance'),
    (N'role_pedestal_staff', N'INSERT', N'Attendance'),
    (N'role_pedestal_staff', N'UPDATE', N'Attendance'),
    (N'role_pedestal_staff', N'SELECT', N'StockTransferRequest'),
    (N'role_pedestal_staff', N'INSERT', N'StockTransferRequest'),
    (N'role_pedestal_staff', N'UPDATE', N'StockTransferRequest'),
    (N'role_pedestal_staff', N'SELECT', N'StoreSupplier'),
    (N'role_pedestal_staff', N'SELECT', N'UserCoupon'),
    (N'role_pedestal_customer', N'SELECT', N'Nation'),
    (N'role_pedestal_customer', N'SELECT', N'UserCoupon'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'StoreSupplier'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'StoreSupplier'),
    (N'role_pedestal_area_manager', N'INSERT', N'StoreSupplier'),
    (N'role_pedestal_area_manager', N'UPDATE', N'StoreSupplier'),
    (N'role_pedestal_staff', N'SELECT', N'StoreClothe'),
    (N'role_pedestal_staff', N'SELECT', N'SupplierClothe'),
    (N'role_pedestal_store_supervisor', N'SELECT', N'StoreClothe'),
    (N'role_pedestal_store_supervisor', N'INSERT', N'StoreClothe'),
    (N'role_pedestal_store_supervisor', N'UPDATE', N'StoreClothe'),
    (N'role_pedestal_area_manager', N'SELECT', N'StoreClothe'),
    (N'role_pedestal_area_manager', N'INSERT', N'StoreClothe'),
    (N'role_pedestal_area_manager', N'UPDATE', N'StoreClothe'),
    (N'role_pedestal_national_manager', N'SELECT', N'StoreClothe'),
    (N'role_pedestal_national_manager', N'INSERT', N'StoreClothe'),
    (N'role_pedestal_national_manager', N'UPDATE', N'StoreClothe'),
    (N'role_pedestal_area_manager', N'SELECT', N'SupplierClothe'),
    (N'role_pedestal_area_manager', N'INSERT', N'SupplierClothe'),
    (N'role_pedestal_area_manager', N'UPDATE', N'SupplierClothe'),
    (N'role_pedestal_national_manager', N'SELECT', N'SupplierClothe'),
    (N'role_pedestal_national_manager', N'INSERT', N'SupplierClothe'),
    (N'role_pedestal_national_manager', N'UPDATE', N'SupplierClothe');

DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql += N'GRANT ' + PermissionName + N' ON dbo.' + QUOTENAME(ObjectName) + N' TO ' + QUOTENAME(RoleName) + N';' + NCHAR(10)
FROM #Grants;
EXEC sys.sp_executesql @sql;
DROP TABLE #Grants;
GO

-- Login de la aplicación que usa la cadena de conexión del servidor.
USE master;
GO
IF NOT EXISTS (SELECT 1 FROM sys.sql_logins WHERE name = N'pedestal_app')
BEGIN
    CREATE LOGIN [pedestal_app] WITH PASSWORD = N'PedestalSa2026', CHECK_POLICY = OFF;
END
ELSE
BEGIN
    ALTER LOGIN [pedestal_app] WITH PASSWORD = N'PedestalSa2026';
END
GO

USE Pedestal_eCloset;
GO
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'pedestal_app')
BEGIN
    CREATE USER [pedestal_app] FOR LOGIN [pedestal_app];
END
GO
IF NOT EXISTS (
    SELECT 1
    FROM sys.database_role_members rm
    JOIN sys.database_principals r ON r.principal_id = rm.role_principal_id
    JOIN sys.database_principals u ON u.principal_id = rm.member_principal_id
    WHERE r.name = N'db_datareader' AND u.name = N'pedestal_app')
BEGIN
    ALTER ROLE db_datareader ADD MEMBER [pedestal_app];
END
GO
IF NOT EXISTS (
    SELECT 1
    FROM sys.database_role_members rm
    JOIN sys.database_principals r ON r.principal_id = rm.role_principal_id
    JOIN sys.database_principals u ON u.principal_id = rm.member_principal_id
    WHERE r.name = N'db_datawriter' AND u.name = N'pedestal_app')
BEGIN
    ALTER ROLE db_datawriter ADD MEMBER [pedestal_app];
END
GO
GRANT EXECUTE TO [pedestal_app];
GO

