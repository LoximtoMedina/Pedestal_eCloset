/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE NÓMINA
   ========================================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  NumberInput,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAdjustments,
  IconAlertCircle,
  IconCash,
  IconPlus,
  IconSearch,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { listStores } from '../../../services/adminService';
import {
  adjustEmployeeSalary,
  generatePayroll,
  getEmployee,
  listPayroll,
  payPayroll,
  type PayrollItem,
} from '../../../services/hrService';
import './payRoll.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LA NÓMINA
   ========================================================================== */

// Borrador para generar la planilla de un período.
interface GenerateDraft {
  periodStart: string;
  periodEnd: string;
  storeId: string;
}

// Opciones del filtro de estado del pago.
const STATUS_FILTER_OPTIONS = ['Todos', 'Pagadas', 'Pendientes'];

// Formatea el monto con separador de miles.
const formatMoney = (value: number) =>
  `L ${value.toLocaleString('es-HN', { minimumFractionDigits: 2 })}`;

// El backend devuelve las fechas en ISO; la tabla solo muestra el día.
const formatDate = (value: string | null) => (value ? value.slice(0, 10) : '—');

// Neto de una fila (el backend lo calcula, pero puede venir nulo).
const getNet = (row: PayrollItem) => row.netAmount ?? row.grossAmount - row.deductions;

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function PayRoll() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const [rows, setRows] = useState<PayrollItem[]>([]);
  const [stores, setStores] = useState<{ value: string; label: string }[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<GenerateDraft>({
    periodStart: '',
    periodEnd: '',
    storeId: '',
  });

  // ajuste de sueldo: planilla elegida y valor nuevo
  const [salaryTarget, setSalaryTarget] = useState<PayrollItem | null>(null);
  const [salaryValue, setSalaryValue] = useState<number | string>('');
  const [salarySaving, setSalarySaving] = useState(false);

  // abre el ajuste con el sueldo actual del empleado
  const openSalary = async (row: PayrollItem) => {
    setError(null);
    try {
      const detail = await getEmployee(row.employeeId);
      setSalaryValue(detail.salary);
      setSalaryTarget(row);
    } catch (detailError) {
      setError(detailError instanceof Error ? detailError.message : 'No se pudo abrir el empleado.');
    }
  };

  // guarda el aumento o la reducción del sueldo
  const handleSaveSalary = async () => {
    if (!salaryTarget || salarySaving) return;

    setSalarySaving(true);
    setError(null);
    try {
      await adjustEmployeeSalary(salaryTarget.employeeId, Number(salaryValue) || 0);
      setSalaryTarget(null);
      await loadData(1);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo ajustar el sueldo.');
    } finally {
      setSalarySaving(false);
    }
  };

  // Trae una página de planillas; la primera reemplaza y las siguientes se suman.
  const loadData = useCallback(async (targetPage = 1) => {
    try {
      setError(null);
      const [payrollPage, storePage] = await Promise.all([
        listPayroll({ page: targetPage, pageSize: 100 }),
        targetPage === 1
          ? listStores({ page: 1, pageSize: 100 }).catch(() => null)
          : Promise.resolve(null),
      ]);
      setRows((current) =>
        targetPage === 1 ? payrollPage.items : [...current, ...payrollPage.items]
      );
      setTotal(payrollPage.total);
      setPage(targetPage);
      if (storePage) {
        setStores(
          storePage.items
            .filter((store) => store.active)
            .map((store) => ({ value: String(store.id), label: store.name }))
        );
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudo cargar la planilla.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(1);
  }, [loadData]);

  // Pide la siguiente página de 100 filas.
  const handleLoadMore = async () => {
    setLoadingMore(true);
    await loadData(page + 1);
    setLoadingMore(false);
  };

  // Planillas que cumplen la búsqueda y el filtro de estado.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.employeeName.toLowerCase().includes(term) ||
        row.storeName.toLowerCase().includes(term) ||
        row.periodStart.includes(term);
      const matchesStatus =
        statusFilter === 'Todos' ||
        (statusFilter === 'Pagadas' ? row.paidDate !== null : row.paidDate === null);
      return matchesTerm && matchesStatus;
    });
  }, [rows, search, statusFilter]);

  // Indicadores de la parte superior.
  const pendingTotal = rows
    .filter((row) => row.paidDate === null)
    .reduce((sum, row) => sum + getNet(row), 0);
  const paidTotal = rows
    .filter((row) => row.paidDate !== null)
    .reduce((sum, row) => sum + getNet(row), 0);
  const lastPaid = rows
    .filter((row) => row.paidDate !== null)
    .map((row) => row.paidDate as string)
    .sort()
    .at(-1);

  // Abre el formulario para generar la planilla del período.
  const handleCreate = () => {
    const today = new Date().toISOString().slice(0, 10);
    setDraft({ periodStart: today, periodEnd: today, storeId: '' });
    openForm();
  };

  // Genera la planilla para las asignaciones vigentes del período.
  const handleGenerate = async () => {
    if (!draft.periodStart || !draft.periodEnd || saving) return;

    setSaving(true);
    setError(null);
    try {
      await generatePayroll({
        periodStart: draft.periodStart,
        periodEnd: draft.periodEnd,
        storeId: draft.storeId ? Number(draft.storeId) : null,
      });
      closeForm();
      await loadData(1);
    } catch (generateError) {
      setError(
        generateError instanceof Error
          ? generateError.message
          : 'No se pudo generar la planilla.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Marca una planilla como pagada con la fecha de hoy.
  const handlePay = async (row: PayrollItem) => {
    setError(null);
    try {
      await payPayroll(row.id, new Date().toISOString().slice(0, 10));
      await loadData(1);
    } catch (payError) {
      setError(
        payError instanceof Error ? payError.message : 'No se pudo marcar como pagada.'
      );
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="payRollPage">
      {/* Encabezado de la página */}
      <header className="payRollPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Recursos Humanos
          </Text>
          <Title order={3}>Nómina</Title>
          <Text size="sm" c="dimmed">
            Planilla por empleado y período con percepciones, deducciones y neto.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Generar planilla
        </Button>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Indicadores rápidos */}
      <div className="payRollStats">
        <Paper className="payRollStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Planillas registradas
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="payRollStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Por pagar
          </Text>
          <Text fw={700} size="lg" c="orange">
            {formatMoney(pendingTotal)}
          </Text>
        </Paper>
        <Paper className="payRollStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Pagado
          </Text>
          <Text fw={700} size="lg" c="teal">
            {formatMoney(paidTotal)}
          </Text>
        </Paper>
        <Paper className="payRollStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Último pago
          </Text>
          <Text fw={700} size="lg">
            {formatDate(lastPaid ?? null)}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="payRollFilters" gap="sm">
          <TextInput
            className="payRollSearch"
            placeholder="Buscar por empleado, tienda o período"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={180}
            aria-label="Filtrar por estado de pago"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length} cargadas · {total} en total
          </Text>
        </Group>

        <div className="payRollTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Empleado</Table.Th>
                <Table.Th>Tienda</Table.Th>
                <Table.Th>Período</Table.Th>
                <Table.Th>Bruto</Table.Th>
                <Table.Th>Deducciones</Table.Th>
                <Table.Th>Neto</Table.Th>
                <Table.Th>Pago</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => (
                <Table.Tr key={row.id}>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {row.employeeName}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.storeName}</Table.Td>
                  <Table.Td>
                    <Text size="sm">
                      {formatDate(row.periodStart)} → {formatDate(row.periodEnd)}
                    </Text>
                  </Table.Td>
                  <Table.Td>{formatMoney(row.grossAmount)}</Table.Td>
                  <Table.Td>{formatMoney(row.deductions)}</Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={600}>
                      {formatMoney(getNet(row))}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={row.paidDate ? 'teal' : 'yellow'}>
                      {row.paidDate ? `Pagada ${formatDate(row.paidDate)}` : 'Pendiente'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      <ActionIcon
                        variant="subtle"
                        aria-label={`Ajustar el sueldo de ${row.employeeName}`}
                        onClick={() => void openSalary(row)}
                      >
                        <IconAdjustments size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="teal"
                        aria-label={`Marcar como pagada la planilla de ${row.employeeName}`}
                        onClick={() => void handlePay(row)}
                        disabled={row.paidDate !== null}
                      >
                        <IconCash size={16} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={8}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay planillas con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>

        {/* La API pagina de 100 en 100; aquí se piden las filas restantes. */}
        {rows.length < total && (
          <Group justify="center" mt="sm">
            <Button variant="light" onClick={() => void handleLoadMore()} loading={loadingMore}>
              Cargar más ({rows.length} de {total})
            </Button>
          </Group>
        )}
      </Paper>

      {/* Ajuste de sueldo (aumento o reducción) */}
      <Modal
        opened={salaryTarget !== null}
        onClose={() => setSalaryTarget(null)}
        title="Ajustar sueldo"
        centered
      >
        <Stack gap="sm">
          <Text size="sm">
            {salaryTarget ? `Empleado: ${salaryTarget.employeeName}` : ''}
          </Text>
          <NumberInput
            label="Sueldo"
            min={0}
            decimalScale={2}
            value={salaryValue}
            onChange={setSalaryValue}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setSalaryTarget(null)}>
              Cancelar
            </Button>
            <Button loading={salarySaving} onClick={() => void handleSaveSalary()}>
              Guardar sueldo
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Formulario para generar la planilla */}
      <Modal opened={formOpened} onClose={closeForm} title="Generar planilla" centered>
        <Stack gap="sm">
          <TextInput
            type="date"
            label="Inicio del período"
            value={draft.periodStart}
            onChange={(event) =>
              setDraft((current) => ({ ...current, periodStart: event.currentTarget.value }))
            }
            required
          />
          <TextInput
            type="date"
            label="Fin del período"
            value={draft.periodEnd}
            onChange={(event) =>
              setDraft((current) => ({ ...current, periodEnd: event.currentTarget.value }))
            }
            required
          />
          <Select
            label="Tienda"
            description="Si la dejas vacía se usa la tienda de tu sesión"
            data={stores}
            value={draft.storeId || null}
            onChange={(value) => setDraft((current) => ({ ...current, storeId: value ?? '' }))}
            searchable
            clearable
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handleGenerate()}
              loading={saving}
              disabled={!draft.periodStart || !draft.periodEnd}
            >
              Generar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default PayRoll;
