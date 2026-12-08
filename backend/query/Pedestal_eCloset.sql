/* ============================================================================
   PEDESTAL - Script de base de datos (SQL Server)
   Modelo B2C omnicanal: ERP de tiendas + tienda virtual + closet (base).

   Orden del script (se puede ejecutar completo, incluso más de una vez):
     1. Crear la base de datos si no existe
     2. Usar la base de datos
     3. Crear las tablas si no existen (con sus índices)
     4. Crear los roles (roles de SQL Server y permisos sobre las tablas)
     5. Insertar los datos si no existen
     6. Crear las vistas (con los permisos sobre las vistas)
     7. Crear las funciones escalares
     8. Crear los procedimientos almacenados

   Funciones y procedimientos son los objetos que consume el aplicativo
   (Pedestal.Api los invoca desde sus servicios).

   Estándar de nombres:
   - Tablas y campos en inglés, PascalCase; comentarios en español.
   - Clave primaria: Id (IDENTITY). Clave foránea: <Tabla>_Id.
   - Constraints con nombre: PK_ (primaria), FK_ (foránea), UQ_ (único), CK_ (check), DF_ (default).
   - Índices: IX_ (normal) y UX_ (único). Vistas: vw_. Roles de SQL Server: role_pedestal_.
   - Dinero = DECIMAL(18,2). Texto = NVARCHAR. Fechas con hora = DATETIME2.
   - RegistrationDate = fecha de creación; UpdatedAt la llena el backend.
   - Active = borrado lógico (no se eliminan filas con historial).
   - Todos los campos indican NULL / NOT NULL y llevan comentario.
   ============================================================================ */

/* ============================================================================
   REINICIO OPCIONAL DE LA BASE DE DEMOSTRACIÓN
   ----------------------------------------------------------------------------
   El script es idempotente: cada bloque solo inserta si su tabla está vacía.
   Si querés volver a sembrar todo (por ejemplo después de cambiar este archivo)
   sin rehacer el contenedor, descomentá SOLO este bloque, ejecutalo primero y
   después corré el resto del script.

   OJO: borra la base Pedestal_eCloset completa con todos sus datos. Solo aplica
   a la base de demostración; nunca lo corras contra datos reales.

USE master;
GO
IF DB_ID(N'Pedestal_eCloset') IS NOT NULL
BEGIN
    ALTER DATABASE Pedestal_eCloset SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE Pedestal_eCloset;
END
GO
   ============================================================================ */

SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

-- =============================
-- 1. Crear la base de datos si no existe
-- =============================
IF DB_ID(N'Pedestal_eCloset') IS NULL
BEGIN
    CREATE DATABASE Pedestal_eCloset;
END
GO

-- =============================
-- 2. Usar la base de datos
-- =============================
USE Pedestal_eCloset;
GO


/* ----------------------------------------------------------------------------
   Pedestal - Tablas, índices y restricciones (DDL)
   Se ejecuta sobre la base Pedestal_eCloset; el orden completo está en
   Ejecutar_Todo.sql y en el script único Pedestal_eCloset.sql.
   ---------------------------------------------------------------------------- */

-- =============================
-- 3. Crear las tablas si no existen
-- =============================

