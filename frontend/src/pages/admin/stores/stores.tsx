/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE TIENDAS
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
  Switch,
  Table,
  Text,
  Textarea,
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
  IconSitemap,
  IconTrash,
} from '@tabler/icons-react';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './stores.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LAS TIENDAS
   ========================================================================== */

// Tipo de punto de operación: sucursal física, almacén o tienda virtual.
type StoreType = 'Física' | 'Almacén' | 'Virtual';

// Tienda con su área, personal y venta del último mes.
interface StoreRow {
  id: string;
  name: string;
  direction: string;
  type: StoreType;
  area: string;
  employees: number;
  monthlySales: number;
  registeredAt: string;
  active: boolean;
}

/* ==========================================================================
   3. CATÁLOGOS, AYUDANTES Y DATOS DE EJEMPLO
   ========================================================================== */

// Tipos de tienda que admite la base de datos (PHYSICAL / WAREHOUSE / VIRTUAL).
const TYPE_OPTIONS: StoreType[] = ['Física', 'Almacén', 'Virtual'];

// Color de la píldora según el tipo de tienda.
const TYPE_COLORS: Record<StoreType, string> = {
  Física: 'blue',
  Almacén: 'orange',
  Virtual: 'violet',
};

// Áreas a las que se puede asignar una tienda.
const AREA_OPTIONS = [
  'Zona Centro',
  'Zona Norte',
  'Zona Sur',
  'Zona Occidente',
  'Tienda en Línea',
  'Zona Bajío',
];

// Opciones del filtro de estado.
const STATUS_OPTIONS = ['Todas', 'Activas', 'Inactivas'];

// Formatea el monto con separador de miles.
const formatMoney = (value: number) => `$${value.toLocaleString('es-MX')}`;

// Tiendas de ejemplo mientras no existe la API de organización.
const initialStores: StoreRow[] = [
  { id: 'st-1', name: 'Tienda Centro', direction: 'Av. Juárez 480, Centro', type: 'Física', area: 'Zona Centro', employees: 18, monthlySales: 486000, registeredAt: '2019-03-01', active: true },
  { id: 'st-2', name: 'Tienda Plaza Norte', direction: 'Blvd. Norte 1220, Plaza Norte', type: 'Física', area: 'Zona Norte', employees: 14, monthlySales: 372500, registeredAt: '2020-07-15', active: true },
  { id: 'st-3', name: 'Tienda Galerías', direction: 'Calle 5 de Mayo 90, Galerías', type: 'Física', area: 'Zona Centro', employees: 12, monthlySales: 298400, registeredAt: '2021-04-20', active: true },
  { id: 'st-4', name: 'Tienda Sur', direction: 'Av. Insurgentes 3005, Sur', type: 'Física', area: 'Zona Sur', employees: 11, monthlySales: 245900, registeredAt: '2021-09-10', active: true },
  { id: 'st-5', name: 'Tienda Occidente', direction: 'Av. Vallarta 1500, Poniente', type: 'Física', area: 'Zona Occidente', employees: 10, monthlySales: 210300, registeredAt: '2022-02-28', active: true },
  { id: 'st-6', name: 'Bodega Central', direction: 'Carr. Federal km 12, Industrial', type: 'Almacén', area: 'Zona Centro', employees: 9, monthlySales: 0, registeredAt: '2018-11-05', active: true },
  { id: 'st-7', name: 'Bodega Norte', direction: 'Parque Industrial 220, Norte', type: 'Almacén', area: 'Zona Norte', employees: 6, monthlySales: 0, registeredAt: '2020-01-14', active: true },
  { id: 'st-8', name: 'Pedestal Online', direction: 'Operación digital sin local físico', type: 'Virtual', area: 'Tienda en Línea', employees: 7, monthlySales: 512800, registeredAt: '2023-01-16', active: true },
  { id: 'st-9', name: 'Tienda Bajío', direction: 'Av. López Mateos 700, Bajío', type: 'Física', area: 'Zona Bajío', employees: 0, monthlySales: 0, registeredAt: '2024-05-02', active: false },
];

