/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE RESUMEN
   ========================================================================== */
import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Group, Paper, Select, Table, Text, TextInput, Title } from '@mantine/core';
import { IconAlertCircle, IconRefresh } from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import {
  getAdminSummary,
  listAreas,
  listStores,
  type AdminSummary,
} from '../../../services/adminService';
import { formatPrice } from '../../../utils/formatoPrecio';
import './summary.css';

/* ==========================================================================
   2. AYUDANTES DE FECHAS
   ========================================================================== */

// Doce meses atrás, en formato YYYY-MM-DD.
const monthsAgo = (months: number) => {
  const date = new Date();
  date.setMonth(date.getMonth() - months);
  return date.toISOString().slice(0, 10);
};

// Hoy en formato YYYY-MM-DD.
const today = () => new Date().toISOString().slice(0, 10);

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Summary() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState(monthsAgo(11));
  const [to, setTo] = useState(today());
  const [areaId, setAreaId] = useState<string | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [areas, setAreas] = useState<{ value: string; label: string }[]>([]);
  const [stores, setStores] = useState<{ value: string; label: string }[]>([]);

  // Áreas y tiendas que puede ver la sesión.
  useEffect(() => {
    void listAreas({ page: 1, pageSize: 100 })
      .then((page) => setAreas(page.items.map((area) => ({ value: String(area.id), label: area.name }))))
      .catch(() => setAreas([]));

    void listStores({ page: 1, pageSize: 100 })
      .then((page) =>
        setStores(page.items.map((store) => ({ value: String(store.id), label: store.name })))
      )
      .catch(() => setStores([]));
  }, []);

  // Pide el resumen con los filtros vigentes.
  const loadSummary = useCallback(async () => {
    try {
      setError(null);
      const data = await getAdminSummary({
        areaId: areaId === null ? undefined : Number(areaId),
        storeId: storeId === null ? undefined : Number(storeId),
        from: from || undefined,
        to: to || undefined,
      });
      setSummary(data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el resumen.');
    } finally {
      setLoading(false);
    }
  }, [areaId, storeId, from, to]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  // Filas de la planilla del período.
  const payrollRows = summary
    ? [
        { label: 'Bruto', value: summary.payrollGross },
        { label: 'Deducciones', value: summary.payrollDeductions },
        { label: 'Neto', value: summary.payrollNet },
        { label: 'Pagado', value: summary.payrollPaid },
        { label: 'Pendiente', value: summary.payrollPending },
      ]
    : [];

  return (
    <section className="summaryPage">
      {/* Encabezado de la página */}
      <header className="summaryPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Administración
          </Text>
          <Title order={3}>Resumen</Title>
          <Text size="sm" c="dimmed">
            Ingresos, egresos, balance y planilla por tienda, área o de toda la nación.
          </Text>
        </div>
        <Button
          variant="default"
          leftSection={<IconRefresh size={16} />}
          onClick={() => void loadSummary()}
        >
          Actualizar
        </Button>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Filtros del resumen */}
      <Paper p="md" radius="md" withBorder>
        <Group className="summaryFilters" gap="sm">
          <Select
            label="Área"
            placeholder="Toda la nación"
            data={areas}
            value={areaId}
            onChange={(value) => {
              setAreaId(value);
              setStoreId(null);
            }}
            clearable
            w={220}
          />
          <Select
            label="Tienda"
            placeholder="Todas las tiendas"
            data={stores}
            value={storeId}
            onChange={setStoreId}
            clearable
            searchable
            w={240}
          />
          <TextInput
            label="Desde"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.currentTarget.value)}
            w={170}
          />
          <TextInput
            label="Hasta"
            type="date"
            value={to}
            onChange={(event) => setTo(event.currentTarget.value)}
            w={170}
          />
        </Group>
      </Paper>

      {/* Indicadores del alcance */}
      <div className="summaryStats">
        <Paper className="summaryStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Alcance
          </Text>
          <Text fw={700} size="lg">
            {summary?.scopeName ?? '—'}
          </Text>
          <Text size="xs" c="dimmed">
            {summary ? `${summary.storeCount} tienda(s) · ${summary.employeeCount} empleado(s)` : ''}
          </Text>
        </Paper>
        <Paper className="summaryStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Ingresos
          </Text>
          <Text fw={700} size="lg" c="teal">
            {summary ? formatPrice(summary.income) : '—'}
          </Text>
        </Paper>
        <Paper className="summaryStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Egresos
          </Text>
          <Text fw={700} size="lg" c="red">
            {summary ? formatPrice(summary.expenses) : '—'}
          </Text>
        </Paper>
        <Paper className="summaryStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Balance
          </Text>
          <Text fw={700} size="lg" c={(summary?.profit ?? 0) >= 0 ? 'teal' : 'red'}>
            {summary ? formatPrice(summary.profit) : '—'}
          </Text>
        </Paper>
      </div>

      {/* Planilla del período */}
      <Paper p="md" radius="md" withBorder>
        <Text fw={600} mb="xs">
          Planilla del período
        </Text>
        <Table striped verticalSpacing="xs">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Concepto</Table.Th>
              <Table.Th>Importe</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {payrollRows.map((row) => (
              <Table.Tr key={row.label}>
                <Table.Td>{row.label}</Table.Td>
                <Table.Td>{formatPrice(row.value)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        <Text size="xs" c="dimmed" mt="xs">
          Período consultado: {summary?.from ?? '—'} a {summary?.to ?? '—'}.
        </Text>
      </Paper>
    </section>
  );
}

export default Summary;
