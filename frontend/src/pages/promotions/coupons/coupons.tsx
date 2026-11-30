/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE CUPONES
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
  IconTicket,
  IconTrash,
} from '@tabler/icons-react';
import type { SideBarSection } from '../../../components/sideBar/sideBar';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './coupons.css';

/* ==========================================================================
   2. TIPOS DE DATOS DE LOS CUPONES
   ========================================================================== */

// Situación del cupón dentro de la campaña.
type CouponStatus = 'Activo' | 'Programado' | 'Expirado' | 'Agotado';

// Forma del descuento que aplica el cupón.
type CouponKind = 'Porcentaje' | 'Monto fijo';

// Cupón registrado en el sistema.
interface CouponRow {
  id: string;
  code: string;
  description: string;
  kind: CouponKind;
  value: number;
  minPurchase: number;
  usageLimit: number;
  used: number;
  startsAt: string;
  expiresAt: string;
}

/* ==========================================================================
   3. CATÁLOGOS, AYUDANTES Y DATOS DE EJEMPLO
   ========================================================================== */

// Color de la píldora según la situación del cupón.
const STATUS_COLORS: Record<CouponStatus, string> = {
  Activo: 'teal',
  Programado: 'blue',
  Expirado: 'gray',
  Agotado: 'red',
};

// Opciones de los filtros (la primera es siempre "Todos").
const STATUS_FILTER_OPTIONS = ['Todos', 'Activo', 'Programado', 'Expirado', 'Agotado'];
const KIND_OPTIONS: CouponKind[] = ['Porcentaje', 'Monto fijo'];

// Deduce la situación del cupón a partir de sus usos y sus fechas.
function getCouponStatus(row: CouponRow): CouponStatus {
  if (row.used >= row.usageLimit) return 'Agotado';
  const today = new Date().toISOString().slice(0, 10);
  if (row.startsAt > today) return 'Programado';
  if (row.expiresAt < today) return 'Expirado';
  return 'Activo';
}

// Muestra el descuento con su unidad según la forma elegida.
function formatCouponValue(row: CouponRow): string {
  return row.kind === 'Porcentaje' ? `${row.value}%` : `$${row.value}`;
}

// Cupones de ejemplo mientras no existe la API de promociones.
const initialCoupons: CouponRow[] = [
  { id: 'cp-1', code: 'BIENVENIDA10', description: 'Descuento de bienvenida en la primera compra', kind: 'Porcentaje', value: 10, minPurchase: 0, usageLimit: 500, used: 218, startsAt: '2025-09-01', expiresAt: '2026-12-31' },
  { id: 'cp-2', code: 'PEDESTAL20', description: 'Temporada de abrigos', kind: 'Porcentaje', value: 20, minPurchase: 800, usageLimit: 300, used: 126, startsAt: '2025-11-15', expiresAt: '2026-01-15' },
  { id: 'cp-3', code: 'ENVIO150', description: 'Cien pesos de descuento en el envío', kind: 'Monto fijo', value: 150, minPurchase: 600, usageLimit: 1000, used: 640, startsAt: '2025-10-01', expiresAt: '2026-03-31' },
  { id: 'cp-4', code: 'BLACKFRIDAY', description: 'Campaña de fin de año', kind: 'Porcentaje', value: 30, minPurchase: 1200, usageLimit: 200, used: 200, startsAt: '2025-11-20', expiresAt: '2025-11-30' },
  { id: 'cp-5', code: 'CLUB300', description: 'Beneficio para clientes del club', kind: 'Monto fijo', value: 300, minPurchase: 1500, usageLimit: 150, used: 12, startsAt: '2026-01-05', expiresAt: '2026-04-30' },
  { id: 'cp-6', code: 'VERANO15', description: 'Promoción de temporada pasada', kind: 'Porcentaje', value: 15, minPurchase: 500, usageLimit: 400, used: 388, startsAt: '2025-05-01', expiresAt: '2025-08-31' },
];

