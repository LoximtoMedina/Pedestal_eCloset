/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE EMPLEADOS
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
  IconTrash,
  IconUsers,
} from '@tabler/icons-react';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './employees.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LOS EMPLEADOS
   ========================================================================== */

// Situación laboral del empleado.
type EmployeeStatus = 'Activo' | 'Vacaciones' | 'Incapacidad' | 'Baja';

// Empleado registrado en la plantilla.
interface EmployeeRow {
  id: string;
  code: string;
  name: string;
  role: string;
  area: string;
  store: string;
  email: string;
  hiredAt: string;
  salary: number;
  status: EmployeeStatus;
}

/* ==========================================================================
   3. CATÁLOGOS, AYUDANTES Y DATOS DE EJEMPLO
   ========================================================================== */

// Áreas de la empresa donde se asigna al personal.
const AREA_OPTIONS = [
  'Ventas',
  'Almacén',
  'Compras',
  'Administración',
  'Recursos Humanos',
];

// Tiendas y bodegas donde presta servicio el personal.
const STORE_OPTIONS = [
  'Tienda Centro',
  'Tienda Plaza Norte',
  'Tienda Galerías',
  'Bodega Central',
  'Corporativo',
];

// Situaciones posibles dentro de la plantilla.
const STATUS_OPTIONS: EmployeeStatus[] = ['Activo', 'Vacaciones', 'Incapacidad', 'Baja'];

// Color de la píldora según la situación laboral.
const STATUS_COLORS: Record<EmployeeStatus, string> = {
  Activo: 'teal',
  Vacaciones: 'blue',
  Incapacidad: 'orange',
  Baja: 'gray',
};

// Formatea el monto con separador de miles.
const formatMoney = (value: number) => `$${value.toLocaleString('es-MX')}`;

// Calcula los años completos de antigüedad a partir del ingreso.
function getSeniority(hiredAt: string): string {
  if (!hiredAt) return '—';
  const start = new Date(hiredAt);
  const months =
    (new Date().getFullYear() - start.getFullYear()) * 12 +
    (new Date().getMonth() - start.getMonth());
  if (months < 12) return `${Math.max(months, 0)} meses`;
  return `${Math.floor(months / 12)} años`;
}

