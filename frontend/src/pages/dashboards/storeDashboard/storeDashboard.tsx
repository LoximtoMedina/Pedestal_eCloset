/* ==========================================================================
   1. DEPENDENCIAS DEL DASHBOARD DE TIENDA
   ========================================================================== */

import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Group,
  Loader,
  Paper,
  Progress,
  Table,
  Text,
  Title,
} from '@mantine/core';
import WorkspaceSplitter, {
  type SplitterPaneConfig,
} from '../../../components/workspaceSplitter/workspaceSplitter';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useStoreScope } from '../../../hooks/useStoreScope';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import {
  getStoreBalance,
  listStoreAvgProfit,
  listStoreEmployeeOfTheMonth,
  listStoreLowStock,
  listStoreTopProducts,
  type ChartPoint,
  type EmployeeSalesRow,
  type LowStockRow,
  type StoreAvgProfitRow,
  type TopProductRow,
} from '../../../services/dashboardService';
import './storeDashboard.css';

/* ==========================================================================
   2. UTILIDADES DE FORMATO
   ========================================================================== */

// Los dashboards devuelven decimales; se muestran como moneda sin céntimos.
const formatMoney = (value: number) =>
  `L ${Math.round(value).toLocaleString('es-HN')}`;

// Convierte 2026-11 (o 2026-11-01) en "Nov 2026" para las tablas.
const formatMonth = (label: string) => {
  const parsed = new Date(`${label.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return label;
  return parsed.toLocaleDateString('es-HN', { month: 'short', year: 'numeric' });
};

// Suma una columna de los puntos del balance.
const sumBy = (points: ChartPoint[], key: keyof ChartPoint) =>
  points.reduce((total, point) => total + Number(point[key] ?? 0), 0);

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */

function StoreDashboard() {
  // menú lateral filtrado con los permisos y roles de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  // tienda del token o selector (Admin y jefes de área no tienen tienda fija)
  const { options, storeId, setStoreId, storeIdNumber, loading: storeLoading } =
    useStoreScope();

  // últimos seis meses, cerrados al día de hoy
  const range = useMemo(() => {
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth() - 5, 1);
    const iso = (date: Date) => date.toISOString().slice(0, 10);
    return { from: iso(from), to: iso(today) };
  }, []);

  const [balance, setBalance] = useState<ChartPoint[]>([]);
  const [topProducts, setTopProducts] = useState<TopProductRow[]>([]);
  const [employeeOfMonth, setEmployeeOfMonth] = useState<EmployeeSalesRow[]>([]);
  const [lowStock, setLowStock] = useState<LowStockRow[]>([]);
  const [avgProfit, setAvgProfit] = useState<StoreAvgProfitRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (storeIdNumber === undefined) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      getStoreBalance(storeIdNumber, range),
      listStoreTopProducts(storeIdNumber, range, 5),
      listStoreEmployeeOfTheMonth(storeIdNumber, range),
      listStoreLowStock(storeIdNumber),
      listStoreAvgProfit(storeIdNumber),
    ])
      .then(([balanceRows, productRows, employeeRows, lowStockRows, profitRows]) => {
        if (cancelled) return;
        setBalance(balanceRows);
        setTopProducts(productRows);
        setEmployeeOfMonth(employeeRows);
        setLowStock(lowStockRows);
        setAvgProfit(profitRows);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'No se pudo cargar el dashboard de la tienda.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [storeIdNumber, range]);

  const totalIncome = sumBy(balance, 'income');
  const totalExpenses = sumBy(balance, 'expenses');
  const totalProfit = sumBy(balance, 'profit');
  const profitMargin = totalIncome > 0 ? (totalProfit / totalIncome) * 100 : 0;
  const bestEmployee = employeeOfMonth[0];
  const storeProfit = avgProfit[0];
  const storeName =
    options.find((option) => option.value === storeId)?.label ?? 'la tienda';

  // Paneles apilados de la columna derecha: mejor empleado y faltantes.
  const secondaryPaneItems: SplitterPaneConfig[] = [
    {
      paneId: 'store-best-employee',
      defaultSize: 45,
      minSize: 25,
      paneContent: (
        <div className="storePaneSection">
          <Group justify="space-between" mb="xs">
            <Title order={4}>Mejor Empleado</Title>
            {storeProfit && (
              <Badge color="teal" variant="light">
                {formatMoney(storeProfit.avgMonthlyProfit)} / mes
              </Badge>
            )}
          </Group>

          {bestEmployee ? (
            <>
              <Text size="sm" c="dimmed" mb="md">
                {bestEmployee.employeeName ?? 'Sin nombre'} lidera las ventas del
                periodo con {bestEmployee.billCount} facturas.
              </Text>
              <Text fw={700} size="xl">
                {formatMoney(bestEmployee.totalSold)}
              </Text>
              <Text size="xs" c="dimmed">
                vendidos en {formatMonth(bestEmployee.periodMonth ?? '')}
              </Text>
            </>
          ) : (
            <Text size="sm" c="dimmed">
              Todavía no hay ventas registradas en el periodo.
            </Text>
          )}

          <div className="storeKpiRow">
            <div>
              <Text size="xs" c="dimmed">
                Ingresos acumulados
              </Text>
              <Text fw={700}>{formatMoney(totalIncome)}</Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">
                Egresos acumulados
              </Text>
              <Text fw={700}>{formatMoney(totalExpenses)}</Text>
            </div>
          </div>
        </div>
      ),
    },
    {
      paneId: 'store-low-stock',
      defaultSize: 55,
      minSize: 25,
      paneContent: (
        <div className="storePaneSection">
          <Title order={4} mb="xs">
            Faltantes por Comprar
          </Title>
          <Text size="sm" c="dimmed" mb="sm">
            Variantes por debajo del mínimo; hay que reponerlas.
          </Text>
          {lowStock.length === 0 ? (
            <Text size="sm" c="dimmed">
              Ningún SKU está por debajo del mínimo.
            </Text>
          ) : (
            lowStock.slice(0, 6).map((item) => (
              <div
                key={item.clotheVariantId}
                className={`storeAlertCard storeAlertCard--${
                  item.quantity === 0 ? 'danger' : 'warning'
                }`}
              >
                <Text size="sm" fw={600}>
                  {item.clotheName} · {item.sizeName} · {item.colorName}
                </Text>
                <Text size="xs" c="dimmed">
                  {item.sku} — quedan {item.quantity} de un mínimo de{' '}
                  {item.minStock}.
                </Text>
              </div>
            ))
          )}
        </div>
      ),
    },
  ];

  // Paneles laterales: indicadores y desglose real de la tienda.
  const primaryPaneItems: SplitterPaneConfig[] = [
    {
      paneId: 'store-sales-overview',
      defaultSize: 62,
      minSize: 40,
      paneContent: (
        <div className="storePaneSection">
          <Group justify="space-between" mb="md" align="flex-end">
            <div>
              <Text size="xs" c="dimmed" fw={600} tt="uppercase">
                {storeName}
              </Text>
              <Title order={3}>Dashboard de Tienda</Title>
              <Text size="sm" c="dimmed">
                Ingresos, egresos y productos con más salida.
              </Text>
            </div>
            <Group gap="xs">
              {(options.length > 1 || !storeId) && (
                <select
                  className="storeSelect"
                  aria-label="Tienda"
                  value={storeId}
                  onChange={(event) => setStoreId(event.target.value)}
                  disabled={storeLoading}
                >
                  {options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
              <Badge variant="outline" color="dark">
                Últimos 6 meses
              </Badge>
            </Group>
          </Group>

          {error && (
            <Alert color="red" variant="light" mb="md">
              {error}
            </Alert>
          )}

          {/* Indicadores rápidos de la tienda */}
          <div className="storeStats">
            <Paper className="storeStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Ingresos del periodo
              </Text>
              <Text fw={700} size="lg">
                {formatMoney(totalIncome)}
              </Text>
            </Paper>
            <Paper className="storeStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Egresos del periodo
              </Text>
              <Text fw={700} size="lg">
                {formatMoney(totalExpenses)}
              </Text>
            </Paper>
            <Paper className="storeStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                Utilidad
              </Text>
              <Text fw={700} size="lg" c={totalProfit >= 0 ? 'teal' : 'red'}>
                {formatMoney(totalProfit)}
              </Text>
            </Paper>
            <Paper className="storeStatCard" p="sm" radius="md" withBorder>
              <Text size="xs" c="dimmed">
                SKU bajo mínimo
              </Text>
              <Text fw={700} size="lg" c="orange">
                {lowStock.length}
              </Text>
            </Paper>
          </div>

          <Title order={5} mt="md" mb="xs">
            Ingresos vs Egresos por Mes
          </Title>
          <div className="storeTableWrap">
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
                    <Table.Th>Margen</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {balance.map((row) => {
                    const margin =
                      row.income > 0 ? (row.profit / row.income) * 100 : 0;
                    return (
                      <Table.Tr key={row.label}>
                        <Table.Td>{formatMonth(row.label)}</Table.Td>
                        <Table.Td>{formatMoney(row.income)}</Table.Td>
                        <Table.Td>{formatMoney(row.expenses)}</Table.Td>
                        <Table.Td>{formatMoney(row.profit)}</Table.Td>
                        <Table.Td>
                          <Group gap="xs" wrap="nowrap">
                            <Progress
                              value={Math.max(0, Math.min(100, margin))}
                              size="sm"
                              radius="xl"
                              color={margin >= 25 ? 'teal' : margin >= 10 ? 'yellow' : 'red'}
                              w={90}
                            />
                            <Text size="xs" c="dimmed">
                              {margin.toFixed(0)}%
                            </Text>
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            )}
          </div>

          <Title order={5} mt="md" mb="xs">
            Productos con Mejor Rotación
          </Title>
          <div className="storeTableWrap">
            {topProducts.length === 0 ? (
              <Text size="sm" c="dimmed">
                Sin productos vendidos en el periodo.
              </Text>
            ) : (
              <Table striped highlightOnHover verticalSpacing="xs">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Producto</Table.Th>
                    <Table.Th>Tipo</Table.Th>
                    <Table.Th>Unidades</Table.Th>
                    <Table.Th>Venta</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {topProducts.map((row) => (
                    <Table.Tr key={`${row.clotheId}-${row.periodMonth ?? ''}`}>
                      <Table.Td>{row.clotheName}</Table.Td>
                      <Table.Td>{row.clotheTypeName || '—'}</Table.Td>
                      <Table.Td>{row.unitsSold}</Table.Td>
                      <Table.Td>{formatMoney(row.revenue)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </div>

          {storeProfit && (
            <Text size="xs" c="dimmed" mt="md">
              Utilidad promedio mensual: {formatMoney(storeProfit.avgMonthlyProfit)} en{' '}
              {storeProfit.monthsCounted} meses · margen del periodo:{' '}
              {profitMargin.toFixed(0)}%.
            </Text>
          )}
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
