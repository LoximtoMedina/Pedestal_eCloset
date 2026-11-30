/* ==========================================================================
   1. DEFINICIÓN ÚNICA DE LA NAVEGACIÓN DEL DASHBOARD
   Todas las páginas del dashboard usan esta misma lista, así el menú lateral
   no cambia de secciones al saltar entre módulos.
   ========================================================================== */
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
import type { SideBarSection } from '../components/sideBar/sideBar';

/* ==========================================================================
   2. SECCIONES DEL MENÚ
   ========================================================================== */

// Lista estable (definida a nivel de módulo) para que el efecto de la barra lateral no se repita.
export const dashboardNavSections: SideBarSection[] = [
  { label: 'Resumen General', icon: IconGauge, link: '/dashboard' },
  {
    label: 'Dashboards',
    icon: IconChartBar,
    links: [
      { label: 'Tienda', link: '/dashboards/store' },
      { label: 'Área', link: '/dashboards/area' },
      { label: 'Nacional', link: '/dashboards/national' },
    ],
  },
  {
    label: 'Administración',
    icon: IconShieldLock,
    links: [
      { label: 'Áreas', link: '/admin/areas' },
      { label: 'Tiendas', link: '/admin/stores' },
      { label: 'Roles', link: '/admin/roles' },
    ],
  },
  {
    label: 'Recursos Humanos',
    icon: IconUsers,
    links: [
      { label: 'Empleados', link: '/hr/employees' },
      { label: 'Nómina', link: '/hr/pay-roll' },
    ],
  },
  {
    label: 'Inventario',
    icon: IconPackage,
    links: [
      { label: 'Estanterías', link: '/inventory/racks' },
      { label: 'Stock', link: '/inventory/stock' },
      { label: 'Movimientos', link: '/inventory/stock-movement' },
    ],
  },
  {
    label: 'Compras',
    icon: IconShoppingCart,
    links: [
      { label: 'Órdenes de compra', link: '/purchases/purchase-orders' },
      { label: 'Proveedores', link: '/purchases/suppliers' },
    ],
  },
  {
    label: 'Promociones',
    icon: IconPercentage,
    links: [
      { label: 'Cupones', link: '/promotions/coupons' },
      { label: 'Descuentos', link: '/promotions/discounts' },
    ],
  },
  { label: 'Punto de Venta', icon: IconBuildingStore, link: '/pos' },
];
