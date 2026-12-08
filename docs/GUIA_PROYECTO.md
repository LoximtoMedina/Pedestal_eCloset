# Guía del proyecto — Pedestal eCloset

Documento de referencia para entender, mantener y exponer el proyecto. Explica la
arquitectura, el propósito de cada archivo y los flujos principales.

---

## 1. Qué es Pedestal eCloset

Plataforma B2C omnicanal con tres frentes:

1. **Tienda física / ERP**: tiendas, inventario, compras, proveedores, planilla,
   promociones y dashboards por tienda, área y nación.
2. **Tienda virtual**: landing con ofertas, catálogo, detalle, carrito, checkout,
   pedidos y perfil del cliente.
3. **eCloset**: probador virtual, planificador de outfits y poses (prototipo
   visual; el backend todavía no tiene endpoints).

La autorización combina **roles** (qué puede hacer) y **alcance** (qué datos ve):
global, área, tienda o solo lo propio.

## 2. Arquitectura

```
Navegador (React + PWA)
        │  /api
        ▼
ASP.NET Core (JWT, permisos, EF Core, reglas de negocio)
        │
        ├── SQL Server (esquema, vistas, funciones y procedimientos)
        └── Cloudinary (imágenes; en la BD solo se guarda la URL/referencia)
```

- **Backend**: .NET 11, ASP.NET Core, EF Core 11, JWT Bearer, Cloudinary.
- **Frontend**: React 19, TypeScript, Vite 8, Mantine 9, React Router.
- **Base de datos**: SQL Server (Database First; no hay migraciones de EF).
- **Despliegue**: Docker multi-stage + Docker Compose + GHCR.
- **PWA**: manifest, service worker, iconos y caché de estáticos/imágenes.

## 3. Roles y alcance

| Rol | Alcance | Uso principal |
|---|---|---|
| `Admin` | Global | Todo: catálogo, seguridad, tablas, finanzas. |
| `NationalManager` | Global | Dashboards nacionales, áreas, jefes de área. |
| `AreaManager` | Área | Tiendas de su área, dashboards de área, mover/promover personal. |
| `StoreSupervisor` | Tienda | Empleados, asistencia, stock, movimientos, traspasos, proveedores de su tienda. |
| `InventoryManager` | Tienda | Inventario y reposición. |
| `Cashier` | Tienda | POS. |
| `ImageConsultant` | Tienda | Atención al cliente / image consulting. |
| `Cleaner` | Tienda | Tareas de tienda. |
| `Customer` | Propio | Tienda virtual, perfil, pedidos, eCloset. |

Los permisos reales viven en `RolePermission`; el JWT lleva el claim `permission`.
El backend vuelve a validar el alcance con `ScopeFilter` (no confía solo en la UI).

---

## 4. Backend: archivo por archivo

### 4.1 Raíz

| Archivo | Qué hace |
|---|---|
| `backend/Program.cs` | Punto de entrada: elige la base según entorno (servidor/local), registra EF Core, CORS, rate limiting del login, JWT, políticas por permiso, servicios, almacenamiento de imágenes, archivos estáticos y fallback SPA. |
| `backend/appsettings.json` | Configuración base: logging, URLs de desarrollo, hosts, CORS y cadena local de respaldo (`(localdb)\MSSQLLocalDB`). Los secretos van en User Secrets o variables de entorno. |
| `backend/Pedestal.Api.csproj` | Proyecto `net11.0`; paquetes de EF Core SQL Server, JWT, Cloudinary; excluye la carpeta `query` del proyecto. |
| `backend/Pedestal.Api.slnx` | Solución del backend. |
| `backend/Pedestal.Api.http` | Ejemplos de peticiones HTTP para probar el API. |
| `backend/Properties/launchSettings.json` | Perfiles de desarrollo (`http` 5194 y `https` 7139/5194). |
| `backend/compose.yml` (raíz del repo) | Compose antiguo/auxiliar solo para un SQL Server de pruebas (`SQL_PASSWORD`). El despliegue real usa `docker-compose.yml`. |

