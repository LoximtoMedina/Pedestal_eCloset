/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE ESTANTERÍAS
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
  Progress,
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
  IconTrash,
} from '@tabler/icons-react';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './racks.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LAS ESTANTERÍAS
   ========================================================================== */

// Estados posibles de una estantería física.
type RackStatus = 'Activa' | 'Mantenimiento' | 'Inactiva';

// Una estantería dentro de una tienda o bodega.
interface Rack {
  id: string;
  code: string;
  store: string;
  zone: string;
  slots: number; // espacios totales
  occupied: number; // espacios ya usados
  status: RackStatus;
}

// Datos del formulario, sin el id que se genera al guardar.
type RackDraft = Omit<Rack, 'id'>;

/* ==========================================================================
   3. CATÁLOGOS Y DATOS DE EJEMPLO
   ========================================================================== */

// Tiendas y bodegas donde puede estar una estantería.
const STORE_OPTIONS = [
  'Tienda Centro',
  'Tienda Plaza Norte',
  'Tienda Galerías',
  'Bodega Central',
];

// Zonas internas de cada local.
const ZONE_OPTIONS = ['Piso de venta', 'Bodega', 'Vitrina', 'Probadores'];

// Color de la píldora según el estado.
const STATUS_COLORS: Record<RackStatus, string> = {
  Activa: 'teal',
  Mantenimiento: 'yellow',
  Inactiva: 'gray',
};

// Opciones del filtro de estado (incluye "Todas").
const STATUS_FILTER_OPTIONS = ['Todas', 'Activa', 'Mantenimiento', 'Inactiva'];

// Datos de ejemplo mientras no existe la API de inventario.
const initialRacks: Rack[] = [
  { id: 'rack-1', code: 'RK-01', store: 'Tienda Centro', zone: 'Piso de venta', slots: 24, occupied: 21, status: 'Activa' },
  { id: 'rack-2', code: 'RK-02', store: 'Tienda Centro', zone: 'Bodega', slots: 40, occupied: 34, status: 'Activa' },
  { id: 'rack-3', code: 'RK-03', store: 'Tienda Plaza Norte', zone: 'Piso de venta', slots: 24, occupied: 12, status: 'Activa' },
  { id: 'rack-4', code: 'RK-04', store: 'Tienda Plaza Norte', zone: 'Vitrina', slots: 8, occupied: 8, status: 'Activa' },
  { id: 'rack-5', code: 'RK-05', store: 'Tienda Galerías', zone: 'Piso de venta', slots: 30, occupied: 9, status: 'Mantenimiento' },
  { id: 'rack-6', code: 'RK-06', store: 'Bodega Central', zone: 'Bodega', slots: 60, occupied: 47, status: 'Activa' },
  { id: 'rack-07', code: 'RK-07', store: 'Bodega Central', zone: 'Probadores', slots: 6, occupied: 0, status: 'Inactiva' },
];

// Formulario vacío que se usa al crear una estantería nueva.
const emptyDraft: RackDraft = {
  code: '',
  store: STORE_OPTIONS[0]!,
  zone: ZONE_OPTIONS[0]!,
  slots: 20,
  occupied: 0,
  status: 'Activa',
};

// Secciones que esta página inyecta en la barra lateral del dashboard.
const inventoryNavSections: SideBarSection[] = [
  { label: 'Resumen General', icon: IconGauge, link: '/dashboard' },
  {
    label: 'Inventario',
    icon: IconPackage,
    initiallyOpened: true,
    links: [
      { label: 'Estanterías', link: '/inventory/racks' },
      { label: 'Stock', link: '/inventory/stock' },
      { label: 'Movimientos', link: '/inventory/stock-movement' },
    ],
  },
  { label: 'Punto de Venta', icon: IconBuildingStore, link: '/pos' },
];

/* ==========================================================================
   4. AYUDANTES DE CÁLCULO
   ========================================================================== */

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

// Porcentaje de ocupación de una estantería para la barra de progreso.
const occupancyPercent = (rack: Rack) =>
  rack.slots > 0 ? Math.min(100, Math.round((rack.occupied / rack.slots) * 100)) : 0;

/* ==========================================================================
   5. COMPONENTE PRINCIPAL
   ========================================================================== */