// Secciones que esta página inyecta en la barra lateral del dashboard.
const adminNavSections: SideBarSection[] = [
  { label: 'Resumen General', icon: IconGauge, link: '/dashboard' },
  {
    label: 'Administración',
    icon: IconSitemap,
    initiallyOpened: true,
    links: [
      { label: 'Áreas', link: '/admin/areas' },
      { label: 'Tiendas', link: '/admin/stores' },
      { label: 'Roles', link: '/admin/roles' },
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

// Tienda vacía que precarga el formulario de alta.
const emptyStore: StoreRow = {
  id: '',
  name: '',
  direction: '',
  type: TYPE_OPTIONS[0]!,
  area: AREA_OPTIONS[0]!,
  employees: 0,
  monthlySales: 0,
  registeredAt: '',
  active: true,
};

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function Stores() {
  useLayoutNavItems(adminNavSections);

  const [rows, setRows] = useState<StoreRow[]>(initialStores);
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('Todas');
  const [typeFilter, setTypeFilter] = useState('Todos');
  const [statusFilter, setStatusFilter] = useState('Todas');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<StoreRow>(emptyStore);

  // Tiendas que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        row.direction.toLowerCase().includes(term) ||
        row.area.toLowerCase().includes(term);
      const matchesArea = areaFilter === 'Todas' || row.area === areaFilter;
      const matchesType = typeFilter === 'Todos' || row.type === typeFilter;
      const matchesStatus =
        statusFilter === 'Todas' ||
        (statusFilter === 'Activas' ? row.active : !row.active);
      return matchesTerm && matchesArea && matchesType && matchesStatus;
    });
  }, [rows, search, areaFilter, typeFilter, statusFilter]);

  // Indicadores de la parte superior.
  const physicalCount = rows.filter((row) => row.type === 'Física').length;
  const warehouseCount = rows.filter((row) => row.type === 'Almacén').length;
  const monthlySales = rows
    .filter((row) => row.active)
    .reduce((sum, row) => sum + row.monthlySales, 0);

  // Abre el formulario vacío para registrar una tienda.
  const handleCreate = () => {
    setDraft(emptyStore);
    openForm();
  };

  // Abre el formulario con los datos de la tienda seleccionada.
  const handleEdit = (row: StoreRow) => {
    setDraft({ ...row });
    openForm();
  };

  // Guarda el borrador: reemplaza si existe o agrega una tienda nueva.
  const handleSave = () => {
    if (!draft.name.trim()) return;
    setRows((current) => {
      const exists = current.some((row) => row.id === draft.id);
      if (exists) {
        return current.map((row) => (row.id === draft.id ? draft : row));
      }
      return [{ ...draft, id: `st-${Date.now()}` }, ...current];
    });
    closeForm();
  };

  // Quita la tienda de la tabla.
  const handleDelete = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  return (
    <section className="storesPage">
      {/* Encabezado de la página */}
      <header className="storesPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Administración
          </Text>
          <Title order={3}>Tiendas</Title>
          <Text size="sm" c="dimmed">
            Sucursales, almacenes y tienda virtual con su área y venta mensual.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nueva tienda
        </Button>
      </header>

      {/* Indicadores rápidos */}
      <div className="storesStats">
        <Paper className="storesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Tiendas registradas
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="storesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Sucursales físicas
          </Text>
          <Text fw={700} size="lg" c="blue">
            {physicalCount}
          </Text>
        </Paper>
        <Paper className="storesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Almacenes
          </Text>
          <Text fw={700} size="lg" c="orange">
            {warehouseCount}
          </Text>
        </Paper>
        <Paper className="storesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Venta del mes
          </Text>
          <Text fw={700} size="lg">
            {formatMoney(monthlySales)}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="storesFilters" gap="sm">
          <TextInput
            className="storesSearch"
            placeholder="Buscar por tienda, dirección o área"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={['Todas', ...AREA_OPTIONS]}
            value={areaFilter}
            onChange={(value) => setAreaFilter(value ?? 'Todas')}
            allowDeselect={false}
            w={180}
            aria-label="Filtrar por área"
          />
          <Select
            data={['Todos', ...TYPE_OPTIONS]}
            value={typeFilter}
            onChange={(value) => setTypeFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={150}
            aria-label="Filtrar por tipo"
          />
          <Select
            data={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todas')}
            allowDeselect={false}
            w={150}
            aria-label="Filtrar por estado"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="storesTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Tienda</Table.Th>
                <Table.Th>Tipo</Table.Th>
                <Table.Th>Área</Table.Th>
                <Table.Th>Personal</Table.Th>
                <Table.Th>Venta del mes</Table.Th>
                <Table.Th>Apertura</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => (
                <Table.Tr key={row.id}>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {row.name}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {row.direction || 'Sin dirección'}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={TYPE_COLORS[row.type]}>
                      {row.type}
                    </Badge>
                  </Table.Td>
                  <Table.Td>{row.area}</Table.Td>
                  <Table.Td>{row.employees}</Table.Td>
                  <Table.Td>{row.monthlySales > 0 ? formatMoney(row.monthlySales) : '—'}</Table.Td>
                  <Table.Td>{row.registeredAt || '—'}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={row.active ? 'teal' : 'gray'}>
                      {row.active ? 'Activa' : 'Inactiva'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        aria-label={`Editar tienda ${row.name}`}
                        onClick={() => handleEdit(row)}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Eliminar tienda ${row.name}`}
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
                      No hay tiendas con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición de la tienda */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? 'Editar tienda' : 'Nueva tienda'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Nombre"
            placeholder="Ej. Tienda Centro"
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.currentTarget.value }))
            }
          />
          <Textarea
            label="Dirección"
            autosize
            minRows={2}
            value={draft.direction}
            onChange={(event) =>
              setDraft((current) => ({ ...current, direction: event.currentTarget.value }))
            }
          />
          <Group grow>
            <Select
              label="Tipo"
              data={TYPE_OPTIONS}
              value={draft.type}
              onChange={(value) =>
                setDraft((current) => ({ ...current, type: (value as StoreType) ?? TYPE_OPTIONS[0]! }))
              }
              allowDeselect={false}
            />
            <Select
              label="Área"
              data={AREA_OPTIONS}
              value={draft.area}
              onChange={(value) =>
                setDraft((current) => ({ ...current, area: value ?? AREA_OPTIONS[0]! }))
              }
              allowDeselect={false}
            />
          </Group>
          <Group grow>
            <NumberInput
              label="Personal"
              min={0}
              value={draft.employees}
              onChange={(value) =>
                setDraft((current) => ({ ...current, employees: toNumber(value) }))
              }
            />
            <NumberInput
              label="Venta del mes"
              min={0}
              thousandSeparator=","
              prefix="$"
              value={draft.monthlySales}
              onChange={(value) =>
                setDraft((current) => ({ ...current, monthlySales: toNumber(value) }))
              }
            />
          </Group>
          <TextInput
            type="date"
            label="Fecha de apertura"
            value={draft.registeredAt}
            onChange={(event) =>
              setDraft((current) => ({ ...current, registeredAt: event.currentTarget.value }))
            }
          />
          <Switch
            label="Tienda activa"
            checked={draft.active}
            onChange={(event) =>
              setDraft((current) => ({ ...current, active: event.currentTarget.checked }))
            }
          />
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

export default Stores;