### 4.2 `Common/`

| Archivo | Qué hace |
|---|---|
| `ServiceResult.cs` | Resultado tipado `Ok`/`Fail` con código, título y detalle; base de las respuestas del API. |
| `PagedResult.cs` | Envoltorio de listados paginados (`Items`, `Total`, `Page`, `PageSize`) y `PagedQuery` (máx. 100). |
| `ControllerResultExtensions.cs` | Traduce `ServiceResult` a `IActionResult`/`ProblemDetails` (400/401/403/404/409/429). |
| `PermissionPolicies.cs` | Códigos de permiso, política de desbloqueo de cuentas, `PermissionRequirement`, handler y proveedor dinámico de políticas. |
| `ClaimsPrincipalExtensions.cs` | Lectura de claims del token: cuenta, usuario, empleado, tienda, área, email. |
| `AuditService.cs` | Inserta registros en `AuditLog` para altas, cambios y bajas. |

### 4.3 `Data/`

| Archivo | Qué hace |
|---|---|
| `PedestalDbContext.cs` | `DbSet`s y mapeo fluent de tablas y vistas; configura claves, relaciones, defaults y columnas. |
| `DatabaseProcedures.cs` | Acceso ADO a procedimientos y funciones (`usp_*`, `fn_*`); no se llaman procedimientos desde EF. |
| `Entities/*.cs` | Entidades Database First: una clase por tabla o vista. Agrupadas abajo. |

**Entidades principales**

- Catálogo: `Clothe`, `ClotheType`, `ClotheVariant`, `Size`, `Color`, `StoreClothe`.
- Personas y seguridad: `Person`, `Phone`, `Direction`, `Account`, `AccountRole`, `Role`, `Permission`, `User`.
- Organización: `Nation`, `WorkArea`, `Store`, `StoreSupplier`, `Supplier`, `LegalEntity`.
- RR. HH.: `Employee`, `Position`, `PositionHistorial`, `Attendance`, `Payroll`.
- Inventario: `Rack`, `Cubicle`, `ClothesInCubicle`, `StockMovement`, `StockTransferRequest`, `Batch`.
- Ventas y cobros: `Bill`, `BillDetail`, `BillHasCoupon`, `BillHasPaymentMethod`, `PaymentMethod`, `PaymentCard`, `Cart`, `CartDetail`, `AppliedDiscount`, `AppliedTaxis`, `Coupon`, `Discount`, `DiscountTarget`, `Shipment`.
- Finanzas: `Expense`, `ExpenseCategory`, `Taxis`, `AuditLog`.
- eCloset: `UserClothe`, `Outfit`.
- Vistas (`Vw*`): `VwAreaAvgProfit`, `VwAreaBalance`, `VwAreaStoreBalance`, `VwCashShiftSummary`, `VwCompanyBalance`, `VwCouponUsage`, `VwDiscountImpact`, `VwEmployeeOfTheMonth`, `VwEmployeeSale`, `VwInventoryLoss`, `VwLowStock`, `VwNationalAreaAvgProfit`, `VwPaymentMethodBreakdown`, `VwSalesByChannel`, `VwStoreAvgProfit`, `VwStoreBalance`, `VwStoreExpense`, `VwStoreExpenseBreakdown`, `VwStoreIncome`, `VwStoreStock`, `VwSupplierInfo`, `VwSupplierPriceComparison`, `VwSupplierPurchase`, `VwTopCustomer`, `VwTopSellingProduct`, `VwVariantSale`.

### 4.4 `Features/` (controladores, servicios y DTOs)

Cada feature sigue el patrón `XController.cs` + `XService.cs` + `XDtos.cs`.

**Auth**
- `AuthController.cs`: registro, login, `/me`, cambio de contraseña.
- `AuthService.cs`: valida credenciales, hashea con `PasswordHasher`, emite JWT con roles/permisos, resuelve la ruta inicial y valida la cuenta en cada petición.
- `AuthDtos.cs`: login, registro, cambio de contraseña y usuario de sesión.

