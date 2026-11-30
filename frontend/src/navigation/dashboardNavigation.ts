/* ==========================================================================
   1. DEFINICIÓN ÚNICA DE LA NAVEGACIÓN DEL DASHBOARD
   Todas las páginas del dashboard usan esta misma lista, así el menú lateral
   no cambia de secciones al saltar entre módulos.
   ========================================================================== */
import { useMemo } from 'react';
import {
  IconBuildingStore,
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

/* ==========================================================================
   2. TIPOS DE LA NAVEGACIÓN
   ========================================================================== */

// Enlace del menú con el permiso que lo habilita.
interface DashboardNavLink extends SideBarSubLink {
  permission?: string;
}

// Sección del menú con su permiso y sus enlaces.
interface DashboardNavSection {
  label: string;
  icon: SideBarSection['icon'];
  link?: string;
  permission?: string;
  links?: DashboardNavLink[];
}

/* ==========================================================================
   3. SECCIONES DEL MENÚ
   Los permisos son los códigos reales de la tabla Permission del backend.
   ========================================================================== */

// Lista completa (definida a nivel de módulo) que luego se filtra por permisos.
const allNavSections: DashboardNavSection[] = [
  { label: 'Resumen General', icon: IconGauge, link: '/dashboard' },
  {
    label: 'Dashboards',
    icon: IconChartBar,
    links: [
      { label: 'Tienda', link: '/dashboards/store', permission: 'sales.read' },
      { label: 'Área', link: '/dashboards/area', permission: 'sales.read' },
      { label: 'Nacional', link: '/dashboards/national', permission: 'finance.read' },
    ],
  },
  {
    label: 'Administración',
    icon: IconShieldLock,
    permission: 'security.read',
    links: [
      { label: 'Áreas', link: '/admin/areas' },
      { label: 'Tiendas', link: '/admin/stores' },
      { label: 'Roles', link: '/admin/roles' },
    ],
  },
  {
    label: 'Recursos Humanos',
    icon: IconUsers,
    permission: 'hr.read',
    links: [
      { label: 'Empleados', link: '/hr/employees' },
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
  { label: 'Punto de Venta', icon: IconBuildingStore, link: '/pos', permission: 'sales.create' },
];

/* ==========================================================================
   4. FILTRADO POR PERMISOS
   ========================================================================== */

// Deja solo las secciones y enlaces que la sesión puede ver.
function filterNavSections(
  canAccess: (permission?: string) => boolean
): SideBarSection[] {
  const visible: SideBarSection[] = [];

  for (const section of allNavSections) {
    if (section.permission && !canAccess(section.permission)) continue;

    // una sección con enlaces desaparece si no queda ninguno visible
    const links = section.links
      ?.filter((link) => !link.permission || canAccess(link.permission))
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

// Devuelve el menú del dashboard que corresponde a los permisos de la sesión.
export function useDashboardNavSections(): SideBarSection[] {
  const { hasPermission } = useAuth();

  return useMemo(() => filterNavSections(hasPermission), [hasPermission]);
}
