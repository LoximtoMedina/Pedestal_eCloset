/* ==========================================================================
   1. DEPENDENCIAS DEL DASHBOARD DE TIENDA
   ========================================================================== */
import {
  IconBuildingStore,
  IconChartBar,
  IconGauge,
  IconPackage,
} from '@tabler/icons-react';
import { Badge, Group, Paper, Progress, Table, Text, Title } from '@mantine/core';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import WorkspaceSplitter, {
  type SplitterPaneConfig,
} from '../../../components/workspaceSplitter/workspaceSplitter';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './storeDashboard.css';

/* ==========================================================================
   2. TIPOS DE DATOS DEL DASHBOARD
   ========================================================================== */

// Avance de venta de un departamento de la tienda.
interface StoreDepartmentRow {
  id: string;
  department: string;
  sales: string;
  share: number;
  goal: number;
}

// Producto con más salida durante el mes.
interface StoreTopProductRow {
  id: string;
  product: string;
  sku: string;
  units: number;
  sales: string;
}

// Aviso operativo del turno.
interface StoreAlert {
  id: string;
  title: string;
  detail: string;
  tone: 'danger' | 'warning' | 'info';
}

/* ==========================================================================
   3. DATOS SIMULADOS Y NAVEGACIÓN
   ========================================================================== */

// Venta por departamento frente a su objetivo mensual.
const departmentRows: StoreDepartmentRow[] = [
  { id: 'dp-1', department: 'Mujer', sales: '$186,400', share: 38, goal: 96 },
  { id: 'dp-2', department: 'Hombre', sales: '$142,300', share: 29, goal: 88 },
  { id: 'dp-3', department: 'Calzado', sales: '$78,900', share: 16, goal: 74 },
  { id: 'dp-4', department: 'Accesorios', sales: '$52,400', share: 11, goal: 81 },
  { id: 'dp-5', department: 'Niño', sales: '$26,000', share: 6, goal: 63 },
];

// Productos con mejor rotación en la tienda.
const topProductRows: StoreTopProductRow[] = [
  { id: 'tp-1', product: 'Blazer Olivia', sku: 'BLZ-104', units: 42, sales: '$48,300' },
  { id: 'tp-2', product: 'Vestido Lumen', sku: 'VST-221', units: 38, sales: '$41,800' },
  { id: 'tp-3', product: 'Jeans Atlas', sku: 'JNS-087', units: 61, sales: '$36,600' },
  { id: 'tp-4', product: 'Botín Roca', sku: 'BTN-330', units: 27, sales: '$32,400' },
  { id: 'tp-5', product: 'Bolso Marea', sku: 'BLS-112', units: 19, sales: '$28,500' },
];

// Avisos que el encargado debe atender durante el turno.
const storeAlerts: StoreAlert[] = [
  { id: 'al-1', title: 'Faltante en piso', detail: 'Blazer Olivia talla M — quedan 4 piezas en exhibición.', tone: 'danger' },
  { id: 'al-2', title: 'Reposición pendiente', detail: 'Botín Roca talla 38 — 2 piezas disponibles en bodega.', tone: 'warning' },
  { id: 'al-3', title: 'Devolución por autorizar', detail: 'Ticket 10482 por $1,860 espera validación del encargado.', tone: 'info' },
];

