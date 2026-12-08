/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE ÁREAS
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
import { GLOBAL_ADMIN_ROLES, hasAnyRole } from '../../../navigation/access';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import {
  createArea,
  deactivateArea,
  listAreas,
  listNations,
  updateArea,
  type AreaListItem,
} from '../../../services/adminService';
import './areas.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LAS ÁREAS
   ========================================================================== */

// Borrador del formulario de alta y edición.
interface AreaDraft {
  id: number | null;
  name: string;
  nationId: number | null;
  description: string;
}

// Filtro de estado del área.
const STATUS_OPTIONS = ['Todas', 'Activas', 'Inactivas'];

// Área vacía que precarga el formulario de alta.
const emptyArea: AreaDraft = { id: null, name: '', nationId: null, description: '' };

// El backend devuelve las fechas en ISO; la tabla solo muestra el día.
const formatDate = (value: string) => (value ? value.slice(0, 10) : '—');

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Areas() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const { user } = useAuth();
  // El jefe de área puede ver su área, pero crearla o editarla es decisión nacional.
  const canManageAreas = hasAnyRole(user?.roles, GLOBAL_ADMIN_ROLES);

  const [rows, setRows] = useState<AreaListItem[]>([]);
  // opciones del selector de país del formulario
  const [nations, setNations] = useState<{ value: string; label: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todas');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<AreaDraft>(emptyArea);

  // Trae las áreas activas desde GET /api/admin/areas y los países del formulario.
  const loadAreas = useCallback(async () => {
    try {
      setError(null);
      const [page, nationRows] = await Promise.all([
        listAreas({ page: 1, pageSize: 100 }),
        listNations().catch(() => []),
      ]);
      setRows(page.items);
      setNations(nationRows.map((nation) => ({ value: String(nation.id), label: nation.name })));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar las áreas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAreas();
  }, [loadAreas]);

  // Áreas que cumplen la búsqueda y el filtro de estado.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        (row.managerName ?? '').toLowerCase().includes(term) ||
        (row.description ?? '').toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === 'Todas' ||
        (statusFilter === 'Activas' ? row.active : !row.active);
      return matchesTerm && matchesStatus;
    });
  }, [rows, search, statusFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => row.active).length;
  const totalStores = rows.reduce((sum, row) => sum + row.storeCount, 0);

  // Abre el formulario vacío para registrar un área.
  const handleCreate = () => {
    setDraft(emptyArea);
    openForm();
  };

  // Abre el formulario con los datos del área seleccionada.
  const handleEdit = (row: AreaListItem) => {
    setDraft({
      id: row.id,
      name: row.name,
      nationId: row.nationId,
      description: row.description ?? '',
    });
    openForm();
  };

  // Guarda el borrador: crea el área o actualiza la existente.
  const handleSave = async () => {
    if (!draft.name.trim() || saving) return;

    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: draft.name.trim(),
        nationId: draft.nationId,
        description: draft.description.trim() || null,
      };

      if (draft.id === null) {
        await createArea(payload);
      } else {
        await updateArea(draft.id, payload);
      }

      closeForm();
      await loadAreas();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el área.');
    } finally {
      setSaving(false);
    }
  };

  // Borrado lógico del área (falla si todavía tiene tiendas activas).
  const handleDelete = async (row: AreaListItem) => {
    setError(null);
    try {
      await deactivateArea(row.id);
      await loadAreas();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'No se pudo desactivar el área.'
      );
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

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
        {canManageAreas && (
          <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
            Nueva área
          </Button>
        )}
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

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
                <Table.Th>País</Table.Th>
                <Table.Th>Jefe de área</Table.Th>
                <Table.Th>Tiendas</Table.Th>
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
                  <Table.Td>{row.nationName}</Table.Td>
                  <Table.Td>{row.managerName || '—'}</Table.Td>
                  <Table.Td>{row.storeCount}</Table.Td>
                  <Table.Td>{formatDate(row.registrationDate)}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={row.active ? 'teal' : 'gray'}>
                      {row.active ? 'Activa' : 'Inactiva'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    {canManageAreas && (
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
                          aria-label={`Desactivar área ${row.name}`}
                          onClick={() => void handleDelete(row)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Group>
                    )}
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
        title={draft.id === null ? 'Nueva área' : 'Editar área'}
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
          <Select
            label="País"
            placeholder="Selecciona el país del área"
            data={nations}
            value={draft.nationId === null ? null : String(draft.nationId)}
            onChange={(value) =>
              setDraft((current) => ({
                ...current,
                nationId: value === null ? null : Number(value),
              }))
            }
            searchable
            allowDeselect={false}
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
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handleSave()}
              loading={saving}
              disabled={!draft.name.trim()}
            >
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Areas;
