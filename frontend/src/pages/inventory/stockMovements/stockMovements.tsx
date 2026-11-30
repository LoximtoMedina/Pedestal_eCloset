/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE MOVIMIENTOS
   ========================================================================== */
import { useMemo, useState } from 'react';
import {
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
  IconArrowDownLeft,
  IconArrowUpRight,
  IconArrowsExchange,
  IconBuildingStore,
  IconGauge,
  IconPackage,
  IconPlus,
  IconSearch,
  IconSettings,
} from '@tabler/icons-react';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './stockMovements.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LOS MOVIMIENTOS
   ========================================================================== */

// Tipos de movimiento que registra el inventario.
type MovementType = 'Entrada' | 'Salida' | 'Transferencia' | 'Ajuste';

// Un movimiento de mercancía entre tiendas, proveedor o punto de venta.
interface StockMovement {
  id: string;
  date: string;
  type: MovementType;
  product: string;
  sku: string;
  quantity: number; // positivo entra, negativo sale
  origin: string;
  destination: string;
  responsible: string;
  reference: string;
}

// Datos del formulario de registro.
interface MovementDraft {
  type: MovementType;
  sku: string;
  quantity: number;
  origin: string;
  destination: string;
}

/* ==========================================================================
   3. CATÁLOGOS Y DATOS DE EJEMPLO
   ========================================================================== */

// Tiendas y proveedores que pueden aparecer como origen o destino.
const LOCATION_OPTIONS = [
  'Tienda Centro',
  'Tienda Plaza Norte',
  'Tienda Galerías',
  'Bodega Central',
  'Proveedor Nacional',
  'Punto de venta',
];

// Productos disponibles para registrar un movimiento (SKU como valor).
const SKU_OPTIONS = [
  { value: 'SKU-PE-BEI-M', label: 'Playera Essential · Beige · M' },
  { value: 'SKU-SM-BLA-M', label: 'Sudadera Minimal · Blanco · M' },
  { value: 'SKU-PC-CAF-L', label: 'Pantalón Cargo · Café · L' },
  { value: 'SKU-GC-NEG-U', label: 'Gorra Classic · Negro · Única' },
  { value: 'SKU-CH-NEG-M', label: 'Chaqueta Urban · Negro · M' },
  { value: 'SKU-PO-VER-L', label: 'Playera Oversize · Verde oliva · L' },
  { value: 'SKU-SB-NEG-S', label: 'Short Basic · Negro · S' },
  { value: 'SKU-SG-GRI-M', label: 'Sudadera Graphic · Gris · M' },
];

// Color de la píldora de cada tipo de movimiento.
const TYPE_COLORS: Record<MovementType, string> = {
  Entrada: 'teal',
  Salida: 'red',
  Transferencia: 'blue',
  Ajuste: 'yellow',
};

// Tipos que se pueden registrar desde el formulario.
const TYPE_FILTER_OPTIONS = ['Todos', 'Entrada', 'Salida', 'Transferencia', 'Ajuste'];
const FORM_TYPE_OPTIONS = ['Entrada', 'Salida', 'Transferencia'];

