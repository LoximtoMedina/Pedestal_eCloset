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

