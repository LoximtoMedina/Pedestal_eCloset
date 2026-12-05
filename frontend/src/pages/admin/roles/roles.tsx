/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE ROLES
   ========================================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  MultiSelect,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconAlertCircle, IconPencil, IconSearch } from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import {
  listPermissions,
  listRoles,
  updateRolePermissions,
  type PermissionItem,
  type RoleItem,
} from '../../../services/adminService';
import './roles.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LOS ROLES
   ========================================================================== */

// Alcances posibles y su etiqueta en español (el backend usa SELF/STORE/AREA/GLOBAL).
const SCOPE_LABELS: Record<string, string> = {
  SELF: 'Propio',
  STORE: 'Tienda',
  AREA: 'Área',
  GLOBAL: 'Global',
};

// Color de la píldora según el alcance.
const SCOPE_COLORS: Record<string, string> = {
  SELF: 'gray',
  STORE: 'blue',
  AREA: 'teal',
  GLOBAL: 'grape',
};

const scopeLabel = (scopeType: string) => SCOPE_LABELS[scopeType] ?? scopeType;

const scopeColor = (scopeType: string) => SCOPE_COLORS[scopeType] ?? 'gray';

// Opciones del filtro de estado.
const STATUS_OPTIONS = ['Todos', 'Activos', 'Inactivos'];

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Roles() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const [rows, setRows] = useState<RoleItem[]>([]);
  const [catalog, setCatalog] = useState<PermissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState('Todos');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [editing, setEditing] = useState<RoleItem | null>(null);
  const [draftPermissions, setDraftPermissions] = useState<string[]>([]);

  // Trae los roles y el catálogo de permisos desde la API.
  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [roles, permissions] = await Promise.all([listRoles(), listPermissions()]);
      setRows(roles);
      setCatalog(permissions);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudieron cargar los roles.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Opciones del selector de permisos: el valor es el Id del permiso.
  const permissionOptions = useMemo(
    () =>
      catalog.map((permission) => ({
        value: String(permission.id),
        label: permission.code,
      })),
    [catalog]
  );

  // Alcances presentes en los datos, para el filtro.
  const scopeOptions = useMemo(
    () => ['Todos', ...new Set(rows.map((row) => scopeLabel(row.scopeType)))],
    [rows]
  );

  // Roles que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        (row.description ?? '').toLowerCase().includes(term);
      const matchesScope = scopeFilter === 'Todos' || scopeLabel(row.scopeType) === scopeFilter;
      const matchesStatus =
        statusFilter === 'Todos' ||
        (statusFilter === 'Activos' ? row.active : !row.active);
      return matchesTerm && matchesScope && matchesStatus;
    });
  }, [rows, search, scopeFilter, statusFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => row.active).length;
  const grantedPermissions = new Set(
    rows.flatMap((row) => row.permissions.map((permission) => permission.code))
  ).size;

  // Abre el formulario con la matriz de permisos del rol seleccionado.
  const handleEdit = (row: RoleItem) => {
    setEditing(row);
    setDraftPermissions(row.permissions.map((permission) => String(permission.id)));
    openForm();
  };

  // Reemplaza la matriz de permisos del rol (solo Admin puede hacerlo).
  const handleSave = async () => {
    if (!editing || saving) return;

    setSaving(true);
    setError(null);
    try {
      await updateRolePermissions(editing.id, draftPermissions.map(Number));
      closeForm();
      setEditing(null);
      await loadData();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'No se pudieron guardar los permisos.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="rolesPage">
      {/* Encabezado de la página */}
      <header className="rolesPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Administración
          </Text>
          <Title order={3}>Roles</Title>
          <Text size="sm" c="dimmed">
            Roles genéricos del organigrama con su nivel, alcance y permisos.
          </Text>
        </div>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Indicadores rápidos */}
      <div className="rolesStats">
        <Paper className="rolesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Roles
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="rolesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Activos
          </Text>
          <Text fw={700} size="lg" c="teal">
            {activeCount}
          </Text>
        </Paper>
        <Paper className="rolesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Permisos otorgados
          </Text>
          <Text fw={700} size="lg">
            {grantedPermissions}
          </Text>
        </Paper>
        <Paper className="rolesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Permisos del catálogo
          </Text>
          <Text fw={700} size="lg">
            {catalog.length}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="rolesFilters" gap="sm">
          <TextInput
            className="rolesSearch"
            placeholder="Buscar por rol o descripción"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={scopeOptions}
            value={scopeFilter}
            onChange={(value) => setScopeFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={170}
            aria-label="Filtrar por alcance"
          />
          <Select
            data={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={150}
            aria-label="Filtrar por estado"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="rolesTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Rol</Table.Th>
                <Table.Th>Nivel</Table.Th>
                <Table.Th>Alcance</Table.Th>
                <Table.Th>Permisos</Table.Th>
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
                  <Table.Td>
                    <Badge
                      variant="outline"
                      color={row.hierarchyLevel <= 2 ? 'grape' : 'gray'}
                    >
                      Nivel {row.hierarchyLevel}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={scopeColor(row.scopeType)}>
                      {scopeLabel(row.scopeType)}
                    </Badge>
                    <Text size="xs" c="dimmed" mt={2}>
                      {row.scopeType}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.permissions.length}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={row.active ? 'teal' : 'gray'}>
                      {row.active ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        aria-label={`Editar permisos del rol ${row.name}`}
                        onClick={() => handleEdit(row)}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={6}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay roles con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de la matriz de permisos del rol */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={editing ? `Permisos de ${editing.name}` : 'Permisos del rol'}
        centered
        size="lg"
      >
        <Stack gap="sm">
          <MultiSelect
            label="Permisos"
            placeholder="Selecciona los permisos del rol"
            data={permissionOptions}
            value={draftPermissions}
            onChange={setDraftPermissions}
            searchable
            clearable
            hidePickedOptions
          />
          <Text size="xs" c="dimmed">
            {draftPermissions.length} de {catalog.length} permisos seleccionados. Solo el rol
            Admin puede aplicar este cambio.
          </Text>
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSave()} loading={saving}>
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Roles;
