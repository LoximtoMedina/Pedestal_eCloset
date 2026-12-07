/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE PAÍSES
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
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import {
  createNation,
  deactivateNation,
  listNations,
  updateNation,
  type NationListItem,
} from '../../../services/adminService';
import './nations.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LOS PAÍSES
   ========================================================================== */

// Borrador del formulario de alta y edición.
interface NationDraft {
  id: number | null;
  name: string;
  isoCode: string;
  currencyCode: string;
  description: string;
}

// Filtro de estado del país.
const STATUS_OPTIONS = ['Todos', 'Activos', 'Inactivos'];

// País vacío que precarga el formulario de alta.
const emptyNation: NationDraft = {
  id: null,
  name: '',
  isoCode: '',
  currencyCode: '',
  description: '',
};

// El backend devuelve las fechas en ISO; la tabla solo muestra el día.
const formatDate = (value: string) => (value ? value.slice(0, 10) : '—');

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Nations() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const [rows, setRows] = useState<NationListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<NationDraft>(emptyNation);

  // Trae los países activos desde GET /api/admin/nations.
  const loadNations = useCallback(async () => {
    try {
      setError(null);
      const nations = await listNations();
      setRows(nations);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los países.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNations();
  }, [loadNations]);

  // Países que cumplen la búsqueda y el filtro de estado.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        (row.isoCode ?? '').toLowerCase().includes(term) ||
        (row.currencyCode ?? '').toLowerCase().includes(term) ||
        (row.description ?? '').toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === 'Todos' || (statusFilter === 'Activos' ? row.active : !row.active);
      return matchesTerm && matchesStatus;
    });
  }, [rows, search, statusFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => row.active).length;
  const totalAreas = rows.reduce((sum, row) => sum + row.areaCount, 0);

  // Abre el formulario vacío para registrar un país.
  const handleCreate = () => {
    setDraft(emptyNation);
    openForm();
  };

  // Abre el formulario con los datos del país seleccionado.
  const handleEdit = (row: NationListItem) => {
    setDraft({
      id: row.id,
      name: row.name,
      isoCode: row.isoCode ?? '',
      currencyCode: row.currencyCode ?? '',
      description: row.description ?? '',
    });
    openForm();
  };

  // Guarda el borrador: crea el país o actualiza el existente.
  const handleSave = async () => {
    if (!draft.name.trim() || saving) return;

    setSaving(true);
    setError(null);
    try {
      // Los códigos ISO y de moneda son de tres letras o van vacíos.
      const payload = {
        name: draft.name.trim(),
        isoCode: draft.isoCode.trim().toUpperCase() || null,
        currencyCode: draft.currencyCode.trim().toUpperCase() || null,
        description: draft.description.trim() || null,
      };

      if (draft.id === null) {
        await createNation(payload);
      } else {
        await updateNation(draft.id, payload);
      }

      closeForm();
      await loadNations();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el país.');
    } finally {
      setSaving(false);
    }
  };

  // Borrado lógico del país (falla si todavía tiene áreas activas).
  const handleDelete = async (row: NationListItem) => {
    setError(null);
    try {
      await deactivateNation(row.id);
      await loadNations();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'No se pudo desactivar el país.'
      );
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="nationsPage">
      {/* Encabezado de la página */}
      <header className="nationsPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Administración
          </Text>
          <Title order={3}>Países</Title>
          <Text size="sm" c="dimmed">
            Primer nivel de la jerarquía: cada país agrupa sus áreas y sus tiendas.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nuevo país
        </Button>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Indicadores rápidos */}
      <div className="nationsStats">
        <Paper className="nationsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Países registrados
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="nationsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Activos
          </Text>
          <Text fw={700} size="lg" c="teal">
            {activeCount}
          </Text>
        </Paper>
        <Paper className="nationsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Áreas asociadas
          </Text>
          <Text fw={700} size="lg">
            {totalAreas}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="nationsFilters" gap="sm">
          <TextInput
            className="nationsSearch"
            placeholder="Buscar por país, código o descripción"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={170}
            aria-label="Filtrar por estado"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="nationsTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>País</Table.Th>
                <Table.Th>ISO</Table.Th>
                <Table.Th>Moneda</Table.Th>
                <Table.Th>Áreas</Table.Th>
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
                  <Table.Td>{row.isoCode || '—'}</Table.Td>
                  <Table.Td>{row.currencyCode || '—'}</Table.Td>
                  <Table.Td>{row.areaCount}</Table.Td>
                  <Table.Td>{formatDate(row.registrationDate)}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={row.active ? 'teal' : 'gray'}>
                      {row.active ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      <ActionIcon
                        variant="subtle"
                        aria-label={`Editar ${row.name}`}
                        onClick={() => handleEdit(row)}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Desactivar ${row.name}`}
                        disabled={!row.active || row.areaCount > 0}
                        onClick={() => void handleDelete(row)}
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
                      No hay países con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición del país */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id === null ? 'Nuevo país' : 'Editar país'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Nombre"
            placeholder="Ej. Honduras"
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.currentTarget.value }))
            }
          />
          <Group grow>
            <TextInput
              label="Código ISO"
              placeholder="HND"
              maxLength={3}
              value={draft.isoCode}
              onChange={(event) =>
                setDraft((current) => ({ ...current, isoCode: event.currentTarget.value }))
              }
            />
            <TextInput
              label="Moneda"
              placeholder="HNL"
              maxLength={3}
              value={draft.currencyCode}
              onChange={(event) =>
                setDraft((current) => ({ ...current, currencyCode: event.currentTarget.value }))
              }
            />
          </Group>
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

export default Nations;
