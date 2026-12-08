/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE TIENDAS
   ========================================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAlertCircle,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import { useAuth } from '../../../hooks/authHook';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import {
  createStore,
  deactivateStore,
  listAreas,
  listStores,
  updateStore,
  type AreaListItem,
  type StoreListItem,
  type StoreTypeCode,
} from '../../../services/adminService';
import './stores.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LAS TIENDAS
   ========================================================================== */

// Borrador del formulario de alta y edición.
interface StoreDraft {
  id: number | null;
  name: string;
  direction: string;
  storeType: StoreTypeCode;
  workAreaId: string;
}

// Tipos de tienda que admite la base de datos (PHYSICAL / WAREHOUSE / VIRTUAL).
const TYPE_LABELS: Record<StoreTypeCode, string> = {
  PHYSICAL: 'Física',
  WAREHOUSE: 'Almacén',
  VIRTUAL: 'Virtual',
};

// Color de la píldora según el tipo de tienda.
const TYPE_COLORS: Record<StoreTypeCode, string> = {
  PHYSICAL: 'blue',
  WAREHOUSE: 'orange',
  VIRTUAL: 'violet',
};

// Opciones del filtro de estado.
const STATUS_OPTIONS = ['Todas', 'Activas', 'Inactivas'];

// Tienda vacía que precarga el formulario de alta.
const emptyStore: StoreDraft = {
  id: null,
  name: '',
  direction: '',
  storeType: 'PHYSICAL',
  workAreaId: '',
};

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Stores() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const { hasPermission } = useAuth();
  // El jefe de área crea y edita sus tiendas; desactivarlas queda para el Admin.
  const canCreateStores = hasPermission('store.create');
  const canEditStores = hasPermission('store.update');
  const canDeleteStores = hasPermission('store.delete');

  const [rows, setRows] = useState<StoreListItem[]>([]);
  const [areas, setAreas] = useState<AreaListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('Todas');
  const [typeFilter, setTypeFilter] = useState('Todos');
  const [statusFilter, setStatusFilter] = useState('Todas');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<StoreDraft>(emptyStore);

  // Trae las tiendas y las áreas (para el filtro y el formulario).
  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [stores, areaPage] = await Promise.all([
        listStores({ page: 1, pageSize: 100 }),
        listAreas({ page: 1, pageSize: 100 }),
      ]);
      setRows(stores.items);
      setAreas(areaPage.items.filter((area) => area.active));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudieron cargar las tiendas.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Opciones de área para el formulario y el filtro.
  const areaOptions = useMemo(
    () => areas.map((area) => ({ value: String(area.id), label: area.name })),
    [areas]
  );

  // Tiendas que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        (row.direction ?? '').toLowerCase().includes(term) ||
        row.workAreaName.toLowerCase().includes(term);
      const matchesArea = areaFilter === 'Todas' || row.workAreaName === areaFilter;
      const matchesType =
        typeFilter === 'Todos' || TYPE_LABELS[row.storeType] === typeFilter;
      const matchesStatus =
        statusFilter === 'Todas' ||
        (statusFilter === 'Activas' ? row.active : !row.active);
      return matchesTerm && matchesArea && matchesType && matchesStatus;
    });
  }, [rows, search, areaFilter, typeFilter, statusFilter]);

  // Indicadores de la parte superior.
  const physicalCount = rows.filter((row) => row.storeType === 'PHYSICAL').length;
  const warehouseCount = rows.filter((row) => row.storeType === 'WAREHOUSE').length;
  const virtualCount = rows.filter((row) => row.storeType === 'VIRTUAL').length;

  // Abre el formulario vacío para registrar una tienda.
  const handleCreate = () => {
    setDraft(emptyStore);
    openForm();
  };

  // Abre el formulario con los datos de la tienda seleccionada.
  const handleEdit = (row: StoreListItem) => {
    setDraft({
      id: row.id,
      name: row.name,
      direction: row.direction ?? '',
      storeType: row.storeType,
      workAreaId: String(row.workAreaId),
    });
    openForm();
  };

  // Guarda el borrador: crea la tienda o actualiza la existente.
  const handleSave = async () => {
    if (!draft.name.trim() || !draft.workAreaId || saving) return;

    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: draft.name.trim(),
        direction: draft.direction.trim() || null,
        storeType: draft.storeType,
        workAreaId: Number(draft.workAreaId),
      };

      if (draft.id === null) {
        await createStore(payload);
      } else {
        await updateStore(draft.id, payload);
      }

      closeForm();
      await loadData();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'No se pudo guardar la tienda.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Borrado lógico de la tienda.
  const handleDelete = async (row: StoreListItem) => {
    setError(null);
    try {
      await deactivateStore(row.id);
      await loadData();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'No se pudo desactivar la tienda.'
      );
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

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
            Sucursales, almacenes y tienda virtual con su área asignada.
          </Text>
        </div>
        {canCreateStores && (
          <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
            Nueva tienda
          </Button>
        )}
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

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
            Tiendas virtuales
          </Text>
          <Text fw={700} size="lg" c="violet">
            {virtualCount}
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
            data={['Todas', ...areas.map((area) => area.name)]}
            value={areaFilter}
            onChange={(value) => setAreaFilter(value ?? 'Todas')}
            allowDeselect={false}
            w={180}
            aria-label="Filtrar por área"
          />
          <Select
            data={['Todos', ...Object.values(TYPE_LABELS)]}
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
                    <Badge variant="light" color={TYPE_COLORS[row.storeType]}>
                      {TYPE_LABELS[row.storeType]}
                    </Badge>
                  </Table.Td>
                  <Table.Td>{row.workAreaName}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={row.active ? 'teal' : 'gray'}>
                      {row.active ? 'Activa' : 'Inactiva'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      {canEditStores && (
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          aria-label={`Editar tienda ${row.name}`}
                          onClick={() => handleEdit(row)}
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                      )}
                      {canDeleteStores && (
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`Desactivar tienda ${row.name}`}
                          onClick={() => void handleDelete(row)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      )}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={5}>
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
        title={draft.id === null ? 'Nueva tienda' : 'Editar tienda'}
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
              data={Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label }))}
              value={draft.storeType}
              onChange={(value) =>
                setDraft((current) => ({
                  ...current,
                  storeType: (value as StoreTypeCode) ?? 'PHYSICAL',
                }))
              }
              allowDeselect={false}
            />
            <Select
              label="Área"
              placeholder="Selecciona el área"
              data={areaOptions}
              value={draft.workAreaId || null}
              onChange={(value) =>
                setDraft((current) => ({ ...current, workAreaId: value ?? '' }))
              }
              allowDeselect={false}
              searchable
            />
          </Group>
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handleSave()}
              loading={saving}
              disabled={!draft.name.trim() || !draft.workAreaId}
            >
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Stores;