-- Gestión de entidades
-- Person: tabla base de toda persona natural (cliente, usuario web, empleado, proveedor natural).
IF OBJECT_ID(N'dbo.Person', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Person (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        DocumentId        NVARCHAR(30) NULL,                                                  -- Documento de identidad (único si existe)
        FirstName         NVARCHAR(45) NOT NULL,                                              -- Primer nombre
        MiddleName        NVARCHAR(45) NULL,                                                  -- Segundo nombre
        FirstSurname      NVARCHAR(45) NOT NULL,                                              -- Primer apellido
        SecondSurname     NVARCHAR(45) NULL,                                                  -- Segundo apellido
        Email             NVARCHAR(100) NULL,                                                 -- Correo (único si existe)
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Person_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_Person_Active DEFAULT 1,                 -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Person PRIMARY KEY (Id),
        CONSTRAINT CK_Person_Email CHECK (Email IS NULL OR Email LIKE '%_@_%._%')
    );
END
GO

-- LegalEntity: persona jurídica (empresa). Antes llamada ArtificialPerson.
IF OBJECT_ID(N'dbo.LegalEntity', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LegalEntity (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        BusinessName      NVARCHAR(100) NOT NULL,                                             -- Razón social
        TradeName         NVARCHAR(100) NULL,                                                 -- Nombre comercial
        TaxId             NVARCHAR(30) NULL,                                                  -- RTN / identificación fiscal (único si existe)
        Email             NVARCHAR(100) NULL,                                                 -- Correo de contacto
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_LegalEntity_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_LegalEntity_Active DEFAULT 1,            -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_LegalEntity PRIMARY KEY (Id)
    );
END
GO

-- Phones: teléfonos de una persona natural O de una empresa (exactamente uno de los dos).
IF OBJECT_ID(N'dbo.Phones', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Phones (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Phone             NVARCHAR(20) NOT NULL,                                              -- Número de teléfono
        Person_Id         INT NULL,                                                           -- Dueño persona natural (NULL si es empresa) → FK a Person.Id
        LegalEntity_Id    INT NULL,                                                           -- Dueño empresa (NULL si es persona) → FK a LegalEntity.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Phones_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Phones_Active DEFAULT 1,                 -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Phones PRIMARY KEY (Id),
        CONSTRAINT FK_Phones_Person FOREIGN KEY (Person_Id) REFERENCES dbo.Person (Id),
        CONSTRAINT FK_Phones_LegalEntity FOREIGN KEY (LegalEntity_Id) REFERENCES dbo.LegalEntity (Id),
        CONSTRAINT CK_Phones_Owner CHECK (
            (Person_Id IS NOT NULL AND LegalEntity_Id IS NULL) OR
            (Person_Id IS NULL AND LegalEntity_Id IS NOT NULL))
    );
END
GO

-- Directions: direcciones de personas o empresas. Sirven también como direcciones de envío.
IF OBJECT_ID(N'dbo.Directions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Directions (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Direction         NVARCHAR(200) NOT NULL,                                             -- Dirección completa
        City              NVARCHAR(60) NULL,                                                  -- Ciudad
        DirectionType     NVARCHAR(10) NOT NULL CONSTRAINT DF_Directions_DirectionType DEFAULT 'HOME', -- HOME / WORK / SHIPPING / OTHER
        IsDefault         BIT NOT NULL CONSTRAINT DF_Directions_IsDefault DEFAULT 0,          -- 1 = dirección de envío predeterminada
        Person_Id         INT NULL,                                                           -- Dueño persona natural (NULL si es empresa) → FK a Person.Id
        LegalEntity_Id    INT NULL,                                                           -- Dueño empresa (NULL si es persona) → FK a LegalEntity.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Directions_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Directions_Active DEFAULT 1,             -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Directions PRIMARY KEY (Id),
        CONSTRAINT FK_Directions_Person FOREIGN KEY (Person_Id) REFERENCES dbo.Person (Id),
        CONSTRAINT FK_Directions_LegalEntity FOREIGN KEY (LegalEntity_Id) REFERENCES dbo.LegalEntity (Id),
        CONSTRAINT CK_Directions_Type CHECK (DirectionType IN ('HOME','WORK','SHIPPING','OTHER')),
        CONSTRAINT CK_Directions_Owner CHECK (
            (Person_Id IS NOT NULL AND LegalEntity_Id IS NULL) OR
            (Person_Id IS NULL AND LegalEntity_Id IS NOT NULL))
    );
END
GO

-- Supplier: proveedor, persona natural (N) o jurídica (J); solo una de las dos referencias.
IF OBJECT_ID(N'dbo.Supplier', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Supplier (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        SupplierType      CHAR(1) NOT NULL,                                                   -- N = persona natural, J = persona jurídica
        Person_Id         INT NULL,                                                           -- Proveedor persona natural (solo si tipo N) → FK a Person.Id
        LegalEntity_Id    INT NULL,                                                           -- Proveedor empresa (solo si tipo J) → FK a LegalEntity.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Supplier_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_Supplier_Active DEFAULT 1,               -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Supplier PRIMARY KEY (Id),
        CONSTRAINT FK_Supplier_Person FOREIGN KEY (Person_Id) REFERENCES dbo.Person (Id),
        CONSTRAINT FK_Supplier_LegalEntity FOREIGN KEY (LegalEntity_Id) REFERENCES dbo.LegalEntity (Id),
        CONSTRAINT CK_Supplier_Type CHECK (
            (SupplierType = 'N' AND Person_Id IS NOT NULL AND LegalEntity_Id IS NULL) OR
            (SupplierType = 'J' AND LegalEntity_Id IS NOT NULL AND Person_Id IS NULL))
    );
END
GO

-- Gestión de seguridad
-- Role: rol GENÉRICO según el nivel del organigrama (no depende de cuántos cargos tenga la empresa).
-- HierarchyLevel: 1 = más alto (dueño) ... 5 = personal de tienda; 9 = cliente (externo a la jerarquía).
-- ScopeType: SELF = solo lo propio, STORE = su tienda, AREA = las tiendas de su área, GLOBAL = todo.
IF OBJECT_ID(N'dbo.Role', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Role (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(45) NOT NULL,                                              -- Nombre del rol genérico (único)
        Description       NVARCHAR(200) NULL,                                                 -- Qué puede hacer este rol
        HierarchyLevel    INT NOT NULL,                                                       -- 1 = más alto (dueño) … 5 = personal de tienda; 9 = cliente
        ScopeType         NVARCHAR(10) NOT NULL,                                              -- Alcance de datos: SELF / STORE / AREA / GLOBAL
        Active            BIT NOT NULL CONSTRAINT DF_Role_Active DEFAULT 1,                   -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Role PRIMARY KEY (Id),
        CONSTRAINT UQ_Role_Name UNIQUE (Name),
        CONSTRAINT CK_Role_Level CHECK (HierarchyLevel BETWEEN 1 AND 9),
        CONSTRAINT CK_Role_Scope CHECK (ScopeType IN ('SELF','STORE','AREA','GLOBAL'))
    );
END
GO

-- Permission: acción posible sobre un módulo (ej. sales.create).
IF OBJECT_ID(N'dbo.Permission', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Permission (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Code              NVARCHAR(60) NOT NULL,                                              -- Código único, ej. sales.create
        Module            NVARCHAR(30) NOT NULL,                                              -- Módulo del sistema
        ActionType        NVARCHAR(10) NOT NULL,                                              -- create / read / update / delete
        CONSTRAINT PK_Permission PRIMARY KEY (Id),
        CONSTRAINT UQ_Permission_Code UNIQUE (Code),
        CONSTRAINT CK_Permission_Action CHECK (ActionType IN ('create','read','update','delete'))
    );
END
GO

-- RolePermission: permisos que tiene cada rol (N:M).
IF OBJECT_ID(N'dbo.RolePermission', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RolePermission (
        Role_Id           INT NOT NULL,                                                       -- Rol → FK a Role.Id
        Permission_Id     INT NOT NULL,                                                       -- Permiso → FK a Permission.Id
        CONSTRAINT PK_RolePermission PRIMARY KEY (Role_Id, Permission_Id),
        CONSTRAINT FK_RolePermission_Role FOREIGN KEY (Role_Id) REFERENCES dbo.Role (Id) ON DELETE CASCADE,
        CONSTRAINT FK_RolePermission_Permission FOREIGN KEY (Permission_Id) REFERENCES dbo.Permission (Id) ON DELETE CASCADE
    );
END
GO

-- Account: credenciales de inicio de sesión. Una persona tiene como máximo una cuenta.
-- Los roles de la cuenta están en AccountRole (Customer al registrarse en la web; el del cargo al contratar).
IF OBJECT_ID(N'dbo.Account', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Account (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Person_Id         INT NOT NULL,                                                       -- Persona dueña de la cuenta (1:1) → FK a Person.Id
        Username          NVARCHAR(60) NOT NULL,                                              -- Nombre de usuario (único)
        PasswordHash      NVARCHAR(255) NOT NULL,                                             -- Hash de la contraseña (nunca texto plano)
        IsLocked          BIT NOT NULL CONSTRAINT DF_Account_IsLocked DEFAULT 0,              -- 1 = cuenta bloqueada
        FailedAttempts    INT NOT NULL CONSTRAINT DF_Account_FailedAttempts DEFAULT 0,        -- Intentos fallidos consecutivos
        LastLoginDate     DATETIME2 NULL,                                                     -- Último inicio de sesión
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Account_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_Account_Active DEFAULT 1,                -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Account PRIMARY KEY (Id),
        CONSTRAINT UQ_Account_Person UNIQUE (Person_Id),
        CONSTRAINT UQ_Account_Username UNIQUE (Username),
        CONSTRAINT FK_Account_Person FOREIGN KEY (Person_Id) REFERENCES dbo.Person (Id),
        CONSTRAINT CK_Account_Failed CHECK (FailedAttempts >= 0)
    );
END
GO

-- AccountRole: roles asignados a una cuenta (N:M). Una persona puede ser Customer y Staff a la vez.
-- Al registrarse en la web el backend inserta el rol Customer; al contratar, el rol del cargo (Position.Role_Id).
IF OBJECT_ID(N'dbo.AccountRole', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AccountRole (
        Account_Id        INT NOT NULL,                                                       -- Cuenta → FK a Account.Id
        Role_Id           INT NOT NULL,                                                       -- Rol asignado a la cuenta → FK a Role.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_AccountRole_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        CONSTRAINT PK_AccountRole PRIMARY KEY (Account_Id, Role_Id),
        CONSTRAINT FK_AccountRole_Account FOREIGN KEY (Account_Id) REFERENCES dbo.Account (Id),
        CONSTRAINT FK_AccountRole_Role FOREIGN KEY (Role_Id) REFERENCES dbo.Role (Id)
    );
END
GO

-- AuditLog: quién cambió qué y cuándo. Lo escribe el backend en cada INSERT/UPDATE/DELETE.
IF OBJECT_ID(N'dbo.AuditLog', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AuditLog (
        Id                BIGINT IDENTITY(1,1) NOT NULL,                                      -- Clave primaria autoincremental
        Account_Id        INT NULL,                                                           -- Quién hizo el cambio (NULL = sistema) → FK a Account.Id
        TableName         NVARCHAR(60) NOT NULL,                                              -- Tabla afectada
        RecordId          NVARCHAR(50) NOT NULL,                                              -- Id del registro afectado
        ActionType        NVARCHAR(10) NOT NULL,                                              -- INSERT / UPDATE / DELETE / LOGIN
        OldValues         NVARCHAR(MAX) NULL,                                                 -- JSON con los valores anteriores
        NewValues         NVARCHAR(MAX) NULL,                                                 -- JSON con los valores nuevos
        AuditDate         DATETIME2 NOT NULL CONSTRAINT DF_AuditLog_AuditDate DEFAULT SYSUTCDATETIME(), -- Fecha y hora del evento
        CONSTRAINT PK_AuditLog PRIMARY KEY (Id),
        CONSTRAINT FK_AuditLog_Account FOREIGN KEY (Account_Id) REFERENCES dbo.Account (Id),
        CONSTRAINT CK_AuditLog_Action CHECK (ActionType IN ('INSERT','UPDATE','DELETE','LOGIN'))
    );
END
GO

-- [User]: perfil de tienda virtual. Todo User es Person; no toda Person es User.
-- (USER es palabra reservada en T-SQL: siempre escribir dbo.[User]).
IF OBJECT_ID(N'dbo.[User]', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.[User] (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Person_Id         INT NOT NULL,                                                       -- Persona que tiene cuenta web (1:1) → FK a Person.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_User_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_User_Active DEFAULT 1,                   -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_User PRIMARY KEY (Id),
        CONSTRAINT UQ_User_Person UNIQUE (Person_Id),
        CONSTRAINT FK_User_Person FOREIGN KEY (Person_Id) REFERENCES dbo.Person (Id)
    );
END
GO

-- Gestión de organización
-- Nation: país donde opera la empresa. Un nation agrupa áreas y tiene un jefe nacional.
IF OBJECT_ID(N'dbo.Nation', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Nation (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(60) NOT NULL,                                              -- Nombre del país (único)
        IsoCode           CHAR(3) NULL,                                                       -- Código ISO 3166-1 alfa-3 (ej. HND)
        CurrencyCode      CHAR(3) NULL,                                                       -- Moneda del país (ej. HNL)
        Description       NVARCHAR(200) NULL,                                                 -- Descripción
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Nation_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_Nation_Active DEFAULT 1,                 -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Nation PRIMARY KEY (Id),
        CONSTRAINT UQ_Nation_Name UNIQUE (Name)
    );
END
GO

-- WorkArea: sector que agrupa varias tiendas y tiene un jefe de área. Pertenece a un nation.
IF OBJECT_ID(N'dbo.WorkArea', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkArea (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(45) NOT NULL,                                              -- Nombre del área o sector (único)
        Nation_Id         INT NOT NULL,                                                       -- País al que pertenece → FK a Nation.Id
        Description       NVARCHAR(200) NULL,                                                 -- Descripción del área
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_WorkArea_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_WorkArea_Active DEFAULT 1,               -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_WorkArea PRIMARY KEY (Id),
        CONSTRAINT UQ_WorkArea_Name UNIQUE (Name),
        CONSTRAINT FK_WorkArea_Nation FOREIGN KEY (Nation_Id) REFERENCES dbo.Nation (Id)
    );
END
GO

-- Bases creadas antes de existir Nation: se agrega la columna y se enlaza al país por defecto.
IF COL_LENGTH(N'dbo.WorkArea', N'Nation_Id') IS NULL
BEGIN
    ALTER TABLE dbo.WorkArea ADD Nation_Id INT NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Nation)
BEGIN
    INSERT INTO dbo.Nation (Name, IsoCode, CurrencyCode, Description)
    VALUES (N'Honduras', N'HND', N'HNL', N'País donde opera la empresa');
END
GO

UPDATE dbo.WorkArea SET Nation_Id = (SELECT MIN(Id) FROM dbo.Nation) WHERE Nation_Id IS NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_WorkArea_Nation')
BEGIN
    ALTER TABLE dbo.WorkArea ADD CONSTRAINT FK_WorkArea_Nation FOREIGN KEY (Nation_Id) REFERENCES dbo.Nation (Id);
END
GO

-- Store: tienda. StoreType distingue sucursal física, bodega y tienda virtual.
-- Toda tienda pertenece a un área (la tienda virtual también, ej. área "Central").
IF OBJECT_ID(N'dbo.Store', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Store (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(60) NOT NULL,                                              -- Nombre de la tienda (único)
        Direction         NVARCHAR(200) NULL,                                                 -- Dirección física
        StoreType         NVARCHAR(10) NOT NULL CONSTRAINT DF_Store_StoreType DEFAULT 'PHYSICAL', -- PHYSICAL / WAREHOUSE / VIRTUAL
        WorkArea_Id       INT NOT NULL,                                                       -- Área a la que pertenece → FK a WorkArea.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Store_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_Store_Active DEFAULT 1,                  -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Store PRIMARY KEY (Id),
        CONSTRAINT UQ_Store_Name UNIQUE (Name),
        CONSTRAINT FK_Store_WorkArea FOREIGN KEY (WorkArea_Id) REFERENCES dbo.WorkArea (Id),
        CONSTRAINT CK_Store_Type CHECK (StoreType IN ('PHYSICAL','WAREHOUSE','VIRTUAL'))
    );
END
GO

-- Position: cargo. Cada cargo lleva un rol, así el permiso sale del puesto activo.
IF OBJECT_ID(N'dbo.Position', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Position (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(45) NOT NULL,                                              -- Nombre del cargo (único)
        Description       NVARCHAR(200) NULL,                                                 -- Descripción del cargo
        Role_Id           INT NOT NULL,                                                       -- Rol genérico que otorga este cargo → FK a Role.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Position_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Position_Active DEFAULT 1,               -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Position PRIMARY KEY (Id),
        CONSTRAINT UQ_Position_Name UNIQUE (Name),
        CONSTRAINT FK_Position_Role FOREIGN KEY (Role_Id) REFERENCES dbo.Role (Id)
    );
END
GO

-- Employee: empleado (siempre es una Person). Salary = salario vigente.
IF OBJECT_ID(N'dbo.Employee', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Employee (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Person_Id         INT NOT NULL,                                                       -- Persona empleada (1:1) → FK a Person.Id
        HireDate          DATE NOT NULL CONSTRAINT DF_Employee_HireDate DEFAULT CAST(SYSUTCDATETIME() AS DATE), -- Fecha de contratación
        Salary            DECIMAL(18,2) NOT NULL,                                             -- Salario vigente
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Employee_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_Employee_Active DEFAULT 1,               -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Employee PRIMARY KEY (Id),
        CONSTRAINT UQ_Employee_Person UNIQUE (Person_Id),
        CONSTRAINT FK_Employee_Person FOREIGN KEY (Person_Id) REFERENCES dbo.Person (Id),
        CONSTRAINT CK_Employee_Salary CHECK (Salary >= 0)
    );
END
GO

-- PositionHistorial: historial laboral. LastDate NULL = asignación vigente.
-- Cajero/Supervisor: Store_Id obligatorio. Jefe de área: WorkArea_Id (Store_Id puede ser NULL).
-- Salary guarda el salario de ese período (así no se pierde el historial al subir sueldos).
IF OBJECT_ID(N'dbo.PositionHistorial', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PositionHistorial (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Employee_Id       INT NOT NULL,                                                       -- Empleado → FK a Employee.Id
        Position_Id       INT NOT NULL,                                                       -- Cargo → FK a Position.Id
        Store_Id          INT NULL,                                                           -- Tienda asignada (NULL si es jefe de área) → FK a Store.Id
        WorkArea_Id       INT NULL,                                                           -- Área asignada (jefes de área) → FK a WorkArea.Id
        FirstDate         DATE NOT NULL,                                                      -- Inicio de la asignación
        LastDate          DATE NULL,                                                          -- Fin (NULL = asignación vigente)
        Salary            DECIMAL(18,2) NOT NULL,                                             -- Salario durante este período
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_PositionHistorial_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_PositionHistorial_Active DEFAULT 1,      -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_PositionHistorial PRIMARY KEY (Id),
        CONSTRAINT FK_PositionHistorial_Employee FOREIGN KEY (Employee_Id) REFERENCES dbo.Employee (Id),
        CONSTRAINT FK_PositionHistorial_Position FOREIGN KEY (Position_Id) REFERENCES dbo.Position (Id),
        CONSTRAINT FK_PositionHistorial_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_PositionHistorial_WorkArea FOREIGN KEY (WorkArea_Id) REFERENCES dbo.WorkArea (Id),
        CONSTRAINT CK_PositionHistorial_Dates CHECK (LastDate IS NULL OR LastDate >= FirstDate),
        CONSTRAINT CK_PositionHistorial_Scope CHECK (Store_Id IS NOT NULL OR WorkArea_Id IS NOT NULL),
        CONSTRAINT CK_PositionHistorial_Salary CHECK (Salary >= 0)
    );
END
GO

-- Attendance: marcaje diario de llegada y salida. Lo registra el empleado o su jefe de tienda.
-- Una fila por empleado y día; CheckOut NULL = todavía no marcó la salida.
IF OBJECT_ID(N'dbo.Attendance', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Attendance (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Employee_Id       INT NOT NULL,                                                       -- Empleado que marca → FK a Employee.Id
        Store_Id          INT NOT NULL,                                                       -- Tienda donde trabaja ese día → FK a Store.Id
        WorkDate          DATE NOT NULL,                                                      -- Día del marcaje
        CheckIn           DATETIME2 NULL,                                                     -- Hora de llegada
        CheckOut          DATETIME2 NULL,                                                     -- Hora de salida (NULL = no ha salido)
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Attendance_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_Attendance_Active DEFAULT 1,             -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Attendance PRIMARY KEY (Id),
        CONSTRAINT UQ_Attendance_Day UNIQUE (Employee_Id, WorkDate),
        CONSTRAINT FK_Attendance_Employee FOREIGN KEY (Employee_Id) REFERENCES dbo.Employee (Id),
        CONSTRAINT FK_Attendance_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT CK_Attendance_Hours CHECK (CheckOut IS NULL OR (CheckIn IS NOT NULL AND CheckOut >= CheckIn))
    );
END
GO

-- Payroll: planilla pagada a un empleado en un período (egreso de la tienda).
IF OBJECT_ID(N'dbo.Payroll', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Payroll (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Employee_Id       INT NOT NULL,                                                       -- Empleado pagado → FK a Employee.Id
        Store_Id          INT NOT NULL,                                                       -- Tienda que absorbe el gasto → FK a Store.Id
        PeriodStart       DATE NOT NULL,                                                      -- Inicio del período
        PeriodEnd         DATE NOT NULL,                                                      -- Fin del período
        GrossAmount       DECIMAL(18,2) NOT NULL,                                             -- Costo total para la empresa
        Deductions        DECIMAL(18,2) NOT NULL CONSTRAINT DF_Payroll_Deductions DEFAULT 0,  -- Deducciones
        NetAmount         AS (GrossAmount - Deductions) PERSISTED,                            -- Calculada: GrossAmount − Deductions
        PaidDate          DATE NULL,                                                          -- Fecha de pago (NULL = pendiente)
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Payroll_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Payroll_Active DEFAULT 1,                -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Payroll PRIMARY KEY (Id),
        CONSTRAINT UQ_Payroll_Period UNIQUE (Employee_Id, PeriodStart, PeriodEnd),
        CONSTRAINT FK_Payroll_Employee FOREIGN KEY (Employee_Id) REFERENCES dbo.Employee (Id),
        CONSTRAINT FK_Payroll_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT CK_Payroll_Period CHECK (PeriodEnd >= PeriodStart),
        CONSTRAINT CK_Payroll_Amounts CHECK (GrossAmount >= 0 AND Deductions >= 0 AND Deductions <= GrossAmount)
    );
END
GO

-- StoreSupplier: proveedores habilitados en una tienda (el jefe de tienda los toma del catálogo global).
IF OBJECT_ID(N'dbo.StoreSupplier', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StoreSupplier (
        Store_Id          INT NOT NULL,                                                       -- Tienda → FK a Store.Id
        Supplier_Id       INT NOT NULL,                                                       -- Proveedor habilitado → FK a Supplier.Id
        AssignedDate      DATE NOT NULL CONSTRAINT DF_StoreSupplier_AssignedDate DEFAULT CAST(SYSUTCDATETIME() AS DATE), -- Cuándo se habilitó
        AssignedByEmployee_Id INT NULL,                                                       -- Quién lo habilitó → FK a Employee.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_StoreSupplier_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_StoreSupplier_Active DEFAULT 1,           -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_StoreSupplier PRIMARY KEY (Store_Id, Supplier_Id),
        CONSTRAINT FK_StoreSupplier_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_StoreSupplier_Supplier FOREIGN KEY (Supplier_Id) REFERENCES dbo.Supplier (Id),
        CONSTRAINT FK_StoreSupplier_Employee FOREIGN KEY (AssignedByEmployee_Id) REFERENCES dbo.Employee (Id)
    );
END
GO

-- Gestión de catálogo
-- ClotheType: categoría de prenda (camisas, pantalones...).
IF OBJECT_ID(N'dbo.ClotheType', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClotheType (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(45) NOT NULL,                                              -- Nombre del tipo (único)
        Description       NVARCHAR(200) NULL,                                                 -- Descripción del tipo
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_ClotheType_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_ClotheType_Active DEFAULT 1,             -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_ClotheType PRIMARY KEY (Id),
        CONSTRAINT UQ_ClotheType_Name UNIQUE (Name)
    );
END
GO

-- Clothe: modelo de prenda (ej. "Camisa Oxford"). El stock NO se guarda aquí sino en sus variantes.
-- ImageFileId: URL pública (o publicId) de la imagen en Cloudinary (la imagen NO se guarda en la BD).
IF OBJECT_ID(N'dbo.Clothe', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Clothe (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(60) NOT NULL,                                              -- Nombre del modelo de prenda
        ClotheType_Id     INT NOT NULL,                                                       -- Tipo de prenda → FK a ClotheType.Id
        Brand             NVARCHAR(45) NULL,                                                  -- Marca
        Description       NVARCHAR(500) NULL,                                                 -- Descripción
        BasePrice         DECIMAL(18,2) NOT NULL,                                             -- Precio base de venta
        ImageFileId       NVARCHAR(200) NULL,                                                 -- URL pública en Cloudinary (no se guarda la imagen)
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Clothe_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_Clothe_Active DEFAULT 1,                 -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Clothe PRIMARY KEY (Id),
        CONSTRAINT FK_Clothe_ClotheType FOREIGN KEY (ClotheType_Id) REFERENCES dbo.ClotheType (Id),
        CONSTRAINT CK_Clothe_Price CHECK (BasePrice >= 0)
    );
END
GO

-- StoreClothe: catálogo de modelos que vende cada tienda. Sirve para comparar
-- el catálogo registrado contra el stock real y calcular los faltantes.
IF OBJECT_ID(N'dbo.StoreClothe', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StoreClothe (
        Store_Id          INT NOT NULL,                                                       -- Tienda → FK a Store.Id
        Clothe_Id         INT NOT NULL,                                                       -- Modelo de prenda → FK a Clothe.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_StoreClothe_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_StoreClothe_Active DEFAULT 1,             -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_StoreClothe PRIMARY KEY (Store_Id, Clothe_Id),
        CONSTRAINT FK_StoreClothe_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_StoreClothe_Clothe FOREIGN KEY (Clothe_Id) REFERENCES dbo.Clothe (Id)
    );
END
GO

-- SupplierClothe: modelos que ofrece cada proveedor. La cobertura de faltantes
-- se cuenta con los proveedores habilitados en la tienda (StoreSupplier).
IF OBJECT_ID(N'dbo.SupplierClothe', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SupplierClothe (
        Supplier_Id       INT NOT NULL,                                                       -- Proveedor → FK a Supplier.Id
        Clothe_Id         INT NOT NULL,                                                       -- Modelo de prenda → FK a Clothe.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_SupplierClothe_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_SupplierClothe_Active DEFAULT 1,           -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_SupplierClothe PRIMARY KEY (Supplier_Id, Clothe_Id),
        CONSTRAINT FK_SupplierClothe_Supplier FOREIGN KEY (Supplier_Id) REFERENCES dbo.Supplier (Id),
        CONSTRAINT FK_SupplierClothe_Clothe FOREIGN KEY (Clothe_Id) REFERENCES dbo.Clothe (Id)
    );
END
GO

-- Size: catálogo de tallas (SortOrder permite mostrarlas en orden XS, S, M...).
IF OBJECT_ID(N'dbo.Size', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Size (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(10) NOT NULL,                                              -- Talla: XS, S, M… (única)
        SortOrder         INT NOT NULL CONSTRAINT DF_Size_SortOrder DEFAULT 0,                -- Orden de visualización
        Active            BIT NOT NULL CONSTRAINT DF_Size_Active DEFAULT 1,                   -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Size PRIMARY KEY (Id),
        CONSTRAINT UQ_Size_Name UNIQUE (Name)
    );
END
GO

-- Color: catálogo de colores.
IF OBJECT_ID(N'dbo.Color', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Color (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(30) NOT NULL,                                              -- Nombre del color (único)
        HexCode           CHAR(7) NULL,                                                       -- Código hexadecimal #RRGGBB
        Active            BIT NOT NULL CONSTRAINT DF_Color_Active DEFAULT 1,                  -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Color PRIMARY KEY (Id),
        CONSTRAINT UQ_Color_Name UNIQUE (Name),
        CONSTRAINT CK_Color_Hex CHECK (HexCode IS NULL OR HexCode LIKE '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]')
    );
END
GO

-- ClotheVariant: unidad real de venta e inventario = prenda + talla + color.
-- Facturas, carrito, compras, cubículos y movimientos apuntan a esta tabla.
IF OBJECT_ID(N'dbo.ClotheVariant', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClotheVariant (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Clothe_Id         INT NOT NULL,                                                       -- Modelo de prenda → FK a Clothe.Id
        Size_Id           INT NOT NULL,                                                       -- Talla → FK a Size.Id
        Color_Id          INT NOT NULL,                                                       -- Color → FK a Color.Id
        Sku               NVARCHAR(40) NOT NULL,                                              -- Código único de la variante
        PriceOverride     DECIMAL(18,2) NULL,                                                 -- Precio propio (NULL = usa BasePrice)
        MinStock          INT NOT NULL CONSTRAINT DF_ClotheVariant_MinStock DEFAULT 0,        -- Stock mínimo para la alerta de stock bajo
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_ClotheVariant_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_ClotheVariant_Active DEFAULT 1,          -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_ClotheVariant PRIMARY KEY (Id),
        CONSTRAINT UQ_ClotheVariant_Sku UNIQUE (Sku),
        CONSTRAINT UQ_ClotheVariant_Combo UNIQUE (Clothe_Id, Size_Id, Color_Id),
        CONSTRAINT FK_ClotheVariant_Clothe FOREIGN KEY (Clothe_Id) REFERENCES dbo.Clothe (Id),
        CONSTRAINT FK_ClotheVariant_Size FOREIGN KEY (Size_Id) REFERENCES dbo.Size (Id),
        CONSTRAINT FK_ClotheVariant_Color FOREIGN KEY (Color_Id) REFERENCES dbo.Color (Id),
        CONSTRAINT CK_ClotheVariant_Price CHECK (PriceOverride IS NULL OR PriceOverride >= 0),
        CONSTRAINT CK_ClotheVariant_MinStock CHECK (MinStock >= 0)
    );
END
GO

-- Gestión de almacén
-- Rack: estante dentro de una tienda. Zone distingue la bodega del piso de venta (POS).
IF OBJECT_ID(N'dbo.Rack', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Rack (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Store_Id          INT NOT NULL,                                                       -- Tienda → FK a Store.Id
        RackNumber        NVARCHAR(45) NOT NULL,                                              -- Código del rack (único por tienda)
        Zone              NVARCHAR(10) NOT NULL CONSTRAINT DF_Rack_Zone DEFAULT 'WAREHOUSE',  -- WAREHOUSE = bodega, POS = piso de venta
        Name              NVARCHAR(45) NULL,                                                  -- Nombre del rack
        Description       NVARCHAR(200) NULL,                                                 -- Descripción
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Rack_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Rack_Active DEFAULT 1,                   -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Rack PRIMARY KEY (Id),
        CONSTRAINT UQ_Rack_Number UNIQUE (Store_Id, RackNumber),
        CONSTRAINT FK_Rack_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT CK_Rack_Zone CHECK (Zone IN ('WAREHOUSE','POS'))
    );
END
GO

-- Cubicle: casilla dentro de un rack.
IF OBJECT_ID(N'dbo.Cubicle', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Cubicle (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Rack_Id           INT NOT NULL,                                                       -- Rack → FK a Rack.Id
        CubicleNumber     NVARCHAR(45) NOT NULL,                                              -- Código del cubículo (único por rack)
        Name              NVARCHAR(45) NULL,                                                  -- Nombre del cubículo
        Description       NVARCHAR(200) NULL,                                                 -- Descripción
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Cubicle_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Cubicle_Active DEFAULT 1,                -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Cubicle PRIMARY KEY (Id),
        CONSTRAINT UQ_Cubicle_Number UNIQUE (Rack_Id, CubicleNumber),
        CONSTRAINT FK_Cubicle_Rack FOREIGN KEY (Rack_Id) REFERENCES dbo.Rack (Id)
    );
END
GO

-- ClothesInCubicle: FUENTE DE VERDAD del stock. Cuántas unidades de cada variante hay en cada cubículo.
-- El stock de una tienda = suma de sus cubículos (ver vw_StoreStock).
IF OBJECT_ID(N'dbo.ClothesInCubicle', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClothesInCubicle (
        Cubicle_Id        INT NOT NULL,                                                       -- Cubículo → FK a Cubicle.Id
        ClotheVariant_Id  INT NOT NULL,                                                       -- Variante de prenda → FK a ClotheVariant.Id
        Quantity          INT NOT NULL CONSTRAINT DF_ClothesInCubicle_Quantity DEFAULT 0,     -- Unidades en el cubículo (stock real)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        CONSTRAINT PK_ClothesInCubicle PRIMARY KEY (Cubicle_Id, ClotheVariant_Id),
        CONSTRAINT FK_ClothesInCubicle_Cubicle FOREIGN KEY (Cubicle_Id) REFERENCES dbo.Cubicle (Id),
        CONSTRAINT FK_ClothesInCubicle_Variant FOREIGN KEY (ClotheVariant_Id) REFERENCES dbo.ClotheVariant (Id),
        CONSTRAINT CK_ClothesInCubicle_Qty CHECK (Quantity >= 0)
    );
END
GO

-- Gestión de compras
-- PurchaseOrder: orden de compra a un proveedor para una tienda. Cuenta como egreso al estar RECEIVED.
IF OBJECT_ID(N'dbo.PurchaseOrder', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PurchaseOrder (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        OrderNumber       NVARCHAR(30) NOT NULL,                                              -- Número de orden (único)
        Supplier_Id       INT NOT NULL,                                                       -- Proveedor → FK a Supplier.Id
        Store_Id          INT NOT NULL,                                                       -- Tienda que recibe y paga → FK a Store.Id
        Employee_Id       INT NULL,                                                           -- Empleado que la creó → FK a Employee.Id
        OrderDate         DATE NOT NULL CONSTRAINT DF_PurchaseOrder_OrderDate DEFAULT CAST(SYSUTCDATETIME() AS DATE), -- Fecha de la orden
        ReceivedDate      DATE NULL,                                                          -- Fecha de recepción (obligatoria si RECEIVED)
        Status            NVARCHAR(10) NOT NULL CONSTRAINT DF_PurchaseOrder_Status DEFAULT 'DRAFT', -- DRAFT / SENT / RECEIVED / CANCELLED
        Total             DECIMAL(18,2) NOT NULL CONSTRAINT DF_PurchaseOrder_Total DEFAULT 0, -- Suma de los detalles (la calcula el backend)
        Notes             NVARCHAR(300) NULL,                                                 -- Observaciones
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_PurchaseOrder_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_PurchaseOrder_Active DEFAULT 1,          -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_PurchaseOrder PRIMARY KEY (Id),
        CONSTRAINT UQ_PurchaseOrder_Number UNIQUE (OrderNumber),
        CONSTRAINT FK_PurchaseOrder_Supplier FOREIGN KEY (Supplier_Id) REFERENCES dbo.Supplier (Id),
        CONSTRAINT FK_PurchaseOrder_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_PurchaseOrder_Employee FOREIGN KEY (Employee_Id) REFERENCES dbo.Employee (Id),
        CONSTRAINT CK_PurchaseOrder_Status CHECK (Status IN ('DRAFT','SENT','RECEIVED','CANCELLED')),
        CONSTRAINT CK_PurchaseOrder_Total CHECK (Total >= 0),
        CONSTRAINT CK_PurchaseOrder_Received CHECK (Status <> 'RECEIVED' OR ReceivedDate IS NOT NULL)
    );
END
GO

-- PurchaseOrderDetail: líneas de la orden (variante, cantidad y costo unitario).
IF OBJECT_ID(N'dbo.PurchaseOrderDetail', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PurchaseOrderDetail (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        PurchaseOrder_Id  INT NOT NULL,                                                       -- Orden de compra → FK a PurchaseOrder.Id
        ClotheVariant_Id  INT NOT NULL,                                                       -- Variante comprada → FK a ClotheVariant.Id
        Quantity          INT NOT NULL,                                                       -- Unidades pedidas
        UnitCost          DECIMAL(18,2) NOT NULL,                                             -- Costo por unidad
        SubTotal          AS (Quantity * UnitCost) PERSISTED,                                 -- Calculada: Quantity × UnitCost
        CONSTRAINT PK_PurchaseOrderDetail PRIMARY KEY (Id),
        CONSTRAINT UQ_PurchaseOrderDetail_Line UNIQUE (PurchaseOrder_Id, ClotheVariant_Id),
        CONSTRAINT FK_PurchaseOrderDetail_Order FOREIGN KEY (PurchaseOrder_Id) REFERENCES dbo.PurchaseOrder (Id),
        CONSTRAINT FK_PurchaseOrderDetail_Variant FOREIGN KEY (ClotheVariant_Id) REFERENCES dbo.ClotheVariant (Id),
        CONSTRAINT CK_PurchaseOrderDetail_Qty CHECK (Quantity > 0),
        CONSTRAINT CK_PurchaseOrderDetail_Cost CHECK (UnitCost >= 0)
    );
END
GO

-- Batch: lote recibido de una línea de orden. Stock = unidades del lote que aún no se han vendido/movido.
-- (Informativo: el stock real por ubicación está en ClothesInCubicle.)
IF OBJECT_ID(N'dbo.Batch', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Batch (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        BatchNumber       NVARCHAR(45) NOT NULL,                                              -- Número de lote (único)
        PurchaseOrderDetail_Id INT NOT NULL,                                                   -- Línea de orden de la que viene → FK a PurchaseOrderDetail.Id
        Quantity          INT NOT NULL,                                                       -- Unidades recibidas
        Stock             INT NOT NULL,                                                       -- Unidades restantes del lote
        ElaborationDate   DATE NULL,                                                          -- Fecha de elaboración
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Batch_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Batch_Active DEFAULT 1,                  -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Batch PRIMARY KEY (Id),
        CONSTRAINT UQ_Batch_Number UNIQUE (BatchNumber),
        CONSTRAINT FK_Batch_OrderDetail FOREIGN KEY (PurchaseOrderDetail_Id) REFERENCES dbo.PurchaseOrderDetail (Id),
        CONSTRAINT CK_Batch_Qty CHECK (Quantity > 0 AND Stock >= 0 AND Stock <= Quantity)
    );
END
GO

-- Gestión de impuestos, descuentos, cupones y pagos
-- Taxes: impuestos configurables (ej. ISV).
IF OBJECT_ID(N'dbo.Taxes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Taxes (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(45) NOT NULL,                                              -- Nombre del impuesto (único)
        Percentage        DECIMAL(5,2) NOT NULL,                                              -- Porcentaje 0–100
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Taxes_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Taxes_Active DEFAULT 1,                  -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Taxes PRIMARY KEY (Id),
        CONSTRAINT UQ_Taxes_Name UNIQUE (Name),
        CONSTRAINT CK_Taxes_Pct CHECK (Percentage BETWEEN 0 AND 100)
    );
END
GO

-- Discounts: descuento por temporada/producto con vigencia.
IF OBJECT_ID(N'dbo.Discounts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Discounts (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(60) NOT NULL,                                              -- Nombre del descuento
        StartDate         DATETIME2 NOT NULL,                                                 -- Inicio de vigencia
        FinishDate        DATETIME2 NOT NULL,                                                 -- Fin de vigencia
        Percentage        DECIMAL(5,2) NOT NULL,                                              -- Porcentaje de descuento
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Discounts_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Discounts_Active DEFAULT 1,              -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Discounts PRIMARY KEY (Id),
        CONSTRAINT CK_Discounts_Pct CHECK (Percentage > 0 AND Percentage <= 100),
        CONSTRAINT CK_Discounts_Dates CHECK (FinishDate >= StartDate)
    );
END
GO

-- DiscountTarget: a qué se aplica un descuento: una prenda O un tipo de prenda (exactamente uno).
IF OBJECT_ID(N'dbo.DiscountTarget', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DiscountTarget (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Discount_Id       INT NOT NULL,                                                       -- Descuento → FK a Discounts.Id
        Clothe_Id         INT NULL,                                                           -- Prenda a la que aplica (o NULL) → FK a Clothe.Id
        ClotheType_Id     INT NULL,                                                           -- Tipo al que aplica (o NULL) → FK a ClotheType.Id
        CONSTRAINT PK_DiscountTarget PRIMARY KEY (Id),
        CONSTRAINT FK_DiscountTarget_Discount FOREIGN KEY (Discount_Id) REFERENCES dbo.Discounts (Id),
        CONSTRAINT FK_DiscountTarget_Clothe FOREIGN KEY (Clothe_Id) REFERENCES dbo.Clothe (Id),
        CONSTRAINT FK_DiscountTarget_Type FOREIGN KEY (ClotheType_Id) REFERENCES dbo.ClotheType (Id),
        CONSTRAINT CK_DiscountTarget_One CHECK (
            (Clothe_Id IS NOT NULL AND ClotheType_Id IS NULL) OR
            (Clothe_Id IS NULL AND ClotheType_Id IS NOT NULL))
    );
END
GO

-- Coupons: cupón promocional por factura. 'P' = porcentaje, 'A' = monto fijo.
-- Validación: vigencia, MaxUses (conteo en Bill_has_Coupons) y MinPurchaseAmount.
IF OBJECT_ID(N'dbo.Coupons', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Coupons (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(60) NOT NULL,                                              -- Nombre del cupón
        Code              NVARCHAR(30) NOT NULL,                                              -- Código del cupón (único)
        DiscountKind      CHAR(1) NOT NULL,                                                   -- P = porcentaje, A = monto fijo
        Percentage        DECIMAL(5,2) NULL,                                                  -- Solo si es P
        Amount            DECIMAL(18,2) NULL,                                                 -- Solo si es A
        StartDate         DATETIME2 NOT NULL,                                                 -- Inicio de vigencia
        FinishDate        DATETIME2 NOT NULL,                                                 -- Fin de vigencia
        MaxUses           INT NULL,                                                           -- Usos máximos (NULL = ilimitado)
        MinPurchaseAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_Coupons_MinPurchaseAmount DEFAULT 0, -- Compra mínima para usarlo
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Coupons_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Coupons_Active DEFAULT 1,                -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Coupons PRIMARY KEY (Id),
        CONSTRAINT UQ_Coupons_Code UNIQUE (Code),
        CONSTRAINT CK_Coupons_Kind CHECK (
            (DiscountKind = 'P' AND Percentage > 0 AND Percentage <= 100 AND Amount IS NULL) OR
            (DiscountKind = 'A' AND Amount > 0 AND Percentage IS NULL)),
        CONSTRAINT CK_Coupons_Dates CHECK (FinishDate >= StartDate),
        CONSTRAINT CK_Coupons_Limits CHECK ((MaxUses IS NULL OR MaxUses > 0) AND MinPurchaseAmount >= 0)
    );
END
GO

-- UserCoupon: cupón asignado a un usuario web. El checkout solo ofrece los cupones que el usuario tiene.
IF OBJECT_ID(N'dbo.UserCoupon', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserCoupon (
        User_Id           INT NOT NULL,                                                       -- Usuario que recibe el cupón → FK a User.Id
        Coupons_Id        INT NOT NULL,                                                       -- Cupón asignado → FK a Coupons.Id
        AssignedAt        DATETIME2 NOT NULL CONSTRAINT DF_UserCoupon_AssignedAt DEFAULT SYSUTCDATETIME(), -- Cuándo se le asignó
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_UserCoupon_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_UserCoupon_Active DEFAULT 1,              -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_UserCoupon PRIMARY KEY (User_Id, Coupons_Id),
        CONSTRAINT FK_UserCoupon_User FOREIGN KEY (User_Id) REFERENCES dbo.[User] (Id),
        CONSTRAINT FK_UserCoupon_Coupon FOREIGN KEY (Coupons_Id) REFERENCES dbo.Coupons (Id)
    );
END
GO

-- PaymentMethod: efectivo, tarjeta de débito, tarjeta de crédito...
IF OBJECT_ID(N'dbo.PaymentMethod', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PaymentMethod (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(45) NOT NULL,                                              -- Método de pago (único)
        RequiresCard      BIT NOT NULL CONSTRAINT DF_PaymentMethod_RequiresCard DEFAULT 0,    -- 1 = exige tarjeta
        AllowedInStore    BIT NOT NULL CONSTRAINT DF_PaymentMethod_AllowedInStore DEFAULT 1,  -- 1 = disponible en tienda física
        AllowedOnline     BIT NOT NULL CONSTRAINT DF_PaymentMethod_AllowedOnline DEFAULT 0,   -- 1 = disponible en línea
        ApplyDiscounts    BIT NOT NULL CONSTRAINT DF_PaymentMethod_ApplyDiscounts DEFAULT 1,  -- 1 = permite descuentos y cupones
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_PaymentMethod_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_PaymentMethod_Active DEFAULT 1,          -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_PaymentMethod PRIMARY KEY (Id),
        CONSTRAINT UQ_PaymentMethod_Name UNIQUE (Name)
    );
END
GO

-- PaymentCard: tarjetas del usuario web. Pago SIMULADO: nunca se guarda número completo ni CVV.
IF OBJECT_ID(N'dbo.PaymentCard', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PaymentCard (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        User_Id           INT NOT NULL,                                                       -- Usuario dueño de la tarjeta → FK a User.Id
        HolderName        NVARCHAR(60) NOT NULL,                                              -- Titular
        Brand             NVARCHAR(30) NOT NULL,                                              -- Marca (Visa, Mastercard…)
        CardType          NVARCHAR(6) NOT NULL,                                               -- DEBIT / CREDIT
        Last4             CHAR(4) NOT NULL,                                                   -- Últimos 4 dígitos (nunca el número completo ni CVV)
        ExpirationDate    DATE NOT NULL,                                                      -- Fecha de vencimiento
        IsDefault         BIT NOT NULL CONSTRAINT DF_PaymentCard_IsDefault DEFAULT 0,         -- 1 = tarjeta predeterminada
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_PaymentCard_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_PaymentCard_Active DEFAULT 1,            -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_PaymentCard PRIMARY KEY (Id),
        CONSTRAINT FK_PaymentCard_User FOREIGN KEY (User_Id) REFERENCES dbo.[User] (Id),
        CONSTRAINT CK_PaymentCard_Type CHECK (CardType IN ('DEBIT','CREDIT')),
        CONSTRAINT CK_PaymentCard_Last4 CHECK (Last4 LIKE '[0-9][0-9][0-9][0-9]')
    );
END
GO

-- Gestión de facturación y caja
-- CashRegister: caja (punto de venta) física de una tienda.
IF OBJECT_ID(N'dbo.CashRegister', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CashRegister (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Store_Id          INT NOT NULL,                                                       -- Tienda a la que pertenece → FK a Store.Id
        Name              NVARCHAR(45) NOT NULL,                                              -- Nombre de la caja (único por tienda)
        Description       NVARCHAR(100) NULL,                                                 -- Descripción de la caja
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_CashRegister_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_CashRegister_Active DEFAULT 1,           -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_CashRegister PRIMARY KEY (Id),
        CONSTRAINT UQ_CashRegister_Name UNIQUE (Store_Id, Name),
        CONSTRAINT FK_CashRegister_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id)
    );
END
GO

-- CashShift: turno de caja de un empleado (apertura y cierre). Toda venta en tienda se registra en un turno abierto.
IF OBJECT_ID(N'dbo.CashShift', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CashShift (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        CashRegister_Id   INT NOT NULL,                                                       -- Caja del turno → FK a CashRegister.Id
        Employee_Id       INT NOT NULL,                                                       -- Empleado que atiende la caja → FK a Employee.Id
        OpenedAt          DATETIME2 NOT NULL CONSTRAINT DF_CashShift_OpenedAt DEFAULT SYSUTCDATETIME(), -- Fecha y hora de apertura del turno
        ClosedAt          DATETIME2 NULL,                                                     -- Fecha y hora de cierre (NULL = turno abierto)
        OpeningAmount     DECIMAL(18,2) NOT NULL CONSTRAINT DF_CashShift_OpeningAmount DEFAULT 0, -- Efectivo con el que se abre la caja
        ClosingAmount     DECIMAL(18,2) NULL,                                                 -- Efectivo contado al cerrar (NULL = turno abierto)
        Status            NVARCHAR(6) NOT NULL CONSTRAINT DF_CashShift_Status DEFAULT 'OPEN', -- OPEN / CLOSED
        CONSTRAINT PK_CashShift PRIMARY KEY (Id),
        CONSTRAINT FK_CashShift_Register FOREIGN KEY (CashRegister_Id) REFERENCES dbo.CashRegister (Id),
        CONSTRAINT FK_CashShift_Employee FOREIGN KEY (Employee_Id) REFERENCES dbo.Employee (Id),
        CONSTRAINT CK_CashShift_Status CHECK (Status IN ('OPEN','CLOSED')),
        CONSTRAINT CK_CashShift_Closing CHECK (
            (Status = 'OPEN'   AND ClosedAt IS NULL AND ClosingAmount IS NULL) OR
            (Status = 'CLOSED' AND ClosedAt IS NOT NULL AND ClosingAmount IS NOT NULL AND ClosedAt >= OpenedAt)),
        CONSTRAINT CK_CashShift_Amounts CHECK (OpeningAmount >= 0 AND (ClosingAmount IS NULL OR ClosingAmount >= 0))
    );
END
GO

-- Bill: factura. Cliente = Person (con o sin cuenta web). Store_Id = tienda que vende/despacha.
-- Channel: INSTORE exige cajero (Employee_Id) y turno de caja (CashShift_Id); ONLINE no lleva ninguno.
-- El envío de una venta online se registra en Shipment.
-- Los totales los calcula el backend dentro de una transacción.
IF OBJECT_ID(N'dbo.Bill', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Bill (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        BillCode          NVARCHAR(30) NOT NULL,                                              -- Código de factura (único)
        Person_Id         INT NOT NULL,                                                       -- Cliente (con o sin cuenta web) → FK a Person.Id
        Store_Id          INT NOT NULL,                                                       -- Tienda que vende o despacha → FK a Store.Id
        Employee_Id       INT NULL,                                                           -- Cajero (NULL en ventas online) → FK a Employee.Id
        Channel           NVARCHAR(7) NOT NULL,                                               -- INSTORE / ONLINE
        Status            NVARCHAR(10) NOT NULL CONSTRAINT DF_Bill_Status DEFAULT 'PENDING',  -- PENDING / PAID / SHIPPED / DELIVERED / CANCELLED
        CashShift_Id      INT NULL,                                                           -- Turno de caja (solo ventas en tienda) → FK a CashShift.Id
        SubTotal          DECIMAL(18,2) NOT NULL CONSTRAINT DF_Bill_SubTotal DEFAULT 0,       -- Total antes de descuentos e impuestos
        DiscountTotal     DECIMAL(18,2) NOT NULL CONSTRAINT DF_Bill_DiscountTotal DEFAULT 0,  -- Total de descuentos de líneas
        CouponTotal       DECIMAL(18,2) NOT NULL CONSTRAINT DF_Bill_CouponTotal DEFAULT 0,    -- Total descontado por cupones
        TaxTotal          DECIMAL(18,2) NOT NULL CONSTRAINT DF_Bill_TaxTotal DEFAULT 0,       -- Total de impuestos
        ShippingTotal     DECIMAL(18,2) NOT NULL CONSTRAINT DF_Bill_ShippingTotal DEFAULT 0,  -- Costo de envío de la factura
        Total             DECIMAL(18,2) NOT NULL CONSTRAINT DF_Bill_Total DEFAULT 0,          -- Total a pagar
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Bill_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_Bill_Active DEFAULT 1,                   -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Bill PRIMARY KEY (Id),
        CONSTRAINT UQ_Bill_Code UNIQUE (BillCode),
        CONSTRAINT FK_Bill_Person FOREIGN KEY (Person_Id) REFERENCES dbo.Person (Id),
        CONSTRAINT FK_Bill_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_Bill_Employee FOREIGN KEY (Employee_Id) REFERENCES dbo.Employee (Id),
        CONSTRAINT FK_Bill_CashShift FOREIGN KEY (CashShift_Id) REFERENCES dbo.CashShift (Id),
        CONSTRAINT CK_Bill_Channel CHECK (Channel IN ('INSTORE','ONLINE')),
        CONSTRAINT CK_Bill_Status CHECK (Status IN ('PENDING','PAID','SHIPPED','DELIVERED','CANCELLED')),
        CONSTRAINT CK_Bill_Cashier CHECK (
            (Channel = 'INSTORE' AND Employee_Id IS NOT NULL AND CashShift_Id IS NOT NULL) OR
            (Channel = 'ONLINE'  AND Employee_Id IS NULL AND CashShift_Id IS NULL)),
        CONSTRAINT CK_Bill_Amounts CHECK (SubTotal >= 0 AND DiscountTotal >= 0 AND CouponTotal >= 0 AND TaxTotal >= 0 AND ShippingTotal >= 0 AND Total >= 0)
    );
END
GO

-- Shipment: envío de una factura online (uno por factura). La dirección sale de Directions.
IF OBJECT_ID(N'dbo.Shipment', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Shipment (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Bill_Id           INT NOT NULL,                                                       -- Factura enviada (relación 1:1) → FK a Bill.Id
        Direction_Id      INT NOT NULL,                                                       -- Dirección de entrega → FK a Directions.Id
        TrackingNumber    NVARCHAR(45) NULL,                                                  -- Número de guía
        Carrier           NVARCHAR(45) NULL,                                                  -- Transportista
        Status            NVARCHAR(10) NOT NULL CONSTRAINT DF_Shipment_Status DEFAULT 'PREPARING', -- PREPARING / SHIPPED / DELIVERED / RETURNED
        ShippingCost      DECIMAL(18,2) NOT NULL CONSTRAINT DF_Shipment_ShippingCost DEFAULT 0, -- Costo del envío
        ShippedDate       DATE NULL,                                                          -- Fecha de salida
        DeliveredDate     DATE NULL,                                                          -- Fecha de entrega
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Shipment_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_Shipment_Active DEFAULT 1,               -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Shipment PRIMARY KEY (Id),
        CONSTRAINT UQ_Shipment_Bill UNIQUE (Bill_Id),
        CONSTRAINT FK_Shipment_Bill FOREIGN KEY (Bill_Id) REFERENCES dbo.Bill (Id),
        CONSTRAINT FK_Shipment_Direction FOREIGN KEY (Direction_Id) REFERENCES dbo.Directions (Id),
        CONSTRAINT CK_Shipment_Status CHECK (Status IN ('PREPARING','SHIPPED','DELIVERED','RETURNED')),
        CONSTRAINT CK_Shipment_Cost CHECK (ShippingCost >= 0),
        CONSTRAINT CK_Shipment_Dates CHECK (DeliveredDate IS NULL OR (ShippedDate IS NOT NULL AND DeliveredDate >= ShippedDate))
    );
END
GO

-- BillDetails: líneas de la factura (una variante por línea). SubTotal y Total se calculan solos.
IF OBJECT_ID(N'dbo.BillDetails', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.BillDetails (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Bill_Id           INT NOT NULL,                                                       -- Factura → FK a Bill.Id
        ClotheVariant_Id  INT NOT NULL,                                                       -- Variante vendida → FK a ClotheVariant.Id
        Quantity          INT NOT NULL,                                                       -- Unidades vendidas
        UnitPrice         DECIMAL(18,2) NOT NULL,                                             -- Precio al momento de la venta
        DiscountAmount    DECIMAL(18,2) NOT NULL CONSTRAINT DF_BillDetails_DiscountAmount DEFAULT 0, -- Descuento de la línea
        TaxAmount         DECIMAL(18,2) NOT NULL CONSTRAINT DF_BillDetails_TaxAmount DEFAULT 0, -- Impuesto de la línea
        SubTotal          AS (Quantity * UnitPrice) PERSISTED,                                -- Calculada: Quantity × UnitPrice
        Total             AS (Quantity * UnitPrice - DiscountAmount + TaxAmount) PERSISTED,   -- Calculada: SubTotal − DiscountAmount + TaxAmount
        CONSTRAINT PK_BillDetails PRIMARY KEY (Id),
        CONSTRAINT UQ_BillDetails_Line UNIQUE (Bill_Id, ClotheVariant_Id),
        CONSTRAINT FK_BillDetails_Bill FOREIGN KEY (Bill_Id) REFERENCES dbo.Bill (Id),
        CONSTRAINT FK_BillDetails_Variant FOREIGN KEY (ClotheVariant_Id) REFERENCES dbo.ClotheVariant (Id),
        CONSTRAINT CK_BillDetails_Qty CHECK (Quantity > 0),
        CONSTRAINT CK_BillDetails_Amounts CHECK (UnitPrice >= 0 AND DiscountAmount >= 0 AND TaxAmount >= 0)
    );
END
GO

-- AppliedTaxes: impuestos aplicados a una línea (guarda el % vigente en ese momento).
IF OBJECT_ID(N'dbo.AppliedTaxes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AppliedTaxes (
        BillDetails_Id    INT NOT NULL,                                                       -- Línea de factura → FK a BillDetails.Id
        Taxes_Id          INT NOT NULL,                                                       -- Impuesto aplicado → FK a Taxes.Id
        Percentage        DECIMAL(5,2) NOT NULL,                                              -- % vigente al momento de la venta
        Amount            DECIMAL(18,2) NOT NULL,                                             -- Monto del impuesto
        CONSTRAINT PK_AppliedTaxes PRIMARY KEY (BillDetails_Id, Taxes_Id),
        CONSTRAINT FK_AppliedTaxes_Detail FOREIGN KEY (BillDetails_Id) REFERENCES dbo.BillDetails (Id),
        CONSTRAINT FK_AppliedTaxes_Tax FOREIGN KEY (Taxes_Id) REFERENCES dbo.Taxes (Id),
        CONSTRAINT CK_AppliedTaxes_Amounts CHECK (Percentage BETWEEN 0 AND 100 AND Amount >= 0)
    );
END
GO

-- AppliedDiscounts: descuentos aplicados a una línea (guarda el % vigente en ese momento).
IF OBJECT_ID(N'dbo.AppliedDiscounts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AppliedDiscounts (
        BillDetails_Id    INT NOT NULL,                                                       -- Línea de factura → FK a BillDetails.Id
        Discounts_Id      INT NOT NULL,                                                       -- Descuento aplicado → FK a Discounts.Id
        Percentage        DECIMAL(5,2) NOT NULL,                                              -- % vigente al momento de la venta
        Amount            DECIMAL(18,2) NOT NULL,                                             -- Monto descontado
        CONSTRAINT PK_AppliedDiscounts PRIMARY KEY (BillDetails_Id, Discounts_Id),
        CONSTRAINT FK_AppliedDiscounts_Detail FOREIGN KEY (BillDetails_Id) REFERENCES dbo.BillDetails (Id),
        CONSTRAINT FK_AppliedDiscounts_Discount FOREIGN KEY (Discounts_Id) REFERENCES dbo.Discounts (Id),
        CONSTRAINT CK_AppliedDiscounts_Amounts CHECK (Percentage BETWEEN 0 AND 100 AND Amount >= 0)
    );
END
GO

-- Bill_has_Coupons: cupones usados en una factura.
IF OBJECT_ID(N'dbo.Bill_has_Coupons', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Bill_has_Coupons (
        Bill_Id           INT NOT NULL,                                                       -- Factura → FK a Bill.Id
        Coupons_Id        INT NOT NULL,                                                       -- Cupón usado → FK a Coupons.Id
        AppliedAmount     DECIMAL(18,2) NOT NULL,                                             -- Monto descontado por el cupón
        CONSTRAINT PK_Bill_has_Coupons PRIMARY KEY (Bill_Id, Coupons_Id),
        CONSTRAINT FK_BillCoupons_Bill FOREIGN KEY (Bill_Id) REFERENCES dbo.Bill (Id),
        CONSTRAINT FK_BillCoupons_Coupon FOREIGN KEY (Coupons_Id) REFERENCES dbo.Coupons (Id),
        CONSTRAINT CK_BillCoupons_Amount CHECK (AppliedAmount >= 0)
    );
END
GO

-- Bill_has_PaymentMethod: pagos de una factura. Permite pagos mixtos (ej. 60% tarjeta + 40% efectivo).
-- Regla de negocio (backend): la suma de PaidAmount = Bill.Total; online = 100% tarjeta.
IF OBJECT_ID(N'dbo.Bill_has_PaymentMethod', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Bill_has_PaymentMethod (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Bill_Id           INT NOT NULL,                                                       -- Factura → FK a Bill.Id
        PaymentMethod_Id  INT NOT NULL,                                                       -- Método de pago → FK a PaymentMethod.Id
        PaymentCard_Id    INT NULL,                                                           -- Tarjeta usada (si el método la requiere) → FK a PaymentCard.Id
        PaidAmount        DECIMAL(18,2) NOT NULL,                                             -- Monto pagado con este método
        PaymentReference  NVARCHAR(60) NULL,                                                  -- Código de la transacción simulada
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Bill_has_PaymentMethod_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        CONSTRAINT PK_Bill_has_PaymentMethod PRIMARY KEY (Id),
        CONSTRAINT FK_BillPayment_Bill FOREIGN KEY (Bill_Id) REFERENCES dbo.Bill (Id),
        CONSTRAINT FK_BillPayment_Method FOREIGN KEY (PaymentMethod_Id) REFERENCES dbo.PaymentMethod (Id),
        CONSTRAINT FK_BillPayment_Card FOREIGN KEY (PaymentCard_Id) REFERENCES dbo.PaymentCard (Id),
        CONSTRAINT CK_BillPayment_Amount CHECK (PaidAmount > 0)
    );
END
GO

-- Gestión de almacén
-- StockMovement: historial de movimientos de stock (entradas, salidas, traslados, ajustes).
-- Se define aquí porque una salida puede venir de una línea de factura (BillDetails_Id).
IF OBJECT_ID(N'dbo.StockMovement', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StockMovement (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        MovementType      NVARCHAR(8) NOT NULL,                                               -- IN / OUT / TRANSFER / ADJUST
        ClotheVariant_Id  INT NOT NULL,                                                       -- Variante movida → FK a ClotheVariant.Id
        Quantity          INT NOT NULL,                                                       -- Unidades movidas (> 0)
        Batch_Id          INT NULL,                                                           -- Lote (opcional) → FK a Batch.Id
        BillDetails_Id    INT NULL,                                                           -- Línea de factura si fue por una venta → FK a BillDetails.Id
        FromStore_Id      INT NULL,                                                           -- Tienda de origen → FK a Store.Id
        FromCubicle_Id    INT NULL,                                                           -- Cubículo de origen → FK a Cubicle.Id
        ToStore_Id        INT NULL,                                                           -- Tienda de destino → FK a Store.Id
        ToCubicle_Id      INT NULL,                                                           -- Cubículo de destino → FK a Cubicle.Id
        Reason            NVARCHAR(200) NULL,                                                 -- Motivo (ej. merma, ajuste)
        Employee_Id       INT NULL,                                                           -- Quién lo registró (NULL = sistema) → FK a Employee.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_StockMovement_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_StockMovement_Active DEFAULT 1,          -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_StockMovement PRIMARY KEY (Id),
        CONSTRAINT FK_StockMovement_Variant FOREIGN KEY (ClotheVariant_Id) REFERENCES dbo.ClotheVariant (Id),
        CONSTRAINT FK_StockMovement_Batch FOREIGN KEY (Batch_Id) REFERENCES dbo.Batch (Id),
        CONSTRAINT FK_StockMovement_BillDetails FOREIGN KEY (BillDetails_Id) REFERENCES dbo.BillDetails (Id),
        CONSTRAINT FK_StockMovement_FromStore FOREIGN KEY (FromStore_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_StockMovement_FromCubicle FOREIGN KEY (FromCubicle_Id) REFERENCES dbo.Cubicle (Id),
        CONSTRAINT FK_StockMovement_ToStore FOREIGN KEY (ToStore_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_StockMovement_ToCubicle FOREIGN KEY (ToCubicle_Id) REFERENCES dbo.Cubicle (Id),
        CONSTRAINT FK_StockMovement_Employee FOREIGN KEY (Employee_Id) REFERENCES dbo.Employee (Id),
        CONSTRAINT CK_StockMovement_Qty CHECK (Quantity > 0),
        CONSTRAINT CK_StockMovement_Type CHECK (MovementType IN ('IN','OUT','TRANSFER','ADJUST')),
        -- Cada tipo exige origen/destino coherentes
        CONSTRAINT CK_StockMovement_Stores CHECK (
            (MovementType = 'IN'       AND ToStore_Id IS NOT NULL AND FromStore_Id IS NULL) OR
            (MovementType = 'OUT'      AND FromStore_Id IS NOT NULL AND ToStore_Id IS NULL) OR
            (MovementType = 'TRANSFER' AND FromStore_Id IS NOT NULL AND ToStore_Id IS NOT NULL) OR
            (MovementType = 'ADJUST'   AND (FromStore_Id IS NOT NULL OR ToStore_Id IS NOT NULL)))
    );
END
GO

-- StockTransferRequest: solicitud de traspaso de producto entre tiendas.
-- FromStore_Id entrega; ToStore_Id pide. Solo al aprobarse se descuenta/suma stock (usp_RespondStockTransfer).
IF OBJECT_ID(N'dbo.StockTransferRequest', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StockTransferRequest (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        RequestNumber     NVARCHAR(30) NOT NULL,                                              -- Número de solicitud (único)
        ClotheVariant_Id  INT NOT NULL,                                                       -- Variante solicitada → FK a ClotheVariant.Id
        Quantity          INT NOT NULL,                                                       -- Unidades solicitadas
        FromStore_Id      INT NOT NULL,                                                       -- Tienda que entrega → FK a Store.Id
        ToStore_Id        INT NOT NULL,                                                       -- Tienda que pide → FK a Store.Id
        RequestedByEmployee_Id INT NULL,                                                      -- Quién la pidió → FK a Employee.Id
        RespondedByEmployee_Id INT NULL,                                                      -- Quién la resolvió → FK a Employee.Id
        Status            NVARCHAR(10) NOT NULL CONSTRAINT DF_StockTransferRequest_Status DEFAULT 'PENDING', -- PENDING / APPROVED / REJECTED / CANCELLED
        RequestNote       NVARCHAR(200) NULL,                                                 -- Motivo o comentario de la solicitud
        ResponseNote      NVARCHAR(200) NULL,                                                 -- Motivo del rechazo (o comentario al aprobar)
        RequestedAt       DATETIME2 NOT NULL CONSTRAINT DF_StockTransferRequest_RequestedAt DEFAULT SYSUTCDATETIME(), -- Fecha de la solicitud
        RespondedAt       DATETIME2 NULL,                                                     -- Fecha de la respuesta
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_StockTransferRequest_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        Active            BIT NOT NULL CONSTRAINT DF_StockTransferRequest_Active DEFAULT 1,    -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_StockTransferRequest PRIMARY KEY (Id),
        CONSTRAINT UQ_StockTransferRequest_Number UNIQUE (RequestNumber),
        CONSTRAINT FK_StockTransferRequest_Variant FOREIGN KEY (ClotheVariant_Id) REFERENCES dbo.ClotheVariant (Id),
        CONSTRAINT FK_StockTransferRequest_FromStore FOREIGN KEY (FromStore_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_StockTransferRequest_ToStore FOREIGN KEY (ToStore_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_StockTransferRequest_Requester FOREIGN KEY (RequestedByEmployee_Id) REFERENCES dbo.Employee (Id),
        CONSTRAINT FK_StockTransferRequest_Responder FOREIGN KEY (RespondedByEmployee_Id) REFERENCES dbo.Employee (Id),
        CONSTRAINT CK_StockTransferRequest_Stores CHECK (FromStore_Id <> ToStore_Id),
        CONSTRAINT CK_StockTransferRequest_Qty CHECK (Quantity > 0),
        CONSTRAINT CK_StockTransferRequest_Status CHECK (Status IN ('PENDING','APPROVED','REJECTED','CANCELLED')),
        CONSTRAINT CK_StockTransferRequest_Response CHECK (
            (Status = 'PENDING'  AND RespondedAt IS NULL) OR
            (Status <> 'PENDING' AND RespondedAt IS NOT NULL))
    );
END
GO

-- Gestión de tienda virtual
-- Cart: carrito del usuario web. Solo puede haber un carrito ACTIVE por usuario (índice único filtrado).
IF OBJECT_ID(N'dbo.Cart', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Cart (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        User_Id           INT NOT NULL,                                                       -- Usuario dueño del carrito → FK a User.Id
        Status            NVARCHAR(10) NOT NULL CONSTRAINT DF_Cart_Status DEFAULT 'ACTIVE',   -- ACTIVE / CONVERTED / ABANDONED
        Bill_Id           INT NULL,                                                           -- Factura generada al comprar → FK a Bill.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Cart_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        UpdatedAt         DATETIME2 NULL,                                                     -- Fecha de última modificación (la llena el backend)
        CONSTRAINT PK_Cart PRIMARY KEY (Id),
        CONSTRAINT FK_Cart_User FOREIGN KEY (User_Id) REFERENCES dbo.[User] (Id),
        CONSTRAINT FK_Cart_Bill FOREIGN KEY (Bill_Id) REFERENCES dbo.Bill (Id),
        CONSTRAINT CK_Cart_Status CHECK (Status IN ('ACTIVE','CONVERTED','ABANDONED'))
    );
END
GO

-- CartDetail: variantes dentro del carrito.
IF OBJECT_ID(N'dbo.CartDetail', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CartDetail (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Cart_Id           INT NOT NULL,                                                       -- Carrito → FK a Cart.Id
        ClotheVariant_Id  INT NOT NULL,                                                       -- Variante agregada → FK a ClotheVariant.Id
        Quantity          INT NOT NULL,                                                       -- Unidades
        AddedDate         DATETIME2 NOT NULL CONSTRAINT DF_CartDetail_AddedDate DEFAULT SYSUTCDATETIME(), -- Cuándo se agregó
        CONSTRAINT PK_CartDetail PRIMARY KEY (Id),
        CONSTRAINT UQ_CartDetail_Line UNIQUE (Cart_Id, ClotheVariant_Id),
        CONSTRAINT FK_CartDetail_Cart FOREIGN KEY (Cart_Id) REFERENCES dbo.Cart (Id) ON DELETE CASCADE,
        CONSTRAINT FK_CartDetail_Variant FOREIGN KEY (ClotheVariant_Id) REFERENCES dbo.ClotheVariant (Id),
        CONSTRAINT CK_CartDetail_Qty CHECK (Quantity > 0)
    );
END
GO

-- Gestión de gastos
-- ExpenseCategory: en qué se gasta (luz, agua, alquiler, papelería...).
IF OBJECT_ID(N'dbo.ExpenseCategory', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ExpenseCategory (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Name              NVARCHAR(60) NOT NULL,                                              -- Categoría de gasto (única)
        Description       NVARCHAR(200) NULL,                                                 -- Descripción
        Active            BIT NOT NULL CONSTRAINT DF_ExpenseCategory_Active DEFAULT 1,        -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_ExpenseCategory PRIMARY KEY (Id),
        CONSTRAINT UQ_ExpenseCategory_Name UNIQUE (Name)
    );
END
GO

-- Expense: gasto operativo de una tienda (no incluye compras de mercadería ni planillas, que tienen su tabla).
IF OBJECT_ID(N'dbo.Expense', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Expense (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        Store_Id          INT NOT NULL,                                                       -- Tienda que paga → FK a Store.Id
        ExpenseCategory_Id INT NOT NULL,                                                       -- En qué se gastó → FK a ExpenseCategory.Id
        Amount            DECIMAL(18,2) NOT NULL,                                             -- Monto (> 0)
        ExpenseDate       DATE NOT NULL,                                                      -- Fecha del gasto
        Description       NVARCHAR(200) NULL,                                                 -- Detalle del gasto
        Employee_Id       INT NULL,                                                           -- Quién lo registró → FK a Employee.Id
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Expense_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Expense_Active DEFAULT 1,                -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Expense PRIMARY KEY (Id),
        CONSTRAINT FK_Expense_Store FOREIGN KEY (Store_Id) REFERENCES dbo.Store (Id),
        CONSTRAINT FK_Expense_Category FOREIGN KEY (ExpenseCategory_Id) REFERENCES dbo.ExpenseCategory (Id),
        CONSTRAINT FK_Expense_Employee FOREIGN KEY (Employee_Id) REFERENCES dbo.Employee (Id),
        CONSTRAINT CK_Expense_Amount CHECK (Amount > 0)
    );
END
GO

-- Gestión de closet virtual
-- UserClothes: guardarropa del usuario. PURCHASED = viene de una compra (variante); UPLOADED = prenda propia.
IF OBJECT_ID(N'dbo.UserClothes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserClothes (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        User_Id           INT NOT NULL,                                                       -- Usuario dueño de la prenda → FK a User.Id
        ClotheVariant_Id  INT NULL,                                                           -- Variante comprada (NULL si es prenda propia) → FK a ClotheVariant.Id
        ClotheType_Id     INT NOT NULL,                                                       -- Tipo de prenda → FK a ClotheType.Id
        Name              NVARCHAR(60) NOT NULL,                                              -- Nombre de la prenda
        Origin            NVARCHAR(9) NOT NULL,                                               -- PURCHASED / UPLOADED
        ImageFileId       NVARCHAR(200) NULL,                                                 -- URL pública en Cloudinary
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_UserClothes_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_UserClothes_Active DEFAULT 1,            -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_UserClothes PRIMARY KEY (Id),
        CONSTRAINT FK_UserClothes_User FOREIGN KEY (User_Id) REFERENCES dbo.[User] (Id),
        CONSTRAINT FK_UserClothes_Variant FOREIGN KEY (ClotheVariant_Id) REFERENCES dbo.ClotheVariant (Id),
        CONSTRAINT FK_UserClothes_Type FOREIGN KEY (ClotheType_Id) REFERENCES dbo.ClotheType (Id),
        CONSTRAINT CK_UserClothes_Origin CHECK (
            (Origin = 'PURCHASED' AND ClotheVariant_Id IS NOT NULL) OR
            (Origin = 'UPLOADED'  AND ClotheVariant_Id IS NULL))
    );
END
GO

-- Outfit: combinación de prendas armada por un usuario.
IF OBJECT_ID(N'dbo.Outfit', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Outfit (
        Id                INT IDENTITY(1,1) NOT NULL,                                         -- Clave primaria autoincremental
        User_Id           INT NOT NULL,                                                       -- Usuario dueño del outfit → FK a User.Id
        Name              NVARCHAR(60) NOT NULL,                                              -- Nombre del outfit
        Description       NVARCHAR(200) NULL,                                                 -- Descripción
        RegistrationDate  DATETIME2 NOT NULL CONSTRAINT DF_Outfit_RegistrationDate DEFAULT SYSUTCDATETIME(), -- Fecha de creación del registro (UTC)
        Active            BIT NOT NULL CONSTRAINT DF_Outfit_Active DEFAULT 1,                 -- Borrado lógico: 1 = activo, 0 = inactivo
        CONSTRAINT PK_Outfit PRIMARY KEY (Id),
        CONSTRAINT FK_Outfit_User FOREIGN KEY (User_Id) REFERENCES dbo.[User] (Id)
    );
END
GO

-- Outfit_has_UserClothes: una prenda puede estar en varios outfits y un outfit tiene varias prendas (N:M).
IF OBJECT_ID(N'dbo.Outfit_has_UserClothes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Outfit_has_UserClothes (
        Outfit_Id         INT NOT NULL,                                                       -- Outfit → FK a Outfit.Id
        UserClothes_Id    INT NOT NULL,                                                       -- Prenda del closet → FK a UserClothes.Id
        CONSTRAINT PK_Outfit_has_UserClothes PRIMARY KEY (Outfit_Id, UserClothes_Id),
        CONSTRAINT FK_OutfitClothes_Outfit FOREIGN KEY (Outfit_Id) REFERENCES dbo.Outfit (Id) ON DELETE CASCADE,
        CONSTRAINT FK_OutfitClothes_Clothes FOREIGN KEY (UserClothes_Id) REFERENCES dbo.UserClothes (Id)
    );
END
GO

-- Índices (únicos filtrados y de consulta frecuente)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Person_DocumentId' AND object_id = OBJECT_ID(N'dbo.Person'))
    CREATE UNIQUE INDEX UX_Person_DocumentId ON dbo.Person (DocumentId) WHERE DocumentId IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Person_Email' AND object_id = OBJECT_ID(N'dbo.Person'))
    CREATE UNIQUE INDEX UX_Person_Email ON dbo.Person (Email)      WHERE Email IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_LegalEntity_TaxId' AND object_id = OBJECT_ID(N'dbo.LegalEntity'))
    CREATE UNIQUE INDEX UX_LegalEntity_TaxId ON dbo.LegalEntity (TaxId) WHERE TaxId IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_PositionHistorial_Current' AND object_id = OBJECT_ID(N'dbo.PositionHistorial'))
    CREATE UNIQUE INDEX UX_PositionHistorial_Current ON dbo.PositionHistorial (Employee_Id) WHERE LastDate IS NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Cart_ActivePerUser' AND object_id = OBJECT_ID(N'dbo.Cart'))
    CREATE UNIQUE INDEX UX_Cart_ActivePerUser ON dbo.Cart (User_Id) WHERE Status = 'ACTIVE';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Phones_Person' AND object_id = OBJECT_ID(N'dbo.Phones'))
    CREATE INDEX IX_Phones_Person ON dbo.Phones (Person_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Phones_LegalEntity' AND object_id = OBJECT_ID(N'dbo.Phones'))
    CREATE INDEX IX_Phones_LegalEntity ON dbo.Phones (LegalEntity_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Directions_Person' AND object_id = OBJECT_ID(N'dbo.Directions'))
    CREATE INDEX IX_Directions_Person ON dbo.Directions (Person_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AuditLog_Record' AND object_id = OBJECT_ID(N'dbo.AuditLog'))
    CREATE INDEX IX_AuditLog_Record ON dbo.AuditLog (TableName, RecordId);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AuditLog_Account' AND object_id = OBJECT_ID(N'dbo.AuditLog'))
    CREATE INDEX IX_AuditLog_Account ON dbo.AuditLog (Account_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AuditLog_Date' AND object_id = OBJECT_ID(N'dbo.AuditLog'))
    CREATE INDEX IX_AuditLog_Date ON dbo.AuditLog (AuditDate);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Store_WorkArea' AND object_id = OBJECT_ID(N'dbo.Store'))
    CREATE INDEX IX_Store_WorkArea ON dbo.Store (WorkArea_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PositionHistorial_Employee' AND object_id = OBJECT_ID(N'dbo.PositionHistorial'))
    CREATE INDEX IX_PositionHistorial_Employee ON dbo.PositionHistorial (Employee_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PositionHistorial_Store' AND object_id = OBJECT_ID(N'dbo.PositionHistorial'))
    CREATE INDEX IX_PositionHistorial_Store ON dbo.PositionHistorial (Store_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PositionHistorial_Area' AND object_id = OBJECT_ID(N'dbo.PositionHistorial'))
    CREATE INDEX IX_PositionHistorial_Area ON dbo.PositionHistorial (WorkArea_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Payroll_Store_Period' AND object_id = OBJECT_ID(N'dbo.Payroll'))
    CREATE INDEX IX_Payroll_Store_Period ON dbo.Payroll (Store_Id, PeriodEnd);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Clothe_Type' AND object_id = OBJECT_ID(N'dbo.Clothe'))
    CREATE INDEX IX_Clothe_Type ON dbo.Clothe (ClotheType_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ClothesInCubicle_Variant' AND object_id = OBJECT_ID(N'dbo.ClothesInCubicle'))
    CREATE INDEX IX_ClothesInCubicle_Variant ON dbo.ClothesInCubicle (ClotheVariant_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StockMovement_Variant' AND object_id = OBJECT_ID(N'dbo.StockMovement'))
    CREATE INDEX IX_StockMovement_Variant ON dbo.StockMovement (ClotheVariant_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StockMovement_FromStore' AND object_id = OBJECT_ID(N'dbo.StockMovement'))
    CREATE INDEX IX_StockMovement_FromStore ON dbo.StockMovement (FromStore_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StockMovement_ToStore' AND object_id = OBJECT_ID(N'dbo.StockMovement'))
    CREATE INDEX IX_StockMovement_ToStore ON dbo.StockMovement (ToStore_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PurchaseOrder_Store' AND object_id = OBJECT_ID(N'dbo.PurchaseOrder'))
    CREATE INDEX IX_PurchaseOrder_Store ON dbo.PurchaseOrder (Store_Id, ReceivedDate);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PurchaseOrder_Supplier' AND object_id = OBJECT_ID(N'dbo.PurchaseOrder'))
    CREATE INDEX IX_PurchaseOrder_Supplier ON dbo.PurchaseOrder (Supplier_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Batch_OrderDetail' AND object_id = OBJECT_ID(N'dbo.Batch'))
    CREATE INDEX IX_Batch_OrderDetail ON dbo.Batch (PurchaseOrderDetail_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_CashShift_OpenPerRegister' AND object_id = OBJECT_ID(N'dbo.CashShift'))
    CREATE UNIQUE INDEX UX_CashShift_OpenPerRegister ON dbo.CashShift (CashRegister_Id) WHERE Status = 'OPEN';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_CashShift_OpenPerEmployee' AND object_id = OBJECT_ID(N'dbo.CashShift'))
    CREATE UNIQUE INDEX UX_CashShift_OpenPerEmployee ON dbo.CashShift (Employee_Id) WHERE Status = 'OPEN';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Bill_CashShift' AND object_id = OBJECT_ID(N'dbo.Bill'))
    CREATE INDEX IX_Bill_CashShift ON dbo.Bill (CashShift_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Bill_Store_Date' AND object_id = OBJECT_ID(N'dbo.Bill'))
    CREATE INDEX IX_Bill_Store_Date ON dbo.Bill (Store_Id, RegistrationDate) INCLUDE (Status, Total);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Bill_Person' AND object_id = OBJECT_ID(N'dbo.Bill'))
    CREATE INDEX IX_Bill_Person ON dbo.Bill (Person_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Bill_Employee' AND object_id = OBJECT_ID(N'dbo.Bill'))
    CREATE INDEX IX_Bill_Employee ON dbo.Bill (Employee_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_BillDetails_Variant' AND object_id = OBJECT_ID(N'dbo.BillDetails'))
    CREATE INDEX IX_BillDetails_Variant ON dbo.BillDetails (ClotheVariant_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_BillPayment_Bill' AND object_id = OBJECT_ID(N'dbo.Bill_has_PaymentMethod'))
    CREATE INDEX IX_BillPayment_Bill ON dbo.Bill_has_PaymentMethod (Bill_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PaymentCard_User' AND object_id = OBJECT_ID(N'dbo.PaymentCard'))
    CREATE INDEX IX_PaymentCard_User ON dbo.PaymentCard (User_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_DiscountTarget_Discount' AND object_id = OBJECT_ID(N'dbo.DiscountTarget'))
    CREATE INDEX IX_DiscountTarget_Discount ON dbo.DiscountTarget (Discount_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Expense_Store_Date' AND object_id = OBJECT_ID(N'dbo.Expense'))
    CREATE INDEX IX_Expense_Store_Date ON dbo.Expense (Store_Id, ExpenseDate);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_UserClothes_User' AND object_id = OBJECT_ID(N'dbo.UserClothes'))
    CREATE INDEX IX_UserClothes_User ON dbo.UserClothes (User_Id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Outfit_User' AND object_id = OBJECT_ID(N'dbo.Outfit'))
    CREATE INDEX IX_Outfit_User ON dbo.Outfit (User_Id);
GO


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


/* ----------------------------------------------------------------------------
   Pedestal - Datos de demostración (catálogos y transacciones)
   Se ejecuta sobre la base Pedestal_eCloset; el orden completo está en
   Ejecutar_Todo.sql y en el script único Pedestal_eCloset.sql.
   ---------------------------------------------------------------------------- */

-- =============================
-- 5. Insertar los datos si no existen
-- =============================

-- Datos de DEMOSTRACIÓN con la forma real del organigrama:
--   1 país (Honduras) → 3 áreas → 3 tiendas por área (9 tiendas en total).
--   25 cuentas de usuario, ni más ni menos:
--     · 1 Admin (dueño)                     → admin
--     · 1 NationalManager                    → gerente.nacional
--     · 3 AreaManager (uno por área)         → gerente.centro / gerente.norte / gerente.sur
--     · 15 empleados de tienda (5 por área)  → StoreSupervisor, InventoryManager, Cashier,
--                                              ImageConsultant y Cleaner
--     · 5 Customer                           → cliente1 … cliente5
--   Contraseña: Pedestal.Admin2026 (admin) y Pedestal.2026 (el resto).
--   Los catálogos llevan 15 filas o más y las transacciones 30 o más, salvo las
--   excepciones indicadas (país, áreas, tiendas y empleados).
-- El bloque de cada tabla se ejecuta solo si esa tabla está vacía.

-- ---------------------------------------------------------------
-- 5.1 Seguridad: personas, cuentas y roles
-- ---------------------------------------------------------------

-- Person: 25 cuentas + 5 proveedores persona natural.
IF NOT EXISTS (SELECT 1 FROM dbo.Person)
BEGIN
    SET IDENTITY_INSERT dbo.Person ON;
    INSERT INTO dbo.Person (Id, DocumentId, FirstName, MiddleName, FirstSurname, SecondSurname, Email) VALUES
        (1,  N'ADMIN-0001',     N'Administrador', NULL,       N'Pedestal',  NULL,       N'admin@pedestal.hn'),
        (2,  N'0801-1980-0002', N'Gerardo',       NULL,       N'Ramos',     N'Núñez',   N'gerardo.ramos@pedestal.hn'),
        (3,  N'0801-1985-0003', N'Karla',         N'Patricia', N'Suazo',     N'Mejía',   N'karla.suazo@pedestal.hn'),
        (4,  N'0501-1983-0004', N'Óscar',         NULL,       N'Banegas',   N'Cárcamo', N'oscar.banegas@pedestal.hn'),
        (5,  N'0601-1988-0005', N'Norma',         N'Lisseth', N'Lainez',    N'Ordóñez', N'norma.lainez@pedestal.hn'),
        (6,  N'0801-1990-0006', N'Wilmer',        N'Nelson',   N'Palma',     N'Mejía',   N'wilmer.palma@pedestal.hn'),
        (7,  N'0801-1991-0007', N'Fredy',         NULL,       N'Padilla',   N'Cáceres', N'fredy.padilla@pedestal.hn'),
        (8,  N'0801-1994-0008', N'Ana',           NULL,       N'Cáceres',   N'Euceda',  N'ana.caceres@pedestal.hn'),
        (9,  N'0801-1996-0009', N'Gloria',        NULL,       N'Lagos',     N'Rodríguez', N'gloria.lagos@pedestal.hn'),
        (10, N'0801-1997-0010', N'Rosa',          N'Emilia',  N'Ramírez',   N'Funes',   N'rosa.ramirez@pedestal.hn'),
        (11, N'0501-1992-0011', N'Samuel',        NULL,       N'Zelaya',    N'Aguilar', N'samuel.zelaya@pedestal.hn'),
        (12, N'0501-1993-0012', N'Luis',          NULL,       N'Mejía',     N'Cruz',    N'luis.mejia@pedestal.hn'),
        (13, N'0501-1995-0013', N'Claudia',       NULL,       N'Ordóñez',   N'Flores',  N'claudia.ordonez@pedestal.hn'),
        (14, N'0501-1998-0014', N'Keila',         NULL,       N'López',     N'Padilla', N'keila.lopez@pedestal.hn'),
        (15, N'0501-1999-0015', N'Fátima',        N'Jorge',   N'Rodríguez', N'Castillo', N'fatima.rodriguez@pedestal.hn'),
        (16, N'0601-1989-0016', N'Jorge',         NULL,       N'Castillo',  N'Bonilla', N'jorge.castillo@pedestal.hn'),
        (17, N'0601-1991-0017', N'Rolando',       NULL,       N'Pérez',     N'Hernández', N'rolando.perez@pedestal.hn'),
        (18, N'0601-1994-0018', N'Sandra',        NULL,       N'Bonilla',   N'Aguilar', N'sandra.bonilla@pedestal.hn'),
        (19, N'0601-1997-0019', N'Daniela',       NULL,       N'García',    N'Lagos',   N'daniela.garcia@pedestal.hn'),
        (20, N'0601-2000-0020', N'Wendy',         NULL,       N'Aguilar',   N'Zelaya',  N'wendy.aguilar@pedestal.hn'),
        (21, N'0801-1995-0021', N'Carlos',        NULL,       N'Cruz',      N'Medina',  N'cliente1@correo.hn'),
        (22, N'0801-1996-0022', N'María',         N'José',    N'Medina',    N'Rápalo',  N'cliente2@correo.hn'),
        (23, N'0801-1997-0023', N'José',          NULL,       N'Martínez',  N'Turcios', N'cliente3@correo.hn'),
        (24, N'0801-1998-0024', N'Gabriela',      NULL,       N'Funes',     N'Pineda',  N'cliente4@correo.hn'),
        (25, N'0801-1999-0025', N'Héctor',        NULL,       N'Flores',    N'Discua',  N'cliente5@correo.hn'),
        (26, N'0801-1975-0026', N'Mario',         NULL,       N'Núñez',     N'Rivera',  N'mario.nunez@textiles.hn'),
        (27, N'0501-1977-0027', N'Dilcia',        NULL,       N'Martínez',  N'Suárez',  N'dilcia.martinez@textiles.hn'),
        (28, N'0601-1979-0028', N'Elvin',         NULL,       N'Hernández', N'Midence', N'elvin.hernandez@textiles.hn'),
        (29, N'0801-1981-0029', N'Denis',         NULL,       N'Reyes',     N'Cáceres', N'denis.reyes@textiles.hn'),
        (30, N'0501-1984-0030', N'Nelson',        NULL,       N'Castillo',  N'Suazo',   N'nelson.castillo@textiles.hn');
    SET IDENTITY_INSERT dbo.Person OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Phones)
BEGIN
    SET IDENTITY_INSERT dbo.Phones ON;
    INSERT INTO dbo.Phones (Id, Phone, Person_Id) VALUES
        (1, N'+504 2200-0000', 1),  (2, N'+504 2200-0002', 2),  (3, N'+504 2200-0003', 3),
        (4, N'+504 2500-0004', 4),  (5, N'+504 2600-0005', 5),  (6, N'+504 2200-0006', 6),
        (7, N'+504 2200-0007', 7),  (8, N'+504 2200-0008', 8),  (9, N'+504 2200-0009', 9),
        (10, N'+504 2200-0010', 10), (11, N'+504 2500-0011', 11), (12, N'+504 2500-0012', 12),
        (13, N'+504 2500-0013', 13), (14, N'+504 2500-0014', 14), (15, N'+504 2500-0015', 15),
        (16, N'+504 2600-0016', 16), (17, N'+504 2600-0017', 17), (18, N'+504 2600-0018', 18),
        (19, N'+504 2600-0019', 19), (20, N'+504 2600-0020', 20), (21, N'+504 9900-0021', 21),
        (22, N'+504 9900-0022', 22), (23, N'+504 9900-0023', 23), (24, N'+504 9900-0024', 24),
        (25, N'+504 9900-0025', 25), (26, N'+504 3100-0026', 26), (27, N'+504 3100-0027', 27),
        (28, N'+504 3100-0028', 28), (29, N'+504 3100-0029', 29), (30, N'+504 3100-0030', 30);
    SET IDENTITY_INSERT dbo.Phones OFF;
END
GO

-- Directions: cada empleado con una dirección y cada cliente con dos (casa y envío).
IF NOT EXISTS (SELECT 1 FROM dbo.Directions)
BEGIN
    SET IDENTITY_INSERT dbo.Directions ON;
    INSERT INTO dbo.Directions (Id, Direction, City, DirectionType, IsDefault, Person_Id) VALUES
        (1,  N'Colonia Palmira, Bloque A, Casa 1',      N'Tegucigalpa', 'HOME', 1, 1),
        (2,  N'Colonia Lomas del Guijarro, Casa 12',    N'Tegucigalpa', 'HOME', 1, 2),
        (3,  N'Colonia Florencia Sur, Calle 8',         N'Tegucigalpa', 'HOME', 1, 3),
        (4,  N'Barrio El Benque, Avenida 4',            N'San Pedro Sula', 'HOME', 1, 4),
        (5,  N'Colonia El Sauce, Pasaje 3',             N'Choluteca', 'HOME', 1, 5),
        (6,  N'Colonia Kennedy, Sector 5, Casa 20',     N'Tegucigalpa', 'HOME', 1, 6),
        (7,  N'Colonia La Campaña, Casa 7',             N'Tegucigalpa', 'HOME', 1, 7),
        (8,  N'Colonia Alameda, Bloque C',              N'Tegucigalpa', 'HOME', 1, 8),
        (9,  N'Barrio Abajo, Calle 5',                  N'Tegucigalpa', 'HOME', 1, 9),
        (10, N'Colonia Torocagua, Etapa 2',             N'Tegucigalpa', 'HOME', 1, 10),
        (11, N'Colonia Universidad, Bloque 4',          N'San Pedro Sula', 'HOME', 1, 11),
        (12, N'Colonia Rivera Hernández, Calle 3',      N'San Pedro Sula', 'HOME', 1, 12),
        (13, N'Barrio Guamilito, 2da Avenida',          N'San Pedro Sula', 'HOME', 1, 13),
        (14, N'Colonia Primavera, Casa 44',             N'La Ceiba', 'HOME', 1, 14),
        (15, N'Barrio El Centro, Frente al parque',     N'La Ceiba', 'HOME', 1, 15),
        (16, N'Avenida España, Casa 9',                 N'Choluteca', 'HOME', 1, 16),
        (17, N'Colonia Santa Cruz, Bloque B',           N'Choluteca', 'HOME', 1, 17),
        (18, N'Barrio El Centro, Calle Principal',      N'Choluteca', 'HOME', 1, 18),
        (19, N'Colonia San José, Pasaje 2',             N'Comayagua', 'HOME', 1, 19),
        (20, N'Barrio Torondón, Casa 15',               N'Comayagua', 'HOME', 1, 20),
        (21, N'Colonia Miramontes, Casa 3',             N'Tegucigalpa', 'HOME', 1, 21),
        (22, N'Edificio Corporativo Miramontes, Piso 4', N'Tegucigalpa', 'SHIPPING', 1, 21),
        (23, N'Colonia Villeda Morales, Bloque 2',      N'San Pedro Sula', 'HOME', 1, 22),
        (24, N'Parque Industrial, Bodega 6',            N'San Pedro Sula', 'SHIPPING', 1, 22),
        (25, N'Colonia Domínguez, Casa 18',             N'Choluteca', 'HOME', 1, 23),
        (26, N'Centro Comercial El Portal, Local 12',   N'Choluteca', 'SHIPPING', 1, 23),
        (27, N'Colonia Las Palmas, Etapa 1',            N'Comayagua', 'HOME', 1, 24),
        (28, N'Oficinas Cámara de Comercio, Local 3',   N'Comayagua', 'SHIPPING', 1, 24),
        (29, N'Barrio La Granja, Calle 7',              N'Tegucigalpa', 'HOME', 1, 25),
        (30, N'Plaza Comercial Las Américas, Local 22', N'Tegucigalpa', 'SHIPPING', 1, 25);
    SET IDENTITY_INSERT dbo.Directions OFF;
END
GO

-- LegalEntity: 15 empresas proveedoras.
IF NOT EXISTS (SELECT 1 FROM dbo.LegalEntity)
BEGIN
    SET IDENTITY_INSERT dbo.LegalEntity ON;
    INSERT INTO dbo.LegalEntity (Id, BusinessName, TradeName, TaxId, Email) VALUES
        (1,  N'Textiles del Valle S. de R.L.',        N'Textiles del Valle',  N'08019012345678', N'ventas@textilesvalle.hn'),
        (2,  N'Confecciones La Ceiba S.A.',           N'Confecciones Ceiba',  N'05019023456789', N'ventas@confeccionesceiba.hn'),
        (3,  N'Distribuidora Moda Norte S.A.',        N'Moda Norte',          N'05019034567890', N'ventas@modanorte.hn'),
        (4,  N'Algodón Nacional S. de R.L.',          N'Algodón Nacional',    N'08019045678901', N'ventas@algodonnal.hn'),
        (5,  N'Importadora Pacífico S.A.',            N'Pacífico Imports',    N'06019056789012', N'ventas@pacificoimports.hn'),
        (6,  N'Calzado Moderno S. de R.L.',           N'Calzado Moderno',     N'08019067890123', N'ventas@calzadomoderno.hn'),
        (7,  N'Tex Honduras S.A. de C.V.',            N'Tex Honduras',        N'08019078901234', N'ventas@texhonduras.hn'),
        (8,  N'Bordados Catrachos S. de R.L.',        N'Bordados Catrachos',  N'06019089012345', N'ventas@bordadoscatrachos.hn'),
        (9,  N'Denim Centroamericano S.A.',           N'Denim CA',            N'05019090123456', N'ventas@denimca.hn'),
        (10, N'Sedería Nacional S. de R.L.',          N'Sedería Nacional',    N'08019101234567', N'ventas@sederia.hn'),
        (11, N'Uniformes Escolares S.A.',             N'Uniformes HN',        N'08019112345678', N'ventas@uniformeshn.hn'),
        (12, N'Accesorios del Istmo S. de R.L.',      N'Accesorios Istmo',    N'06019123456789', N'ventas@accesoriosistmo.hn'),
        (13, N'Telas Finas S.A. de C.V.',             N'Telas Finas',         N'05019134567890', N'ventas@telasfinas.hn'),
        (14, N'Deportivos Nacionales S.A.',           N'Deportivos HN',       N'08019145678901', N'ventas@deportivoshn.hn'),
        (15, N'Logística Express del Valle S.A.',     N'Logística Express',   N'08019156789012', N'ventas@logisticaexpress.hn');
    SET IDENTITY_INSERT dbo.LegalEntity OFF;
END
GO

-- Supplier: 10 personas jurídicas + 5 personas naturales.
IF NOT EXISTS (SELECT 1 FROM dbo.Supplier)
BEGIN
    SET IDENTITY_INSERT dbo.Supplier ON;
    INSERT INTO dbo.Supplier (Id, SupplierType, Person_Id, LegalEntity_Id) VALUES
        (1,  'J', NULL, 1),  (2,  'J', NULL, 2),  (3,  'J', NULL, 3),
        (4,  'J', NULL, 4),  (5,  'J', NULL, 5),  (6,  'J', NULL, 6),
        (7,  'J', NULL, 7),  (8,  'J', NULL, 8),  (9,  'J', NULL, 9),
        (10, 'J', NULL, 10), (11, 'N', 26, NULL), (12, 'N', 27, NULL),
        (13, 'N', 28, NULL), (14, 'N', 29, NULL), (15, 'N', 30, NULL);
    SET IDENTITY_INSERT dbo.Supplier OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Role)
BEGIN
    SET IDENTITY_INSERT dbo.Role ON;
    INSERT INTO dbo.Role (Id, Name, Description, HierarchyLevel, ScopeType) VALUES
        (1, N'Admin',           N'Dueño de la empresa: acceso total sin excepción', 1, N'GLOBAL'),
        (2, N'NationalManager', N'Jefe nacional: evalúa áreas, crea áreas y asigna jefes', 2, N'GLOBAL'),
        (3, N'AreaManager',     N'Jefe de área: evalúa tiendas, crea tiendas y asigna empleados', 3, N'AREA'),
        (4, N'StoreSupervisor', N'Jefe de tienda: control operativo completo de su tienda', 4, N'STORE'),
        (5, N'InventoryManager', N'Administrador de inventario: stock, movimientos y reposición', 5, N'STORE'),
        (6, N'Cashier',         N'Cajero: cobra en tienda física y usa el POS', 5, N'STORE'),
        (7, N'ImageConsultant', N'Asesor de imagen: atiende clientes y ofrece prendas', 5, N'STORE'),
        (8, N'Cleaner',         N'Limpieza: mantiene la tienda en orden', 5, N'STORE'),
        (9, N'Customer',        N'Cliente con cuenta web: solo ve y gestiona lo propio', 9, N'SELF');
    SET IDENTITY_INSERT dbo.Role OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Permission)
BEGIN
    SET IDENTITY_INSERT dbo.Permission ON;
    INSERT INTO dbo.Permission (Id, Code, Module, ActionType) VALUES
        (1, N'person.create', N'person', N'create'),   (2, N'person.read', N'person', N'read'),
        (3, N'person.update', N'person', N'update'),   (4, N'person.delete', N'person', N'delete'),
        (5, N'catalog.create', N'catalog', N'create'), (6, N'catalog.read', N'catalog', N'read'),
        (7, N'catalog.update', N'catalog', N'update'), (8, N'catalog.delete', N'catalog', N'delete'),
        (9, N'inventory.create', N'inventory', N'create'), (10, N'inventory.read', N'inventory', N'read'),
        (11, N'inventory.update', N'inventory', N'update'), (12, N'inventory.delete', N'inventory', N'delete'),
        (13, N'purchase.create', N'purchase', N'create'), (14, N'purchase.read', N'purchase', N'read'),
        (15, N'purchase.update', N'purchase', N'update'), (16, N'purchase.delete', N'purchase', N'delete'),
        (17, N'sales.create', N'sales', N'create'), (18, N'sales.read', N'sales', N'read'),
        (19, N'sales.update', N'sales', N'update'), (20, N'sales.delete', N'sales', N'delete'),
        (21, N'promotion.create', N'promotion', N'create'), (22, N'promotion.read', N'promotion', N'read'),
        (23, N'promotion.update', N'promotion', N'update'), (24, N'promotion.delete', N'promotion', N'delete'),
        (25, N'hr.create', N'hr', N'create'), (26, N'hr.read', N'hr', N'read'),
        (27, N'hr.update', N'hr', N'update'), (28, N'hr.delete', N'hr', N'delete'),
        (29, N'finance.create', N'finance', N'create'), (30, N'finance.read', N'finance', N'read'),
        (31, N'finance.update', N'finance', N'update'), (32, N'finance.delete', N'finance', N'delete'),
        (33, N'store.create', N'store', N'create'), (34, N'store.read', N'store', N'read'),
        (35, N'store.update', N'store', N'update'), (36, N'store.delete', N'store', N'delete'),
        (37, N'security.create', N'security', N'create'), (38, N'security.read', N'security', N'read'),
        (39, N'security.update', N'security', N'update'), (40, N'security.delete', N'security', N'delete'),
        (41, N'closet.create', N'closet', N'create'), (42, N'closet.read', N'closet', N'read'),
        (43, N'closet.update', N'closet', N'update'), (44, N'closet.delete', N'closet', N'delete');
    SET IDENTITY_INSERT dbo.Permission OFF;
END
GO

-- RolePermission: qué puede hacer cada uno de los 9 roles.
IF NOT EXISTS (SELECT 1 FROM dbo.RolePermission)
BEGIN
    INSERT INTO dbo.RolePermission (Role_Id, Permission_Id)
    SELECT r.Id, p.Id
    FROM dbo.Role r
    CROSS JOIN dbo.Permission p
    WHERE r.Name = N'Admin';

    INSERT INTO dbo.RolePermission (Role_Id, Permission_Id)
    SELECT r.Id, p.Id
    FROM dbo.Role r
    CROSS JOIN dbo.Permission p
    WHERE r.Name = N'NationalManager'
      AND p.Id IN (1,2,3,5,6,7,9,10,11,13,14,15,17,18,19,21,22,23,25,26,27,28,29,30,31,33,34,35,36,38,42);

    INSERT INTO dbo.RolePermission (Role_Id, Permission_Id)
    SELECT r.Id, p.Id
    FROM dbo.Role r
    CROSS JOIN dbo.Permission p
    WHERE r.Name = N'AreaManager'
      AND p.Id IN (1,2,3,6,9,10,11,13,14,15,17,18,19,21,22,23,25,26,27,28,29,30,31,33,34,35,36,42);

    INSERT INTO dbo.RolePermission (Role_Id, Permission_Id)
    SELECT r.Id, p.Id
    FROM dbo.Role r
    CROSS JOIN dbo.Permission p
    WHERE r.Name = N'StoreSupervisor'
      AND p.Id IN (2,6,9,10,11,13,14,15,17,18,19,21,22,23,25,26,27,28,29,30,34,38,42,43);

    INSERT INTO dbo.RolePermission (Role_Id, Permission_Id)
    SELECT r.Id, p.Id
    FROM dbo.Role r
    CROSS JOIN dbo.Permission p
    WHERE r.Name = N'InventoryManager'
      AND p.Id IN (2,6,9,10,11,12,13,14,15,26,30,34,42,43);

    INSERT INTO dbo.RolePermission (Role_Id, Permission_Id)
    SELECT r.Id, p.Id
    FROM dbo.Role r
    CROSS JOIN dbo.Permission p
    WHERE r.Name = N'Cashier'
      AND p.Id IN (2,6,10,17,18,30,34,42);

    INSERT INTO dbo.RolePermission (Role_Id, Permission_Id)
    SELECT r.Id, p.Id
    FROM dbo.Role r
    CROSS JOIN dbo.Permission p
    WHERE r.Name = N'ImageConsultant'
      AND p.Id IN (2,6,10,17,18,22,34,42,43);

    INSERT INTO dbo.RolePermission (Role_Id, Permission_Id)
    SELECT r.Id, p.Id
    FROM dbo.Role r
    CROSS JOIN dbo.Permission p
    WHERE r.Name = N'Cleaner'
      AND p.Id IN (10,34,42);

    INSERT INTO dbo.RolePermission (Role_Id, Permission_Id)
    SELECT r.Id, p.Id
    FROM dbo.Role r
    CROSS JOIN dbo.Permission p
    WHERE r.Name = N'Customer'
      AND p.Id IN (6,18,34,42,43);
END
GO

-- Permisos nuevos que también deben existir en bases ya creadas.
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

-- Account: exactamente 25 cuentas (20 de personal + 5 clientes).
-- PasswordHash: PasswordHasher<string>. Todas usan Pedestal.2026 salvo admin (Pedestal.Admin2026).
-- El hash no incluye el nombre de usuario (el PasswordHasher actual lo ignora), por eso
-- una misma cadena sirve para las 25 cuentas. Si el backend cambia a un hasher con sal
-- por usuario, hay que regenerar cada hash con el usuario correspondiente.
IF NOT EXISTS (SELECT 1 FROM dbo.Account)
BEGIN
    SET IDENTITY_INSERT dbo.Account ON;
    INSERT INTO dbo.Account (Id, Person_Id, Username, PasswordHash, IsLocked, FailedAttempts, LastLoginDate) VALUES
        (1,  1,  N'admin',            N'AQAAAAIAAYagAAAAEEFEdqAODkS2iBwC6HIijWPaSXTcDc5BZNGUSWYJth8q1IKhyEb0i9YQIZnDpV6URQ==', 0, 0, '2026-12-01T08:00:00'),
        (2,  2,  N'gerente.nacional', N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-02T08:10:00'),
        (3,  3,  N'gerente.centro',   N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-02T09:00:00'),
        (4,  4,  N'gerente.norte',    N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-02T09:15:00'),
        (5,  5,  N'gerente.sur',      N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-02T09:30:00'),
        (6,  6,  N'sup.centro',       N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-03T07:55:00'),
        (7,  7,  N'inv.centro',       N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-03T07:40:00'),
        (8,  8,  N'caja.centro',      N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-03T08:05:00'),
        (9,  9,  N'asesor.centro',    N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-03T10:20:00'),
        (10, 10, N'limpieza.centro',  N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-03T06:30:00'),
        (11, 11, N'sup.norte',        N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-03T08:12:00'),
        (12, 12, N'inv.norte',        N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-03T07:50:00'),
        (13, 13, N'caja.norte',       N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-03T08:20:00'),
        (14, 14, N'asesor.norte',     N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-03T09:45:00'),
        (15, 15, N'limpieza.norte',   N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-03T06:45:00'),
        (16, 16, N'sup.sur',          N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-04T08:00:00'),
        (17, 17, N'inv.sur',          N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-04T07:35:00'),
        (18, 18, N'caja.sur',         N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-04T08:15:00'),
        (19, 19, N'asesor.sur',       N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-04T10:05:00'),
        (20, 20, N'limpieza.sur',     N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-04T06:40:00'),
        (21, 21, N'cliente1',         N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-05T11:20:00'),
        (22, 22, N'cliente2',         N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-05T12:00:00'),
        (23, 23, N'cliente3',         N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-05T18:30:00'),
        (24, 24, N'cliente4',         N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-06T09:10:00'),
        (25, 25, N'cliente5',         N'AQAAAAIAAYagAAAAEL1XQmE7rKjWgwVdvEui0BLHuNj1myu8n8YuJYLCGdauaEylkcjycS54MzPUCYClQQ==', 0, 0, '2026-12-06T16:45:00');
    SET IDENTITY_INSERT dbo.Account OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.AccountRole)
BEGIN
    INSERT INTO dbo.AccountRole (Account_Id, Role_Id) VALUES
        (1, 1),
        (2, 2),
        (3, 3), (4, 3), (5, 3),
        (6, 4), (7, 5), (8, 6), (9, 7), (10, 8),
        (11, 4), (12, 5), (13, 6), (14, 7), (15, 8),
        (16, 4), (17, 5), (18, 6), (19, 7), (20, 8),
        (21, 9), (22, 9), (23, 9), (24, 9), (25, 9);
END
GO

-- User: perfil de tienda virtual de los 5 clientes.
IF NOT EXISTS (SELECT 1 FROM dbo.[User])
BEGIN
    SET IDENTITY_INSERT dbo.[User] ON;
    INSERT INTO dbo.[User] (Id, Person_Id) VALUES
        (1, 21), (2, 22), (3, 23), (4, 24), (5, 25);
    SET IDENTITY_INSERT dbo.[User] OFF;
END
GO

-- Pool de clientes web (usuario → persona) para las facturas y los cupones.
IF OBJECT_ID(N'tempdb..#CustomerPool') IS NOT NULL DROP TABLE #CustomerPool;
CREATE TABLE #CustomerPool (n INT NOT NULL PRIMARY KEY, PersonId INT NOT NULL, UserId INT NOT NULL);
INSERT INTO #CustomerPool (n, PersonId, UserId)
SELECT ROW_NUMBER() OVER (ORDER BY u.Id), u.Person_Id, u.Id
FROM dbo.[User] u
WHERE u.Active = 1;
GO

-- ---------------------------------------------------------------
-- 5.2 Organización: país, áreas, tiendas, empleados
-- ---------------------------------------------------------------

IF NOT EXISTS (SELECT 1 FROM dbo.WorkArea)
BEGIN
    SET IDENTITY_INSERT dbo.WorkArea ON;
    INSERT INTO dbo.WorkArea (Id, Name, Nation_Id, Description) VALUES
        (1, N'Zona Centro', 1, N'Área comercial de Tegucigalpa y zona central'),
        (2, N'Zona Norte',  1, N'Área comercial de San Pedro Sula y La Ceiba'),
        (3, N'Zona Sur',    1, N'Área comercial de Choluteca y Comayagua');
    SET IDENTITY_INSERT dbo.WorkArea OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Store)
BEGIN
    SET IDENTITY_INSERT dbo.Store ON;
    INSERT INTO dbo.Store (Id, Name, Direction, StoreType, WorkArea_Id) VALUES
        (1, N'Pedestal Tegucigalpa Centro',   N'Centro, Tegucigalpa',     N'PHYSICAL',  1),
        (2, N'Pedestal Tegucigalpa Mall',     N'Multiplaza, Tegucigalpa', N'PHYSICAL',  1),
        (3, N'Pedestal Tienda Virtual',       N'Canal en línea',          N'VIRTUAL',   1),
        (4, N'Pedestal San Pedro Sula Centro', N'Centro, San Pedro Sula', N'PHYSICAL',  2),
        (5, N'Pedestal San Pedro Sula Mall',  N'City Mall, San Pedro Sula', N'PHYSICAL', 2),
        (6, N'Pedestal La Ceiba Centro',      N'Centro, La Ceiba',        N'PHYSICAL',  2),
        (7, N'Pedestal Choluteca Centro',     N'Centro, Choluteca',       N'PHYSICAL',  3),
        (8, N'Pedestal Choluteca Plaza',      N'Plaza Sur, Choluteca',    N'PHYSICAL',  3),
        (9, N'Pedestal Comayagua Centro',     N'Centro, Comayagua',       N'PHYSICAL',  3);
    SET IDENTITY_INSERT dbo.Store OFF;
END
GO

-- Índices estables para la siembra generada. Las tablas siguientes se llenan tomando
-- filas de estos pools por posición (n) y no por Id, así la siembra no depende de qué
-- números asigne IDENTITY ni del orden en que se hayan creado los registros.
-- Son tablas temporales de sesión: ejecutá el archivo completo en una sola conexión.
IF OBJECT_ID(N'tempdb..#StorePool') IS NOT NULL DROP TABLE #StorePool;
CREATE TABLE #StorePool (n INT NOT NULL PRIMARY KEY, StoreId INT NOT NULL, IsVirtual BIT NOT NULL);
INSERT INTO #StorePool (n, StoreId, IsVirtual)
SELECT ROW_NUMBER() OVER (ORDER BY Id), Id, CASE WHEN StoreType = 'VIRTUAL' THEN 1 ELSE 0 END
FROM dbo.Store
WHERE Active = 1;

IF OBJECT_ID(N'tempdb..#PhysicalStorePool') IS NOT NULL DROP TABLE #PhysicalStorePool;
CREATE TABLE #PhysicalStorePool (n INT NOT NULL PRIMARY KEY, StoreId INT NOT NULL);
INSERT INTO #PhysicalStorePool (n, StoreId)
SELECT ROW_NUMBER() OVER (ORDER BY Id), Id
FROM dbo.Store
WHERE Active = 1 AND StoreType <> 'VIRTUAL';

IF OBJECT_ID(N'tempdb..#SupplierPool') IS NOT NULL DROP TABLE #SupplierPool;
CREATE TABLE #SupplierPool (n INT NOT NULL PRIMARY KEY, SupplierId INT NOT NULL);
INSERT INTO #SupplierPool (n, SupplierId)
SELECT ROW_NUMBER() OVER (ORDER BY Id), Id
FROM dbo.Supplier
WHERE Active = 1;
GO

-- Position: 15 cargos, cada uno apunta a uno de los 9 roles.
IF NOT EXISTS (SELECT 1 FROM dbo.Position)
BEGIN
    SET IDENTITY_INSERT dbo.Position ON;
    INSERT INTO dbo.Position (Id, Name, Description, Role_Id) VALUES
        (1,  N'Owner',                  N'Dueño de la empresa', 1),
        (2,  N'National Manager',       N'Jefe nacional', 2),
        (3,  N'Area Manager',           N'Jefe de área', 3),
        (4,  N'Store Supervisor',       N'Jefe de tienda', 4),
        (5,  N'Assistant Store Supervisor', N'Subjefe de tienda', 4),
        (6,  N'Warehouse Supervisor',   N'Supervisor de bodega', 4),
        (7,  N'Inventory Manager',      N'Administrador de inventario', 5),
        (8,  N'Stock Clerk',            N'Auxiliar de inventario', 5),
        (9,  N'Warehouse Clerk',        N'Encargado de bodega', 5),
        (10, N'Cashier',                N'Cajero de tienda', 6),
        (11, N'Senior Cashier',         N'Cajero principal', 6),
        (12, N'Image Consultant',       N'Asesor de imagen', 7),
        (13, N'Visual Merchandiser',    N'Encargado de exhibición', 7),
        (14, N'Cleaner',                N'Encargado de limpieza', 8),
        (15, N'Maintenance Assistant',  N'Auxiliar de mantenimiento', 8);
    SET IDENTITY_INSERT dbo.Position OFF;
END
GO

-- Employee: 20 empleados (admin, nacional, 3 jefes de área y 15 de tienda).
IF NOT EXISTS (SELECT 1 FROM dbo.Employee)
BEGIN
    SET IDENTITY_INSERT dbo.Employee ON;
    INSERT INTO dbo.Employee (Id, Person_Id, HireDate, Salary) VALUES
        (1, 1, '2018-01-15', 150000.00),
        (2, 2, '2019-03-01',  90000.00),
        (3, 3, '2020-05-10',  52000.00), (4, 4, '2020-06-15',  52000.00), (5, 5, '2021-02-01',  48000.00),
        (6, 6, '2022-01-10',  26000.00), (7, 7, '2022-03-01',  19000.00), (8, 8, '2022-04-12',  15500.00),
        (9, 9, '2023-02-20',  16500.00), (10, 10, '2023-05-02', 11500.00),
        (11, 11, '2022-02-14', 26000.00), (12, 12, '2022-06-01', 19000.00), (13, 13, '2022-08-15', 15500.00),
        (14, 14, '2023-03-06', 16500.00), (15, 15, '2023-09-11', 11500.00),
        (16, 16, '2022-01-24', 26000.00), (17, 17, '2022-07-18', 19000.00), (18, 18, '2022-10-03', 15500.00),
        (19, 19, '2023-04-17', 16500.00), (20, 20, '2023-11-20', 11500.00);
    SET IDENTITY_INSERT dbo.Employee OFF;
END
GO

-- PositionHistorial: asignación vigente de cada empleado.
-- Jefes (admin, nacional y de área) se asignan al área; el personal a una tienda.
IF NOT EXISTS (SELECT 1 FROM dbo.PositionHistorial)
BEGIN
    SET IDENTITY_INSERT dbo.PositionHistorial ON;
    INSERT INTO dbo.PositionHistorial (Id, Employee_Id, Position_Id, Store_Id, WorkArea_Id, FirstDate, LastDate, Salary) VALUES
        (1,  1,  1,  NULL, 1, '2018-01-15', NULL, 150000.00),
        (2,  2,  2,  NULL, 1, '2019-03-01', NULL,  90000.00),
        (3,  3,  3,  NULL, 1, '2020-05-10', NULL,  52000.00),
        (4,  4,  3,  NULL, 2, '2020-06-15', NULL,  52000.00),
        (5,  5,  3,  NULL, 3, '2021-02-01', NULL,  48000.00),
        (6,  6,  4,  1,    NULL, '2022-01-10', NULL, 26000.00),
        (7,  7,  7,  1,    NULL, '2022-03-01', NULL, 19000.00),
        (8,  8,  10, 2,    NULL, '2022-04-12', NULL, 15500.00),
        (9,  9,  12, 3,    NULL, '2023-02-20', NULL, 16500.00),
        (10, 10, 14, 1,    NULL, '2023-05-02', NULL, 11500.00),
        (11, 11, 4,  4,    NULL, '2022-02-14', NULL, 26000.00),
        (12, 12, 7,  4,    NULL, '2022-06-01', NULL, 19000.00),
        (13, 13, 10, 5,    NULL, '2022-08-15', NULL, 15500.00),
        (14, 14, 12, 6,    NULL, '2023-03-06', NULL, 16500.00),
        (15, 15, 14, 4,    NULL, '2023-09-11', NULL, 11500.00),
        (16, 16, 4,  7,    NULL, '2022-01-24', NULL, 26000.00),
        (17, 17, 7,  7,    NULL, '2022-07-18', NULL, 19000.00),
        (18, 18, 10, 8,    NULL, '2022-10-03', NULL, 15500.00),
        (19, 19, 12, 9,    NULL, '2023-04-17', NULL, 16500.00),
        (20, 20, 14, 7,    NULL, '2023-11-20', NULL, 11500.00);
    SET IDENTITY_INSERT dbo.PositionHistorial OFF;
END
GO

-- CashRegister: una caja por tienda física (la tienda virtual no tiene POS).
IF NOT EXISTS (SELECT 1 FROM dbo.CashRegister)
BEGIN
    SET IDENTITY_INSERT dbo.CashRegister ON;
    INSERT INTO dbo.CashRegister (Id, Store_Id, Name, Description) VALUES
        (1, 1, N'Caja Principal', N'Caja de la tienda Tegucigalpa Centro'),
        (2, 2, N'Caja Principal', N'Caja de la tienda Tegucigalpa Mall'),
        (3, 4, N'Caja Principal', N'Caja de la tienda San Pedro Sula Centro'),
        (4, 5, N'Caja Principal', N'Caja de la tienda San Pedro Sula Mall'),
        (5, 6, N'Caja Principal', N'Caja de la tienda La Ceiba Centro'),
        (6, 7, N'Caja Principal', N'Caja de la tienda Choluteca Centro'),
        (7, 8, N'Caja Principal', N'Caja de la tienda Choluteca Plaza'),
        (8, 9, N'Caja Principal', N'Caja de la tienda Comayagua Centro');
    SET IDENTITY_INSERT dbo.CashRegister OFF;
END
GO

-- CashShift: 32 turnos (4 por tienda) repartidos en el último mes.
IF NOT EXISTS (SELECT 1 FROM dbo.CashShift)
BEGIN
    DECLARE @shift INT = 1;
    DECLARE @shiftStore INT;
    DECLARE @empForShift INT;

    WHILE @shift <= 32
    BEGIN
        SET @shiftStore = CASE @shift % 8 WHEN 0 THEN 9 WHEN 1 THEN 1 WHEN 2 THEN 2 WHEN 3 THEN 4 WHEN 4 THEN 5 WHEN 5 THEN 6 WHEN 6 THEN 7 ELSE 8 END;
        SET @empForShift = CASE WHEN @shiftStore <= 3 THEN 8 WHEN @shiftStore <= 6 THEN 13 ELSE 18 END;

        INSERT INTO dbo.CashShift (CashRegister_Id, Employee_Id, OpenedAt, ClosedAt, OpeningAmount, ClosingAmount, Status)
        SELECT cr.Id,
               @empForShift,
               DATEADD(hour, 8, CAST(DATEADD(day, -((@shift / 8) * 7 + (@shift % 7)), SYSUTCDATETIME()) AS DATETIME2)),
               DATEADD(hour, 18, CAST(DATEADD(day, -((@shift / 8) * 7 + (@shift % 7)), SYSUTCDATETIME()) AS DATETIME2)),
               1500.00,
               1500.00 + (@shift * 35),
               'CLOSED'
        FROM dbo.CashRegister cr
        WHERE cr.Store_Id = @shiftStore;

        SET @shift = @shift + 1;
    END
END
GO

-- Attendance: 20 empleados × los últimos 14 días hábiles.
IF NOT EXISTS (SELECT 1 FROM dbo.Attendance)
BEGIN
    DECLARE @dayOffset INT = 1;
    DECLARE @workDay DATE;

    WHILE @dayOffset <= 14
    BEGIN
        SET @workDay = CAST(DATEADD(day, -@dayOffset, SYSUTCDATETIME()) AS DATE);

        IF DATEDIFF(day, CAST('19000107' AS DATE), @workDay) % 7 NOT IN (0, 6)
        BEGIN
            INSERT INTO dbo.Attendance (Employee_Id, Store_Id, WorkDate, CheckIn, CheckOut)
            SELECT e.Id,
                   ISNULL(ph.Store_Id, 1),
                   @workDay,
                   DATEADD(minute, 475 + (e.Id % 4) * 5, CAST(@workDay AS DATETIME2)),
                   DATEADD(minute, 1020 + (e.Id % 5) * 4, CAST(@workDay AS DATETIME2))
            FROM dbo.Employee e
            LEFT JOIN dbo.PositionHistorial ph
                   ON ph.Employee_Id = e.Id AND ph.LastDate IS NULL;
        END

        SET @dayOffset = @dayOffset + 1;
    END
END
GO

-- Payroll: 60 planillas (20 empleados × 3 meses). Las dos primeras pagadas.
IF NOT EXISTS (SELECT 1 FROM dbo.Payroll)
BEGIN
    -- El personal sin tienda (dueño, jefe nacional y jefes de área) se carga a la tienda
    -- virtual, que funciona como centro de costo corporativo.
    INSERT INTO dbo.Payroll (Employee_Id, Store_Id, PeriodStart, PeriodEnd, GrossAmount, Deductions, PaidDate)
    SELECT e.Id,
           COALESCE(ph.Store_Id, (SELECT MIN(StoreId) FROM #StorePool WHERE IsVirtual = 1)),
           CAST('2026-08-01' AS DATE), CAST('2026-08-31' AS DATE),
           e.Salary, ROUND(e.Salary * 0.05, 2), NULL
    FROM dbo.Employee e
    LEFT JOIN dbo.PositionHistorial ph ON ph.Employee_Id = e.Id AND ph.LastDate IS NULL;

    INSERT INTO dbo.Payroll (Employee_Id, Store_Id, PeriodStart, PeriodEnd, GrossAmount, Deductions, PaidDate)
    SELECT e.Id,
           COALESCE(ph.Store_Id, (SELECT MIN(StoreId) FROM #StorePool WHERE IsVirtual = 1)),
           CAST('2026-09-01' AS DATE), CAST('2026-09-30' AS DATE),
           e.Salary, ROUND(e.Salary * 0.05, 2), CAST('2026-09-30' AS DATE)
    FROM dbo.Employee e
    LEFT JOIN dbo.PositionHistorial ph ON ph.Employee_Id = e.Id AND ph.LastDate IS NULL;

    INSERT INTO dbo.Payroll (Employee_Id, Store_Id, PeriodStart, PeriodEnd, GrossAmount, Deductions, PaidDate)
    SELECT e.Id,
           COALESCE(ph.Store_Id, (SELECT MIN(StoreId) FROM #StorePool WHERE IsVirtual = 1)),
           CAST('2026-10-01' AS DATE), CAST('2026-10-31' AS DATE),
           e.Salary, ROUND(e.Salary * 0.05, 2), NULL
    FROM dbo.Employee e
    LEFT JOIN dbo.PositionHistorial ph ON ph.Employee_Id = e.Id AND ph.LastDate IS NULL;
END
GO

-- StoreSupplier: cada tienda trabaja con 3 proveedores del catálogo global.
IF NOT EXISTS (SELECT 1 FROM dbo.StoreSupplier)
BEGIN
    INSERT INTO dbo.StoreSupplier (Store_Id, Supplier_Id, AssignedDate, AssignedByEmployee_Id)
    SELECT s.Id,
           sp.SupplierId,
           CAST('2025-01-15' AS DATE),
           sup.Employee_Id
    FROM dbo.Store s
    CROSS JOIN (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2) k
    CROSS APPLY (SELECT SupplierId FROM #SupplierPool
                 WHERE n = ((s.Id + k.n) % (SELECT COUNT(*) FROM #SupplierPool)) + 1) sp
    OUTER APPLY (SELECT TOP 1 ph.Employee_Id
                 FROM dbo.PositionHistorial ph
                 WHERE ph.Store_Id = s.Id AND ph.LastDate IS NULL AND ph.Active = 1
                 ORDER BY ph.Employee_Id) sup;
END
GO

-- ---------------------------------------------------------------
-- 5.3 Catálogo: tipos, prendas, tallas, colores y variantes
-- ---------------------------------------------------------------

IF NOT EXISTS (SELECT 1 FROM dbo.ClotheType)
BEGIN
    SET IDENTITY_INSERT dbo.ClotheType ON;
    INSERT INTO dbo.ClotheType (Id, Name, Description) VALUES
        (1,  N'Camisas',        N'Camisas formales e informales'),
        (2,  N'Camisetas',      N'Camisetas y playeras'),
        (3,  N'Pantalones',     N'Pantalones de vestir y casuales'),
        (4,  N'Jeans',          N'Pantalones de mezclilla'),
        (5,  N'Faldas',         N'Faldas de distintas telas'),
        (6,  N'Vestidos',       N'Vestidos casuales y de gala'),
        (7,  N'Blusas',         N'Blusas y tops'),
        (8,  N'Chaquetas',      N'Chaquetas y cazadoras'),
        (9,  N'Abrigos',        N'Abrigos y gabardinas'),
        (10, N'Suéteres',       N'Suéteres y tejidos'),
        (11, N'Shorts',         N'Shorts deportivos y casuales'),
        (12, N'Trajes de baño', N'Ropa de playa y piscina'),
        (13, N'Ropa interior',  N'Ropa interior y pijamas'),
        (14, N'Calzado',        N'Calzado casual y deportivo'),
        (15, N'Accesorios',     N'Cinturones, gorras y bufandas');
    SET IDENTITY_INSERT dbo.ClotheType OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Size)
BEGIN
    SET IDENTITY_INSERT dbo.Size ON;
    INSERT INTO dbo.Size (Id, Name, SortOrder) VALUES
        (1, N'XS', 1), (2, N'S', 2), (3, N'M', 3), (4, N'L', 4), (5, N'XL', 5),
        (6, N'XXL', 6), (7, N'XXXL', 7), (8, N'36', 8), (9, N'38', 9), (10, N'40', 10),
        (11, N'42', 11), (12, N'44', 12), (13, N'46', 13), (14, N'48', 14), (15, N'50', 15);
    SET IDENTITY_INSERT dbo.Size OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Color)
BEGIN
    SET IDENTITY_INSERT dbo.Color ON;
    INSERT INTO dbo.Color (Id, Name, HexCode) VALUES
        (1, N'Negro', N'#000000'), (2, N'Blanco', N'#FFFFFF'), (3, N'Gris', N'#808080'),
        (4, N'Azul marino', N'#1B2631'), (5, N'Celeste', N'#AED6F1'), (6, N'Rojo', N'#C0392B'),
        (7, N'Verde', N'#27AE60'), (8, N'Amarillo', N'#F1C40F'), (9, N'Beige', N'#F5DEB3'),
        (10, N'Café', N'#795548'), (11, N'Rosa', N'#E91E63'), (12, N'Morado', N'#8E44AD'),
        (13, N'Naranja', N'#E67E22'), (14, N'Turquesa', N'#1ABC9C'), (15, N'Vino', N'#722F37');
    SET IDENTITY_INSERT dbo.Color OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Clothe)
BEGIN
    SET IDENTITY_INSERT dbo.Clothe ON;
    INSERT INTO dbo.Clothe (Id, Name, ClotheType_Id, Brand, Description, BasePrice) VALUES
        (1,  N'Camisa Oxford',         1,  N'Nautica',     N'Camisa formal de algodón', 850.00),
        (2,  N'Camisa de lino',        1,  N'Zara',        N'Camisa fresca de lino', 990.00),
        (3,  N'Camiseta básica',       2,  N'Hanes',       N'Camiseta de algodón peinado', 320.00),
        (4,  N'Camiseta oversize',     2,  N'H&M',         N'Camiseta de corte amplio', 450.00),
        (5,  N'Pantalón chino',        3,  N'Dockers',     N'Pantalón casual de gabardina', 780.00),
        (6,  N'Pantalón formal',       3,  N'Perry Ellis', N'Pantalón de vestir', 1250.00),
        (7,  N'Jean recto',            4,  N'Levi''s',     N'Jean de corte recto', 1450.00),
        (8,  N'Jean skinny',           4,  N'Wrangler',    N'Jean ajustado elástico', 1290.00),
        (9,  N'Falda plisada',         5,  N'Zara',        N'Falda plisada midi', 690.00),
        (10, N'Falda lápiz',           5,  N'Mango',       N'Falda de corte recto', 720.00),
        (11, N'Vestido floral',        6,  N'H&M',         N'Vestido estampado de verano', 1100.00),
        (12, N'Vestido de noche',      6,  N'Mango',       N'Vestido largo de gala', 2450.00),
        (13, N'Blusa de seda',         7,  N'Zara',        N'Blusa fluida de seda', 980.00),
        (14, N'Blusa manga corta',     7,  N'H&M',         N'Blusa casual de algodón', 520.00),
        (15, N'Chaqueta de mezclilla', 8,  N'Levi''s',     N'Chaqueta clásica de jean', 1650.00),
        (16, N'Chaqueta bomber',       8,  N'Nautica',     N'Chaqueta ligera bomber', 1890.00),
        (17, N'Abrigo largo',          9,  N'Perry Ellis', N'Abrigo de lana', 2750.00),
        (18, N'Gabardina',             9,  N'Zara',        N'Gabardina impermeable', 2390.00),
        (19, N'Suéter de lana',        10, N'Nautica',     N'Suéter tejido de lana', 950.00),
        (20, N'Suéter cuello alto',    10, N'H&M',         N'Suéter de cuello alto', 880.00),
        (21, N'Short deportivo',       11, N'Nike',        N'Short de entrenamiento', 640.00),
        (22, N'Traje de baño',         12, N'Speedo',      N'Traje de baño de una pieza', 890.00),
        (23, N'Pijama de algodón',     13, N'Hanes',       N'Pijama de dos piezas', 700.00),
        (24, N'Tenis casual',          14, N'Nike',        N'Tenis de uso diario', 2100.00);
    SET IDENTITY_INSERT dbo.Clothe OFF;
END
GO

-- ClotheVariant: 4 variantes por prenda (96 en total).
IF NOT EXISTS (SELECT 1 FROM dbo.ClotheVariant)
BEGIN
    DECLARE @clotheId INT = 1;

    WHILE @clotheId <= 24
    BEGIN
        INSERT INTO dbo.ClotheVariant (Clothe_Id, Size_Id, Color_Id, Sku, MinStock)
        SELECT @clotheId,
               sz.Id,
               ((@clotheId + sz.Id) % 15) + 1,
               CONCAT(N'PED-', RIGHT(N'0000' + CAST(@clotheId AS NVARCHAR(4)), 4), N'-', RIGHT(N'00' + CAST(sz.Id AS NVARCHAR(2)), 2), N'-', RIGHT(N'00' + CAST(((@clotheId + sz.Id) % 15) + 1 AS NVARCHAR(2)), 2)),
               5
        FROM dbo.Size sz
        WHERE sz.Id IN (2, 3, 4, 5);

        SET @clotheId = @clotheId + 1;
    END
END
GO

-- Pool de variantes (con su precio de venta vigente) para toda la siembra generada.
IF OBJECT_ID(N'tempdb..#VariantPool') IS NOT NULL DROP TABLE #VariantPool;
CREATE TABLE #VariantPool (n INT NOT NULL PRIMARY KEY, VariantId INT NOT NULL, Price DECIMAL(18,2) NOT NULL);
INSERT INTO #VariantPool (n, VariantId, Price)
SELECT ROW_NUMBER() OVER (ORDER BY cv.Id), cv.Id, ISNULL(cv.PriceOverride, c.BasePrice)
FROM dbo.ClotheVariant cv
JOIN dbo.Clothe c ON c.Id = cv.Clothe_Id;
GO

-- Rack: 2 estanterías por tienda (18). Cubicle: 3 cubículos por estantería (54).
IF NOT EXISTS (SELECT 1 FROM dbo.Rack)
BEGIN
    INSERT INTO dbo.Rack (Store_Id, RackNumber, Zone, Name, Description)
    SELECT s.Id,
           CONCAT(N'R-0', r.n),
           CASE WHEN r.n = 1 THEN 'WAREHOUSE' ELSE 'POS' END,
           CONCAT(N'Estantería ', r.n),
           CASE WHEN r.n = 1 THEN N'Bodega de la tienda' ELSE N'Piso de venta' END
    FROM dbo.Store s
    CROSS JOIN (SELECT 1 AS n UNION ALL SELECT 2) r;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Cubicle)
BEGIN
    INSERT INTO dbo.Cubicle (Rack_Id, CubicleNumber, Name, Description)
    SELECT r.Id,
           CONCAT(N'C-0', c.n),
           CONCAT(N'Cubículo ', c.n, N' de ', r.RackNumber),
           N'Espacio de exhibición'
    FROM dbo.Rack r
    CROSS JOIN (SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3) c;
END
GO

-- ClothesInCubicle: 6 variantes distintas por cubículo con stock.
IF NOT EXISTS (SELECT 1 FROM dbo.ClothesInCubicle)
BEGIN
    DECLARE @cub INT;
    DECLARE @maxCub INT = (SELECT MAX(Id) FROM dbo.Cubicle);
    DECLARE @variantTotal INT = (SELECT COUNT(*) FROM dbo.ClotheVariant);
    DECLARE @k INT;
    DECLARE @variantPos INT;
    DECLARE @variantId INT;

    SET @cub = (SELECT MIN(Id) FROM dbo.Cubicle);

    WHILE @cub <= @maxCub
    BEGIN
        SET @k = 0;

        WHILE @k < 6
        BEGIN
            SET @variantPos = ((@cub * 7 + @k * 13) % @variantTotal) + 1;
            SET @variantId = (SELECT VariantId FROM #VariantPool WHERE n = @variantPos);

            IF NOT EXISTS (SELECT 1 FROM dbo.ClothesInCubicle WHERE Cubicle_Id = @cub AND ClotheVariant_Id = @variantId)
            BEGIN
                INSERT INTO dbo.ClothesInCubicle (Cubicle_Id, ClotheVariant_Id, Quantity)
                VALUES (@cub, @variantId, ((@cub * 5 + @k * 7) % 36) + 5);
            END

            SET @k = @k + 1;
        END

        SET @cub = @cub + 1;
    END
END
GO

-- ---------------------------------------------------------------
-- 5.4 Impuestos, descuentos, cupones y pagos
-- ---------------------------------------------------------------

IF NOT EXISTS (SELECT 1 FROM dbo.Taxes)
BEGIN
    SET IDENTITY_INSERT dbo.Taxes ON;
    INSERT INTO dbo.Taxes (Id, Name, Percentage) VALUES
        (1, N'ISV 15%', 15.00), (2, N'ISV 18%', 18.00), (3, N'Exento 0%', 0.00),
        (4, N'Turismo 4%', 4.00), (5, N'Importación 10%', 10.00), (6, N'Municipal 2%', 2.00),
        (7, N'Seguridad 1%', 1.00), (8, N'Ambiental 1.5%', 1.50), (9, N'Combustible 5%', 5.00),
        (10, N'Bebidas 8%', 8.00), (11, N'Licores 12%', 12.00), (12, N'Telecom 6%', 6.00),
        (13, N'Publicidad 3%', 3.00), (14, N'Servicios 7%', 7.00), (15, N'Internacional 0.5%', 0.50);
    SET IDENTITY_INSERT dbo.Taxes OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Discounts)
BEGIN
    SET IDENTITY_INSERT dbo.Discounts ON;
    INSERT INTO dbo.Discounts (Id, Name, StartDate, FinishDate, Percentage) VALUES
        (1,  N'Rebaja de temporada',      '2026-06-01', '2026-12-31', 15.00),
        (2,  N'Liquidación de verano',    '2026-06-15', '2026-09-30', 25.00),
        (3,  N'Regreso a clases',         '2026-08-01', '2026-09-15', 10.00),
        (4,  N'Black Friday',             '2026-11-20', '2026-11-30', 30.00),
        (5,  N'Cyber Monday',             '2026-11-30', '2026-12-03', 20.00),
        (6,  N'Navidad',                  '2026-12-01', '2026-12-24', 12.00),
        (7,  N'Año nuevo',                '2026-12-26', '2027-01-06', 18.00),
        (8,  N'Día de la madre',          '2026-05-01', '2026-05-15', 20.00),
        (9,  N'Día del padre',            '2026-06-10', '2026-06-20', 15.00),
        (10, N'Aniversario de la tienda', '2026-10-01', '2026-10-10', 22.00),
        (11, N'Promo denim',              '2026-07-01', '2026-08-31', 10.00),
        (12, N'Promo calzado',            '2026-09-01', '2026-10-31', 14.00),
        (13, N'Promo accesorios',         '2026-07-15', '2026-09-15', 8.00),
        (14, N'Clientes frecuentes',      '2026-01-01', '2026-12-31', 5.00),
        (15, N'Empleados',                '2026-01-01', '2026-12-31', 20.00);
    SET IDENTITY_INSERT dbo.Discounts OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.DiscountTarget)
BEGIN
    SET IDENTITY_INSERT dbo.DiscountTarget ON;
    INSERT INTO dbo.DiscountTarget (Id, Discount_Id, Clothe_Id, ClotheType_Id) VALUES
        (1,  1,  1,    NULL), (2,  1,  7,    NULL), (3,  2,  NULL, 2),
        (4,  3,  NULL, 3),    (5,  4,  12,   NULL), (6,  4,  17,   NULL),
        (7,  5,  NULL, 4),    (8,  6,  11,   NULL), (9,  7,  NULL, 6),
        (10, 8,  NULL, 7),    (11, 9,  NULL, 1),    (12, 10, 24,   NULL),
        (13, 11, NULL, 4),    (14, 12, NULL, 14),   (15, 13, NULL, 15),
        (16, 14, 3,    NULL), (17, 15, 5,    NULL);
    SET IDENTITY_INSERT dbo.DiscountTarget OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Coupons)
BEGIN
    SET IDENTITY_INSERT dbo.Coupons ON;
    INSERT INTO dbo.Coupons (Id, Name, Code, DiscountKind, Percentage, Amount, StartDate, FinishDate, MaxUses, MinPurchaseAmount) VALUES
        (1,  N'Bienvenida 10%',    N'BIENVENIDA10', 'P', 10.00, NULL,  '2026-01-01', '2026-12-31', 100, 500.00),
        (2,  N'Cupón 15%',         N'CUPON15',      'P', 15.00, NULL,  '2026-06-01', '2026-12-31', 150, 800.00),
        (3,  N'Cupón 20%',         N'CUPON20',      'P', 20.00, NULL,  '2026-07-01', '2026-12-31', 80,  1000.00),
        (4,  N'Descuento 5%',      N'DESC5',        'P', 5.00,  NULL,  '2026-01-01', '2027-01-31', NULL, 300.00),
        (5,  N'Cupón navideño',    N'NAVIDAD12',    'P', 12.00, NULL,  '2026-12-01', '2026-12-24', 60,  700.00),
        (6,  N'Cupón verano',      N'VERANO25',     'P', 25.00, NULL,  '2026-06-01', '2026-09-30', 90,  1200.00),
        (7,  N'Cupón regreso',     N'REGRE10',      'P', 10.00, NULL,  '2026-08-01', '2026-09-15', 70,  600.00),
        (8,  N'Cupón cumpleaños',  N'CUMPLE15',     'P', 15.00, NULL,  '2026-01-01', '2026-12-31', NULL, 0.00),
        (9,  N'Cupón empleado',    N'EMPLE20',      'P', 20.00, NULL,  '2026-01-01', '2026-12-31', NULL, 0.00),
        (10, N'Cupón frecuente',   N'FREQ8',        'P', 8.00,  NULL,  '2026-01-01', '2026-12-31', 200, 400.00),
        (11, N'L 100 de regalo',   N'REGALO100',    'A', NULL, 100.00, '2026-01-01', '2026-12-31', 120, 900.00),
        (12, N'L 150 de regalo',   N'REGALO150',    'A', NULL, 100.00, '2026-01-01', '2026-12-31', 100, 1000.00),
        (13, N'L 200 de regalo',   N'REGALO200',    'A', NULL, 100.00, '2026-06-01', '2026-12-31', 80,  1200.00),
        (14, N'L 50 de regalo',    N'REGALO50',     'A', NULL, 100.00, '2026-01-01', '2027-01-31', 150, 700.00),
        (15, N'L 300 de regalo',   N'REGALO300',    'A', NULL, 100.00, '2026-09-01', '2026-12-31', 50,  1500.00);
    SET IDENTITY_INSERT dbo.Coupons OFF;
END
GO

-- UserCoupon: cada cliente tiene 3 cupones disponibles en el checkout.
IF NOT EXISTS (SELECT 1 FROM dbo.UserCoupon)
BEGIN
    INSERT INTO dbo.UserCoupon (User_Id, Coupons_Id)
    SELECT u.Id, ((u.Id - 1) * 3) + k.n
    FROM dbo.[User] u
    CROSS JOIN (SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3) k;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.PaymentMethod)
BEGIN
    SET IDENTITY_INSERT dbo.PaymentMethod ON;
    INSERT INTO dbo.PaymentMethod (Id, Name, RequiresCard, AllowedInStore, AllowedOnline, ApplyDiscounts) VALUES
        (1,  N'Efectivo',                0, 1, 0, 1),
        (2,  N'Tarjeta de débito',       1, 1, 1, 1),
        (3,  N'Tarjeta de crédito',      1, 1, 1, 1),
        (4,  N'Transferencia bancaria',  0, 1, 1, 0),
        (5,  N'PayPal',                  0, 0, 1, 1),
        (6,  N'Visa',                    1, 1, 1, 1),
        (7,  N'Mastercard',              1, 1, 1, 1),
        (8,  N'American Express',        1, 1, 1, 0),
        (9,  N'Apple Pay',               0, 0, 1, 1),
        (10, N'Google Pay',              0, 0, 1, 1),
        (11, N'Tarjeta de regalo',       0, 1, 1, 1),
        (12, N'Pago contra entrega',     0, 0, 1, 0),
        (13, N'Cheque',                  0, 1, 0, 0),
        (14, N'Puntos de fidelidad',     0, 1, 1, 0),
        (15, N'Billetera móvil',         0, 1, 1, 1);
    SET IDENTITY_INSERT dbo.PaymentMethod OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.PaymentCard)
BEGIN
    SET IDENTITY_INSERT dbo.PaymentCard ON;
    INSERT INTO dbo.PaymentCard (Id, User_Id, HolderName, Brand, CardType, Last4, ExpirationDate, IsDefault) VALUES
        (1, 1, N'Carlos Cruz',     N'Visa',       'CREDIT', '4242', '2028-05-31', 1),
        (2, 1, N'Carlos Cruz',     N'Mastercard', 'DEBIT',  '1111', '2027-09-30', 0),
        (3, 2, N'María Medina',    N'Visa',       'DEBIT',  '2222', '2028-01-31', 1),
        (4, 3, N'José Martínez',   N'Mastercard', 'CREDIT', '3333', '2027-11-30', 1),
        (5, 4, N'Gabriela Funes',  N'Visa',       'CREDIT', '4444', '2029-03-31', 1),
        (6, 5, N'Héctor Flores',   N'American Express', 'CREDIT', '5555', '2028-07-31', 1),
        (7, 5, N'Héctor Flores',   N'Visa',       'DEBIT',  '6666', '2027-12-31', 0);
    SET IDENTITY_INSERT dbo.PaymentCard OFF;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.ExpenseCategory)
BEGIN
    SET IDENTITY_INSERT dbo.ExpenseCategory ON;
    INSERT INTO dbo.ExpenseCategory (Id, Name, Description) VALUES
        (1,  N'Alquiler',             N'Alquiler del local'),
        (2,  N'Energía eléctrica',    N'Recibo de energía'),
        (3,  N'Agua',                 N'Recibo de agua'),
        (4,  N'Internet',             N'Servicio de internet'),
        (5,  N'Teléfono',             N'Servicio telefónico'),
        (6,  N'Papelería',            N'Material de oficina'),
        (7,  N'Limpieza',             N'Insumos de limpieza'),
        (8,  N'Mantenimiento',        N'Reparaciones del local'),
        (9,  N'Seguridad',            N'Vigilancia y alarmas'),
        (10, N'Publicidad',           N'Campañas y material promocional'),
        (11, N'Transporte',           N'Fletes y envíos'),
        (12, N'Comisiones bancarias', N'Cargos del banco'),
        (13, N'Seguros',              N'Pólizas de la tienda'),
        (14, N'Capacitación',         N'Cursos del personal'),
        (15, N'Varios',               N'Gastos menores');
    SET IDENTITY_INSERT dbo.ExpenseCategory OFF;
END
GO

-- ---------------------------------------------------------------
-- 5.5 Compras: 30 órdenes con detalle y lote
-- ---------------------------------------------------------------

IF NOT EXISTS (SELECT 1 FROM dbo.PurchaseOrder)
BEGIN
    DECLARE @po INT = 1;

    WHILE @po <= 30
    BEGIN
        INSERT INTO dbo.PurchaseOrder (OrderNumber, Supplier_Id, Store_Id, Employee_Id, OrderDate, ReceivedDate, Status, Total, Notes)
        SELECT CONCAT(N'PO-2026-', RIGHT(N'0000' + CAST(@po AS NVARCHAR(4)), 4)),
               ((@po - 1) % 15) + 1,
               ((@po - 1) % 9) + 1,
               CASE WHEN ((@po - 1) % 9) + 1 <= 3 THEN 6 WHEN ((@po - 1) % 9) + 1 <= 6 THEN 11 ELSE 16 END,
               DATEADD(day, -(@po * 5), CAST(SYSUTCDATETIME() AS DATE)),
               CASE WHEN @po % 4 IN (2, 3) THEN DATEADD(day, -(@po * 5 - 3), CAST(SYSUTCDATETIME() AS DATE)) ELSE NULL END,
               CASE @po % 4 WHEN 0 THEN 'DRAFT' WHEN 1 THEN 'SENT' WHEN 2 THEN 'RECEIVED' ELSE 'RECEIVED' END,
               0,
               N'Reposición de inventario';

        SET @po = @po + 1;
    END
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.PurchaseOrderDetail)
BEGIN
    DECLARE @poDetail INT = 1;
    DECLARE @poId INT;
    DECLARE @poLine INT;
    DECLARE @poVariant INT;
    DECLARE @variantCount INT = (SELECT COUNT(*) FROM dbo.ClotheVariant);

    DECLARE @orders TABLE (n INT PRIMARY KEY, OrderId INT NOT NULL);
    INSERT INTO @orders (n, OrderId)
    SELECT ROW_NUMBER() OVER (ORDER BY Id), Id FROM dbo.PurchaseOrder;

    WHILE @poDetail <= 60
    BEGIN
        SET @poLine = ((@poDetail - 1) % 30) + 1;
        SET @poId = (SELECT OrderId FROM @orders WHERE n = @poLine);
        SET @poVariant = ((@poDetail * 17) % @variantCount) + 1;

        INSERT INTO dbo.PurchaseOrderDetail (PurchaseOrder_Id, ClotheVariant_Id, Quantity, UnitCost)
        SELECT @poId,
               cv.Id,
               ((@poDetail % 12) + 6),
               ROUND(c.BasePrice * 0.55, 2)
        FROM dbo.ClotheVariant cv
        JOIN dbo.Clothe c ON c.Id = cv.Clothe_Id
        WHERE cv.Id = @poVariant;

        SET @poDetail = @poDetail + 1;
    END

    UPDATE po
    SET Total = ISNULL((SELECT SUM(d.SubTotal) FROM dbo.PurchaseOrderDetail d WHERE d.PurchaseOrder_Id = po.Id), 0)
    FROM dbo.PurchaseOrder po;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Batch)
BEGIN
    INSERT INTO dbo.Batch (BatchNumber, PurchaseOrderDetail_Id, Quantity, Stock, ElaborationDate)
    SELECT CONCAT(N'LOTE-', RIGHT(N'000000' + CAST(d.Id AS NVARCHAR(6)), 6)),
           d.Id,
           d.Quantity,
           CASE WHEN d.Id % 3 = 0 THEN d.Quantity / 2 ELSE d.Quantity / 3 END,
           DATEADD(day, -((d.Id % 90) + 20), CAST(SYSUTCDATETIME() AS DATE))
    FROM dbo.PurchaseOrderDetail d;
END
GO

-- ---------------------------------------------------------------
-- 5.6 Facturación: 360 facturas (incluye el canal en línea)
-- ---------------------------------------------------------------

IF NOT EXISTS (SELECT 1 FROM dbo.Bill)
BEGIN
    DECLARE @bill INT = 1;
    DECLARE @billId INT;
    DECLARE @billStore INT;
    DECLARE @billChannel NVARCHAR(7);
    DECLARE @billEmployee INT;
    DECLARE @billShift INT;
    DECLARE @billPerson INT;
    DECLARE @billUserId INT;
    DECLARE @billVariantA INT;
    DECLARE @billVariantB INT;
    DECLARE @billQtyA INT;
    DECLARE @billQtyB INT;
    DECLARE @billPriceA DECIMAL(18,2);
    DECLARE @billPriceB DECIMAL(18,2);
    DECLARE @billSub DECIMAL(18,2);
    DECLARE @billTax DECIMAL(18,2);
    DECLARE @billShip DECIMAL(18,2);
    DECLARE @billCoupon DECIMAL(18,2);
    DECLARE @billStatus NVARCHAR(10);
    DECLARE @billDate DATETIME2;
    DECLARE @billDetailId INT;
    DECLARE @billCard INT;
    DECLARE @billDirection INT;
    DECLARE @vTotal INT = (SELECT COUNT(*) FROM #VariantPool);
    DECLARE @physicalCount INT = (SELECT COUNT(*) FROM #PhysicalStorePool);
    DECLARE @virtualStore INT = (SELECT MIN(StoreId) FROM #StorePool WHERE IsVirtual = 1);
    DECLARE @physicalIndex INT;
    DECLARE @physicalCursor INT = 0;

    DECLARE @variantList TABLE (n INT PRIMARY KEY, VariantId INT NOT NULL, Price DECIMAL(18,2) NOT NULL);
    INSERT INTO @variantList (n, VariantId, Price)
    SELECT n, VariantId, Price FROM #VariantPool;

    WHILE @bill <= 360
    BEGIN
        -- 25% de la venta es en línea (tienda virtual); el resto rota entre las físicas.
        -- El cursor de tiendas avanza solo con las ventas físicas: así el reparto no se
        -- correlaciona con el módulo que elige el canal (si no, hay tiendas que nunca venden).
        -- Las dos últimas tiendas físicas venden menos a propósito para que el panel
        -- muestre tiendas en pérdida junto a las que ganan.
        IF @bill % 4 = 0
            SET @billStore = @virtualStore;
        ELSE
        BEGIN
            SET @physicalCursor = (@physicalCursor % @physicalCount) + 1;
            SET @physicalIndex = @physicalCursor;

            IF @physicalCursor >= @physicalCount - 1 AND @bill % 5 <> 0
                SET @physicalIndex = 1;

            SET @billStore = (SELECT StoreId FROM #PhysicalStorePool WHERE n = @physicalIndex);
        END

        SET @billChannel = CASE WHEN @billStore = @virtualStore THEN 'ONLINE' ELSE 'INSTORE' END;

        -- Cajero de la misma área de la tienda que vende (si no hubiera, el jefe de esa tienda).
        SET @billEmployee = CASE WHEN @billChannel = 'ONLINE' THEN NULL
                                 ELSE COALESCE(
                                     (SELECT TOP 1 e.Id
                                      FROM dbo.Employee e
                                      JOIN dbo.PositionHistorial ph ON ph.Employee_Id = e.Id AND ph.LastDate IS NULL
                                      JOIN dbo.Position pos ON pos.Id = ph.Position_Id
                                      JOIN dbo.Role rl ON rl.Id = pos.Role_Id
                                      WHERE rl.Name = N'Cashier'
                                        AND ph.Store_Id IN (SELECT s2.Id FROM dbo.Store s2
                                                            WHERE s2.WorkArea_Id = (SELECT s3.WorkArea_Id FROM dbo.Store s3 WHERE s3.Id = @billStore))
                                      ORDER BY e.Id),
                                     (SELECT TOP 1 ph2.Employee_Id
                                      FROM dbo.PositionHistorial ph2
                                      WHERE ph2.Store_Id = @billStore AND ph2.LastDate IS NULL
                                      ORDER BY ph2.Employee_Id)) END;
        SET @billShift = CASE WHEN @billChannel = 'ONLINE' THEN NULL ELSE
                                 (SELECT MIN(cs.Id)
                                  FROM dbo.CashShift cs
                                  JOIN dbo.CashRegister cr ON cr.Id = cs.CashRegister_Id
                                  WHERE cr.Store_Id = @billStore) END;
        SET @billPerson = (SELECT PersonId FROM #CustomerPool
                           WHERE n = ((@bill - 1) % (SELECT COUNT(*) FROM #CustomerPool)) + 1);
        SET @billUserId = (SELECT UserId FROM #CustomerPool WHERE PersonId = @billPerson);
        SET @billDate = DATEADD(day, -((@bill * 7) % 170), SYSUTCDATETIME());
        SET @billStatus = CASE WHEN @bill % 19 = 0 THEN 'CANCELLED'
                               WHEN @bill % 13 = 0 THEN 'PENDING'
                               WHEN @billChannel = 'ONLINE' THEN 'SHIPPED'
                               ELSE 'PAID' END;

        SET @billVariantA = ((@bill * 5) % @vTotal) + 1;
        SET @billVariantB = ((@bill * 11 + 7) % @vTotal) + 1;
        IF @billVariantB = @billVariantA SET @billVariantB = ((@billVariantB % @vTotal) + 1);

        SET @billQtyA = (@bill % 3) + 2;
        SET @billQtyB = (@bill % 3) + 1;
        SET @billPriceA = (SELECT Price FROM @variantList WHERE n = @billVariantA);
        SET @billPriceB = (SELECT Price FROM @variantList WHERE n = @billVariantB);
        SET @billSub = (@billQtyA * @billPriceA) + (@billQtyB * @billPriceB);
        SET @billTax = ROUND(@billSub * 0.15, 2);
        SET @billShip = CASE WHEN @billChannel = 'ONLINE' THEN 60.00 ELSE 0.00 END;
        -- El cupón solo se aplica si el cliente lo tiene asignado, la factura está cobrada
        -- y el cupón sigue vigente: una factura anulada o pendiente no lo consume.
        SET @billCoupon = CASE WHEN @bill % 7 = 0
                                AND @billStatus IN ('PAID', 'SHIPPED', 'DELIVERED')
                                AND EXISTS (SELECT 1
                                            FROM dbo.UserCoupon uc
                                            JOIN dbo.Coupons cp ON cp.Id = uc.Coupons_Id
                                            WHERE uc.User_Id = @billUserId AND uc.Active = 1
                                              AND cp.Code = N'REGALO100' AND cp.Active = 1
                                              AND CAST(SYSUTCDATETIME() AS DATE) BETWEEN CAST(cp.StartDate AS DATE) AND CAST(cp.FinishDate AS DATE))
                               THEN 100.00 ELSE 0.00 END;

        INSERT INTO dbo.Bill (BillCode, Person_Id, Store_Id, Employee_Id, Channel, Status, CashShift_Id,
                              SubTotal, DiscountTotal, CouponTotal, TaxTotal, ShippingTotal, Total, RegistrationDate)
        VALUES (CONCAT(N'FAC-2026-', RIGHT(N'0000' + CAST(@bill AS NVARCHAR(4)), 4)),
                @billPerson, @billStore, @billEmployee, @billChannel, @billStatus, @billShift,
                @billSub, 0, @billCoupon, @billTax, @billShip,
                (@billSub + @billTax + @billShip - @billCoupon), @billDate);

        SET @billId = SCOPE_IDENTITY();

        INSERT INTO dbo.BillDetails (Bill_Id, ClotheVariant_Id, Quantity, UnitPrice, DiscountAmount, TaxAmount)
        VALUES (@billId,
                (SELECT VariantId FROM @variantList WHERE n = @billVariantA),
                @billQtyA, @billPriceA, 0,
                ROUND(@billQtyA * @billPriceA * 0.15, 2));

        SET @billDetailId = SCOPE_IDENTITY();
        INSERT INTO dbo.AppliedTaxes (BillDetails_Id, Taxes_Id, Percentage, Amount)
        VALUES (@billDetailId, 1, 15.00, ROUND(@billQtyA * @billPriceA * 0.15, 2));

        INSERT INTO dbo.BillDetails (Bill_Id, ClotheVariant_Id, Quantity, UnitPrice, DiscountAmount, TaxAmount)
        VALUES (@billId,
                (SELECT VariantId FROM @variantList WHERE n = @billVariantB),
                @billQtyB, @billPriceB, 0,
                ROUND(@billQtyB * @billPriceB * 0.15, 2));

        SET @billDetailId = SCOPE_IDENTITY();
        INSERT INTO dbo.AppliedTaxes (BillDetails_Id, Taxes_Id, Percentage, Amount)
        VALUES (@billDetailId, 1, 15.00, ROUND(@billQtyB * @billPriceB * 0.15, 2));

        IF @billStatus IN ('PAID', 'SHIPPED', 'DELIVERED')
        BEGIN
            SET @billCard = (SELECT MIN(pc.Id)
                             FROM dbo.PaymentCard pc
                             JOIN dbo.[User] u ON u.Id = pc.User_Id
                             WHERE u.Person_Id = @billPerson AND pc.Active = 1);

            INSERT INTO dbo.Bill_has_PaymentMethod (Bill_Id, PaymentMethod_Id, PaymentCard_Id, PaidAmount, PaymentReference)
            VALUES (@billId,
                    CASE WHEN @billChannel = 'ONLINE' THEN 3 ELSE 1 END,
                    CASE WHEN @billChannel = 'ONLINE' THEN @billCard ELSE NULL END,
                    (@billSub + @billTax + @billShip - @billCoupon),
                    CONCAT(N'REF-', RIGHT(N'000000' + CAST(@bill AS NVARCHAR(6)), 6)));

            IF @billCoupon > 0
            BEGIN
                INSERT INTO dbo.Bill_has_Coupons (Bill_Id, Coupons_Id, AppliedAmount)
                VALUES (@billId, (SELECT Id FROM dbo.Coupons WHERE Code = N'REGALO100'), @billCoupon);
            END
        END

        IF @billChannel = 'ONLINE' AND @billStatus <> 'CANCELLED'
        BEGIN
            SET @billDirection = (SELECT MIN(d.Id) FROM dbo.Directions d WHERE d.Person_Id = @billPerson);

            INSERT INTO dbo.Shipment (Bill_Id, Direction_Id, TrackingNumber, Carrier, Status, ShippingCost, ShippedDate)
            VALUES (@billId, @billDirection,
                    CONCAT(N'TRK-', RIGHT(N'000000' + CAST(@bill AS NVARCHAR(6)), 6)),
                    N'Logística Express', CASE WHEN @billStatus = 'SHIPPED' THEN 'SHIPPED' ELSE 'PREPARING' END,
                    @billShip, CASE WHEN @billStatus = 'SHIPPED' THEN CAST(@billDate AS DATE) ELSE NULL END);
        END

        SET @bill = @bill + 1;
    END
END
GO

-- ---------------------------------------------------------------
-- 5.7 Inventario: movimientos y traspasos entre tiendas
-- ---------------------------------------------------------------

IF NOT EXISTS (SELECT 1 FROM dbo.StockMovement)
BEGIN
    -- Entradas por lote recibido
    INSERT INTO dbo.StockMovement (MovementType, ClotheVariant_Id, Quantity, Batch_Id, ToStore_Id, Reason, Employee_Id, RegistrationDate)
    SELECT 'IN', d.ClotheVariant_Id, b.Quantity, b.Id, po.Store_Id, N'Recepción de compra',
           po.Employee_Id, DATEADD(day, -((b.Id % 120) + 5), SYSUTCDATETIME())
    FROM dbo.Batch b
    JOIN dbo.PurchaseOrderDetail d ON d.Id = b.PurchaseOrderDetail_Id
    JOIN dbo.PurchaseOrder po ON po.Id = d.PurchaseOrder_Id;

    -- Salidas por venta
    INSERT INTO dbo.StockMovement (MovementType, ClotheVariant_Id, Quantity, BillDetails_Id, FromStore_Id, Reason, Employee_Id, RegistrationDate)
    SELECT 'OUT', bd.ClotheVariant_Id, bd.Quantity, bd.Id, b.Store_Id, N'Venta',
           b.Employee_Id, b.RegistrationDate
    FROM dbo.BillDetails bd
    JOIN dbo.Bill b ON b.Id = bd.Bill_Id;

    -- Traspasos entre tiendas (origen y destino nunca coinciden)
    INSERT INTO dbo.StockMovement (MovementType, ClotheVariant_Id, Quantity, FromStore_Id, ToStore_Id, Reason, Employee_Id, RegistrationDate)
    SELECT 'TRANSFER',
           vp.VariantId,
           (m.n % 5) + 2,
           origen.StoreId,
           destino.StoreId,
           N'Traspaso entre tiendas',
           resp.Employee_Id,
           DATEADD(day, -(m.n * 3), SYSUTCDATETIME())
    FROM (SELECT ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n
          FROM sys.all_objects) m
    CROSS APPLY (SELECT VariantId FROM #VariantPool
                 WHERE n = ((m.n * 13) % (SELECT COUNT(*) FROM #VariantPool)) + 1) vp
    CROSS APPLY (SELECT StoreId FROM #PhysicalStorePool
                 WHERE n = ((m.n - 1) % (SELECT COUNT(*) FROM #PhysicalStorePool)) + 1) origen
    CROSS APPLY (SELECT StoreId FROM #PhysicalStorePool
                 WHERE n = ((m.n + 2) % (SELECT COUNT(*) FROM #PhysicalStorePool)) + 1) destino
    OUTER APPLY (SELECT TOP 1 ph.Employee_Id
                 FROM dbo.PositionHistorial ph
                 WHERE ph.Store_Id = origen.StoreId AND ph.LastDate IS NULL AND ph.Active = 1
                 ORDER BY ph.Employee_Id) resp
    WHERE m.n <= 12 AND origen.StoreId <> destino.StoreId;

    -- Ajustes de inventario (merma)
    INSERT INTO dbo.StockMovement (MovementType, ClotheVariant_Id, Quantity, FromStore_Id, Reason, Employee_Id, RegistrationDate)
    SELECT 'ADJUST',
           vp.VariantId,
           (a.n % 3) + 1,
           origen.StoreId,
           N'Merma detectada en conteo',
           resp.Employee_Id,
           DATEADD(day, -(a.n * 4), SYSUTCDATETIME())
    FROM (SELECT ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n FROM sys.all_objects) a
    CROSS APPLY (SELECT VariantId FROM #VariantPool
                 WHERE n = ((a.n * 7) % (SELECT COUNT(*) FROM #VariantPool)) + 1) vp
    CROSS APPLY (SELECT StoreId FROM #PhysicalStorePool
                 WHERE n = ((a.n - 1) % (SELECT COUNT(*) FROM #PhysicalStorePool)) + 1) origen
    OUTER APPLY (SELECT TOP 1 ph.Employee_Id
                 FROM dbo.PositionHistorial ph
                 WHERE ph.Store_Id = origen.StoreId AND ph.LastDate IS NULL AND ph.Active = 1
                 ORDER BY ph.Employee_Id) resp
    WHERE a.n <= 8;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.StockTransferRequest)
BEGIN
    INSERT INTO dbo.StockTransferRequest (RequestNumber, ClotheVariant_Id, Quantity, FromStore_Id, ToStore_Id,
                                          RequestedByEmployee_Id, RespondedByEmployee_Id, Status, RequestNote,
                                          ResponseNote, RequestedAt, RespondedAt)
    SELECT CONCAT(N'TR-2026-', RIGHT(N'0000' + CAST(r.n AS NVARCHAR(4)), 4)),
           vp.VariantId,
           (r.n % 4) + 1,
           entrega.StoreId,
           pide.StoreId,
           req.Employee_Id,
           CASE WHEN r.n % 3 = 0 THEN NULL ELSE resp.Employee_Id END,
           CASE WHEN r.n % 3 = 0 THEN 'PENDING' WHEN r.n % 5 = 0 THEN 'REJECTED' WHEN r.n % 7 = 0 THEN 'CANCELLED' ELSE 'APPROVED' END,
           N'Falta producto para la venta',
           CASE WHEN r.n % 5 = 0 THEN N'Sin existencias suficientes' ELSE NULL END,
           DATEADD(day, -(r.n * 2), SYSUTCDATETIME()),
           CASE WHEN r.n % 3 = 0 THEN NULL ELSE DATEADD(day, -(r.n * 2) + 1, SYSUTCDATETIME()) END
    FROM (SELECT ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n FROM sys.all_objects) r
    CROSS APPLY (SELECT VariantId FROM #VariantPool
                 WHERE n = ((r.n * 11) % (SELECT COUNT(*) FROM #VariantPool)) + 1) vp
    CROSS APPLY (SELECT StoreId FROM #PhysicalStorePool
                 WHERE n = ((r.n + 2) % (SELECT COUNT(*) FROM #PhysicalStorePool)) + 1) entrega
    CROSS APPLY (SELECT StoreId FROM #PhysicalStorePool
                 WHERE n = ((r.n - 1) % (SELECT COUNT(*) FROM #PhysicalStorePool)) + 1) pide
    OUTER APPLY (SELECT TOP 1 ph.Employee_Id
                 FROM dbo.PositionHistorial ph
                 WHERE ph.Store_Id = pide.StoreId AND ph.LastDate IS NULL AND ph.Active = 1
                 ORDER BY ph.Employee_Id) req
    OUTER APPLY (SELECT TOP 1 ph.Employee_Id
                 FROM dbo.PositionHistorial ph
                 WHERE ph.Store_Id = entrega.StoreId AND ph.LastDate IS NULL AND ph.Active = 1
                 ORDER BY ph.Employee_Id) resp
    WHERE r.n <= 30 AND entrega.StoreId <> pide.StoreId;
END
GO

-- ---------------------------------------------------------------
-- 5.8 Tienda virtual: carritos de los clientes
-- ---------------------------------------------------------------

IF NOT EXISTS (SELECT 1 FROM dbo.Cart)
BEGIN
    INSERT INTO dbo.Cart (User_Id, Status)
    SELECT u.Id, 'ACTIVE'
    FROM dbo.[User] u;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.CartDetail)
BEGIN
    INSERT INTO dbo.CartDetail (Cart_Id, ClotheVariant_Id, Quantity)
    SELECT c.Id,
           vp.VariantId,
           (k.n % 3) + 1
    FROM dbo.Cart c
    CROSS JOIN (SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3) k
    CROSS APPLY (SELECT VariantId FROM #VariantPool
                 WHERE n = ((c.Id * 17 + k.n * 5) % (SELECT COUNT(*) FROM #VariantPool)) + 1) vp;
END
GO

-- ---------------------------------------------------------------
-- 5.9 Gastos operativos (45)
-- ---------------------------------------------------------------

IF NOT EXISTS (SELECT 1 FROM dbo.Expense)
BEGIN
    INSERT INTO dbo.Expense (Store_Id, ExpenseCategory_Id, Amount, ExpenseDate, Description, Employee_Id)
    SELECT tienda.StoreId,
           ((e.n - 1) % (SELECT COUNT(*) FROM dbo.ExpenseCategory)) + 1,
           800 + ((e.n * 137) % 4200),
           DATEADD(day, -(e.n * 4), CAST(SYSUTCDATETIME() AS DATE)),
           N'Gasto operativo del periodo',
           resp.Employee_Id
    FROM (SELECT ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n FROM sys.all_objects) e
    CROSS APPLY (SELECT StoreId FROM #PhysicalStorePool
                 WHERE n = ((e.n - 1) % (SELECT COUNT(*) FROM #PhysicalStorePool)) + 1) tienda
    OUTER APPLY (SELECT TOP 1 ph.Employee_Id
                 FROM dbo.PositionHistorial ph
                 WHERE ph.Store_Id = tienda.StoreId AND ph.LastDate IS NULL AND ph.Active = 1
                 ORDER BY ph.Employee_Id) resp
    WHERE e.n <= 45;
END
GO

-- ---------------------------------------------------------------
-- 5.10 Closet virtual: prendas y outfits de los clientes
-- ---------------------------------------------------------------

IF NOT EXISTS (SELECT 1 FROM dbo.UserClothes)
BEGIN
    INSERT INTO dbo.UserClothes (User_Id, ClotheVariant_Id, ClotheType_Id, Name, Origin)
    SELECT u.Id,
           vp.VariantId,
           (SELECT c.ClotheType_Id
            FROM dbo.ClotheVariant cv
            JOIN dbo.Clothe c ON c.Id = cv.Clothe_Id
            WHERE cv.Id = vp.VariantId),
           CONCAT(N'Prenda del cliente ', u.Id, N'-', k.n),
           'PURCHASED'
    FROM dbo.[User] u
    CROSS JOIN (SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3) k
    CROSS APPLY (SELECT VariantId FROM #VariantPool
                 WHERE n = ((u.Id * 9 + k.n * 7) % (SELECT COUNT(*) FROM #VariantPool)) + 1) vp;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Outfit)
BEGIN
    INSERT INTO dbo.Outfit (User_Id, Name, Description)
    SELECT u.Id, CONCAT(N'Outfit ', o.n), N'Combinación sugerida por el asesor de imagen'
    FROM dbo.[User] u
    CROSS JOIN (SELECT 1 AS n UNION ALL SELECT 2) o;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Outfit_has_UserClothes)
BEGIN
    INSERT INTO dbo.Outfit_has_UserClothes (Outfit_Id, UserClothes_Id)
    SELECT o.Id, uc.Id
    FROM dbo.Outfit o
    JOIN dbo.UserClothes uc ON uc.User_Id = o.User_Id
    WHERE uc.Id % 3 <> 0;
END
GO

-- ---------------------------------------------------------------
-- 5.x Catálogos de tienda y proveedor (faltantes reales)
-- ---------------------------------------------------------------
-- StoreClothe: la tienda virtual vende todo el catálogo activo; las tiendas
-- físicas arrancan con lo que tienen en cubículos y lo que han comprado.
INSERT INTO dbo.StoreClothe (Store_Id, Clothe_Id)
SELECT s.Id, c.Id
FROM dbo.Store s
CROSS JOIN dbo.Clothe c
WHERE s.Active = 1
  AND c.Active = 1
  AND s.StoreType = 'VIRTUAL'
  AND NOT EXISTS (SELECT 1 FROM dbo.StoreClothe sc
                  WHERE sc.Store_Id = s.Id AND sc.Clothe_Id = c.Id);
GO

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
GO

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

-- SupplierClothe: lo que históricamente ha surtido cada proveedor.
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

GO


-- Fotos de los productos de demostración (Cloudinary). Solo rellena las vacías.
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/e5dfe335a1174f43b769fd7f9e513561_product-1' WHERE Id = 1 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/973d80ccb54c4fe8a9924273364adedb_product-2' WHERE Id = 2 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/92d68809cfe4449fa120d6a10b622aa3_product-3' WHERE Id = 3 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/13ebbdb0505b431dbf48235a510bab82_product-4' WHERE Id = 4 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/47bfb86d6c6248a08745f4cae31ec72d_product-5' WHERE Id = 5 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/208c71015f364f9482b14fbda23793cc_product-6' WHERE Id = 6 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/84531092e0504ec68a7d282f90b37673_product-7' WHERE Id = 7 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/101f352082cd46478db793c54c84fa5b_product-8' WHERE Id = 8 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/2de420d0e9aa41138cb899349a7ee60e_product-9' WHERE Id = 9 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/6ba145b35e6f48f48fa8b05dea2fcb6d_product-10' WHERE Id = 10 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/560912c051bb44798b3fa37bc61fbdbc_product-11' WHERE Id = 11 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/2ae7da7cac2b479f84f0193c1dde79ed_product-12' WHERE Id = 12 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/47bc79464fff466e97211f2079596ba4_product-13' WHERE Id = 13 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/9c1b6d524a514d2886b2dcc1924de292_product-14' WHERE Id = 14 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/644bc64ba203445db9a576552fbe7b03_product-15' WHERE Id = 15 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/62c30a7687d24c738340704eb0f9e85b_product-16' WHERE Id = 16 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/db1fe95c24004a3e800d6a1aafb752ea_product-17' WHERE Id = 17 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/a6db71be1fad424eb3d06ceaf380b66e_product-18' WHERE Id = 18 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/fb87c196013d4c828280f4e142a2eba8_product-19' WHERE Id = 19 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/410f9c9778544dcfb55c2282d4b2ee2d_product-20' WHERE Id = 20 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/ccc8cfca57384c8991c5ec7acd91c617_product-21' WHERE Id = 21 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/baa0de39c6ec4b9086f9a9e5effade99_product-22' WHERE Id = 22 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/1bf1019833624509ae39e234535202d9_product-23' WHERE Id = 23 AND ImageFileId IS NULL;
UPDATE dbo.Clothe SET ImageFileId = N'https://res.cloudinary.com/xarzix9c/image/upload/f_auto,q_auto/v1/pedestal/9cfbb151f60c49428bd7ae4b0c72799b_product-24' WHERE Id = 24 AND ImageFileId IS NULL;
GO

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