// Plantilla de ejemplo mientras no existe la API de recursos humanos.
const initialEmployees: EmployeeRow[] = [
  { id: 'em-1', code: 'EMP-001', name: 'Andrea Solís', role: 'Gerente de tienda', area: 'Ventas', store: 'Tienda Centro', email: 'andrea.solis@pedestal.com', hiredAt: '2019-03-11', salary: 24500, status: 'Activo' },
  { id: 'em-2', code: 'EMP-002', name: 'Luis Carrera', role: 'Asesor de ventas', area: 'Ventas', store: 'Tienda Plaza Norte', email: 'luis.carrera@pedestal.com', hiredAt: '2021-07-01', salary: 12800, status: 'Activo' },
  { id: 'em-3', code: 'EMP-003', name: 'Paola Ruiz', role: 'Jefa de almacén', area: 'Almacén', store: 'Bodega Central', email: 'paola.ruiz@pedestal.com', hiredAt: '2018-01-22', salary: 21000, status: 'Vacaciones' },
  { id: 'em-4', code: 'EMP-004', name: 'Diego Nava', role: 'Auxiliar de almacén', area: 'Almacén', store: 'Bodega Central', email: 'diego.nava@pedestal.com', hiredAt: '2024-02-15', salary: 9800, status: 'Activo' },
  { id: 'em-5', code: 'EMP-005', name: 'Sofía Lemus', role: 'Compradora', area: 'Compras', store: 'Corporativo', email: 'sofia.lemus@pedestal.com', hiredAt: '2022-09-05', salary: 19500, status: 'Incapacidad' },
  { id: 'em-6', code: 'EMP-006', name: 'Hugo Pineda', role: 'Analista administrativo', area: 'Administración', store: 'Corporativo', email: 'hugo.pineda@pedestal.com', hiredAt: '2020-05-18', salary: 17200, status: 'Activo' },
  { id: 'em-7', code: 'EMP-007', name: 'Karla Domínguez', role: 'Encargada de RH', area: 'Recursos Humanos', store: 'Corporativo', email: 'karla.dominguez@pedestal.com', hiredAt: '2023-11-02', salary: 18800, status: 'Activo' },
  { id: 'em-8', code: 'EMP-008', name: 'Iván Robles', role: 'Asesor de ventas', area: 'Ventas', store: 'Tienda Galerías', email: 'ivan.robles@pedestal.com', hiredAt: '2025-04-21', salary: 11500, status: 'Baja' },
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

// Empleado vacío que precarga el formulario de alta.
const emptyEmployee: EmployeeRow = {
  id: '',
  code: '',
  name: '',
  role: '',
  area: AREA_OPTIONS[0]!,
  store: STORE_OPTIONS[0]!,
  email: '',
  hiredAt: '',
  salary: 0,
  status: 'Activo',
};

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function Employees() {
  useLayoutNavItems(hrNavSections);

  const [rows, setRows] = useState<EmployeeRow[]>(initialEmployees);
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('Todas');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<EmployeeRow>(emptyEmployee);

  // Empleados que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        row.code.toLowerCase().includes(term) ||
        row.role.toLowerCase().includes(term);
      const matchesArea = areaFilter === 'Todas' || row.area === areaFilter;
      const matchesStatus = statusFilter === 'Todos' || row.status === statusFilter;
      return matchesTerm && matchesArea && matchesStatus;
    });
  }, [rows, search, areaFilter, statusFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => row.status === 'Activo').length;
  const awayCount = rows.filter(
    (row) => row.status === 'Vacaciones' || row.status === 'Incapacidad'
  ).length;
  const monthlyPayroll = rows
    .filter((row) => row.status !== 'Baja')
    .reduce((sum, row) => sum + row.salary, 0);

  // Abre el formulario vacío para registrar un empleado.
  const handleCreate = () => {
    setDraft(emptyEmployee);
    openForm();
  };

  // Abre el formulario con los datos del empleado seleccionado.
  const handleEdit = (row: EmployeeRow) => {
    setDraft({ ...row });
    openForm();
  };

  // Guarda el borrador: reemplaza si existe o agrega un empleado nuevo.
  const handleSave = () => {
    if (!draft.name.trim()) return;
    setRows((current) => {
      const exists = current.some((row) => row.id === draft.id);
      if (exists) {
        return current.map((row) => (row.id === draft.id ? draft : row));
      }
      return [{ ...draft, id: `em-${Date.now()}` }, ...current];
    });
    closeForm();
  };

  // Quita el empleado de la tabla.
  const handleDelete = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  return (
    <section className="employeesPage">
      {/* Encabezado de la página */}
      <header className="employeesPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Recursos Humanos
          </Text>
          <Title order={3}>Empleados</Title>
          <Text size="sm" c="dimmed">
            Plantilla por área y tienda con su puesto, ingreso y situación laboral.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nuevo empleado
        </Button>
      </header>

      {/* Indicadores rápidos */}
      <div className="employeesStats">
        <Paper className="employeesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Plantilla
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="employeesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Activos
          </Text>
          <Text fw={700} size="lg" c="teal">
            {activeCount}
          </Text>
        </Paper>
        <Paper className="employeesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Fuera de operación
          </Text>
          <Text fw={700} size="lg" c="orange">
            {awayCount}
          </Text>
        </Paper>
        <Paper className="employeesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Nómina mensual
          </Text>
          <Text fw={700} size="lg">
            {formatMoney(monthlyPayroll)}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="employeesFilters" gap="sm">
          <TextInput
            className="employeesSearch"
            placeholder="Buscar por nombre, código o puesto"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={['Todas', ...AREA_OPTIONS]}
            value={areaFilter}
            onChange={(value) => setAreaFilter(value ?? 'Todas')}
            allowDeselect={false}
            w={190}
            aria-label="Filtrar por área"
          />
          <Select
            data={['Todos', ...STATUS_OPTIONS]}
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

        <div className="employeesTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Empleado</Table.Th>
                <Table.Th>Puesto</Table.Th>
                <Table.Th>Área</Table.Th>
                <Table.Th>Tienda</Table.Th>
                <Table.Th>Ingreso</Table.Th>
                <Table.Th>Antigüedad</Table.Th>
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
                      {row.code} · {row.email}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.role}</Table.Td>
                  <Table.Td>
                    <Badge variant="outline" color="gray">
                      {row.area}
                    </Badge>
                  </Table.Td>
                  <Table.Td>{row.store}</Table.Td>
                  <Table.Td>{row.hiredAt || '—'}</Table.Td>
                  <Table.Td>{getSeniority(row.hiredAt)}</Table.Td>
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
                        aria-label={`Editar empleado ${row.name}`}
                        onClick={() => handleEdit(row)}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Eliminar empleado ${row.name}`}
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
                      No hay empleados con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición del empleado */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? 'Editar empleado' : 'Nuevo empleado'}
        centered
      >
        <Stack gap="sm">
          <Group grow>
            <TextInput
              label="Código"
              placeholder="EMP-009"
              value={draft.code}
              onChange={(event) =>
                setDraft((current) => ({ ...current, code: event.currentTarget.value.toUpperCase() }))
              }
            />
            <TextInput
              label="Nombre"
              value={draft.name}
              onChange={(event) =>
                setDraft((current) => ({ ...current, name: event.currentTarget.value }))
              }
            />
          </Group>
          <TextInput
            label="Puesto"
            placeholder="Ej. Asesor de ventas"
            value={draft.role}
            onChange={(event) =>
              setDraft((current) => ({ ...current, role: event.currentTarget.value }))
            }
          />
          <TextInput
            label="Correo"
            type="email"
            value={draft.email}
            onChange={(event) =>
              setDraft((current) => ({ ...current, email: event.currentTarget.value }))
            }
          />
          <Group grow>
            <Select
              label="Área"
              data={AREA_OPTIONS}
              value={draft.area}
              onChange={(value) =>
                setDraft((current) => ({ ...current, area: value ?? AREA_OPTIONS[0]! }))
              }
              allowDeselect={false}
            />
            <Select
              label="Tienda"
              data={STORE_OPTIONS}
              value={draft.store}
              onChange={(value) =>
                setDraft((current) => ({ ...current, store: value ?? STORE_OPTIONS[0]! }))
              }
              allowDeselect={false}
            />
          </Group>
          <Group grow>
            <TextInput
              type="date"
              label="Fecha de ingreso"
              value={draft.hiredAt}
              onChange={(event) =>
                setDraft((current) => ({ ...current, hiredAt: event.currentTarget.value }))
              }
            />
            <NumberInput
              label="Salario mensual"
              min={0}
              value={draft.salary}
              onChange={(value) =>
                setDraft((current) => ({ ...current, salary: toNumber(value) }))
              }
            />
          </Group>
          <Select
            label="Situación"
            data={STATUS_OPTIONS}
            value={draft.status}
            onChange={(value) =>
              setDraft((current) => ({ ...current, status: (value as EmployeeStatus) ?? 'Activo' }))
            }
            allowDeselect={false}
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

export default Employees;
