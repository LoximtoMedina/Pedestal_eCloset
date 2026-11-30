/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE DESCUENTOS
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
  IconGauge,
  IconPackage,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTicket,
  IconTrash,
} from '@tabler/icons-react';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './discounts.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LOS DESCUENTOS
   ========================================================================== */

// Situación de la campaña de descuento.
type DiscountStatus = 'Activo' | 'Programado' | 'Finalizado';

// Alcance sobre el que se aplica el descuento.
type DiscountScope = 'Producto' | 'Categoría' | 'Tienda' | 'Todo el catálogo';

// Descuento de campaña registrado en el sistema.
interface DiscountRow {
  id: string;
  name: string;
  scope: DiscountScope;
  target: string;
  percentage: number;
  affected: number;
  startsAt: string;
  endsAt: string;
}

/* ==========================================================================
   3. CATÁLOGOS, AYUDANTES Y DATOS DE EJEMPLO
   ========================================================================== */

// Color de la píldora según la situación del descuento.
const STATUS_COLORS: Record<DiscountStatus, string> = {
  Activo: 'teal',
  Programado: 'blue',
  Finalizado: 'gray',
};

// Opciones de los filtros (la primera es siempre "Todos").
const STATUS_FILTER_OPTIONS = ['Todos', 'Activo', 'Programado', 'Finalizado'];
const SCOPE_OPTIONS: DiscountScope[] = ['Producto', 'Categoría', 'Tienda', 'Todo el catálogo'];

// Deduce la situación de la campaña comparando sus fechas con hoy.
function getDiscountStatus(row: DiscountRow): DiscountStatus {
  const today = new Date().toISOString().slice(0, 10);
  if (row.startsAt > today) return 'Programado';
  if (row.endsAt < today) return 'Finalizado';
  return 'Activo';
}

// Descuentos de ejemplo mientras no existe la API de promociones.
const initialDiscounts: DiscountRow[] = [
  { id: 'dc-1', name: 'Abrigos de temporada', scope: 'Categoría', target: 'Abrigos', percentage: 25, affected: 48, startsAt: '2025-11-15', endsAt: '2026-01-31' },
  { id: 'dc-2', name: 'Playera Essential', scope: 'Producto', target: 'SKU-PE-BEI-M', percentage: 15, affected: 1, startsAt: '2025-11-01', endsAt: '2025-12-15' },
  { id: 'dc-3', name: 'Liquidación de verano', scope: 'Todo el catálogo', target: 'Todas las categorías', percentage: 30, affected: 412, startsAt: '2025-08-01', endsAt: '2025-10-31' },
  { id: 'dc-4', name: 'Tienda Galerías', scope: 'Tienda', target: 'Tienda Galerías', percentage: 10, affected: 190, startsAt: '2025-11-20', endsAt: '2025-12-31' },
  { id: 'dc-5', name: 'Sneakers selección', scope: 'Categoría', target: 'Calzado', percentage: 20, affected: 36, startsAt: '2026-01-05', endsAt: '2026-02-28' },
  { id: 'dc-6', name: 'Gorra Classic', scope: 'Producto', target: 'SKU-GC-NEG-U', percentage: 35, affected: 1, startsAt: '2025-11-25', endsAt: '2026-01-10' },
];

