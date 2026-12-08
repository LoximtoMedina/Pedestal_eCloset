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
