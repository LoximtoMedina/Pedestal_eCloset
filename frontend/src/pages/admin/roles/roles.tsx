/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE ROLES
   ========================================================================== */
import { useMemo, useState } from 'react';
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Modal,
  MultiSelect,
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
import './roles.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LOS ROLES
   ========================================================================== */

// Alcance de los datos que puede ver el rol.
type ScopeType = 'Propio' | 'Tienda' | 'Área' | 'Global';

// Rol genérico del organigrama con su nivel, alcance y permisos.
interface RoleRow {
  id: string;
  name: string;
  description: string;
  level: number;
  scope: ScopeType;
  permissions: string[];
  accounts: number;
  active: boolean;
}

/* ==========================================================================
   3. CATÁLOGOS, AYUDANTES Y DATOS DE EJEMPLO
   ========================================================================== */

// Módulos y acciones tal como están dados de alta en la tabla Permission.
const PERMISSION_MODULES = [
  'person',
  'catalog',
  'inventory',
  'purchase',
  'sales',
  'promotion',
  'hr',
  'finance',
  'store',
  'security',
  'closet',
];
const PERMISSION_ACTIONS = ['create', 'read', 'update', 'delete'];

// Todos los códigos de permiso del sistema (11 módulos × 4 acciones).
const ALL_PERMISSIONS = PERMISSION_MODULES.flatMap((module) =>
  PERMISSION_ACTIONS.map((action) => `${module}.${action}`)
);

// Códigos de permiso completos para los módulos indicados.
const buildPermissions = (modules: string[]) =>
  modules.flatMap((module) => PERMISSION_ACTIONS.map((action) => `${module}.${action}`));

// Alcances posibles y su código en la base de datos (SELF / STORE / AREA / GLOBAL).
const SCOPE_OPTIONS: ScopeType[] = ['Propio', 'Tienda', 'Área', 'Global'];
const SCOPE_CODES: Record<ScopeType, string> = {
  Propio: 'SELF',
  Tienda: 'STORE',
  Área: 'AREA',
  Global: 'GLOBAL',
};

// Color de la píldora según el alcance.
const SCOPE_COLORS: Record<ScopeType, string> = {
  Propio: 'gray',
  Tienda: 'blue',
  Área: 'teal',
  Global: 'grape',
};

// Opciones del filtro de estado.
const STATUS_OPTIONS = ['Todos', 'Activos', 'Inactivos'];