// Secciones que esta página inyecta en la barra lateral del dashboard.
const promotionsNavSections: SideBarSection[] = [
  { label: 'Resumen General', icon: IconGauge, link: '/dashboard' },
  {
    label: 'Promociones',
    icon: IconTicket,
    initiallyOpened: true,
    links: [
      { label: 'Cupones', link: '/promotions/coupons' },
      { label: 'Descuentos', link: '/promotions/discounts' },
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

// Descuento vacío que precarga el formulario de alta.
const emptyDiscount: DiscountRow = {
  id: '',
  name: '',
  scope: 'Categoría',
  target: '',
  percentage: 10,
  affected: 0,
  startsAt: '',
  endsAt: '',
};

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function Discounts() {
  useLayoutNavItems(promotionsNavSections);

  const [rows, setRows] = useState<DiscountRow[]>(initialDiscounts);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [scopeFilter, setScopeFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<DiscountRow>(emptyDiscount);

  // Descuentos que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        row.target.toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === 'Todos' || getDiscountStatus(row) === statusFilter;
      const matchesScope = scopeFilter === 'Todos' || row.scope === scopeFilter;
      return matchesTerm && matchesStatus && matchesScope;
    });
  }, [rows, search, statusFilter, scopeFilter]);

  // Indicadores de la parte superior.
  const activeRows = rows.filter((row) => getDiscountStatus(row) === 'Activo');
  const activeCount = activeRows.length;
  const affectedTotal = activeRows.reduce((sum, row) => sum + row.affected, 0);
  const averagePercentage =
    activeCount === 0
      ? 0
      : Math.round(
          activeRows.reduce((sum, row) => sum + row.percentage, 0) / activeCount
        );

  // Abre el formulario vacío para crear un descuento.
  const handleCreate = () => {
    setDraft(emptyDiscount);
    openForm();
  };

  // Abre el formulario con los datos del descuento seleccionado.
  const handleEdit = (row: DiscountRow) => {
    setDraft({ ...row });
    openForm();
  };

  // Guarda el borrador: reemplaza si existe o agrega uno nuevo.
  const handleSave = () => {
    if (!draft.name.trim()) return;
    setRows((current) => {
      const exists = current.some((row) => row.id === draft.id);
      if (exists) {
        return current.map((row) => (row.id === draft.id ? draft : row));
      }
      return [{ ...draft, id: `dc-${Date.now()}` }, ...current];
    });
    closeForm();
  };

  // Quita el descuento de la tabla.
  const handleDelete = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  return (
    <section className="discountsPage">
      {/* Encabezado de la página */}
      <header className="discountsPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Promociones
          </Text>
          <Title order={3}>Descuentos</Title>
          <Text size="sm" c="dimmed">
            Campañas por producto, categoría o tienda con su vigencia y alcance.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nuevo descuento
        </Button>
      </header>

      {/* Indicadores rápidos */}
      <div className="discountsStats">
        <Paper className="discountsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Campañas
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="discountsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Activas
          </Text>
          <Text fw={700} size="lg" c="teal">
            {activeCount}
          </Text>
        </Paper>
        <Paper className="discountsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Productos alcanzados
          </Text>
          <Text fw={700} size="lg">
            {affectedTotal}
          </Text>
        </Paper>
        <Paper className="discountsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Descuento promedio
          </Text>
          <Text fw={700} size="lg" c="violet">
            {averagePercentage}%
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="discountsFilters" gap="sm">
          <TextInput
            className="discountsSearch"
            placeholder="Buscar por campaña o alcance"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={170}
            aria-label="Filtrar por estado"
          />
          <Select
            data={['Todos', ...SCOPE_OPTIONS]}
            value={scopeFilter}
            onChange={(value) => setScopeFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={190}
            aria-label="Filtrar por alcance"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="discountsTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Campaña</Table.Th>
                <Table.Th>Alcance</Table.Th>
                <Table.Th>Aplica a</Table.Th>
                <Table.Th>Descuento</Table.Th>
                <Table.Th>Productos</Table.Th>
                <Table.Th>Vigencia</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => {
                const status = getDiscountStatus(row);
                return (
                  <Table.Tr key={row.id}>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {row.name}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="outline" color="gray">
                        {row.scope}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" maw={200}>
                        {row.target}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" color="violet">
                        {row.percentage}%
                      </Badge>
                    </Table.Td>
                    <Table.Td>{row.affected}</Table.Td>
                    <Table.Td>
                      <Text size="xs" c="dimmed">
                        {row.startsAt || '—'} → {row.endsAt || '—'}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={STATUS_COLORS[status]}>
                        {status}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4} justify="flex-end" wrap="nowrap">
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          aria-label={`Editar descuento ${row.name}`}
                          onClick={() => handleEdit(row)}
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`Eliminar descuento ${row.name}`}
                          onClick={() => handleDelete(row.id)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={8}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay descuentos con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición del descuento */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? 'Editar descuento' : 'Nuevo descuento'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Nombre de la campaña"
            placeholder="Ej. Abrigos de temporada"
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.currentTarget.value }))
            }
          />
          <Group grow>
            <Select
              label="Alcance"
              data={SCOPE_OPTIONS}
              value={draft.scope}
              onChange={(value) =>
                setDraft((current) => ({
                  ...current,
                  scope: (value as DiscountScope) ?? 'Categoría',
                }))
              }
              allowDeselect={false}
            />
            <NumberInput
              label="Porcentaje"
              min={0}
              max={100}
              value={draft.percentage}
              onChange={(value) =>
                setDraft((current) => ({ ...current, percentage: toNumber(value) }))
              }
            />
          </Group>
          <TextInput
            label="Aplica a"
            placeholder="Producto, categoría o tienda"
            value={draft.target}
            onChange={(event) =>
              setDraft((current) => ({ ...current, target: event.currentTarget.value }))
            }
          />
          <NumberInput
            label="Productos alcanzados"
            min={0}
            value={draft.affected}
            onChange={(value) =>
              setDraft((current) => ({ ...current, affected: toNumber(value) }))
            }
          />
          <Group grow>
            <TextInput
              type="date"
              label="Inicia"
              value={draft.startsAt}
              onChange={(event) =>
                setDraft((current) => ({ ...current, startsAt: event.currentTarget.value }))
              }
            />
            <TextInput
              type="date"
              label="Termina"
              value={draft.endsAt}
              onChange={(event) =>
                setDraft((current) => ({ ...current, endsAt: event.currentTarget.value }))
              }
            />
          </Group>
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={!draft.name.trim()}>
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Discounts;
