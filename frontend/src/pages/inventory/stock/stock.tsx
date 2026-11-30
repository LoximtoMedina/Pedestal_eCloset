/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE STOCK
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
  IconAdjustments,
  IconBuildingStore,
  IconGauge,
  IconPackage,
  IconSearch,
} from '@tabler/icons-react';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './stock.css';

/* ==========================================================================
   2. TIPOS DE DATOS DEL STOCK
   ========================================================================== */

// Semáforo de existencias de una variante.
type StockStatus = 'Óptimo' | 'Bajo' | 'Crítico' | 'Agotado';

// Existencias de una variante concreta en una tienda.
interface StockRow {
  id: string;
  sku: string;
  product: string;
  size: string;
  color: string;
  store: string;
  available: number;
  reserved: number;
  min: number;
}

/* ==========================================================================
   3. CATÁLOGOS, AYUDANTES Y DATOS DE EJEMPLO
   ========================================================================== */

// Tiendas donde se controla el inventario.
const STORE_OPTIONS = [
  'Tienda Centro',
  'Tienda Plaza Norte',
  'Tienda Galerías',
  'Bodega Central',
];

// Color de la píldora según el semáforo.
const STATUS_COLORS: Record<StockStatus, string> = {
  Óptimo: 'teal',
  Bajo: 'yellow',
  Crítico: 'orange',
  Agotado: 'red',
};

// Opciones del filtro de estado (incluye "Todos").
const STATUS_FILTER_OPTIONS = ['Todos', 'Óptimo', 'Bajo', 'Crítico', 'Agotado'];

// Clasifica la variante comparando lo disponible con el mínimo configurado.
function getStockStatus(row: StockRow): StockStatus {
  if (row.available === 0) return 'Agotado';
  if (row.available <= row.min) return 'Crítico';
  if (row.available <= row.min * 2) return 'Bajo';
  return 'Óptimo';
}

