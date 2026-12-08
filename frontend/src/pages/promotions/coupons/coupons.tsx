/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE CUPONES
   ========================================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Alert,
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
  IconAlertCircle,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import { useAuth } from '../../../hooks/authHook';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { formatPrice } from '../../../utils/formatoPrecio';
import {
  createCoupon,
  deactivateCoupon,
  listCoupons,
  updateCoupon,
  type CouponDiscountKind,
  type CouponItem,
} from '../../../services/promotionsService';
import './coupons.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LOS CUPONES
   ========================================================================== */

// Situación del cupón: no viene del backend, se deduce de fechas y usos.
type CouponStatus = 'Activo' | 'Programado' | 'Expirado' | 'Agotado';

// Borrador del formulario de alta y edición.
interface CouponDraft {
  id: number | null;
  name: string;
  code: string;
  kind: CouponDiscountKind;
  value: number;
  minPurchase: number;
  maxUses: number | null;
  startsAt: string;
  endsAt: string;
  active: boolean;
}

// Color de la píldora según la situación del cupón.
const STATUS_COLORS: Record<CouponStatus, string> = {
  Activo: 'teal',
  Programado: 'blue',
  Expirado: 'gray',
  Agotado: 'red',
};

// Opciones de los filtros (la primera es siempre "Todos").
const STATUS_FILTER_OPTIONS = ['Todos', 'Activo', 'Programado', 'Expirado', 'Agotado'];

// Etiquetas del tipo de descuento, con el código que entiende el backend.
const KIND_OPTIONS: { value: CouponDiscountKind; label: string }[] = [
  { value: 'P', label: 'Porcentaje' },
  { value: 'A', label: 'Monto fijo' },
];

// Día de hoy en formato ISO corto, para comparar con las fechas del cupón.
const today = () => new Date().toISOString().slice(0, 10);

// Deduce la situación del cupón a partir de sus usos y sus fechas.
function getCouponStatus(row: CouponItem): CouponStatus {
  if (row.maxUses !== null && row.timesUsed >= row.maxUses) return 'Agotado';
  if (row.startDate > today()) return 'Programado';
  if (row.endDate < today()) return 'Expirado';
  return 'Activo';
}

// Muestra el descuento con su unidad según la forma elegida.
function formatCouponValue(row: CouponItem): string {
  return row.discountKind === 'P'
    ? `${row.percentage ?? 0}%`
    : formatPrice(row.amount ?? 0);
}

// El backend devuelve las fechas en ISO; la tabla solo muestra el día.
const formatDate = (value: string) => (value ? value.slice(0, 10) : '—');