**Shop**
- `ShopController.cs`: catálogo público, detalle, ofertas, filtros, cupones, carrito y checkout.
- `ShopService.cs`: tienda virtual, stock, ofertas con descuentos, carrito, preview/checkout, creación de factura.
- `ShopDtos.cs`: filtros, listado/detalle, variantes, ofertas, carrito y checkout.

**User**
- `UserController.cs`: perfil, direcciones, tarjetas y pedidos (incluye cancelar).
- `UserService.cs`: datos de la persona de la sesión, CRUD de direcciones/tarjetas, pedidos y cancelación con reposición de stock.
- `UserDtos.cs`: perfil, direcciones, tarjetas y pedidos.

**Media**
- `MediaController.cs`: subida/borrado de imágenes (máx. 8 MB; JPEG/PNG/WebP/GIF).
- `MediaDtos.cs`: respuesta `{ fileId, url }`.

**Admin**
- `AdminSummaryController.cs`: resumen de ingresos/egresos/balance/planilla por alcance.
- `NationsController.cs`, `AreasController.cs`, `StoresController.cs`: CRUD de países, áreas y tiendas con validación de alcance.
- `RolesController.cs`: catálogo de roles/permisos y asignación de roles a cuentas.
- `AccountsController.cs`: desbloqueo de cuentas.
- `TablesController.cs`: CRUD genérico de tablas de catálogo.
- `AdminService.cs`: lógica de resumen, países, áreas, tiendas, roles y cuentas.
- `TableManagerService.cs`: metadatos, filas, opciones de FK, paginación y búsqueda del gestor de tablas.
- `AdminDtos.cs`, `TableManagerDtos.cs`: DTOs correspondientes.

**Products**
- `ProductsController.cs`: CRUD de prendas y variantes; catálogos de tipos/tallas/colores.
- `ProductsService.cs`: validaciones, SKUs, precios y asociación con Cloudinary.
- `ProductsDtos.cs`: listado, detalle, variantes y payloads.

**Hr**
- `PositionsController.cs`: cargos.
- `EmployeesController.cs`: listado, detalle, contratación, edición, cambio de cargo/sueldo, despido y asistencia.
- `AttendanceController.cs`: asistencia del día y marcaje.
- `PayrollController.cs`: planilla, generación, pago y resumen.
- `HrService.cs`: toda la lógica de cargos, empleados, asignaciones, asistencia y planilla.
- `HrDtos.cs`: cargos, empleados, asignaciones, asistencia y planilla.

**Inventory**
- `RacksController.cs`: estanterías y cubículos.
- `StockController.cs`: stock, bajo mínimo, faltantes y ajuste.
- `MovementsController.cs`: movimientos manuales (entrada, salida, transferencia, ajuste).
- `TransfersController.cs`: solicitudes y respuestas de traspaso.
- `InventoryService.cs`: lógica de racks, stock, faltantes, movimientos y traspasos.
- `InventoryDtos.cs`: DTOs de inventario.

**Purchases**
- `SuppliersController.cs`: proveedores y asignación a tiendas.
- `PurchaseOrdersController.cs`: órdenes de compra (crear, editar, enviar, recibir, cancelar).
- `PurchasesService.cs`: proveedores (persona/empresa), órdenes, recepción con lotes y stock.
- `PurchasesDtos.cs`: proveedores, órdenes y recepción.

**Promotions**
- `CouponsController.cs`: CRUD y validación de cupones.
- `DiscountsController.cs`: CRUD e impacto de descuentos.
- `PromotionsService.cs`: reglas de cupones/descuentos.
- `CouponsDtos.cs`, `DiscountsDtos.cs`: DTOs.

