/* ==========================================================================
   1. DEFINICIÓN ÚNICA DE LA NAVEGACIÓN DEL DASHBOARD
   Todas las páginas del dashboard usan esta misma lista, así el menú lateral
   no cambia de secciones al saltar entre módulos.
   ========================================================================== */
import { useMemo } from 'react';
import {
  IconChartBar,
  IconGauge,
  IconPackage,
  IconPercentage,
  IconShieldLock,
  IconShoppingCart,
  IconUsers,
} from '@tabler/icons-react';
import type { SideBarSection, SideBarSubLink } from '../components/sideBar/sideBar';
import { useAuth } from '../hooks/authHook';
import {
  ADMIN_ONLY_ROLES,
  ADMIN_ROLES,
  AREA_DASHBOARD_ROLES,
  GLOBAL_ADMIN_ROLES,
  NATIONAL_DASHBOARD_ROLES,
  STORE_DASHBOARD_ROLES,
  hasAnyRole,
} from './access';

/* ==========================================================================
   2. TIPOS DE LA NAVEGACIÓN
   ========================================================================== */

// Enlace del menú con el permiso y los roles que lo habilitan.
interface DashboardNavLink extends SideBarSubLink {
  permission?: string;
  roles?: readonly string[];
}

// Sección del menú con su permiso, sus roles y sus enlaces.
interface DashboardNavSection {
  label: string;
  icon: SideBarSection['icon'];
  link?: string;
  permission?: string;
  roles?: readonly string[];
  links?: DashboardNavLink[];
}

/* ==========================================================================
   3. SECCIONES DEL MENÚ
   Los permisos son los códigos reales de la tabla Permission del backend.
   El permiso dice "puede", el rol dice "a qué alcance".
   ========================================================================== */

// Lista completa (definida a nivel de módulo) que luego se filtra.
const allNavSections: DashboardNavSection[] = [
  { label: 'Resumen General', icon: IconGauge, link: '/dashboard' },
  {
    label: 'Dashboards',
    icon: IconChartBar,
    links: [
      {
        label: 'Tienda',
        link: '/dashboards/store',
        permission: 'finance.read',
        roles: STORE_DASHBOARD_ROLES,
      },
      {
        label: 'Área',
        link: '/dashboards/area',
        permission: 'finance.read',
        roles: AREA_DASHBOARD_ROLES,
      },
      {
        label: 'Nacional',
        link: '/dashboards/national',
        permission: 'finance.read',
        roles: NATIONAL_DASHBOARD_ROLES,
      },
    ],
  },
  {
    label: 'Administración',
    icon: IconShieldLock,
    roles: ADMIN_ROLES,
    links: [
      { label: 'Resumen', link: '/admin/summary' },
      { label: 'Países', link: '/admin/nations', roles: GLOBAL_ADMIN_ROLES },
      { label: 'Productos', link: '/admin/products', roles: ADMIN_ONLY_ROLES },
      { label: 'Áreas', link: '/admin/areas' },
      { label: 'Tiendas', link: '/admin/stores' },
      { label: 'Roles', link: '/admin/roles', roles: ADMIN_ONLY_ROLES },
      { label: 'Tablas', link: '/admin/tables', roles: ADMIN_ONLY_ROLES },
    ],
  },
  {
    label: 'Recursos Humanos',
    icon: IconUsers,
    permission: 'hr.read',
    links: [
      { label: 'Empleados', link: '/hr/employees' },
      { label: 'Asistencia', link: '/hr/attendance' },
      { label: 'Asignaciones', link: '/hr/assignments' },
      { label: 'Nómina', link: '/hr/pay-roll' },
    ],
  },
  {
    label: 'Inventario',
    icon: IconPackage,
    permission: 'inventory.read',
    links: [
      { label: 'Estanterías', link: '/inventory/racks' },
      { label: 'Stock', link: '/inventory/stock' },
      { label: 'Movimientos', link: '/inventory/stock-movement' },
      { label: 'Traspasos', link: '/inventory/transfers' },
    ],
  },
  {
    label: 'Compras',
    icon: IconShoppingCart,
    permission: 'purchase.read',
    links: [
      { label: 'Órdenes de compra', link: '/purchases/purchase-orders' },
      { label: 'Proveedores', link: '/purchases/suppliers' },
    ],
  },
  {
    label: 'Promociones',
    icon: IconPercentage,
    permission: 'promotion.read',
    links: [
      { label: 'Cupones', link: '/promotions/coupons' },
      { label: 'Descuentos', link: '/promotions/discounts' },
    ],
  },
];

/* ==========================================================================
   4. FILTRADO POR PERMISO Y ROL
   ========================================================================== */

// Deja solo las secciones y enlaces que la sesión puede ver.
function filterNavSections(
  canAccess: (permission?: string) => boolean,
  userRoles: string[] | undefined
): SideBarSection[] {
  const visible: SideBarSection[] = [];

  for (const section of allNavSections) {
    if (section.permission && !canAccess(section.permission)) continue;
    if (section.roles && !hasAnyRole(userRoles, section.roles)) continue;

    // una sección con enlaces desaparece si no queda ninguno visible
    const links = section.links
      ?.filter(
        (link) =>
          (!link.permission || canAccess(link.permission)) &&
          (!link.roles || hasAnyRole(userRoles, link.roles))
      )
      .map((link) => ({ key: link.key, label: link.label, link: link.link }));

    if (section.links && (!links || links.length === 0)) continue;

    visible.push({
      label: section.label,
      icon: section.icon,
      link: section.link,
      links,
    });
  }

  return visible;
}

// Devuelve el menú del dashboard que corresponde a los permisos y roles.
export function useDashboardNavSections(): SideBarSection[] {
  const { hasPermission, user } = useAuth();
  const roles = user?.roles;

  return useMemo(() => filterNavSections(hasPermission, roles), [hasPermission, roles]);
}
