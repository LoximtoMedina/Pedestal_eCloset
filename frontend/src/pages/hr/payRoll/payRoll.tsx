/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE NÓMINA
   ========================================================================== */
import { useMemo, useState } from 'react';
import {
  ActionIcon,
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
  IconBuildingStore,
  IconCash,
  IconGauge,
  IconPackage,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
  IconUsers,
} from '@tabler/icons-react';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './payRoll.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LA NÓMINA
   ========================================================================== */

// Situación del pago de un periodo.
type PayRollStatus = 'Pagada' | 'Pendiente' | 'En revisión';

// Corte de nómina con sus percepciones y deducciones.
interface PayRollRow {
  id: string;
  period: string;
  employees: number;
  gross: number;
  deductions: number;
  paidAt: string;
  status: PayRollStatus;
}

/* ==========================================================================
   3. CATÁLOGOS, AYUDANTES Y DATOS DE EJEMPLO
   ========================================================================== */

// Situaciones posibles del pago.
const STATUS_OPTIONS: PayRollStatus[] = ['Pagada', 'Pendiente', 'En revisión'];

// Color de la píldora según la situación del pago.
const STATUS_COLORS: Record<PayRollStatus, string> = {
  Pagada: 'teal',
  Pendiente: 'yellow',
  'En revisión': 'blue',
};

// Formatea el monto con separador de miles.
const formatMoney = (value: number) => `$${value.toLocaleString('es-MX')}`;

// Calcula el neto a partir de las percepciones y deducciones.
const getNet = (row: PayRollRow) => row.gross - row.deductions;

// Cortes de nómina de ejemplo mientras no existe la API de recursos humanos.
const initialPayRolls: PayRollRow[] = [
  { id: 'pr-1', period: 'Segunda quincena · Noviembre 2025', employees: 42, gross: 684000, deductions: 132480, paidAt: '2025-11-30', status: 'Pendiente' },
  { id: 'pr-2', period: 'Primera quincena · Noviembre 2025', employees: 42, gross: 684000, deductions: 132480, paidAt: '2025-11-15', status: 'Pagada' },
  { id: 'pr-3', period: 'Segunda quincena · Octubre 2025', employees: 41, gross: 668400, deductions: 129310, paidAt: '2025-10-31', status: 'Pagada' },
  { id: 'pr-4', period: 'Primera quincena · Octubre 2025', employees: 41, gross: 668400, deductions: 129310, paidAt: '2025-10-15', status: 'Pagada' },
  { id: 'pr-5', period: 'Segunda quincena · Diciembre 2025', employees: 42, gross: 726000, deductions: 140520, paidAt: '2025-12-31', status: 'En revisión' },
  { id: 'pr-6', period: 'Aguinaldo 2025', employees: 42, gross: 412000, deductions: 0, paidAt: '2025-12-20', status: 'En revisión' },
];

