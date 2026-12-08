/* ==========================================================================
   1. DEPENDENCIAS DEL DASHBOARD NACIONAL
   ========================================================================== */

import { useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Group, Loader, Paper, Progress, Table, Text, Title } from '@mantine/core';
import WorkspaceSplitter, {
  type SplitterPaneConfig,
} from '../../../components/workspaceSplitter/workspaceSplitter';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import {
  getNationalBreakdown,
  getNationalCompanyBalance,
  listNationalAvgProfit,
  listNationalTopCustomers,
  type BalanceBreakdown,
  type ChartPoint,
  type NationalAreaAvgProfitRow,
  type TopCustomerRow,
} from '../../../services/dashboardService';
import './nationalDashboard.css';

/* ==========================================================================
   2. UTILIDADES DE FORMATO
   ========================================================================== */

const formatMoney = (value: number) =>
  `L ${Math.round(value).toLocaleString('es-HN')}`;

// Convierte 2026-11 en "nov 2026" para la tabla del balance consolidado.
const formatMonth = (label: string) => {
  const parsed = new Date(`${label.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return label;
  return parsed.toLocaleDateString('es-HN', { month: 'short', year: 'numeric' });
};

const sumBy = (points: ChartPoint[], key: 'income' | 'expenses' | 'profit') =>
  points.reduce((total, point) => total + Number(point[key] ?? 0), 0);

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */

function NationalDashboard() {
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

  const [balance, setBalance] = useState<ChartPoint[]>([]);
  const [breakdown, setBreakdown] = useState<BalanceBreakdown | null>(null);
  const [areaProfits, setAreaProfits] = useState<NationalAreaAvgProfitRow[]>([]);
  const [topCustomers, setTopCustomers] = useState<TopCustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      getNationalCompanyBalance(range),
      getNationalBreakdown(range),
      listNationalAvgProfit(),
      listNationalTopCustomers(5),
    ])
      .then(([balanceRows, breakdownData, profitRows, customerRows]) => {
        if (cancelled) return;
        setBalance(balanceRows);
        setBreakdown(breakdownData);
        setAreaProfits(profitRows);
        setTopCustomers(customerRows);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'No se pudo cargar el dashboard nacional.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [range]);

  const totalIncome = sumBy(balance, 'income');
  const totalExpenses = sumBy(balance, 'expenses');
  const totalProfit = sumBy(balance, 'profit');
  const margin = totalIncome > 0 ? (totalProfit / totalIncome) * 100 : 0;
  const bestArea = areaProfits[0];

  // Columna derecha: meta consolidada y mejores clientes.
  const secondaryPaneItems: SplitterPaneConfig[] = [
    {
      paneId: 'national-goal',
      defaultSize: 45,
      minSize: 25,
      paneContent: (
        <div className="nationalPaneSection">
          <Group justify="space-between" mb="xs">
            <Title order={4}>Consolidado</Title>
            <Badge color="teal" variant="light">
              {areaProfits.length} áreas
            </Badge>
          </Group>
          <Text size="sm" c="dimmed" mb="md">
            Utilidad de la empresa en los últimos seis meses.
          </Text>
          <Progress
            value={Math.max(0, Math.min(100, margin))}
            size="lg"
            radius="md"
            color={margin >= 25 ? 'teal' : margin >= 10 ? 'yellow' : 'red'}
          />
          <Text size="sm" mt="xs">
            Margen del periodo: {margin.toFixed(0)}%
          </Text>
          <div className="nationalKpiRow">
            <div>
              <Text size="xs" c="dimmed">
                Ingresos
              </Text>
              <Text fw={700}>{formatMoney(totalIncome)}</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">
                Egresos
              </Text>
              <Text fw={700}>{formatMoney(totalExpenses)}</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">
                Utilidad
              </Text>
              <Text fw={700}>{formatMoney(totalProfit)}</Text>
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
            Mejores Clientes
          </Title>
          <Text size="sm" c="dimmed" mb="sm">
            Quiénes han comprado más en toda la operación.
          </Text>
          {topCustomers.length === 0 ? (
            <Text size="sm" c="dimmed">
              Sin clientes con compras registradas.
            </Text>
          ) : (
            topCustomers.map((customer) => (
              <div key={customer.personId} className="nationalRankRow">
                <Group justify="space-between" mb={4}>
                  <Text size="sm" fw={600}>
                    {customer.customerName ?? `Cliente ${customer.personId}`}
                  </Text>
                  <Text size="sm">{formatMoney(customer.totalSpent)}</Text>
                </Group>
                <Text size="xs" c="dimmed">
                  {customer.billCount} compras
                  {customer.lastPurchaseDate
                    ? ` · última ${new Date(customer.lastPurchaseDate).toLocaleDateString('es-HN')}`
                    : ''}
                </Text>
              </div>
            ))
          )}
        </div>
      ),
    },
  ];

  // Columna principal: balance consolidado y ranking de áreas.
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
                Ingresos, egresos y ganancia promedio de cada área.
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

          {/* Indicadores nacionales */}
          <div className="nationalStats">
            <Paper className="nationalStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Ingresos nacionales
              </Text>
              <Text fw={700} size="lg">
                {formatMoney(totalIncome)}
              </Text>
            </Paper>
            <Paper className="nationalStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Egresos nacionales
              </Text>
              <Text fw={700} size="lg">
                {formatMoney(totalExpenses)}
              </Text>
            </Paper>
            <Paper className="nationalStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Utilidad
              </Text>
              <Text fw={700} size="lg" c={totalProfit >= 0 ? 'teal' : 'red'}>
                {formatMoney(totalProfit)}
              </Text>
            </Paper>
            <Paper className="nationalStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Áreas
              </Text>
              <Text fw={700} size="lg">
                {areaProfits.length}
              </Text>
            </Paper>
          </div>

          <Title order={5} mt="md" mb="xs">
            Balance de la Empresa por Mes
          </Title>
          <div className="nationalTableWrap">
            {loading ? (
              <Loader size="sm" />
            ) : balance.length === 0 ? (
              <Text size="sm" c="dimmed">
                Sin movimientos en el periodo.
              </Text>
            ) : (
              <Table striped highlightOnHover verticalSpacing="xs">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Mes</Table.Th>
                    <Table.Th>Ingresos</Table.Th>
                    <Table.Th>Egresos</Table.Th>
                    <Table.Th>Utilidad</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {balance.map((row) => (
                    <Table.Tr key={row.label}>
                      <Table.Td>{formatMonth(row.label)}</Table.Td>
                      <Table.Td>{formatMoney(row.income)}</Table.Td>
                      <Table.Td>{formatMoney(row.expenses)}</Table.Td>
                      <Table.Td>{formatMoney(row.profit)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </div>

          <Title order={5} mt="md" mb="xs">
            Desempeño por Área
          </Title>
          <div className="nationalTableWrap">
            {areaProfits.length === 0 ? (
              <Text size="sm" c="dimmed">
                Sin datos de ganancia por área.
              </Text>
            ) : (
              <Table striped highlightOnHover verticalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>#</Table.Th>
                    <Table.Th>Área</Table.Th>
                    <Table.Th>Ganancia promedio</Table.Th>
                    <Table.Th>Por tienda</Table.Th>
                    <Table.Th>Vs. empresa</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {areaProfits.map((row) => {
                    const diff = row.avgMonthlyProfit - row.companyAvgPerArea;
                    return (
                      <Table.Tr key={row.workAreaId}>
                        <Table.Td>{row.profitRank ?? '—'}</Table.Td>
                        <Table.Td>
                          <Text size="sm" fw={500}>
                            {row.areaName}
                          </Text>
                        </Table.Td>
                        <Table.Td>{formatMoney(row.avgMonthlyProfit)}</Table.Td>
                        <Table.Td>{formatMoney(row.avgMonthlyProfitPerStore)}</Table.Td>
                        <Table.Td>
                          <Text size="sm" c={diff >= 0 ? 'teal' : 'red'} fw={600}>
                            {diff >= 0 ? '+' : ''}
                            {formatMoney(diff)}
                          </Text>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            )}
          </div>

          <Title order={5} mt="md" mb="xs">
            Balance por Área
          </Title>
          <div className="nationalTableWrap">
            {breakdown && breakdown.rows.length > 0 ? (
              <>
                <Group gap={6} mb="xs">
                  <Badge color="teal" variant="light">
                    Sobre el promedio: {breakdown.aboveAverage}
                  </Badge>
                  <Badge color="gray" variant="light">
                    En el promedio: {breakdown.atAverage}
                  </Badge>
                  <Badge color="red" variant="light">
                    Bajo el promedio: {breakdown.belowAverage}
                  </Badge>
                  <Badge color="blue" variant="light">
                    Promedio: {formatMoney(breakdown.averageProfit)}
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed" mb="sm">
                  {breakdown.profitCount} áreas con ganancia · {breakdown.lossCount} con pérdida ·{' '}
                  {breakdown.breakEvenCount} en equilibrio.
                </Text>
                <Table striped highlightOnHover verticalSpacing="xs">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Área</Table.Th>
                      <Table.Th>Ingresos</Table.Th>
                      <Table.Th>Egresos</Table.Th>
                      <Table.Th>Utilidad</Table.Th>
                      <Table.Th>Resultado</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {breakdown.rows.map((row) => (
                      <Table.Tr key={`${row.id}-${row.name}`}>
                        <Table.Td>{row.name}</Table.Td>
                        <Table.Td>{formatMoney(row.income)}</Table.Td>
                        <Table.Td>{formatMoney(row.expenses)}</Table.Td>
                        <Table.Td>{formatMoney(row.profit)}</Table.Td>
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
                    ))}
                  </Table.Tbody>
                </Table>
              </>
            ) : (
              <Text size="sm" c="dimmed">
                Sin movimientos por área en el periodo.
              </Text>
            )}
          </div>

          {bestArea && (
            <Text size="xs" c="dimmed" mt="md">
              Mejor área: {bestArea.areaName} con{' '}
              {formatMoney(bestArea.avgMonthlyProfit)} de utilidad promedio mensual en{' '}
              {bestArea.monthsCounted} meses.
            </Text>
          )}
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