// Datos de ejemplo mientras no existe la API de inventario.
const initialMovements: StockMovement[] = [
  { id: 'mv-1', date: '2026-11-29 16:42', type: 'Transferencia', product: 'Playera Essential', sku: 'SKU-PE-BEI-M', quantity: 12, origin: 'Tienda Centro', destination: 'Tienda Plaza Norte', responsible: 'Valeria Mendoza', reference: 'MOV-014' },
  { id: 'mv-2', date: '2026-11-29 11:05', type: 'Salida', product: 'Pantalón Cargo', sku: 'SKU-PC-CAF-L', quantity: -3, origin: 'Tienda Centro', destination: 'Punto de venta', responsible: 'POS Centro', reference: 'VENTA-2291' },
  { id: 'mv-3', date: '2026-11-29 09:30', type: 'Entrada', product: 'Gorra Classic', sku: 'SKU-GC-NEG-U', quantity: 40, origin: 'Proveedor Nacional', destination: 'Bodega Central', responsible: 'Almacén Central', reference: 'COMPRA-118' },
  { id: 'mv-4', date: '2026-11-28 17:12', type: 'Ajuste', product: 'Sudadera Minimal', sku: 'SKU-SM-BLA-M', quantity: -2, origin: 'Bodega Central', destination: '—', responsible: 'Sofía Castellanos', reference: 'AJU-032' },
  { id: 'mv-5', date: '2026-11-28 10:48', type: 'Salida', product: 'Playera Oversize', sku: 'SKU-PO-VER-L', quantity: -1, origin: 'Tienda Galerías', destination: 'Punto de venta', responsible: 'POS Galerías', reference: 'VENTA-2287' },
  { id: 'mv-6', date: '2026-11-27 15:20', type: 'Entrada', product: 'Chaqueta Urban', sku: 'SKU-CH-NEG-M', quantity: 14, origin: 'Proveedor Nacional', destination: 'Tienda Plaza Norte', responsible: 'Almacén Central', reference: 'COMPRA-117' },
  { id: 'mv-7', date: '2026-11-27 08:55', type: 'Transferencia', product: 'Short Basic', sku: 'SKU-SB-NEG-S', quantity: 6, origin: 'Tienda Centro', destination: 'Tienda Galerías', responsible: 'Valeria Mendoza', reference: 'MOV-013' },
  { id: 'mv-8', date: '2026-11-26 18:02', type: 'Ajuste', product: 'Playera Essential', sku: 'SKU-PE-NEG-S', quantity: -4, origin: 'Tienda Centro', destination: '—', responsible: 'Sofía Castellanos', reference: 'AJU-031' },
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

// Formulario vacío que se usa al abrir el registro de movimiento.
const emptyDraft: MovementDraft = {
  type: 'Entrada',
  sku: SKU_OPTIONS[0]!.value,
  quantity: 1,
  origin: LOCATION_OPTIONS[4]!,
  destination: LOCATION_OPTIONS[3]!,
};

/* ==========================================================================
   4. AYUDANTES
   ========================================================================== */

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

// Fecha y hora actuales con el formato de la tabla.
const currentStamp = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
};

// Nombre del producto a partir del SKU elegido en el formulario.
const productNameFromSku = (sku: string) =>
  SKU_OPTIONS.find((option) => option.value === sku)?.label.split(' · ')[0] ?? sku;

// Icono que acompaña a cada tipo de movimiento.
const typeIcon = (type: MovementType) => {
  if (type === 'Entrada') return <IconArrowDownLeft size={12} />;
  if (type === 'Salida') return <IconArrowUpRight size={12} />;
  if (type === 'Transferencia') return <IconArrowsExchange size={12} />;
  return <IconSettings size={12} />;
};

// Cantidad con signo y color según el sentido del movimiento.
const quantityLabel = (movement: StockMovement) =>
  movement.quantity > 0 ? `+${movement.quantity}` : String(movement.quantity);

/* ==========================================================================
   5. COMPONENTE PRINCIPAL
   ========================================================================== */