**Dashboards**
- `StoreDashboardsController.cs`: balance, ventas por empleado, productos top, proveedores, gastos, stock bajo, mermas, canales, pagos y turnos.
- `AreaDashboardsController.cs`: resumen, balance por tienda, ganancia promedio y distribución frente al promedio.
- `NationalDashboardsController.cs`: resumen, balance por área, ganancia promedio, balance por mes, clientes, cupones y descuentos.
- `DashboardsService.cs`: consultas a vistas/procedimientos y cálculo de distribuciones.
- `DashboardsDtos.cs`: DTOs de dashboards.

**Pos**
- `PosController.cs`: cajas, turnos, búsqueda de productos/clientes, facturas y cancelación.
- `PosService.cs`: apertura/cierre de turno, búsqueda, venta y recibo.
- `PosDtos.cs`: DTOs del POS.

**Ecloset**
- `EclosetController.cs`, `EclosetService.cs`, `EclosetDtos.cs`: stubs; el módulo visual del frontend todavía no está conectado.

### 4.5 `Rules/`

| Archivo | Qué hace |
|---|---|
| `ScopeRules.cs` | `ScopeFilter`/`DataScope`: resuelve tienda/área/global y valida acceso. |
| `StockRules.cs` | Reposición y descuento de stock (cancelaciones, ventas). |
| `BillCalculator.cs` | Subtotal, descuentos, cupón, ISV, envío y total. |
| `CouponValidator.cs` | Valida cupones del cliente, vigencia, monto mínimo y usos. |
| `PaymentRules.cs` | Valida métodos de pago y tarjetas; evita datos sensibles. |

### 4.6 `Infrastructure/Storage/`

| Archivo | Qué hace |
|---|---|
| `IImageStorage.cs` | Contrato `UploadAsync`/`DeleteAsync`. |
| `CloudinaryOptions.cs` | Configuración `Cloudinary` (CloudName, ApiKey, ApiSecret, Folder). |
| `CloudinaryImageStorage.cs` | Implementación con Cloudinary; devuelve `fileId` y URL con `f_auto,q_auto`. |

### 4.7 `query/` (base de datos)

| Archivo | Qué hace |
|---|---|
| `Base de datos/DDL/01_BaseDeDatos.sql` | Crea la base y ajustes iniciales. |
| `DDL/02_Tablas.sql` | Tablas, índices, checks y FKs (incluye `StoreClothe` y `SupplierClothe`). |
| `DDL/03_Roles.sql` | Roles de SQL Server, grants y login `pedestal_app`. |
| `DML/01_Datos.sql` | Datos de demostración, permisos y semillas (incluye catálogos e imágenes). |
| `Vistas/01_Vistas.sql` | Vistas de negocio. |
| `Vistas/02_VistasDeApoyo.sql` | `vw_StoreShortage` y personal del día. |
| `Funciones/01_Funciones.sql` | Funciones escalares (`fn_*`). |
| `Procedimientos/01_Procedimientos.sql` | Procedimientos (`usp_*`). |
| `Base de datos/Ejecutar_Todo.sql` | Orden de ejecución con `:r` para desarrollo. |
| `Generar_Script_Unico.ps1` | Concatena todo en el script único. |
| `Pedestal_eCloset.sql` | Script único generado: **es el que se ejecuta en el contenedor**. |
| `deploy/db/02-mejoras.sql` | Usuario de la aplicación y permisos para bases existentes. |
| `deploy/db/03-images.sql` | URLs de imágenes de los productos (también incluidas en el script único). |

### 4.8 Pruebas

| Archivo | Qué hace |
|---|---|
| `tests/Pedestal.Api.Tests/ApiFactory.cs` | Levanta la API real con EF Core InMemory y JWT de prueba. |
| `AuthEndpointsTests.cs` | Login, `/me`, credenciales inválidas y cuenta bloqueada. |
| `AccountUnlockTests.cs` | Desbloqueo de cuentas por roles de mando. |

---

## 5. Frontend: archivo por archivo

### 5.1 Raíz y arranque

