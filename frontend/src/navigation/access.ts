/* ==========================================================================
   1. ALCANCE POR ROL
   El backend entrega los roles como nombres (claim "role"). Aquí se definen
   los nombres reales y qué rol puede abrir cada dashboard.
   ========================================================================== */

export const ROLE = {
  admin: 'Admin',
  national: 'NationalManager',
  area: 'AreaManager',
  store: 'StoreSupervisor',
  inventory: 'InventoryManager',
  cashier: 'Cashier',
  imageConsultant: 'ImageConsultant',
  cleaner: 'Cleaner',
  staff: 'Staff',
  customer: 'Customer',
} as const;

// Tienda: la ve el jefe de tienda y todos los niveles por encima.
export const STORE_DASHBOARD_ROLES = [
  ROLE.admin,
  ROLE.national,
  ROLE.area,
  ROLE.store,
] as const;

// Área: admin, nacional y jefe de área. El jefe de tienda no entra.
export const AREA_DASHBOARD_ROLES = [
  ROLE.admin,
  ROLE.national,
  ROLE.area,
] as const;

// Nacional: solo admin y jefe nacional.
export const NATIONAL_DASHBOARD_ROLES = [
  ROLE.admin,
  ROLE.national,
] as const;

// Administración: jefes con alcance de organización (sin el jefe de tienda).
export const ADMIN_ROLES = [ROLE.admin, ROLE.national, ROLE.area] as const;

// Configuración global: países, productos, roles y tablas.
export const GLOBAL_ADMIN_ROLES = [ROLE.admin, ROLE.national] as const;

// Seguridad del sistema: roles y gestor de tablas quedan solo para el Admin.
export const ADMIN_ONLY_ROLES = [ROLE.admin] as const;

// Punto de venta: solo el cajero opera la caja (el resto del personal no entra).
export const POS_ROLES = [ROLE.cashier] as const;

// Devuelve true si alguno de los roles de la sesión está en la lista permitida.
export function hasAnyRole(
  userRoles: string[] | undefined,
  allowed: readonly string[]
): boolean {
  if (!userRoles || userRoles.length === 0) return false;
  return userRoles.some((role) => allowed.includes(role));
}