// Secciones que esta página inyecta en la barra lateral del dashboard.
const promotionsNavSections: SideBarSection[] = [
  { label: 'Resumen General', icon: IconGauge, link: '/dashboard' },
  {
    label: 'Promociones',
    icon: IconTicket,
    initiallyOpened: true,
    links: [
      { label: 'Cupones', link: '/promotions/coupons' },
      { label: 'Descuentos', link: '/promotions/discounts' },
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

// Cupón vacío que precarga el formulario de alta.
const emptyCoupon: CouponRow = {
  id: '',
  code: '',
  description: '',
  kind: 'Porcentaje',
  value: 10,
  minPurchase: 0,
  usageLimit: 100,
  used: 0,
  startsAt: '',
  expiresAt: '',
};

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function Coupons() {
  useLayoutNavItems(promotionsNavSections);

  const [rows, setRows] = useState<CouponRow[]>(initialCoupons);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [kindFilter, setKindFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<CouponRow>(emptyCoupon);

  // Cupones que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.code.toLowerCase().includes(term) ||
        row.description.toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === 'Todos' || getCouponStatus(row) === statusFilter;
      const matchesKind = kindFilter === 'Todos' || row.kind === kindFilter;
      return matchesTerm && matchesStatus && matchesKind;
    });
  }, [rows, search, statusFilter, kindFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => getCouponStatus(row) === 'Activo').length;
  const redeemedTotal = rows.reduce((sum, row) => sum + row.used, 0);
  const expiringCount = rows.filter((row) => {
    const today = new Date().toISOString().slice(0, 10);
    const limit = new Date();
    limit.setDate(limit.getDate() + 30);
    return (
      getCouponStatus(row) === 'Activo' &&
      row.expiresAt <= limit.toISOString().slice(0, 10) &&
      row.expiresAt >= today
    );
  }).length;

  // Abre el formulario vacío para crear un cupón.
  const handleCreate = () => {
    setDraft(emptyCoupon);
    openForm();
  };

  // Abre el formulario con los datos del cupón seleccionado.
  const handleEdit = (row: CouponRow) => {
    setDraft({ ...row });
    openForm();
  };

  // Guarda el borrador: reemplaza si existe o agrega uno nuevo.
  const handleSave = () => {
    if (!draft.code.trim()) return;
    setRows((current) => {
      const exists = current.some((row) => row.id === draft.id);
      if (exists) {
        return current.map((row) => (row.id === draft.id ? draft : row));
      }
      return [{ ...draft, id: `cp-${Date.now()}` }, ...current];
    });
    closeForm();
  };

  // Quita el cupón de la tabla.
  const handleDelete = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  return (
    <section className="couponsPage">
      {/* Encabezado de la página */}
      <header className="couponsPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Promociones
          </Text>
          <Title order={3}>Cupones</Title>
          <Text size="sm" c="dimmed">
            Códigos canjeables con su vigencia, límite de usos y compra mínima.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nuevo cupón
        </Button>
      </header>

      {/* Indicadores rápidos */}
      <div className="couponsStats">
        <Paper className="couponsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Cupones
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="couponsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Activos
          </Text>
          <Text fw={700} size="lg" c="teal">
            {activeCount}
          </Text>
        </Paper>
        <Paper className="couponsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Canjes acumulados
          </Text>
          <Text fw={700} size="lg">
            {redeemedTotal}
          </Text>
        </Paper>
        <Paper className="couponsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Vencen en 30 días
          </Text>
          <Text fw={700} size="lg" c="orange">
            {expiringCount}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="couponsFilters" gap="sm">
          <TextInput
            className="couponsSearch"
            placeholder="Buscar por código o descripción"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={170}
            aria-label="Filtrar por estado"
          />
          <Select
            data={['Todos', ...KIND_OPTIONS]}
            value={kindFilter}
            onChange={(value) => setKindFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={170}
            aria-label="Filtrar por tipo de descuento"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="couponsTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Código</Table.Th>
                <Table.Th>Descripción</Table.Th>
                <Table.Th>Descuento</Table.Th>
                <Table.Th>Compra mínima</Table.Th>
                <Table.Th>Usos</Table.Th>
                <Table.Th>Vigencia</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => {
                const status = getCouponStatus(row);
                return (
                  <Table.Tr key={row.id}>
                    <Table.Td>
                      <Text size="sm" fw={600} className="couponsCode">
                        {row.code}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" maw={260}>
                        {row.description}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={row.kind === 'Porcentaje' ? 'violet' : 'cyan'}>
                        {formatCouponValue(row)}
                      </Badge>
                    </Table.Td>
                    <Table.Td>{row.minPurchase === 0 ? '—' : `$${row.minPurchase}`}</Table.Td>
                    <Table.Td>
                      <Text size="sm">
                        {row.used} / {row.usageLimit}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" c="dimmed">
                        {row.startsAt || '—'} → {row.expiresAt || '—'}
                      </Text>
                    </Table.Td>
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
                          aria-label={`Editar cupón ${row.code}`}
                          onClick={() => handleEdit(row)}
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`Eliminar cupón ${row.code}`}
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
                      No hay cupones con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición del cupón */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? 'Editar cupón' : 'Nuevo cupón'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Código"
            placeholder="Ej. PEDESTAL20"
            value={draft.code}
            onChange={(event) =>
              setDraft((current) => ({ ...current, code: event.currentTarget.value.toUpperCase() }))
            }
          />
          <TextInput
            label="Descripción"
            placeholder="Campaña o motivo del cupón"
            value={draft.description}
            onChange={(event) =>
              setDraft((current) => ({ ...current, description: event.currentTarget.value }))
            }
          />
          <Group grow>
            <Select
              label="Tipo de descuento"
              data={KIND_OPTIONS}
              value={draft.kind}
              onChange={(value) =>
                setDraft((current) => ({ ...current, kind: (value as CouponKind) ?? 'Porcentaje' }))
              }
              allowDeselect={false}
            />
            <NumberInput
              label={draft.kind === 'Porcentaje' ? 'Porcentaje' : 'Monto'}
              min={0}
              max={draft.kind === 'Porcentaje' ? 100 : undefined}
              value={draft.value}
              onChange={(value) =>
                setDraft((current) => ({ ...current, value: toNumber(value) }))
              }
            />
          </Group>
          <Group grow>
            <NumberInput
              label="Compra mínima"
              min={0}
              value={draft.minPurchase}
              onChange={(value) =>
                setDraft((current) => ({ ...current, minPurchase: toNumber(value) }))
              }
            />
            <NumberInput
              label="Límite de usos"
              min={1}
              value={draft.usageLimit}
              onChange={(value) =>
                setDraft((current) => ({ ...current, usageLimit: toNumber(value) }))
              }
            />
          </Group>
          <Group grow>
            <TextInput
              type="date"
              label="Inicia"
              value={draft.startsAt}
              onChange={(event) =>
                setDraft((current) => ({ ...current, startsAt: event.currentTarget.value }))
              }
            />
            <TextInput
              type="date"
              label="Termina"
              value={draft.expiresAt}
              onChange={(event) =>
                setDraft((current) => ({ ...current, expiresAt: event.currentTarget.value }))
              }
            />
          </Group>
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={!draft.code.trim()}>
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Coupons;