// Secciones que esta página inyecta en la barra lateral del dashboard.
const hrNavSections: SideBarSection[] = [
  { label: 'Resumen General', icon: IconGauge, link: '/dashboard' },
  {
    label: 'Recursos Humanos',
    icon: IconUsers,
    initiallyOpened: true,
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
  { label: 'Punto de Venta', icon: IconBuildingStore, link: '/pos' },
];

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

// Periodo vacío que precarga el formulario de alta.
const emptyPayRoll: PayRollRow = {
  id: '',
  period: '',
  employees: 0,
  gross: 0,
  deductions: 0,
  paidAt: '',
  status: 'Pendiente',
};

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function PayRoll() {
  useLayoutNavItems(hrNavSections);

  const [rows, setRows] = useState<PayRollRow[]>(initialPayRolls);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<PayRollRow>(emptyPayRoll);

  // Cortes que cumplen la búsqueda y el filtro de estado.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm = term.length === 0 || row.period.toLowerCase().includes(term);
      const matchesStatus = statusFilter === 'Todos' || row.status === statusFilter;
      return matchesTerm && matchesStatus;
    });
  }, [rows, search, statusFilter]);

  // Indicadores de la parte superior.
  const pendingRows = rows.filter((row) => row.status !== 'Pagada');
  const pendingTotal = pendingRows.reduce((sum, row) => sum + getNet(row), 0);
  const paidTotal = rows
    .filter((row) => row.status === 'Pagada')
    .reduce((sum, row) => sum + getNet(row), 0);
  const lastPaid = rows.find((row) => row.status === 'Pagada');

  // Abre el formulario vacío para registrar un corte.
  const handleCreate = () => {
    setDraft(emptyPayRoll);
    openForm();
  };

  // Abre el formulario con los datos del corte seleccionado.
  const handleEdit = (row: PayRollRow) => {
    setDraft({ ...row });
    openForm();
  };

  // Guarda el borrador: reemplaza si existe o agrega un corte nuevo.
  const handleSave = () => {
    if (!draft.period.trim()) return;
    setRows((current) => {
      const exists = current.some((row) => row.id === draft.id);
      if (exists) {
        return current.map((row) => (row.id === draft.id ? draft : row));
      }
      return [{ ...draft, id: `pr-${Date.now()}` }, ...current];
    });
    closeForm();
  };

  // Quita el corte de la tabla.
  const handleDelete = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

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
            Cortes de pago con percepciones, deducciones y neto por periodo.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nuevo corte
        </Button>
      </header>

      {/* Indicadores rápidos */}
      <div className="payRollStats">
        <Paper className="payRollStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Cortes registrados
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
            Pagado este ciclo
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
            {lastPaid ? lastPaid.paidAt : '—'}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="payRollFilters" gap="sm">
          <TextInput
            className="payRollSearch"
            placeholder="Buscar por periodo"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={['Todos', ...STATUS_OPTIONS]}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={180}
            aria-label="Filtrar por estado"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="payRollTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Periodo</Table.Th>
                <Table.Th>Empleados</Table.Th>
                <Table.Th>Percepciones</Table.Th>
                <Table.Th>Deducciones</Table.Th>
                <Table.Th>Neto</Table.Th>
                <Table.Th>Fecha de pago</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => (
                <Table.Tr key={row.id}>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {row.period}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.employees}</Table.Td>
                  <Table.Td>{formatMoney(row.gross)}</Table.Td>
                  <Table.Td>
                    <Text size="sm" c="red">
                      −{formatMoney(row.deductions)}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={600}>
                      {formatMoney(getNet(row))}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.paidAt || '—'}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={STATUS_COLORS[row.status]}>
                      {row.status}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        aria-label={`Editar corte ${row.period}`}
                        onClick={() => handleEdit(row)}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Eliminar corte ${row.period}`}
                        onClick={() => handleDelete(row.id)}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={8}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay cortes con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición del corte */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? 'Editar corte' : 'Nuevo corte de nómina'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Periodo"
            placeholder="Ej. Primera quincena · Diciembre 2025"
            leftSection={<IconCash size={16} />}
            value={draft.period}
            onChange={(event) =>
              setDraft((current) => ({ ...current, period: event.currentTarget.value }))
            }
          />
          <Group grow>
            <NumberInput
              label="Empleados"
              min={0}
              value={draft.employees}
              onChange={(value) =>
                setDraft((current) => ({ ...current, employees: toNumber(value) }))
              }
            />
            <TextInput
              type="date"
              label="Fecha de pago"
              value={draft.paidAt}
              onChange={(event) =>
                setDraft((current) => ({ ...current, paidAt: event.currentTarget.value }))
              }
            />
          </Group>
          <Group grow>
            <NumberInput
              label="Percepciones"
              min={0}
              value={draft.gross}
              onChange={(value) =>
                setDraft((current) => ({ ...current, gross: toNumber(value) }))
              }
            />
            <NumberInput
              label="Deducciones"
              min={0}
              value={draft.deductions}
              onChange={(value) =>
                setDraft((current) => ({ ...current, deductions: toNumber(value) }))
              }
            />
          </Group>
          <Group justify="space-between">
            <Text size="sm" c="dimmed">
              Neto a pagar
            </Text>
            <Text size="sm" fw={700}>
              {formatMoney(getNet(draft))}
            </Text>
          </Group>
          <Select
            label="Estado"
            data={STATUS_OPTIONS}
            value={draft.status}
            onChange={(value) =>
              setDraft((current) => ({
                ...current,
                status: (value as PayRollStatus) ?? 'Pendiente',
              }))
            }
            allowDeselect={false}
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={!draft.period.trim()}>
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default PayRoll;
