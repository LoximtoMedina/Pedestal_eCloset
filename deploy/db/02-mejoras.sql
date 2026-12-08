/* ============================================================================
   PEDESTAL - USUARIO DE LA APLICACIÓN Y PERMISOS DE ROLES
   Se ejecuta después de Pedestal_eCloset.sql durante el arranque del contenedor.
   El esquema y los datos ya están en el script único.
   Variables de sqlcmd: AppUser y AppPassword (las pasa docker compose).
   ============================================================================ */
SET NOCOUNT ON;
GO

/* 1) Login de la aplicación (no se usa "sa" para el API). */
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

/* 2) Permisos de la aplicación en bases ya existentes.
      En una base nueva el script único ya los deja; este bloque es idempotente. */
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

PRINT 'Usuario de la aplicación y permisos listos.';
GO
