/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE PROVEEDORES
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
  IconShoppingCart,
  IconTrash,
  IconTruckDelivery,
} from '@tabler/icons-react';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './suppliers.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LOS PROVEEDORES
   ========================================================================== */

// Proveedor con el que se levantan las órdenes de compra.
interface SupplierRow {
  id: string;
  name: string;
  contact: string;
  email: string;
  phone: string;
  category: string;
  leadTime: number;
  orders: number;
  active: boolean;
}

/* ==========================================================================
   3. CATÁLOGOS, AYUDANTES Y DATOS DE EJEMPLO
   ========================================================================== */

// Giro principal de cada proveedor.
const CATEGORY_OPTIONS = [
  'Textiles',
  'Confección',
  'Calzado',
  'Accesorios',
  'Importación',
];

// Proveedores de ejemplo mientras no existe la API de compras.
const initialSuppliers: SupplierRow[] = [
  { id: 'sp-1', name: 'Textiles Andinos', contact: 'María Quispe', email: 'ventas@textilesandinos.com', phone: '555 120 4432', category: 'Textiles', leadTime: 12, orders: 34, active: true },
  { id: 'sp-2', name: 'Confecciones Raíz', contact: 'Jorge Salas', email: 'contacto@raiz.mx', phone: '555 887 1020', category: 'Confección', leadTime: 20, orders: 18, active: true },
  { id: 'sp-3', name: 'Calzado Norte', contact: 'Ana Beltrán', email: 'pedidos@calzadonorte.com', phone: '555 340 7761', category: 'Calzado', leadTime: 15, orders: 26, active: true },
  { id: 'sp-4', name: 'Accesorios Bruno', contact: 'Bruno Méndez', email: 'bruno@accesoriosbruno.com', phone: '555 903 2288', category: 'Accesorios', leadTime: 7, orders: 41, active: true },
  { id: 'sp-5', name: 'Importadora Sur', contact: 'Lucía Ferrer', email: 'compras@importadorasur.com', phone: '555 771 6650', category: 'Importación', leadTime: 35, orders: 9, active: false },
  { id: 'sp-6', name: 'Hilos del Valle', contact: 'Pedro Ortiz', email: 'info@hilosdelvalle.mx', phone: '555 611 9042', category: 'Textiles', leadTime: 10, orders: 12, active: true },
];