// Roles de ejemplo tomados del organigrama genérico de la base de datos.
const initialRoles: RoleRow[] = [
  { id: 'ro-1', name: 'Admin', description: 'Dueño de la empresa: acceso total sin excepción', level: 1, scope: 'Global', permissions: ALL_PERMISSIONS, accounts: 1, active: true },
  { id: 'ro-2', name: 'NationalManager', description: 'Jefe de todas las áreas: ve y gestiona toda la empresa', level: 2, scope: 'Global', permissions: buildPermissions(['person', 'catalog', 'inventory', 'purchase', 'sales', 'promotion', 'hr', 'finance', 'store', 'security']), accounts: 1, active: true },
  { id: 'ro-3', name: 'AreaManager', description: 'Jefe de área: gestiona y compara las tiendas de su área', level: 3, scope: 'Área', permissions: buildPermissions(['person', 'catalog', 'inventory', 'purchase', 'sales', 'promotion', 'store']), accounts: 4, active: true },
  { id: 'ro-4', name: 'StoreSupervisor', description: 'Supervisor: control operativo completo de su tienda', level: 4, scope: 'Tienda', permissions: [...buildPermissions(['inventory', 'sales', 'promotion']), 'catalog.read', 'purchase.read', 'hr.read'], accounts: 9, active: true },
  { id: 'ro-5', name: 'Staff', description: 'Personal de tienda (caja, bodega, piso de venta)', level: 5, scope: 'Tienda', permissions: ['sales.create', 'sales.read', 'inventory.read', 'catalog.read', 'promotion.read', 'closet.read'], accounts: 42, active: true },
  { id: 'ro-6', name: 'Customer', description: 'Cliente con cuenta web: solo ve y gestiona lo propio', level: 9, scope: 'Propio', permissions: ['person.read', 'person.update', 'catalog.read', 'sales.create', 'sales.read', ...buildPermissions(['closet'])], accounts: 128, active: true },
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

// Rol vacío que precarga el formulario de alta.
const emptyRole: RoleRow = {
  id: '',
  name: '',
  description: '',
  level: 5,
  scope: SCOPE_OPTIONS[0]!,
  permissions: [],
  accounts: 0,
  active: true,
};

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function Roles() {
  useLayoutNavItems(adminNavSections);

  const [rows, setRows] = useState<RoleRow[]>(initialRoles);
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState('Todos');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<RoleRow>(emptyRole);

  // Roles que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        row.description.toLowerCase().includes(term);
      const matchesScope = scopeFilter === 'Todos' || row.scope === scopeFilter;
      const matchesStatus =
        statusFilter === 'Todos' ||
        (statusFilter === 'Activos' ? row.active : !row.active);
      return matchesTerm && matchesScope && matchesStatus;
    });
  }, [rows, search, scopeFilter, statusFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => row.active).length;
  const grantedPermissions = new Set(rows.flatMap((row) => row.permissions)).size;
  const totalAccounts = rows.reduce((sum, row) => sum + row.accounts, 0);

  // Abre el formulario vacío para registrar un rol.
  const handleCreate = () => {
    setDraft(emptyRole);
    openForm();
  };

  // Abre el formulario con los datos del rol seleccionado.
  const handleEdit = (row: RoleRow) => {
    setDraft({ ...row, permissions: [...row.permissions] });
    openForm();
  };

  // Guarda el borrador: reemplaza si existe o agrega un rol nuevo.
  const handleSave = () => {
    if (!draft.name.trim()) return;
    setRows((current) => {
      const exists = current.some((row) => row.id === draft.id);
      if (exists) {
        return current.map((row) => (row.id === draft.id ? draft : row));
      }
      return [{ ...draft, id: `ro-${Date.now()}` }, ...current];
    });
    closeForm();
  };

  // Quita el rol de la tabla.
  const handleDelete = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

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
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nuevo rol
        </Button>
      </header>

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
            Cuentas con rol
          </Text>
          <Text fw={700} size="lg">
            {totalAccounts}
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
            data={['Todos', ...SCOPE_OPTIONS]}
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
                <Table.Th>Cuentas</Table.Th>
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
                    <Badge variant="outline" color={row.level <= 2 ? 'grape' : 'gray'}>
                      Nivel {row.level}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={SCOPE_COLORS[row.scope]}>
                      {row.scope}
                    </Badge>
                    <Text size="xs" c="dimmed" mt={2}>
                      {SCOPE_CODES[row.scope]}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.permissions.length}</Table.Td>
                  <Table.Td>{row.accounts}</Table.Td>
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
                        aria-label={`Editar rol ${row.name}`}
                        onClick={() => handleEdit(row)}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Eliminar rol ${row.name}`}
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
                      No hay roles con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición del rol */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? 'Editar rol' : 'Nuevo rol'}
        centered
        size="lg"
      >
        <Stack gap="sm">
          <TextInput
            label="Nombre"
            placeholder="Ej. StoreSupervisor"
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.currentTarget.value }))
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
              label="Nivel jerárquico"
              description="1 = dueño · 9 = cliente"
              min={1}
              max={9}
              value={draft.level}
              onChange={(value) =>
                setDraft((current) => ({ ...current, level: toNumber(value) }))
              }
            />
            <Select
              label="Alcance"
              data={SCOPE_OPTIONS}
              value={draft.scope}
              onChange={(value) =>
                setDraft((current) => ({ ...current, scope: (value as ScopeType) ?? SCOPE_OPTIONS[0]! }))
              }
              allowDeselect={false}
            />
          </Group>
          <MultiSelect
            label="Permisos"
            placeholder="Selecciona los permisos del rol"
            data={ALL_PERMISSIONS}
            value={draft.permissions}
            onChange={(value) =>
              setDraft((current) => ({ ...current, permissions: value }))
            }
            searchable
            clearable
            hidePickedOptions
          />
          <NumberInput
            label="Cuentas asignadas"
            min={0}
            value={draft.accounts}
            onChange={(value) =>
              setDraft((current) => ({ ...current, accounts: toNumber(value) }))
            }
          />
          <Switch
            label="Rol activo"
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

export default Roles;
