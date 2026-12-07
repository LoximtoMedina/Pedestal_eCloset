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