// Cupón vacío que precarga el formulario de alta.
const emptyCoupon: CouponDraft = {
  id: null,
  name: '',
  code: '',
  kind: 'P',
  value: 10,
  minPurchase: 0,
  maxUses: 100,
  startsAt: today(),
  endsAt: '',
  active: true,
};

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Coupons() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const { hasPermission } = useAuth();
  const canDelete = hasPermission('promotion.delete');

  const [rows, setRows] = useState<CouponItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [kindFilter, setKindFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<CouponDraft>(emptyCoupon);

  // Trae los cupones desde GET /api/promotions/coupons.
  const loadCoupons = useCallback(async () => {
    try {
      setError(null);
      // sin includeInactive el backend solo devuelve los cupones activos
      const page = await listCoupons({ page: 1, pageSize: 100 });
      setRows(page.items);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudieron cargar los cupones.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // carga inicial, sin bloquear el render de la tabla
  useEffect(() => {
    let cancelled = false;

    listCoupons({ page: 1, pageSize: 100 })
      .then((page) => {
        if (!cancelled) setRows(page.items);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error ? caught.message : 'No se pudieron cargar los cupones.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Cupones que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.code.toLowerCase().includes(term) ||
        row.name.toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === 'Todos' || getCouponStatus(row) === statusFilter;
      const matchesKind =
        kindFilter === 'Todos' ||
        row.discountKind === KIND_OPTIONS.find((kind) => kind.label === kindFilter)?.value;
      return matchesTerm && matchesStatus && matchesKind;
    });
  }, [rows, search, statusFilter, kindFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => getCouponStatus(row) === 'Activo').length;
  const redeemedTotal = rows.reduce((sum, row) => sum + row.timesUsed, 0);
  const expiringCount = rows.filter((row) => {
    const limit = new Date();
    limit.setDate(limit.getDate() + 30);
    const limitDate = limit.toISOString().slice(0, 10);
    return (
      getCouponStatus(row) === 'Activo' && row.endDate <= limitDate && row.endDate >= today()
    );
  }).length;

  // Abre el formulario vacío para crear un cupón.
  const handleCreate = () => {
    setDraft(emptyCoupon);
    openForm();
  };

  // Abre el formulario con los datos del cupón seleccionado.
  const handleEdit = (row: CouponItem) => {
    setDraft({
      id: row.id,
      name: row.name,
      code: row.code,
      kind: row.discountKind,
      value: row.discountKind === 'P' ? (row.percentage ?? 0) : (row.amount ?? 0),
      minPurchase: row.minPurchaseAmount,
      maxUses: row.maxUses,
      startsAt: row.startDate,
      endsAt: row.endDate,
      active: row.active,
    });
    openForm();
  };

  // Guarda el borrador: crea el cupón o actualiza el existente.
  const handleSave = async () => {
    if (!draft.code.trim() || !draft.name.trim() || !draft.startsAt || !draft.endsAt || saving) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const payload = {
        name: draft.name.trim(),
        code: draft.code.trim().toUpperCase(),
        discountKind: draft.kind,
        // solo viaja el valor que corresponde al tipo elegido
        percentage: draft.kind === 'P' ? draft.value : null,
        amount: draft.kind === 'A' ? draft.value : null,
        startDate: draft.startsAt,
        endDate: draft.endsAt,
        maxUses: draft.maxUses,
        minPurchaseAmount: draft.minPurchase,
        active: draft.active,
      };

      if (draft.id === null) {
        await createCoupon(payload);
      } else {
        await updateCoupon(draft.id, payload);
      }

      closeForm();
      await loadCoupons();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el cupón.');
    } finally {
      setSaving(false);
    }
  };

  // Borrado lógico del cupón (Active = 0).
  const handleDelete = async (row: CouponItem) => {
    setError(null);
    try {
      await deactivateCoupon(row.id);
      await loadCoupons();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'No se pudo desactivar el cupón.'
      );
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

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

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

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
            placeholder="Buscar por código o nombre"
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
            data={['Todos', ...KIND_OPTIONS.map((kind) => kind.label)]}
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
                <Table.Th>Nombre</Table.Th>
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
                        {row.name}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge
                        variant="light"
                        color={row.discountKind === 'P' ? 'violet' : 'cyan'}
                      >
                        {formatCouponValue(row)}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      {row.minPurchaseAmount === 0 ? '—' : formatPrice(row.minPurchaseAmount)}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">
                        {row.timesUsed} / {row.maxUses ?? '∞'}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" c="dimmed">
                        {formatDate(row.startDate)} → {formatDate(row.endDate)}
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
                        {canDelete && (
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            aria-label={`Desactivar cupón ${row.code}`}
                            onClick={() => void handleDelete(row)}
                          >
                            <IconTrash size={16} />
                          </ActionIcon>
                        )}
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
            label="Nombre"
            placeholder="Campaña o motivo del cupón"
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.currentTarget.value }))
            }
          />
          <Group grow>
            <Select
              label="Tipo de descuento"
              data={KIND_OPTIONS}
              value={draft.kind}
              onChange={(value) =>
                setDraft((current) => ({
                  ...current,
                  kind: (value as CouponDiscountKind) ?? 'P',
                }))
              }
              allowDeselect={false}
            />
            <NumberInput
              label={draft.kind === 'P' ? 'Porcentaje' : 'Monto'}
              min={draft.kind === 'P' ? 1 : 0.01}
              max={draft.kind === 'P' ? 100 : undefined}
              decimalScale={2}
              value={draft.value}
              onChange={(value) => setDraft((current) => ({ ...current, value: toNumber(value) }))}
            />
          </Group>
          <Group grow>
            <NumberInput
              label="Compra mínima"
              min={0}
              decimalScale={2}
              value={draft.minPurchase}
              onChange={(value) =>
                setDraft((current) => ({ ...current, minPurchase: toNumber(value) }))
              }
            />
            <NumberInput
              label="Límite de usos"
              description="Vacío = ilimitado"
              min={1}
              allowDecimal={false}
              value={draft.maxUses ?? ''}
              onChange={(value) =>
                setDraft((current) => ({
                  ...current,
                  maxUses: value === '' ? null : toNumber(value),
                }))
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
              value={draft.endsAt}
              onChange={(event) =>
                setDraft((current) => ({ ...current, endsAt: event.currentTarget.value }))
              }
            />
          </Group>
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handleSave()}
              loading={saving}
              disabled={
                !draft.code.trim() || !draft.name.trim() || !draft.startsAt || !draft.endsAt
              }
            >
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Coupons;
