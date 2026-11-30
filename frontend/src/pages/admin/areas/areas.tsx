/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE ÁREAS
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
import './areas.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LAS ÁREAS
   ========================================================================== */

// Área o sector que agrupa varias tiendas bajo un jefe de área.
interface WorkAreaRow {
  id: string;
  name: string;
  description: string;
  manager: string;
  stores: number;
  employees: number;
  registeredAt: string;
  active: boolean;
}

/* ==========================================================================
   3. CATÁLOGOS, AYUDANTES Y DATOS DE EJEMPLO
   ========================================================================== */

// Filtro de estado del área.
const STATUS_OPTIONS = ['Todas', 'Activas', 'Inactivas'];

// Áreas de ejemplo mientras no existe la API de organización.
const initialAreas: WorkAreaRow[] = [
  { id: 'ar-1', name: 'Zona Centro', description: 'Sucursales del centro y zona metropolitana', manager: 'Andrea Solís', stores: 3, employees: 48, registeredAt: '2019-02-04', active: true },
  { id: 'ar-2', name: 'Zona Norte', description: 'Tiendas y bodega del corredor norte', manager: 'Fernando Lira', stores: 2, employees: 31, registeredAt: '2020-06-18', active: true },
  { id: 'ar-3', name: 'Zona Sur', description: 'Puntos de venta del sur de la ciudad', manager: 'Gabriela Ruiz', stores: 2, employees: 26, registeredAt: '2021-03-09', active: true },
  { id: 'ar-4', name: 'Zona Occidente', description: 'Sucursales del poniente y plazas nuevas', manager: 'Miguel Torres', stores: 2, employees: 22, registeredAt: '2022-08-22', active: true },
  { id: 'ar-5', name: 'Tienda en Línea', description: 'Operación digital y catálogo web', manager: 'Karla Domínguez', stores: 1, employees: 9, registeredAt: '2023-01-16', active: true },
  { id: 'ar-6', name: 'Zona Bajío', description: 'Expansión planeada para el próximo ejercicio', manager: 'Héctor Palma', stores: 0, employees: 0, registeredAt: '2024-05-02', active: false },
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

// Área vacía que precarga el formulario de alta.
const emptyArea: WorkAreaRow = {
  id: '',
  name: '',
  description: '',
  manager: '',
  stores: 0,
  employees: 0,
  registeredAt: '',
  active: true,
};

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function Areas() {
  useLayoutNavItems(adminNavSections);

  const [rows, setRows] = useState<WorkAreaRow[]>(initialAreas);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todas');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<WorkAreaRow>(emptyArea);

  // Áreas que cumplen la búsqueda y el filtro de estado.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        row.manager.toLowerCase().includes(term) ||
        row.description.toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === 'Todas' ||
        (statusFilter === 'Activas' ? row.active : !row.active);
      return matchesTerm && matchesStatus;
    });
  }, [rows, search, statusFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => row.active).length;
  const totalStores = rows.reduce((sum, row) => sum + row.stores, 0);
  const totalEmployees = rows.reduce((sum, row) => sum + row.employees, 0);

  // Abre el formulario vacío para registrar un área.
  const handleCreate = () => {
    setDraft(emptyArea);
    openForm();
  };

  // Abre el formulario con los datos del área seleccionada.
  const handleEdit = (row: WorkAreaRow) => {
    setDraft({ ...row });
    openForm();
  };

  // Guarda el borrador: reemplaza si existe o agrega un área nueva.
  const handleSave = () => {
    if (!draft.name.trim()) return;
    setRows((current) => {
      const exists = current.some((row) => row.id === draft.id);
      if (exists) {
        return current.map((row) => (row.id === draft.id ? draft : row));
      }
      return [{ ...draft, id: `ar-${Date.now()}` }, ...current];
    });
    closeForm();
  };

  // Quita el área de la tabla.
  const handleDelete = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  return (
    <section className="areasPage">
      {/* Encabezado de la página */}
      <header className="areasPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Administración
          </Text>
          <Title order={3}>Áreas</Title>
          <Text size="sm" c="dimmed">
            Sectores que agrupan tiendas y personal bajo un jefe de área.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nueva área
        </Button>
      </header>

      {/* Indicadores rápidos */}
      <div className="areasStats">
        <Paper className="areasStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Áreas registradas
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="areasStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Activas
          </Text>
          <Text fw={700} size="lg" c="teal">
            {activeCount}
          </Text>
        </Paper>
        <Paper className="areasStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Tiendas asignadas
          </Text>
          <Text fw={700} size="lg">
            {totalStores}
          </Text>
        </Paper>
        <Paper className="areasStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Personal adscrito
          </Text>
          <Text fw={700} size="lg">
            {totalEmployees}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="areasFilters" gap="sm">
          <TextInput
            className="areasSearch"
            placeholder="Buscar por área, jefe o descripción"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todas')}
            allowDeselect={false}
            w={170}
            aria-label="Filtrar por estado"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="areasTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Área</Table.Th>
                <Table.Th>Jefe de área</Table.Th>
                <Table.Th>Tiendas</Table.Th>
                <Table.Th>Personal</Table.Th>
                <Table.Th>Registro</Table.Th>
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
                      {row.description || 'Sin descripción'}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.manager || '—'}</Table.Td>
                  <Table.Td>{row.stores}</Table.Td>
                  <Table.Td>{row.employees}</Table.Td>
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
                        aria-label={`Editar área ${row.name}`}
                        onClick={() => handleEdit(row)}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Eliminar área ${row.name}`}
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
                  <Table.Td colSpan={7}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay áreas con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición del área */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? 'Editar área' : 'Nueva área'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Nombre"
            placeholder="Ej. Zona Centro"
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.currentTarget.value }))
            }
          />
          <TextInput
            label="Jefe de área"
            placeholder="Ej. Andrea Solís"
            value={draft.manager}
            onChange={(event) =>
              setDraft((current) => ({ ...current, manager: event.currentTarget.value }))
            }
          />
          <Textarea
            label="Descripción"
            autosize
            minRows={2}
            value={draft.description}
            onChange={(event) =>
              setDraft((current) => ({ ...current, description: event.currentTarget.value }))
            }
          />
          <Group grow>
            <NumberInput
              label="Tiendas"
              min={0}
              value={draft.stores}
              onChange={(value) =>
                setDraft((current) => ({ ...current, stores: toNumber(value) }))
              }
            />
            <NumberInput
              label="Personal"
              min={0}
              value={draft.employees}
              onChange={(value) =>
                setDraft((current) => ({ ...current, employees: toNumber(value) }))
              }
            />
          </Group>
          <TextInput
            type="date"
            label="Fecha de registro"
            value={draft.registeredAt}
            onChange={(event) =>
              setDraft((current) => ({ ...current, registeredAt: event.currentTarget.value }))
            }
          />
          <Switch
            label="Área activa"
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

export default Areas;
