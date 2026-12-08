# Guión de exposición — Pedestal eCloset

Guión formal, resumido y sin repetir el documento de requerimientos. Duración
base: **12–15 minutos**. Al final hay una versión de 5 minutos y un banco de
preguntas.

---

## 1. Antes de empezar

- `docker compose up -d --build` (o la URL del host) y comprobar que responde.
- Base con los datos de demostración y las imágenes cargadas.
- Tener abiertas estas pestañas:
  1. Landing (`/`).
  2. Catálogo (`/shop/catalog`).
  3. Panel de tienda (`/dashboards/store`).
  4. POS (`/pos`).
- Tener a mano las cuentas de demostración:

| Rol | Correo | Contraseña |
|---|---|---|
| Admin | `admin@pedestal.hn` | `Pedestal.Admin2026` |
| Jefe nacional | `gerardo.ramos@pedestal.hn` | `Pedestal.2026` |
| Jefe de área | `karla.suazo@pedestal.hn` | `Pedestal.2026` |
| Jefe de tienda | `wilmer.palma@pedestal.hn` | `Pedestal.2026` |
| Cajero | `ana.caceres@pedestal.hn` | `Pedestal.2026` |
| Cliente | `cliente1@correo.hn` | `Pedestal.2026` |

> En producción, cambiar estas contraseñas y no usar los datos de demostración.

---

## 2. Apertura (1 minuto)

**Qué decir:**

> “Buenos días. Pedestal eCloset es una plataforma B2C omnicanal: integra la
> operación de tiendas físicas con una tienda virtual y un espacio personal
> llamado eCloset. El objetivo es que el cliente compre en línea o en tienda, y
> que la empresa controle inventario, personal, compras, promociones y finanzas
> desde un mismo sistema.”

**Mensajes clave:**

- Un solo sistema para tienda física y virtual.
- Roles y alcances: tienda, área, nación y administración central.
- Datos reales en base de datos; no es una maqueta.
- Stack: React + TypeScript, .NET 11, SQL Server, Cloudinary.
- Desplegable con Docker y PWA.

---

## 3. Cliente: portada y tienda (4 minutos)

### 3.1 Landing

- Mostrar el **carrusel de ofertas**: imagen real del producto, tipo de prenda,
  nombre, precio anterior, precio con descuento y botón “Revisar producto”.
- Señalar que las ofertas salen de descuentos vigentes y stock de la tienda
  virtual, no de datos fijos.
- Mencionar el formulario de contacto y el acceso a la tienda.

**Frase:**

> “La portada no es estática: el carrusel se alimenta de las prendas con
> descuento vigente y disponibilidad real.”

### 3.2 Catálogo

- Abrir **Categoría** y seleccionar dos tipos (por ejemplo, Abrigos y Blusas):
  mostrar que ahora son **filtros múltiples**, no excluyentes.
- Repetir con **Marca**, **Talla** y **Color**.
- Mover el **slider de precio** y mostrar cómo cambia el conteo.
- Cambiar el orden (nombre/precio).
- Abrir un producto: variantes, talla, color, stock y agregar al carrito.

**Frase:**

> “Los filtros se combinan entre sí y se resuelven en el servidor; el orden
> también es global, así que ‘Cargar más’ mantiene el criterio.”

### 3.3 Carrito y checkout

- Mostrar el carrito con la imagen, talla, color, cantidad y subtotal.
- Entrar al checkout:
  - Dirección guardada.
  - Tarjeta guardada (solo últimos 4 dígitos).
  - Cupón del cliente (si tiene).
  - Resumen con descuentos, impuesto y total.
- Confirmar el pedido.
- Ir a **Mis pedidos** y mostrar el pedido creado, su detalle y el filtro por
  estado.

**Frase:**

> “El checkout reutiliza direcciones y tarjetas del perfil; el pedido se crea al
> confirmar y queda disponible en Mis pedidos.”

### 3.4 Perfil y PWA

- En **Mi Usuario**: datos personales, direcciones múltiples, tarjetas y cambio
  de contraseña.