| Archivo | Qué hace |
|---|---|
| `frontend/index.html` | HTML base, meta tags, iconos, `theme-color`, soporte iOS; el plugin PWA inyecta manifest y registro del service worker. |
| `frontend/vite.config.ts` | Proxy `/api` de desarrollo y configuración PWA (manifest, iconos, Workbox, caché de Cloudinary/fuentes). |
| `frontend/package.json` | Scripts (`dev`, `build`, `preview`, `lint`) y dependencias. |
| `frontend/src/main.tsx` | Monta React en `#root`. |
| `frontend/src/App.tsx` | Proveedores (`AuthProvider`, `CartProvider`, `MantineProvider`), router, notificaciones, enlace al manual y scroll al inicio. |
| `frontend/src/index.css` | Variables globales de color/tema. |
| `frontend/src/App.css` | Reset y estilos globales. |
| `frontend/src/styles/darkMode.css` | Ajustes del modo oscuro. |

### 5.2 Rutas y layouts

| Archivo | Qué hace |
|---|---|
| `src/routes/appRoutes.tsx` | Define todas las rutas y sus guardas por permiso/rol. |
| `src/routes/protectedRoutes.tsx` | Redirige a login o a la ruta inicial si falta sesión/permiso. |
| `src/layouts/publicLayout/publicLayout.tsx` | Header/footer público y menú de usuario (incluye POS para cajero). |
| `src/layouts/dashboardLayout/dashboardLayout.tsx` | Layout del panel: sidebar, topbar y contenido. |

### 5.3 Componentes

| Archivo | Qué hace |
|---|---|
| `components/header/header.tsx` | Header público, navegación, login/registro y menú de sesión. |
| `components/footer/footer.tsx` | Pie con enlaces y redes. |
| `components/sideBar/sideBar.tsx` | Menú lateral del dashboard filtrado por permisos/roles. |
| `components/carousel/carousel.tsx` | Carrusel de ofertas de la portada. |
| `components/ProductCard/ProductCard.tsx` | Tarjeta de producto con imagen, precio y agregar al carrito. |
| `components/pageSkeleton/pageSkeleton.tsx` | Esqueletos de carga. |
| `components/workspaceSplitter/workspaceSplitter.tsx` | Paneles redimensionables de los dashboards. |
| `components/themeToggle/themeToggle.tsx` | Cambio claro/oscuro/sistema. |
| `components/manualLink/manualLink.tsx` | Acceso flotante al manual de usuario. |

### 5.4 Páginas