// Datos de ejemplo mientras no existe la API de inventario.
const initialStock: StockRow[] = [
  { id: 'st-1', sku: 'SKU-PE-BEI-M', product: 'Playera Essential', size: 'M', color: 'Beige', store: 'Tienda Centro', available: 24, reserved: 3, min: 10 },
  { id: 'st-2', sku: 'SKU-PE-NEG-S', product: 'Playera Essential', size: 'S', color: 'Negro', store: 'Tienda Plaza Norte', available: 0, reserved: 0, min: 8 },
  { id: 'st-3', sku: 'SKU-SM-BLA-M', product: 'Sudadera Minimal', size: 'M', color: 'Blanco', store: 'Tienda Galerías', available: 6, reserved: 2, min: 8 },
  { id: 'st-4', sku: 'SKU-PC-CAF-L', product: 'Pantalón Cargo', size: 'L', color: 'Café', store: 'Tienda Centro', available: 18, reserved: 4, min: 12 },
  { id: 'st-5', sku: 'SKU-GC-NEG-U', product: 'Gorra Classic', size: 'Única', color: 'Negro', store: 'Bodega Central', available: 42, reserved: 0, min: 15 },
  { id: 'st-6', sku: 'SKU-CH-NEG-M', product: 'Chaqueta Urban', size: 'M', color: 'Negro', store: 'Tienda Plaza Norte', available: 9, reserved: 1, min: 6 },
  { id: 'st-7', sku: 'SKU-PO-VER-L', product: 'Playera Oversize', size: 'L', color: 'Verde oliva', store: 'Tienda Galerías', available: 3, reserved: 1, min: 10 },
  { id: 'st-8', sku: 'SKU-SB-NEG-S', product: 'Short Basic', size: 'S', color: 'Negro', store: 'Bodega Central', available: 31, reserved: 5, min: 12 },
  { id: 'st-9', sku: 'SKU-SG-GRI-M', product: 'Sudadera Graphic', size: 'M', color: 'Gris', store: 'Tienda Centro', available: 0, reserved: 0, min: 6 },
];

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

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function Stock() {
  useLayoutNavItems(inventoryNavSections);

  const [rows, setRows] = useState<StockRow[]>(initialStock);
  const [search, setSearch] = useState('');
  const [storeFilter, setStoreFilter] = useState('Todas las tiendas');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [adjustOpened, { open: openAdjust, close: closeAdjust }] = useDisclosure(false);
  const [editingRow, setEditingRow] = useState<StockRow | null>(null);
  const [adjustValue, setAdjustValue] = useState(0);

  // Variantes que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.product.toLowerCase().includes(term) ||
        row.sku.toLowerCase().includes(term) ||
        row.color.toLowerCase().includes(term);
      const matchesStore =
        storeFilter === 'Todas las tiendas' || row.store === storeFilter;
      const matchesStatus =
        statusFilter === 'Todos' || getStockStatus(row) === statusFilter;
      return matchesTerm && matchesStore && matchesStatus;
    });
  }, [rows, search, storeFilter, statusFilter]);

  // Indicadores de la parte superior.
  const totalAvailable = rows.reduce((sum, row) => sum + row.available, 0);
  const lowStockCount = rows.filter((row) => {
    const status = getStockStatus(row);
    return status === 'Bajo' || status === 'Crítico';
  }).length;
  const soldOutCount = rows.filter((row) => row.available === 0).length;

  // Abre el ajuste de existencias para una variante concreta.
  const handleOpenAdjust = (row: StockRow) => {
    setEditingRow(row);
    setAdjustValue(row.available);
    openAdjust();
  };

  // Cierra el ajuste y olvida la variante en edición.
  const handleCloseAdjust = () => {
    closeAdjust();
    setEditingRow(null);
  };

  // Guarda la nueva cantidad disponible de la variante.
  const handleSaveAdjust = () => {
    if (!editingRow) return;
    setRows((current) =>
      current.map((row) =>
        row.id === editingRow.id ? { ...row, available: Math.max(0, adjustValue) } : row
      )
    );
    handleCloseAdjust();
  };

  return (
    <section className="stockPage">
      {/* Encabezado de la página */}
      <header className="stockPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Inventario
          </Text>
          <Title order={3}>Stock por variante</Title>
          <Text size="sm" c="dimmed">
            Existencias disponibles, reservadas y mínimo configurado por tienda.
          </Text>
        </div>
      </header>

      {/* Indicadores rápidos */}
      <div className="stockStats">
        <Paper className="stockStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Variantes
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="stockStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Unidades disponibles
          </Text>
          <Text fw={700} size="lg">
            {totalAvailable}
          </Text>
        </Paper>
        <Paper className="stockStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Bajo mínimo
          </Text>
          <Text fw={700} size="lg" c="orange">
            {lowStockCount}
          </Text>
        </Paper>
        <Paper className="stockStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Agotadas
          </Text>
          <Text fw={700} size="lg" c="red">
            {soldOutCount}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="stockFilters" gap="sm">
          <TextInput
            className="stockSearch"
            placeholder="Buscar por producto, SKU o color"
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
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={160}
            aria-label="Filtrar por estado"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="stockTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Producto</Table.Th>
                <Table.Th>Variante</Table.Th>
                <Table.Th>Tienda</Table.Th>
                <Table.Th>Disponible</Table.Th>
                <Table.Th>Reservado</Table.Th>
                <Table.Th>Mínimo</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => {
                const status = getStockStatus(row);
                return (
                  <Table.Tr key={row.id}>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {row.product}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {row.sku}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">
                        {row.size} · {row.color}
                      </Text>
                    </Table.Td>
                    <Table.Td>{row.store}</Table.Td>
                    <Table.Td>
                      <Text
                        size="sm"
                        fw={600}
                        className={row.available === 0 ? 'stockAvailableEmpty' : undefined}
                      >
                        {row.available}
                      </Text>
                    </Table.Td>
                    <Table.Td>{row.reserved}</Table.Td>
                    <Table.Td>{row.min}</Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={STATUS_COLORS[status]}>
                        {status}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4} justify="flex-end" wrap="nowrap">
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          aria-label={`Ajustar existencias de ${row.sku}`}
                          onClick={() => handleOpenAdjust(row)}
                        >
                          <IconAdjustments size={16} />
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
                      No hay variantes con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario para corregir las existencias de una variante */}
      <Modal opened={adjustOpened} onClose={handleCloseAdjust} title="Ajustar existencias" centered>
        <Stack gap="sm">
          <div>
            <Text size="sm" fw={500}>
              {editingRow?.product}
            </Text>
            <Text size="xs" c="dimmed">
              {editingRow?.sku} · {editingRow?.size} · {editingRow?.color} ·{' '}
              {editingRow?.store}
            </Text>
          </div>
          <NumberInput
            label="Unidades disponibles"
            min={0}
            value={adjustValue}
            onChange={(value) => setAdjustValue(toNumber(value))}
          />
          <Text size="xs" c="dimmed">
            Mínimo configurado: {editingRow?.min} · Reservado: {editingRow?.reserved}
          </Text>
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={handleCloseAdjust}>
              Cancelar
            </Button>
            <Button onClick={handleSaveAdjust}>Guardar</Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Stock;