- Mostrar la instalación como **PWA**: menú del navegador → “Instalar Pedestal”.
- Abrir en modo standalone y señalar el icono de la app.

**Frase:**

> “La app es instalable: tiene manifest, service worker y caché de estáticos e
> imágenes; las llamadas al API no se cachean.”

---

## 4. Jefe de tienda (3 minutos)

Entrar con `wilmer.palma@pedestal.hn`.

- **Dashboard de tienda**: ingresos, egresos, utilidad, margen, productos top,
  stock bajo y mejor empleado.
- **Empleados**:
  - Tabla con cargo, tienda, sueldo, llegada y salida del día.
  - Marcar llegada/salida desde la misma tabla.
  - Cambiar cargo/tienda/sueldo y despedir (con confirmación).
- **Asistencia**: mostrar el día y explicar que solo se marca hoy.
- **Inventario → Stock**:
  - Existencias por variante, mínimo y ubicación.
  - **Productos faltantes**: comparación contra el catálogo de la tienda y aviso
    cuando ningún proveedor habilitado cubre el faltante.
- **Estanterías / Movimientos / Traspasos**:
  - Racks y cubículos.
  - Movimiento manual y traspaso a otra tienda.
- **Compras → Órdenes**: abrir una orden enviada y mostrar **Recibir mercancía**
  (lote, cubículo, cantidad); explicar que actualiza stock.
- **Proveedores**: habilitar un proveedor en la tienda.
- **Promociones**: cupones y descuentos.

**Frase:**

> “El jefe de tienda opera su tienda: personal, asistencia, stock, reposición,
> traspasos y proveedores, sin salir de su alcance.”

---

## 5. Jefe de área y jefe nacional (3 minutos)

### Jefe de área — `karla.suazo@pedestal.hn`

- **Dashboard de área**:
  - Selector de área.
  - Distribución de tiendas **sobre / en / bajo el promedio**.
  - Conteo de tiendas con ganancia, pérdida y equilibrio.
  - Tabla de ingresos, egresos, utilidad y resultado por tienda.
- **Tiendas**: crear/editar tiendas de su área.
- **Empleados**: mover o promover personal entre tiendas.
- **Proveedores**: crear proveedores para que sus tiendas los habiliten.

**Frase:**

> “El jefe de área no opera la tienda: evalúa su rendimiento, crea tiendas y
> mueve personal, siempre dentro de su área.”

### Jefe nacional — `gerardo.ramos@pedestal.hn`

- **Dashboard nacional**: balance por área, promedio, distribución y clientes
  top.
- **Áreas**: crear áreas y asignar jefe.
- **Tiendas/empleados**: visión global.

**Frase:**

> “El nivel nacional compara áreas completas y decide dónde está el problema,
> no la operación diaria.”

---

## 6. Administración (2 minutos)

Entrar con `admin@pedestal.hn`.

- **Resumen**: ingresos, egresos, balance y planilla por tienda, área o nación.
- **Productos**: listado, edición y **subida de imagen** a Cloudinary.
- **Países / Áreas / Tiendas**: CRUD con relaciones reales.
- **Roles**: matriz de permisos por rol.
- **Tablas**: gestor CRUD genérico con FKs, paginación y búsqueda.
- **Nómina**: generar planilla, pagar y ajustar sueldo.

**Frase:**

> “La administración central tiene el control total: catálogo, seguridad,
> finanzas y configuración, con un gestor de tablas que respeta las relaciones.”

---

## 7. Cajero y POS (1–2 minutos)

Entrar con `ana.caceres@pedestal.hn`.

- El menú del usuario muestra **POS** en lugar de “Panel de control”.
- Abrir turno de caja, buscar un producto, agregarlo a la orden y buscar un
  cliente.
- Mostrar el historial de facturas.

**Aclaración importante para el expositor:**

> “El POS ya tiene turnos, búsqueda e historial. El cierre de venta es la
> siguiente integración: falta conectar el botón de cobro con el endpoint de
> facturación y los métodos de pago.”

No presentar “COBRAR” como una venta terminada.

---

## 8. Arquitectura y despliegue (2 minutos)

