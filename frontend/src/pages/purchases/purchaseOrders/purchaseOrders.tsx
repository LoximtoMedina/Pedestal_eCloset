/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE ÓRDENES DE COMPRA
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
  IconShoppingCart,
  IconTruck,
  IconTrash,
} from '@tabler/icons-react';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './purchaseOrders.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LAS ÓRDENES DE COMPRA
   ========================================================================== */

// Etapa en la que se encuentra la orden con el proveedor.
type OrderStatus = 'Borrador' | 'Enviada' | 'Recibida parcial' | 'Recibida' | 'Cancelada';

// Orden de compra registrada en el sistema.
interface PurchaseOrderRow {
  id: string;
  folio: string;
  supplier: string;
  store: string;
  items: number;
  total: number;
  expectedAt: string;
  status: OrderStatus;
}

/* ==========================================================================
   3. CATÁLOGOS, AYUDANTES Y DATOS DE EJEMPLO
   ========================================================================== */

// Proveedores disponibles al levantar una orden.
const SUPPLIER_OPTIONS = [
  'Textiles Andinos',
  'Confecciones Raíz',
  'Calzado Norte',
  'Accesorios Bruno',
  'Importadora Sur',
];

// Tiendas y bodegas que reciben la mercancía.
const STORE_OPTIONS = [
  'Tienda Centro',
  'Tienda Plaza Norte',
  'Tienda Galerías',
  'Bodega Central',
];

// Estados por los que pasa una orden.
const STATUS_OPTIONS: OrderStatus[] = [
  'Borrador',
  'Enviada',
  'Recibida parcial',
  'Recibida',
  'Cancelada',
];

// Color de la píldora según la etapa de la orden.
const STATUS_COLORS: Record<OrderStatus, string> = {
  Borrador: 'gray',
  Enviada: 'blue',
  'Recibida parcial': 'yellow',
  Recibida: 'teal',
  Cancelada: 'red',
};