| Página | Qué hace |
|---|---|
| `pages/home/home.tsx` | Landing: hero, ofertas, nosotros y contacto. |
| `pages/legal/legal.tsx` | Términos, privacidad, envíos y devoluciones. |
| `pages/auth/login/login.tsx` | Inicio de sesión. |
| `pages/auth/signUp/signUp.tsx` | Registro de clientes. |
| `pages/shop/catalog/catalog.tsx` | Catálogo con filtros múltiples, slider de precio y orden. |
| `pages/shop/productDetail/productDetail.tsx` | Detalle, variantes, stock y agregar al carrito. |
| `pages/shop/cart/cart.tsx` | Carrito y resumen. |
| `pages/shop/checkout/checkout.tsx` | Dirección, tarjeta, cupón, preview y confirmación. |
| `pages/shop/myOrders/myOrders.tsx` | Pedidos, filtros, detalle y cancelación. |
| `pages/user/profile/profile.tsx` | Perfil, direcciones, tarjetas y seguridad. |
| `pages/admin/summary/summary.tsx` | Resumen financiero/planilla por alcance. |
| `pages/admin/nations/nations.tsx` | CRUD de países. |
| `pages/admin/areas/areas.tsx` | CRUD de áreas (solo Admin/National). |
| `pages/admin/stores/stores.tsx` | CRUD de tiendas. |
| `pages/admin/products/products.tsx` | CRUD de prendas/variantes y subida de imagen. |
| `pages/admin/roles/roles.tsx` | Matriz de permisos por rol. |
| `pages/admin/tables/tables.tsx` | Gestor CRUD genérico de tablas. |
| `pages/dashboards/storeDashboard/storeDashboard.tsx` | Dashboard de tienda. |
| `pages/dashboards/areaDashboard/areaDashboard.tsx` | Dashboard de área y distribución frente al promedio. |
| `pages/dashboards/nationalDashboard/nationalDashboard.tsx` | Dashboard nacional. |
| `pages/hr/employees/employees.tsx` | Empleados, asistencia, cambio de cargo y despido. |
| `pages/hr/attendance/attendance.tsx` | Asistencia del día (solo hoy para marcar). |
| `pages/hr/assignments/assignments.tsx` | Tablero para mover personal entre tiendas. |
| `pages/hr/payRoll/payRoll.tsx` | Planilla, pago y ajuste de sueldo. |
| `pages/inventory/racks/racks.tsx` | Estanterías y cubículos. |
| `pages/inventory/stock/stock.tsx` | Stock, faltantes y ajuste. |
| `pages/inventory/stockMovements/stockMovements.tsx` | Movimientos de inventario. |
| `pages/inventory/transfers/transfers.tsx` | Traspasos entre tiendas. |
| `pages/purchases/purchaseOrders/purchaseOrders.tsx` | Órdenes de compra y recepción. |
| `pages/purchases/suppliers/suppliers.tsx` | Proveedores y habilitación por tienda. |
| `pages/promotions/coupons/coupons.tsx` | Cupones. |
| `pages/promotions/discounts/discounts.tsx` | Descuentos. |
| `pages/pos/posTerminal.tsx` | Terminal POS (turnos, búsqueda, historial). |
| `pages/ecloset/tryOn/tryOn.tsx` | Probador virtual (prototipo visual). |
| `pages/ecloset/outfitPlanner/outfitPlanner.tsx` | Planificador de outfits (prototipo visual). |
| `pages/ecloset/modelPoses/modelPoses.tsx` | Modelos y poses (prototipo visual). |

Cada página tiene su `.css` con el mismo nombre.

### 5.5 Servicios

| Archivo | Qué hace |
|---|---|
| `services/apiClient.ts` | `fetch` autenticado, manejo de errores, token y `buildQuery`. |
| `services/authService.ts` | Login, registro, `/me`, guardado del token y cambio de contraseña. |
| `services/shopService.ts` | Catálogo, filtros, ofertas, carrito, checkout y cupones. |
| `services/userService.ts` | Perfil, direcciones, tarjetas y pedidos. |
| `services/adminService.ts` | Resumen, países, áreas, tiendas y roles. |
| `services/productsService.ts` | CRUD de productos y variantes. |
| `services/hrService.ts` | Cargos, empleados, asistencia y planilla. |
| `services/inventoryService.ts` | Racks, stock, faltantes, movimientos y traspasos. |
| `services/purchasesService.ts` | Proveedores, asignación a tiendas y órdenes de compra. |
| `services/promotionsService.ts` | Cupones y descuentos. |
| `services/dashboardService.ts` | Todos los endpoints de dashboards. |
| `services/posService.ts` | Cajas, turnos, búsquedas y facturas del POS. |
| `services/tableService.ts` | Gestor genérico de tablas. |
| `services/mediaService.ts` | Subida de imágenes a Cloudinary vía API. |

### 5.6 Hooks, contextos y utilidades

| Archivo | Qué hace |
|---|---|
| `hooks/authHook.ts` | `useAuth` y `getDashboardRoute`. |
| `hooks/useAddToCart.ts` | Agrega una variante al carrito y redirige si no hay sesión. |
| `hooks/useLayoutNavItems.ts` | Permite a cada página inyectar sus enlaces de header. |
| `hooks/usePageLoading.ts` | Pequeño estado de carga visual. |
| `hooks/useShopHeaderItems.ts` | Header específico de la tienda. |
| `hooks/useStoreScope.ts` | Resuelve la tienda del token o selector de tienda. |
| `hooks/useViewportType.ts` | Mobile/tablet/desktop. |
| `context/authContext.tsx` | Sesión, login/logout, restauración y refresco. |
| `context/authContextInstance.ts` | Tipos del contexto. |
| `context/CartContext.tsx` | Carrito contra el API, solo para clientes. |
| `navigation/access.ts` | Roles y listas de roles por dashboard/administración/POS. |
| `navigation/dashboardNavigation.ts` | Menú lateral filtrado por permiso y rol. |
| `utils/formatoPrecio.ts` | Formato de moneda en lempiras. |
| `utils/shopProduct.ts` | Normaliza imágenes y productos para las tarjetas. |