// Secciones que la vista inyecta en la barra lateral del dashboard.
const storeDashboardSections: SideBarSection[] = [
  { label: 'Resumen General', icon: IconGauge, link: '/dashboard' },
  {
    label: 'Dashboards',
    icon: IconChartBar,
    initiallyOpened: true,
    links: [
      { label: 'Tienda', link: '/dashboards/store' },
      { label: 'Área', link: '/dashboards/area' },
      { label: 'Nacional', link: '/dashboards/national' },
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
  { label: 'Punto de Venta', icon: IconBuildingStore, link: '/pos' },
];

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function StoreDashboard() {
  useLayoutNavItems(storeDashboardSections);

  // Paneles apilados de la columna derecha: meta y avisos del turno.
  const secondaryPaneItems: SplitterPaneConfig[] = [
    {
      paneId: 'store-goal',
      defaultSize: 45,
      minSize: 25,
      paneContent: (
        <div className="storePaneSection">
          <Group justify="space-between" mb="xs">
            <Title order={4}>Meta del Mes</Title>
            <Badge color="teal" variant="light">
              93% alcanzado
            </Badge>
          </Group>
          <Text size="sm" c="dimmed" mb="md">
            $486,000 vendidos de un objetivo de $520,000 para noviembre.
          </Text>
          <Progress value={93} size="lg" radius="md" color="teal" />
          <div className="storeKpiRow">
            <div>
              <Text size="xs" c="dimmed">
                Ticket promedio
              </Text>
              <Text fw={700}>$1,240</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">
                Transacciones
              </Text>
              <Text fw={700}>392</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">
                Devoluciones
              </Text>
              <Text fw={700}>11</Text>
            </div>
          </div>
        </div>
      ),
    },
    {
      paneId: 'store-alerts',
      defaultSize: 55,
      minSize: 25,
      paneContent: (
        <div className="storePaneSection">
          <Title order={4} mb="xs">
            Avisos del Turno
          </Title>
          <Text size="sm" c="dimmed" mb="sm">
            Pendientes operativos detectados por inventario y caja.
          </Text>
          {storeAlerts.map((alert) => (
            <div key={alert.id} className={`storeAlertCard storeAlertCard--${alert.tone}`}>
              <Text size="sm" fw={600}>
                {alert.title}
              </Text>
              <Text size="xs" c="dimmed">
                {alert.detail}
              </Text>
            </div>
          ))}
        </div>
      ),
    },
  ];

  // Paneles laterales del espacio de trabajo: indicadores y desglose de la tienda.
  const primaryPaneItems: SplitterPaneConfig[] = [
    {
      paneId: 'store-sales-overview',
      defaultSize: 62,
      minSize: 40,
      paneContent: (
        <div className="storePaneSection">
          <Group justify="space-between" mb="md">
            <div>
              <Text size="xs" c="dimmed" fw={600} tt="uppercase">
                Tienda Centro · Zona Centro
              </Text>
              <Title order={3}>Dashboard de Tienda</Title>
              <Text size="sm" c="dimmed">
                Venta, surtido y pendientes del turno actual.
              </Text>
            </div>
            <Badge variant="outline" color="dark">
              Noviembre 2026
            </Badge>
          </Group>

          {/* Indicadores rápidos de la tienda */}
          <div className="storeStats">
            <Paper className="storeStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Venta del mes
              </Text>
              <Text fw={700} size="lg">
                $486,000
              </Text>
            </Paper>
            <Paper className="storeStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Cumplimiento
              </Text>
              <Text fw={700} size="lg" c="teal">
                93%
              </Text>
            </Paper>
            <Paper className="storeStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Personal en turno
              </Text>
              <Text fw={700} size="lg">
                7 de 18
              </Text>
            </Paper>
            <Paper className="storeStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                SKU bajo mínimo
              </Text>
              <Text fw={700} size="lg" c="orange">
                12
              </Text>
            </Paper>
          </div>

          <Title order={5} mt="md" mb="xs">
            Venta por Departamento
          </Title>
          <div className="storeTableWrap">
            <Table striped highlightOnHover verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Departamento</Table.Th>
                  <Table.Th>Venta</Table.Th>
                  <Table.Th>Participación</Table.Th>
                  <Table.Th>Meta</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {departmentRows.map((row) => (
                  <Table.Tr key={row.id}>
                    <Table.Td>{row.department}</Table.Td>
                    <Table.Td>{row.sales}</Table.Td>
                    <Table.Td>{row.share}%</Table.Td>
                    <Table.Td>
                      <Group gap="xs" wrap="nowrap">
                        <Progress
                          value={row.goal}
                          size="sm"
                          radius="xl"
                          color={row.goal >= 85 ? 'teal' : row.goal >= 70 ? 'yellow' : 'red'}
                          w={90}
                        />
                        <Text size="xs" c="dimmed">
                          {row.goal}%
                        </Text>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </div>

          <Title order={5} mt="md" mb="xs">
            Productos con Mejor Rotación
          </Title>
          <div className="storeTableWrap">
            <Table striped highlightOnHover verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Producto</Table.Th>
                  <Table.Th>SKU</Table.Th>
                  <Table.Th>Unidades</Table.Th>
                  <Table.Th>Venta</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {topProductRows.map((row) => (
                  <Table.Tr key={row.id}>
                    <Table.Td>{row.product}</Table.Td>
                    <Table.Td>{row.sku}</Table.Td>
                    <Table.Td>{row.units}</Table.Td>
                    <Table.Td>{row.sales}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </div>
        </div>
      ),
    },
    {
      paneId: 'store-right-column',
      defaultSize: 38,
      minSize: 25,
      hasPadding: false,
      isScrollable: false,
      paneContent: (
        <WorkspaceSplitter
          layoutVariant="nested"
          splitOrientation="vertical"
          paneItems={secondaryPaneItems}
        />
      ),
    },
  ];

  return (
    <section className="storeDashboardContainer">
      <WorkspaceSplitter
        layoutVariant="full"
        splitOrientation="horizontal"
        paneItems={primaryPaneItems}
      />
    </section>
  );
}

export default StoreDashboard;