function Racks() {
  useLayoutNavItems(inventoryNavSections);

  const [racks, setRacks] = useState<Rack[]>(initialRacks);
  const [search, setSearch] = useState('');
  const [storeFilter, setStoreFilter] = useState('Todas las tiendas');
  const [statusFilter, setStatusFilter] = useState('Todas');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [editingRack, setEditingRack] = useState<Rack | null>(null);
  const [draft, setDraft] = useState<RackDraft>(emptyDraft);

  // Estanterías que cumplen la búsqueda y los dos filtros activos.
  const filteredRacks = useMemo(() => {
    const term = search.trim().toLowerCase();
    return racks.filter((rack) => {
      const matchesTerm =
        term.length === 0 ||
        rack.code.toLowerCase().includes(term) ||
        rack.store.toLowerCase().includes(term) ||
        rack.zone.toLowerCase().includes(term);
      const matchesStore =
        storeFilter === 'Todas las tiendas' || rack.store === storeFilter;
      const matchesStatus = statusFilter === 'Todas' || rack.status === statusFilter;
      return matchesTerm && matchesStore && matchesStatus;
    });
  }, [racks, search, storeFilter, statusFilter]);

  // Totales rápidos que se muestran en el encabezado.
  const totalSlots = racks.reduce((sum, rack) => sum + rack.slots, 0);
  const occupiedSlots = racks.reduce((sum, rack) => sum + rack.occupied, 0);
  const racksInMaintenance = racks.filter((rack) => rack.status === 'Mantenimiento').length;

  // Abre el formulario en blanco para crear una estantería.
  const handleOpenCreate = () => {
    setEditingRack(null);
    setDraft(emptyDraft);
    openForm();
  };

  // Abre el formulario con los datos de la estantería que se va a editar.
  const handleOpenEdit = (rack: Rack) => {
    setEditingRack(rack);
    setDraft({
      code: rack.code,
      store: rack.store,
      zone: rack.zone,
      slots: rack.slots,
      occupied: rack.occupied,
      status: rack.status,
    });
    openForm();
  };

  // Cierra el formulario y olvida la estantería en edición.
  const handleCloseForm = () => {
    closeForm();
    setEditingRack(null);
  };

  // Guarda la estantería: actualiza si hay edición, si no agrega una nueva.
  const handleSave = () => {
    const cleanDraft: RackDraft = {
      ...draft,
      code: draft.code.trim().toUpperCase(),
      occupied: Math.min(draft.occupied, draft.slots),
    };

    setRacks((current) =>
      editingRack
        ? current.map((rack) =>
            rack.id === editingRack.id ? { ...cleanDraft, id: rack.id } : rack
          )
        : [{ ...cleanDraft, id: `rack-${Date.now()}` }, ...current]
    );
    handleCloseForm();
  };

  // Quita una estantería de la lista.
  const handleRemove = (id: string) => {
    setRacks((current) => current.filter((rack) => rack.id !== id));
  };

  const canSave = draft.code.trim().length > 0;

  return (
    <section className="racksPage">
      {/* Encabezado con título, totales y acción principal */}
      <header className="racksPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Inventario
          </Text>
          <Title order={3}>Estanterías</Title>
          <Text size="sm" c="dimmed">
            {racks.length} estanterías · {occupiedSlots} de {totalSlots} espacios ocupados ·{' '}
            {racksInMaintenance} en mantenimiento
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleOpenCreate}>
          Nueva estantería
        </Button>
      </header>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="racksFilters" gap="sm">
          <TextInput
            className="racksSearch"
            placeholder="Buscar por código, tienda o zona"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={['Todas las tiendas', ...STORE_OPTIONS]}
            value={storeFilter}
            onChange={(value) => setStoreFilter(value ?? 'Todas las tiendas')}
            allowDeselect={false}
            w={190}
            aria-label="Filtrar por tienda"
          />
          <Select
            data={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todas')}
            allowDeselect={false}
            w={160}
            aria-label="Filtrar por estado"
          />
          <Text size="xs" c="dimmed">
            {filteredRacks.length} de {racks.length}
          </Text>
        </Group>

        <div className="racksTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Estantería</Table.Th>
                <Table.Th>Tienda</Table.Th>
                <Table.Th>Ocupación</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRacks.map((rack) => {
                const percent = occupancyPercent(rack);
                return (
                  <Table.Tr key={rack.id}>
                    <Table.Td>
                      <Text className="rackCode" size="sm">
                        {rack.code}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {rack.zone}
                      </Text>
                    </Table.Td>
                    <Table.Td>{rack.store}</Table.Td>
                    <Table.Td>
                      <Group gap="xs" wrap="nowrap">
                        <Progress
                          value={percent}
                          w={90}
                          size="sm"
                          color={percent >= 90 ? 'red' : percent >= 70 ? 'yellow' : 'teal'}
                        />
                        <Text size="xs" c="dimmed">
                          {rack.occupied}/{rack.slots}
                        </Text>
                      </Group>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={STATUS_COLORS[rack.status]}>
                        {rack.status}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4} justify="flex-end" wrap="nowrap">
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          aria-label={`Editar ${rack.code}`}
                          onClick={() => handleOpenEdit(rack)}
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`Eliminar ${rack.code}`}
                          onClick={() => handleRemove(rack.id)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
              {filteredRacks.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={5}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay estanterías con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición */}
      <Modal
        opened={formOpened}
        onClose={handleCloseForm}
        title={editingRack ? `Editar ${editingRack.code}` : 'Nueva estantería'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Código"
            placeholder="RK-08"
            value={draft.code}
            onChange={(event) => setDraft({ ...draft, code: event.currentTarget.value })}
            required
          />
          <Select
            label="Tienda"
            data={STORE_OPTIONS}
            value={draft.store}
            onChange={(value) => setDraft({ ...draft, store: value ?? draft.store })}
            allowDeselect={false}
            required
          />
          <Select
            label="Zona"
            data={ZONE_OPTIONS}
            value={draft.zone}
            onChange={(value) => setDraft({ ...draft, zone: value ?? draft.zone })}
            allowDeselect={false}
            required
          />
          <Group grow>
            <NumberInput
              label="Espacios"
              min={1}
              value={draft.slots}
              onChange={(value) => setDraft({ ...draft, slots: toNumber(value) })}
            />
            <NumberInput
              label="Ocupados"
              min={0}
              max={draft.slots}
              value={draft.occupied}
              onChange={(value) => setDraft({ ...draft, occupied: toNumber(value) })}
            />
          </Group>
          <Select
            label="Estado"
            data={STATUS_FILTER_OPTIONS.slice(1)}
            value={draft.status}
            onChange={(value) =>
              setDraft({ ...draft, status: (value as RackStatus) ?? draft.status })
            }
            allowDeselect={false}
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={handleCloseForm}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={!canSave}>
              {editingRack ? 'Guardar cambios' : 'Crear estantería'}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Racks;