### 5.7 `public/` y `assets/`

- `public/favicon.svg`, `public/icons.svg`: iconografía base.
- `public/pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`,
  `apple-touch-icon.png`: iconos PWA.
- `public/docs/manual-de-usuario.html`: manual descargable.
- `src/assets/`: logos, patrones de fondo y fotos del hero del catálogo.

---

## 6. Flujos principales

### Autenticación y permisos
1. Login → `AuthService` valida cuenta, roles y permisos.
2. Se emite JWT con claims (`accountId`, `employeeId`, `role`, `permission`, tienda/área).
3. Cada endpoint con `[Authorize(Policy = "x.y")]` valida el claim.
4. `ScopeFilter` limita los datos a la tienda/área/nación del usuario.

### Compra en línea
1. Catálogo → filtros → detalle → carrito.
2. Checkout: dirección, tarjeta, cupón y preview.
3. `BillCalculator` calcula descuentos, ISV, envío y total.
4. Se crea `Bill`, `BillDetails`, pagos y envío; el pedido aparece en “Mis pedidos”.

### Asistencia
- `GET/POST /api/hr/attendance`; `usp_RegisterAttendance` registra llegada/salida
  del día. La UI solo permite marcar hoy.

### Faltantes de stock
- `StoreClothe` define el catálogo de la tienda.
- `SupplierClothe` define qué ofrece cada proveedor.
- `vw_StoreShortage` compara stock vs mínimo y cuenta proveedores habilitados.

### Recepción de compras
- Orden `SENT` → recepción con lote, cubículo y cantidad.
- Se crean `Batch`, se suma stock en `ClothesInCubicle` y se registra `StockMovement`.

### Dashboards
- Vistas y procedimientos (`vw_*`, `usp_*Balance`) alimentan los paneles de
  tienda, área y nación. El backend añade distribuciones frente al promedio.

### PWA
- `vite-plugin-pwa` genera manifest, service worker y precache.
- Se cachean estáticos, imágenes de Cloudinary/Unsplash y fuentes; `/api` queda excluido.
- El backend sirve `manifest.webmanifest` con MIME correcto y `sw.js` sin caché.

### Entorno de base de datos
- Contenedor/servidor (`RUNNING_IN_SERVER=true` o `DOTNET_RUNNING_IN_CONTAINER=true`)
  → `ConnectionStrings:ServerConnection`.
- Local → `ConnectionStrings:DefaultConnection` (localhost/LocalDB/User Secrets).

## 7. Estado actual y pendientes

**Implementado**
- Auth, catálogo, carrito, checkout, pedidos, perfil, tarjetas y direcciones.
- Admin, productos, países/áreas/tiendas, roles y gestor de tablas.
- RR. HH., asistencia, planilla y asignaciones.
- Inventario, faltantes, movimientos, traspasos y recepción de compras.
- Proveedores, promociones y dashboards.
- POS (turnos, búsqueda e historial), PWA, Docker/GHCR y base externa/local.

**Pendiente / roadmap**
- eCloset: prototipo visual; falta backend y persistencia real.
- POS: falta conectar el cobro del frontend con `POST /api/pos/bills` y listar
  métodos de pago.
- Costo de envío por zona: propuesta; hoy el envío es gratis.
- Formulario de contacto: abre el cliente de correo, no persiste mensajes.
- Algunos filtros “Inactivos” y totales calculados en cliente (mejora futura).
