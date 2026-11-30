/* ==========================================================================
   1. DEPENDENCIAS DEL DASHBOARD NACIONAL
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
import './nationalDashboard.css';

/* ==========================================================================
   2. TIPOS DE DATOS DEL DASHBOARD
   ========================================================================== */

// Consolidado de venta de un área con su variación contra el mes anterior.
interface AreaPerformanceRow {
  id: string;
  area: string;
  stores: number;
  sales: string;
  goal: number;
  variation: number;
}

// Tienda destacada del mes por venta acumulada.
interface TopStoreRow {
  id: string;
  store: string;
  sales: string;
  goal: number;
}

/* ==========================================================================
   3. DATOS SIMULADOS Y NAVEGACIÓN
   ========================================================================== */

// Desempeño consolidado por área.
const areaRows: AreaPerformanceRow[] = [
  { id: 'ap-1', area: 'Zona Centro', stores: 3, sales: '$1,084,400', goal: 94, variation: 8.4 },
  { id: 'ap-2', area: 'Zona Norte', stores: 2, sales: '$412,300', goal: 86, variation: 3.1 },
  { id: 'ap-3', area: 'Zona Sur', stores: 2, sales: '$298,100', goal: 79, variation: -2.6 },
  { id: 'ap-4', area: 'Zona Occidente', stores: 2, sales: '$245,700', goal: 72, variation: 1.2 },
  { id: 'ap-5', area: 'Tienda en Línea', stores: 1, sales: '$512,800', goal: 103, variation: 14.8 },
];

// Tiendas con mayor venta del mes a nivel nacional.
const topStoreRows: TopStoreRow[] = [
  { id: 'ts-1', store: 'Pedestal Online', sales: '$512,800', goal: 103 },
  { id: 'ts-2', store: 'Tienda Centro', sales: '$486,000', goal: 94 },
  { id: 'ts-3', store: 'Tienda Plaza Norte', sales: '$372,500', goal: 86 },
  { id: 'ts-4', store: 'Tienda Galerías', sales: '$298,400', goal: 79 },
];

// Secciones que la vista inyecta en la barra lateral del dashboard.
const nationalDashboardSections: SideBarSection[] = [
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
function NationalDashboard() {
  useLayoutNavItems(nationalDashboardSections);

  // Paneles apilados de la columna derecha: meta nacional y ranking de tiendas.
  const secondaryPaneItems: SplitterPaneConfig[] = [
    {
      paneId: 'national-goal',
      defaultSize: 45,
      minSize: 25,
      paneContent: (
        <div className="nationalPaneSection">
          <Group justify="space-between" mb="xs">
            <Title order={4}>Meta Nacional</Title>
            <Badge color="teal" variant="light">
              88% alcanzado
            </Badge>
          </Group>
          <Text size="sm" c="dimmed" mb="md">
            $2.55M vendidos de un objetivo de $2.9M para el trimestre.
          </Text>
          <Progress value={88} size="lg" radius="md" color="teal" />
          <div className="nationalKpiRow">
            <div>
              <Text size="xs" c="dimmed">
                Tiendas activas
              </Text>
              <Text fw={700}>8</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">
                Ticket promedio
              </Text>
              <Text fw={700}>$1,180</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">
                Áreas en meta
              </Text>
              <Text fw={700}>3 de 5</Text>
            </div>
          </div>
        </div>
      ),
    },
    {
      paneId: 'national-top-stores',
      defaultSize: 55,
      minSize: 25,
      paneContent: (
        <div className="nationalPaneSection">
          <Title order={4} mb="xs">
            Tiendas Destacadas
          </Title>
          <Text size="sm" c="dimmed" mb="sm">
            Mejor venta acumulada del mes en toda la operación.
          </Text>
          {topStoreRows.map((row) => (
            <div key={row.id} className="nationalRankRow">
              <Group justify="space-between" mb={4}>
                <Text size="sm" fw={600}>
                  {row.store}
                </Text>
                <Text size="sm">{row.sales}</Text>
              </Group>
              <Progress
                value={row.goal}
                size="sm"
                radius="xl"
                color={row.goal >= 90 ? 'teal' : row.goal >= 80 ? 'yellow' : 'orange'}
              />
            </div>
          ))}
        </div>
      ),
    },
  ];

  // Paneles laterales del espacio de trabajo: consolidado por área.
  const primaryPaneItems: SplitterPaneConfig[] = [
    {
      paneId: 'national-overview',
      defaultSize: 64,
      minSize: 40,
      paneContent: (
        <div className="nationalPaneSection">
          <Group justify="space-between" mb="md">
            <div>
              <Text size="xs" c="dimmed" fw={600} tt="uppercase">
                Consolidado de la operación
              </Text>
              <Title order={3}>Dashboard Nacional</Title>
              <Text size="sm" c="dimmed">
                Venta, cumplimiento y variación de cada área frente al mes anterior.
              </Text>
            </div>
            <Badge variant="outline" color="dark">
              Noviembre 2026
            </Badge>
          </Group>

          {/* Indicadores nacionales */}
          <div className="nationalStats">
            <Paper className="nationalStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Venta nacional
              </Text>
              <Text fw={700} size="lg">
                $2.55M
              </Text>
            </Paper>
            <Paper className="nationalStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Cumplimiento
              </Text>
              <Text fw={700} size="lg" c="teal">
                88%
              </Text>
            </Paper>
            <Paper className="nationalStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Áreas
              </Text>
              <Text fw={700} size="lg">
                5
              </Text>
            </Paper>
            <Paper className="nationalStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Variación mensual
              </Text>
              <Text fw={700} size="lg" c="teal">
                +5.2%
              </Text>
            </Paper>
          </div>

          <Title order={5} mt="md" mb="xs">
            Desempeño por Área
          </Title>
          <div className="nationalTableWrap">
            <Table striped highlightOnHover verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Área</Table.Th>
                  <Table.Th>Tiendas</Table.Th>
                  <Table.Th>Venta</Table.Th>
                  <Table.Th>Cumplimiento</Table.Th>
                  <Table.Th>Variación</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {areaRows.map((row) => (
                  <Table.Tr key={row.id}>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {row.area}
                      </Text>
                    </Table.Td>
                    <Table.Td>{row.stores}</Table.Td>
                    <Table.Td>{row.sales}</Table.Td>
                    <Table.Td>
                      <Group gap="xs" wrap="nowrap">
                        <Progress
                          value={row.goal}
                          size="sm"
                          radius="xl"
                          color={row.goal >= 90 ? 'teal' : row.goal >= 80 ? 'yellow' : 'orange'}
                          w={90}
                        />
                        <Text size="xs" c="dimmed">
                          {row.goal}%
                        </Text>
                      </Group>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c={row.variation >= 0 ? 'teal' : 'red'} fw={600}>
                        {row.variation >= 0 ? '+' : ''}
                        {row.variation.toFixed(1)}%
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </div>
        </div>
      ),
    },
    {
      paneId: 'national-right-column',
      defaultSize: 36,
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
    <section className="nationalDashboardContainer">
      <WorkspaceSplitter
        layoutVariant="full"
        splitOrientation="horizontal"
        paneItems={primaryPaneItems}
      />
    </section>
  );
}

export default NationalDashboard;