function StockMovements() {
  useLayoutNavItems(inventoryNavSections);

  const [movements, setMovements] = useState<StockMovement[]>(initialMovements);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<MovementDraft>(emptyDraft);

  // Movimientos que cumplen la búsqueda y el filtro de tipo.
  const filteredMovements = useMemo(() => {
    const term = search.trim().toLowerCase();
    return movements.filter((movement) => {
      const matchesTerm =
        term.length === 0 ||
        movement.product.toLowerCase().includes(term) ||
        movement.sku.toLowerCase().includes(term) ||
        movement.reference.toLowerCase().includes(term) ||
        movement.responsible.toLowerCase().includes(term);
      const matchesType = typeFilter === 'Todos' || movement.type === typeFilter;
      return matchesTerm && matchesType;
    });
  }, [movements, search, typeFilter]);

  // Resumen del encabezado: cuántos movimientos hubo y cuántas unidades entraron.
  const totalIn = movements
    .filter((movement) => movement.quantity > 0)
    .reduce((sum, movement) => sum + movement.quantity, 0);
  const totalOut = movements
    .filter((movement) => movement.quantity < 0)
    .reduce((sum, movement) => sum + Math.abs(movement.quantity), 0);

  // Abre el formulario en blanco.
  const handleOpenCreate = () => {
    setDraft(emptyDraft);
    openForm();
  };

  // Guarda el movimiento nuevo arriba de la lista.
  const handleSave = () => {
    const quantity =
      draft.type === 'Salida' ? -Math.abs(draft.quantity) : Math.abs(draft.quantity);

    const newMovement: StockMovement = {
      id: `mv-${Date.now()}`,
      date: currentStamp(),
      type: draft.type,
      product: productNameFromSku(draft.sku),
      sku: draft.sku,
      quantity,
      origin: draft.origin,
      destination: draft.destination,
      responsible: 'Almacén Central',
      reference: `MOV-${String(movements.length + 1).padStart(3, '0')}`,
    };

    setMovements((current) => [newMovement, ...current]);
    closeForm();
  };

  return (
    <section className="movementsPage">
      {/* Encabezado con el resumen y la acción principal */}
      <header className="movementsPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Inventario
          </Text>
          <Title order={3}>Movimientos de mercancía</Title>
          <Text size="sm" c="dimmed">
            {movements.length} movimientos · {totalIn} unidades entraron · {totalOut}{' '}
            unidades salieron
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleOpenCreate}>
          Registrar movimiento
        </Button>
      </header>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="movementsFilters" gap="sm">
          <TextInput
            className="movementsSearch"
            placeholder="Buscar por producto, SKU, referencia o responsable"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={TYPE_FILTER_OPTIONS}
            value={typeFilter}
            onChange={(value) => setTypeFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={180}
            aria-label="Filtrar por tipo de movimiento"
          />
          <Text size="xs" c="dimmed">
            {filteredMovements.length} de {movements.length}
          </Text>
        </Group>

        <div className="movementsTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Fecha</Table.Th>
                <Table.Th>Tipo</Table.Th>
                <Table.Th>Producto</Table.Th>
                <Table.Th>Cantidad</Table.Th>
                <Table.Th>Origen</Table.Th>
                <Table.Th>Destino</Table.Th>
                <Table.Th>Responsable</Table.Th>
                <Table.Th>Referencia</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredMovements.map((movement) => (
                <Table.Tr key={movement.id}>
                  <Table.Td>
                    <Text size="sm">{movement.date}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge
                      variant="light"
                      color={TYPE_COLORS[movement.type]}
                      leftSection={typeIcon(movement.type)}
                    >
                      {movement.type}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {movement.product}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {movement.sku}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={600} className={`movementQty movementQty--${movement.type.toLowerCase()}`}>
                      {quantityLabel(movement)}
                    </Text>
                  </Table.Td>
                  <Table.Td>{movement.origin}</Table.Td>
                  <Table.Td>{movement.destination}</Table.Td>
                  <Table.Td>{movement.responsible}</Table.Td>
                  <Table.Td>
                    <Text size="xs" c="dimmed" className="movementReference">
                      {movement.reference}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              ))}
              {filteredMovements.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={8}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay movimientos con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario para registrar un movimiento */}
      <Modal opened={formOpened} onClose={closeForm} title="Registrar movimiento" centered>
        <Stack gap="sm">
          <Select
            label="Tipo de movimiento"
            data={FORM_TYPE_OPTIONS}
            value={draft.type}
            onChange={(value) =>
              setDraft({ ...draft, type: (value as MovementType) ?? draft.type })
            }
            allowDeselect={false}
            required
          />
          <Select
            label="Producto"
            data={SKU_OPTIONS}
            value={draft.sku}
            onChange={(value) => setDraft({ ...draft, sku: value ?? draft.sku })}
            allowDeselect={false}
            searchable
            required
          />
          <NumberInput
            label="Cantidad"
            min={1}
            value={draft.quantity}
            onChange={(value) => setDraft({ ...draft, quantity: toNumber(value) })}
          />
          <Select
            label="Origen"
            data={LOCATION_OPTIONS}
            value={draft.origin}
            onChange={(value) => setDraft({ ...draft, origin: value ?? draft.origin })}
            allowDeselect={false}
          />
          <Select
            label="Destino"
            data={LOCATION_OPTIONS}
            value={draft.destination}
            onChange={(value) =>
              setDraft({ ...draft, destination: value ?? draft.destination })
            }
            allowDeselect={false}
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button onClick={handleSave}>Registrar</Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default StockMovements;