// Secciones que esta página inyecta en la barra lateral del dashboard.
const purchasesNavSections: SideBarSection[] = [
  { label: 'Resumen General', icon: IconGauge, link: '/dashboard' },
  {
    label: 'Compras',
    icon: IconShoppingCart,
    initiallyOpened: true,
    links: [
      { label: 'Órdenes de compra', link: '/purchases/purchase-orders' },
      { label: 'Proveedores', link: '/purchases/suppliers' },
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

// Proveedor vacío que precarga el formulario de alta.
const emptySupplier: SupplierRow = {
  id: '',
  name: '',
  contact: '',
  email: '',
  phone: '',
  category: CATEGORY_OPTIONS[0]!,
  leadTime: 7,
  orders: 0,
  active: true,
};

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function Suppliers() {
  useLayoutNavItems(purchasesNavSections);

  const [rows, setRows] = useState<SupplierRow[]>(initialSuppliers);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<SupplierRow>(emptySupplier);

  // Proveedores que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        row.contact.toLowerCase().includes(term);
      const matchesCategory =
        categoryFilter === 'Todas' || row.category === categoryFilter;
      const matchesStatus =
        statusFilter === 'Todos' ||
        (statusFilter === 'Activos' ? row.active : !row.active);
      return matchesTerm && matchesCategory && matchesStatus;
    });
  }, [rows, search, categoryFilter, statusFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => row.active).length;
  const averageLeadTime =
    rows.length === 0
      ? 0
      : Math.round(rows.reduce((sum, row) => sum + row.leadTime, 0) / rows.length);
  const coveredCategories = new Set(rows.map((row) => row.category)).size;

  // Abre el formulario vacío para crear un proveedor.
  const handleCreate = () => {
    setDraft(emptySupplier);
    openForm();
  };

  // Abre el formulario con los datos del proveedor seleccionado.
  const handleEdit = (row: SupplierRow) => {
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
      return [{ ...draft, id: `sp-${Date.now()}` }, ...current];
    });
    closeForm();
  };

  // Quita el proveedor de la tabla.
  const handleDelete = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  return (
    <section className="suppliersPage">
      {/* Encabezado de la página */}
      <header className="suppliersPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Compras
          </Text>
          <Title order={3}>Proveedores</Title>
          <Text size="sm" c="dimmed">
            Contactos, giro y tiempo de entrega de cada proveedor.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nuevo proveedor
        </Button>
      </header>

      {/* Indicadores rápidos */}
      <div className="suppliersStats">
        <Paper className="suppliersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Proveedores
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="suppliersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Activos
          </Text>
          <Text fw={700} size="lg" c="teal">
            {activeCount}
          </Text>
        </Paper>
        <Paper className="suppliersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Entrega promedio
          </Text>
          <Text fw={700} size="lg">
            {averageLeadTime} días
          </Text>
        </Paper>
        <Paper className="suppliersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Giros cubiertos
          </Text>
          <Text fw={700} size="lg">
            {coveredCategories}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="suppliersFilters" gap="sm">
          <TextInput
            className="suppliersSearch"
            placeholder="Buscar por proveedor o contacto"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={['Todas', ...CATEGORY_OPTIONS]}
            value={categoryFilter}
            onChange={(value) => setCategoryFilter(value ?? 'Todas')}
            allowDeselect={false}
            w={180}
            aria-label="Filtrar por giro"
          />
          <Select
            data={['Todos', 'Activos', 'Inactivos']}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={160}
            aria-label="Filtrar por estado"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="suppliersTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Proveedor</Table.Th>
                <Table.Th>Contacto</Table.Th>
                <Table.Th>Teléfono</Table.Th>
                <Table.Th>Giro</Table.Th>
                <Table.Th>Entrega</Table.Th>
                <Table.Th>Órdenes</Table.Th>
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
                      {row.email}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.contact}</Table.Td>
                  <Table.Td>{row.phone}</Table.Td>
                  <Table.Td>
                    <Badge variant="outline" color="gray">
                      {row.category}
                    </Badge>
                  </Table.Td>
                  <Table.Td>{row.leadTime} días</Table.Td>
                  <Table.Td>{row.orders}</Table.Td>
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
                        aria-label={`Editar proveedor ${row.name}`}
                        onClick={() => handleEdit(row)}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Eliminar proveedor ${row.name}`}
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
                      No hay proveedores con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición del proveedor */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? 'Editar proveedor' : 'Nuevo proveedor'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Nombre"
            placeholder="Razón social del proveedor"
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.currentTarget.value }))
            }
          />
          <Group grow>
            <TextInput
              label="Contacto"
              placeholder="Nombre de la persona"
              value={draft.contact}
              onChange={(event) =>
                setDraft((current) => ({ ...current, contact: event.currentTarget.value }))
              }
            />
            <TextInput
              label="Teléfono"
              value={draft.phone}
              onChange={(event) =>
                setDraft((current) => ({ ...current, phone: event.currentTarget.value }))
              }
            />
          </Group>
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
              label="Giro"
              data={CATEGORY_OPTIONS}
              value={draft.category}
              onChange={(value) =>
                setDraft((current) => ({ ...current, category: value ?? CATEGORY_OPTIONS[0]! }))
              }
              allowDeselect={false}
            />
            <NumberInput
              label="Días de entrega"
              min={1}
              leftSection={<IconTruckDelivery size={16} />}
              value={draft.leadTime}
              onChange={(value) =>
                setDraft((current) => ({ ...current, leadTime: toNumber(value) }))
              }
            />
          </Group>
          <Switch
            label="Proveedor activo"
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

export default Suppliers;
