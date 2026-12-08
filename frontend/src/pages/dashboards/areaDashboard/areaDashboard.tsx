import { useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Group, Loader, Progress, Table, Text, Title } from '@mantine/core';
import WorkspaceSplitter, {
  type SplitterPaneConfig,
} from '../../../components/workspaceSplitter/workspaceSplitter';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import {
  getAreaBreakdown,
  listAreaAvgProfit,
  type AreaAvgProfitRow,
  type BalanceBreakdown,
} from '../../../services/dashboardService';
import './areaDashboard.css';

// Los dashboards devuelven decimales; se muestran como moneda sin céntimos.
const formatMoney = (value: number) =>
  `$${Math.round(value).toLocaleString('es-HN')}`;

// Renderiza la vista de Dashboard de Área con los datos del alcance del usuario.
function AreaDashboard() {
  // menú lateral filtrado con los permisos y roles de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  // últimos seis meses, cerrados al día de hoy
  const range = useMemo(() => {
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth() - 5, 1);
    const iso = (date: Date) => date.toISOString().slice(0, 10);
    return { from: iso(from), to: iso(today) };
  }, []);

  const [breakdown, setBreakdown] = useState<BalanceBreakdown | null>(null);
  const [areaProfits, setAreaProfits] = useState<AreaAvgProfitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    // El backend resuelve el área del token; con Admin (sin área) devuelve todas.
    Promise.all([getAreaBreakdown(undefined, range), listAreaAvgProfit()])
      .then(([breakdownData, profitRows]) => {
        if (cancelled) return;
        setBreakdown(breakdownData);
        setAreaProfits(profitRows);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'No se pudo cargar el dashboard del área.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [range]);

  const rows = breakdown?.rows ?? [];
  const totalIncome = rows.reduce((total, row) => total + row.income, 0);
  const totalExpenses = rows.reduce((total, row) => total + row.expenses, 0);
  const totalProfit = rows.reduce((total, row) => total + row.profit, 0);
  const margin = totalIncome > 0 ? (totalProfit / totalIncome) * 100 : 0;
  const bestArea = areaProfits[0];

  // Columna derecha: ganancia promedio por área y comparativo del periodo.
  const secondaryPaneItems: SplitterPaneConfig[] = [
    {
      paneId: 'area-kpi-summary',
      defaultSize: 45,
      minSize: 25,
      paneContent: (
        <div className="dashboardPaneSection">
          <Group justify="space-between" mb="xs">
            <Title order={4}>Ganancia Promedio</Title>
            {areaProfits.length > 0 && (
              <Badge color="teal" variant="light">
                {areaProfits.length} áreas
              </Badge>
            )}
          </Group>
          <Text size="sm" c="dimmed" mb="md">
            Utilidad promedio mensual de las áreas del alcance.
          </Text>

          {areaProfits.length === 0 ? (
            <Text size="sm" c="dimmed">
              Sin datos de ganancia registrados.
            </Text>
          ) : (
            areaProfits.slice(0, 5).map((area) => (
              <div key={area.workAreaId} className="dashboardAlertCard">
                <Group justify="space-between" wrap="nowrap">
                  <Text size="sm" fw={600}>
                    {area.areaName}
                  </Text>
                  <Text size="sm" fw={700}>
                    {formatMoney(area.avgMonthlyProfit)}
                  </Text>
                </Group>
                <Text size="xs" c="dimmed">
                  {formatMoney(area.avgMonthlyProfitPerStore)} por tienda ·{' '}
                  {area.monthsCounted} meses
                </Text>
              </div>
            ))
          )}
        </div>
      ),
    },
    {
      paneId: 'area-stock-alerts',
      defaultSize: 55,
      minSize: 25,
      paneContent: (
        <div className="dashboardPaneSection">
          <Title order={4} mb="xs">
            Resumen del Periodo
          </Title>
          <Text size="sm" c="dimmed" mb="sm">
            Últimos seis meses de las tiendas del alcance.
          </Text>
          <div className="dashboardAlertCard">
            <Group justify="space-between">
              <Text size="sm" fw={600}>
                Ingresos
              </Text>
              <Text size="sm" fw={700}>
                {formatMoney(totalIncome)}
              </Text>
            </Group>
          </div>
          <div className="dashboardAlertCard">
            <Group justify="space-between">
              <Text size="sm" fw={600}>
                Egresos
              </Text>
              <Text size="sm" fw={700}>
                {formatMoney(totalExpenses)}
              </Text>
            </Group>
          </div>
          <div className="dashboardAlertCard">
            <Group justify="space-between">
              <Text size="sm" fw={600}>
                Utilidad
              </Text>
              <Text size="sm" fw={700}>
                {formatMoney(totalProfit)}
              </Text>
            </Group>
            <Progress
              value={Math.max(0, Math.min(100, margin))}
              size="sm"
              radius="xl"
              color={margin >= 25 ? 'teal' : margin >= 10 ? 'yellow' : 'red'}
              mt="xs"
            />
            <Text size="xs" c="dimmed" mt={4}>
              Margen del periodo: {margin.toFixed(0)}%
            </Text>
          </div>
        </div>
      ),
    },
  ];

  // Columna principal: comparativo de las tiendas del área.
  const primaryPaneItems: SplitterPaneConfig[] = [
    {
      paneId: 'area-sales-overview',
      defaultSize: 62,
      minSize: 35,
      paneContent: (
        <div className="dashboardPaneSection">
          <Group justify="space-between" mb="md">
            <div>
              <Title order={3}>Rendimiento por Tienda</Title>
              <Text size="sm" c="dimmed">
                Ingresos, egresos y utilidad de cada tienda del alcance.
              </Text>
            </div>
            <Badge variant="outline" color="dark">
              Últimos 6 meses
            </Badge>
          </Group>

          {error && (
            <Alert color="red" variant="light" mb="md">
              {error}
            </Alert>
          )}

          {bestArea && (
            <div className="dashboardAlertCard">
              <Text size="sm" fw={600}>
                Área con mayor ganancia: {bestArea.areaName}
              </Text>
              <Text size="xs" c="dimmed">
                {formatMoney(bestArea.avgMonthlyProfit)} de utilidad promedio mensual.
              </Text>
            </div>
          )}

          {breakdown && rows.length > 0 && (
            <div className="dashboardAlertCard">
              <Text size="sm" fw={600}>
                Tiendas frente al promedio: {formatMoney(breakdown.averageProfit)}
              </Text>
              <Group gap={6} mt={6}>
                <Badge color="teal" variant="light">
                  Sobre el promedio: {breakdown.aboveAverage}
                </Badge>
                <Badge color="gray" variant="light">
                  En el promedio: {breakdown.atAverage}
                </Badge>
                <Badge color="red" variant="light">
                  Bajo el promedio: {breakdown.belowAverage}
                </Badge>
              </Group>
              <Text size="xs" c="dimmed" mt={6}>
                {breakdown.profitCount} generan ganancia · {breakdown.lossCount} generan pérdida ·{' '}
                {breakdown.breakEvenCount} en equilibrio.
              </Text>
            </div>
          )}

          {loading ? (
            <Loader size="sm" mt="md" />
          ) : rows.length === 0 ? (
            <Text size="sm" c="dimmed" mt="md">
              Sin movimientos en el periodo.
            </Text>
          ) : (
            <div className="dashboardTableWrap">
              <Table striped highlightOnHover mt="md">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Tienda</Table.Th>
                  <Table.Th>Ingresos</Table.Th>
                  <Table.Th>Egresos</Table.Th>
                  <Table.Th>Utilidad</Table.Th>
                  <Table.Th>Margen</Table.Th>
                  <Table.Th>Resultado</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((row) => {
                  const rowMargin =
                    row.income > 0 ? (row.profit / row.income) * 100 : 0;
                  return (
                    <Table.Tr key={`${row.id}-${row.name}`}>
                      <Table.Td>{row.name}</Table.Td>
                      <Table.Td>{formatMoney(row.income)}</Table.Td>
                      <Table.Td>{formatMoney(row.expenses)}</Table.Td>
                      <Table.Td>{formatMoney(row.profit)}</Table.Td>
                      <Table.Td>
                        <Group gap="xs" wrap="nowrap">
                          <Progress
                            value={Math.max(0, Math.min(100, rowMargin))}
                            size="sm"
                            radius="xl"
                            color={
                              rowMargin >= 25 ? 'teal' : rowMargin >= 10 ? 'yellow' : 'red'
                            }
                            w={80}
                          />
                          <Text size="xs" c="dimmed">
                            {rowMargin.toFixed(0)}%
                          </Text>
                        </Group>
                      </Table.Td>
                      <Table.Td>
                        <Badge
                          variant="light"
                          color={
                            row.status === 'PROFIT'
                              ? 'teal'
                              : row.status === 'LOSS'
                                ? 'red'
                                : 'gray'
                          }
                        >
                          {row.status === 'PROFIT'
                            ? 'Ganancia'
                            : row.status === 'LOSS'
                              ? 'Pérdida'
                              : 'Equilibrio'}
                        </Badge>
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
                </Table.Tbody>
              </Table>
            </div>
          )}
        </div>
      ),
    },
    {
      paneId: 'area-right-column',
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
    <section className="areaDashboardContainer">
      <WorkspaceSplitter
        layoutVariant="full"
        splitOrientation="horizontal"
        paneItems={primaryPaneItems}
      />
    </section>
  );
}

export default AreaDashboard;