- **Frontend**: React + TypeScript + Mantine; rutas protegidas por permiso y rol.
- **Backend**: .NET 11 + EF Core; controladores delgados, servicios con reglas,
  `ServiceResult` → `ProblemDetails`.
- **Base de datos**: SQL Server con tablas, vistas, funciones y procedimientos;
  script único e idempotente.
- **Seguridad**: JWT con claims de rol/permiso; el backend valida el alcance en
  cada consulta; las cuentas bloqueadas se cortan en la siguiente petición.
- **Imágenes**: Cloudinary; en la BD solo la referencia.
- **PWA**: instalable, con caché de estáticos e imágenes.
- **Despliegue**: Docker multi-stage, `docker-compose`, GHCR y detección de
  entorno (base externa en servidor, local en desarrollo).

**Frase:**

> “No es solo una interfaz: hay un modelo de datos, reglas de negocio,
> autorización por alcance y un proceso de despliegue reproducible.”

---

## 9. Cierre (1 minuto)

**Qué decir:**

> “Pedestal eCloset cubre el ciclo completo: el cliente compra en línea, el
> personal opera la tienda, los jefes evalúan y la administración controla. Lo
> que queda es cerrar la integración de cobro del POS, el eCloset y el costo de
> envío por zona. La base para escalar ya está: datos reales, permisos por
> alcance y despliegue contenedorizado.”

**Mensaje final:** un sistema, tres niveles de decisión (tienda, área, nación) y
una experiencia de cliente integrada.

---

## 10. Versión de 5 minutos

1. Landing + carrusel de ofertas (30 s).
2. Catálogo con filtros múltiples y slider (45 s).
3. Producto → carrito → checkout → pedido (1 min).
4. Perfil/PWA (30 s).
5. Dashboard de tienda + asistencia + stock/faltantes (1 min).
6. Dashboard de área con distribución (45 s).
7. Admin: productos, roles y tablas (30 s).
8. Cierre y roadmap (30 s).

---

## 11. Preguntas frecuentes

**¿Cómo evitan que un jefe vea datos de otra tienda?**
El JWT lleva tienda/área; `ScopeFilter` valida el alcance en el servidor y cada
consulta filtra por tienda o área. La UI solo refleja esos permisos.

**¿Qué pasa si desactivan o bloquean a un usuario?**
El token se valida en cada petición contra `Account` (`Active`, `IsLocked`); en
la siguiente llamada se corta el acceso.

**¿Cómo se guardan las imágenes?**
En Cloudinary. La base solo guarda la URL/referencia. La subida y el borrado
pasan por `IImageStorage`.

**¿El pago con tarjeta es real?**
Se guardan solo marca, últimos 4 dígitos, titular y vencimiento; nunca el número
completo ni el CVV. El checkout usa las reglas de pago y la tarjeta del perfil.

**¿Cómo se calcula el envío?**
En esta versión es gratis. La propuesta es cobrar por zona (misma área, área
vecina, otra área, fuera del país) usando la ciudad de la dirección.

**¿eCloset ya funciona?**
Es un prototipo visual. El backend todavía no expone endpoints; está en el
roadmap. No se debe presentar como una función terminada.

**¿Cómo se crea la base de datos?**
Con un script único e idempotente (`Pedestal_eCloset.sql`). En Docker se ejecuta
automáticamente al inicializar; también se puede correr a mano.

**¿Por qué SQL Server y no NoSQL?**
El negocio es relacional: tiendas, empleados, inventario, facturas, permisos y
reportes. SQL Server permite vistas, procedimientos y consistencia transaccional.

**¿Cómo se despliega?**
Imagen Docker multi-stage, `docker-compose` con API + base opcional, GHCR para
publicar la imagen y HTTPS en el proxy.

**¿Tiene pruebas?**
Hay pruebas de integración para autenticación y desbloqueo de cuentas. La
cobertura es inicial; el siguiente paso es ampliarla a compras e inventario.

**¿Qué falta?**
Cobro del POS, eCloset real, costo de envío por zona y algunos ajustes de UX
(filtros de inactivos y totales calculados en cliente).