// Órdenes de ejemplo mientras no existe la API de compras.
const initialOrders: PurchaseOrderRow[] = [
  { id: 'po-1', folio: 'OC-2025-0148', supplier: 'Textiles Andinos', store: 'Bodega Central', items: 320, total: 48500, expectedAt: '2025-12-05', status: 'Enviada' },
  { id: 'po-2', folio: 'OC-2025-0147', supplier: 'Calzado Norte', store: 'Tienda Centro', items: 96, total: 27600, expectedAt: '2025-12-02', status: 'Recibida parcial' },
  { id: 'po-3', folio: 'OC-2025-0146', supplier: 'Confecciones Raíz', store: 'Tienda Galerías', items: 180, total: 31200, expectedAt: '2025-11-28', status: 'Recibida' },
  { id: 'po-4', folio: 'OC-2025-0145', supplier: 'Accesorios Bruno', store: 'Tienda Plaza Norte', items: 240, total: 14800, expectedAt: '2025-12-12', status: 'Borrador' },
  { id: 'po-5', folio: 'OC-2025-0144', supplier: 'Importadora Sur', store: 'Bodega Central', items: 500, total: 96000, expectedAt: '2025-11-20', status: 'Enviada' },
  { id: 'po-6', folio: 'OC-2025-0143', supplier: 'Textiles Andinos', store: 'Tienda Centro', items: 120, total: 18900, expectedAt: '2025-11-10', status: 'Cancelada' },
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

// Formatea el monto con separador de miles.
const formatMoney = (value: number) => `$${value.toLocaleString('es-MX')}`;

// Orden vacía que precarga el formulario de alta.
const emptyOrder: PurchaseOrderRow = {
  id: '',
  folio: '',
  supplier: SUPPLIER_OPTIONS[0]!,
  store: STORE_OPTIONS[0]!,
  items: 0,
  total: 0,
  expectedAt: '',
  status: 'Borrador',
};

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function PurchaseOrders() {
  useLayoutNavItems(purchasesNavSections);

  const [rows, setRows] = useState<PurchaseOrderRow[]>(initialOrders);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [storeFilter, setStoreFilter] = useState('Todas las tiendas');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<PurchaseOrderRow>(emptyOrder);

  // Órdenes que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.folio.toLowerCase().includes(term) ||
        row.supplier.toLowerCase().includes(term);
      const matchesStatus = statusFilter === 'Todos' || row.status === statusFilter;
      const matchesStore = storeFilter === 'Todas las tiendas' || row.store === storeFilter;
      return matchesTerm && matchesStatus && matchesStore;
    });
  }, [rows, search, statusFilter, storeFilter]);

  // Indicadores de la parte superior.
  const openRows = rows.filter(
    (row) => row.status === 'Enviada' || row.status === 'Recibida parcial'
  );
  const committedTotal = openRows.reduce((sum, row) => sum + row.total, 0);
  const today = new Date().toISOString().slice(0, 10);
  const lateRows = openRows.filter((row) => row.expectedAt !== '' && row.expectedAt < today);
  const unitsOnTheWay = openRows.reduce((sum, row) => sum + row.items, 0);

  // Abre el formulario vacío para crear una orden.
  const handleCreate = () => {
    setDraft(emptyOrder);
    openForm();
  };

  // Abre el formulario con los datos de la orden seleccionada.
  const handleEdit = (row: PurchaseOrderRow) => {
    setDraft({ ...row });
    openForm();
  };

  // Guarda el borrador: reemplaza si existe o agrega una orden nueva.
  const handleSave = () => {
    if (!draft.folio.trim()) return;
    setRows((current) => {
      const exists = current.some((row) => row.id === draft.id);
      if (exists) {
        return current.map((row) => (row.id === draft.id ? draft : row));
      }
      return [{ ...draft, id: `po-${Date.now()}` }, ...current];
    });
    closeForm();
  };

  // Quita la orden de la tabla.
  const handleDelete = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  return (
    <section className="purchaseOrdersPage">
      {/* Encabezado de la página */}
      <header className="purchaseOrdersPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Compras
          </Text>
          <Title order={3}>Órdenes de compra</Title>
          <Text size="sm" c="dimmed">
            Pedidos a proveedores, monto comprometido y fecha esperada de entrega.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nueva orden
        </Button>
      </header>

      {/* Indicadores rápidos */}
      <div className="purchaseOrdersStats">
        <Paper className="purchaseOrdersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Órdenes abiertas
          </Text>
          <Text fw={700} size="lg">
            {openRows.length}
          </Text>
        </Paper>
        <Paper className="purchaseOrdersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Monto comprometido
          </Text>
          <Text fw={700} size="lg">
            {formatMoney(committedTotal)}
          </Text>
        </Paper>
        <Paper className="purchaseOrdersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Unidades en camino
          </Text>
          <Text fw={700} size="lg">
            {unitsOnTheWay}
          </Text>
        </Paper>
        <Paper className="purchaseOrdersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Con retraso
          </Text>
          <Text fw={700} size="lg" c="red">
            {lateRows.length}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="purchaseOrdersFilters" gap="sm">
          <TextInput
            className="purchaseOrdersSearch"
            placeholder="Buscar por folio o proveedor"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={['Todos', ...STATUS_OPTIONS]}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={190}
            aria-label="Filtrar por estado"
          />
          <Select
            data={['Todas las tiendas', ...STORE_OPTIONS]}
            value={storeFilter}
            onChange={(value) => setStoreFilter(value ?? 'Todas las tiendas')}
            allowDeselect={false}
            w={190}
            aria-label="Filtrar por tienda"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="purchaseOrdersTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Folio</Table.Th>
                <Table.Th>Proveedor</Table.Th>
                <Table.Th>Destino</Table.Th>
                <Table.Th>Unidades</Table.Th>
                <Table.Th>Total</Table.Th>
                <Table.Th>Entrega esperada</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => {
                const isLate =
                  (row.status === 'Enviada' || row.status === 'Recibida parcial') &&
                  row.expectedAt !== '' &&
                  row.expectedAt < today;
                return (
                  <Table.Tr key={row.id}>
                    <Table.Td>
                      <Text size="sm" fw={600} className="purchaseOrdersFolio">
                        {row.folio}
                      </Text>
                    </Table.Td>
                    <Table.Td>{row.supplier}</Table.Td>
                    <Table.Td>{row.store}</Table.Td>
                    <Table.Td>{row.items}</Table.Td>
                    <Table.Td>{formatMoney(row.total)}</Table.Td>
                    <Table.Td>
                      <Text size="sm" className={isLate ? 'purchaseOrdersLate' : undefined}>
                        {row.expectedAt || '—'}
                      </Text>
                    </Table.Td>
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
                          aria-label={`Editar orden ${row.folio}`}
                          onClick={() => handleEdit(row)}
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`Eliminar orden ${row.folio}`}
                          onClick={() => handleDelete(row.id)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={8}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay órdenes con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición de la orden */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? 'Editar orden' : 'Nueva orden de compra'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Folio"
            placeholder="Ej. OC-2025-0149"
            leftSection={<IconTruck size={16} />}
            value={draft.folio}
            onChange={(event) =>
              setDraft((current) => ({ ...current, folio: event.currentTarget.value.toUpperCase() }))
            }
          />
          <Select
            label="Proveedor"
            data={SUPPLIER_OPTIONS}
            value={draft.supplier}
            onChange={(value) =>
              setDraft((current) => ({ ...current, supplier: value ?? SUPPLIER_OPTIONS[0]! }))
            }
            allowDeselect={false}
          />
          <Group grow>
            <Select
              label="Destino"
              data={STORE_OPTIONS}
              value={draft.store}
              onChange={(value) =>
                setDraft((current) => ({ ...current, store: value ?? STORE_OPTIONS[0]! }))
              }
              allowDeselect={false}
            />
            <Select
              label="Estado"
              data={STATUS_OPTIONS}
              value={draft.status}
              onChange={(value) =>
                setDraft((current) => ({ ...current, status: (value as OrderStatus) ?? 'Borrador' }))
              }
              allowDeselect={false}
            />
          </Group>
          <Group grow>
            <NumberInput
              label="Unidades"
              min={0}
              value={draft.items}
              onChange={(value) =>
                setDraft((current) => ({ ...current, items: toNumber(value) }))
              }
            />
            <NumberInput
              label="Total"
              min={0}
              value={draft.total}
              onChange={(value) =>
                setDraft((current) => ({ ...current, total: toNumber(value) }))
              }
            />
          </Group>
          <TextInput
            type="date"
            label="Entrega esperada"
            value={draft.expectedAt}
            onChange={(event) =>
              setDraft((current) => ({ ...current, expectedAt: event.currentTarget.value }))
            }
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={!draft.folio.trim()}>
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default PurchaseOrders;
