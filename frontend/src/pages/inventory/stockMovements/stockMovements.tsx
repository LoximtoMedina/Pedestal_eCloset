/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE MOVIMIENTOS
   ========================================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
  IconArrowDownLeft,
  IconArrowUpRight,
  IconArrowsExchange,
  IconPlus,
  IconSearch,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import { useStoreScope } from '../../../hooks/useStoreScope';
import { useAuth } from '../../../hooks/authHook';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import {
  createMovement,
  listMovements,
  listRacks,
  listStock,
  type StockMovementItem,
} from '../../../services/inventoryService';
import './stockMovements.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LOS MOVIMIENTOS
   ========================================================================== */

// Operaciones que se pueden registrar desde el formulario.
type FormMovementType = 'TRANSFER' | 'ADJUST_IN' | 'ADJUST_OUT';

// Etiqueta en español de cada tipo de movimiento de la base de datos.
const TYPE_LABELS: Record<string, string> = {
  TRANSFER: 'Transferencia',
  ADJUST: 'Ajuste',
  IN: 'Entrada',
  OUT: 'Salida',
  SALE: 'Venta',
  PURCHASE: 'Compra',
};

const TYPE_COLORS: Record<string, string> = {
  TRANSFER: 'blue',
  ADJUST: 'yellow',
  IN: 'teal',
  OUT: 'red',
  SALE: 'red',
  PURCHASE: 'teal',
};

// Formulario de registro.
interface MovementDraft {
  type: FormMovementType;
  variantId: string;
  quantity: number;
  fromCubicleId: string;
  toCubicleId: string;
  reason: string;
}

const emptyDraft: MovementDraft = {
  type: 'TRANSFER',
  variantId: '',
  quantity: 1,
  fromCubicleId: '',
  toCubicleId: '',
  reason: '',
};

// Opciones de variante y de cubículo para el formulario.
interface VariantOption {
  value: string;
  label: string;
}

interface CubicleOption {
  value: string;
  label: string;
}

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

// Fecha y hora legibles para la tabla.
const formatDateTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString('es-HN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

// Icono que acompaña a cada tipo de movimiento.
const typeIcon = (type: string) => {
  if (type === 'TRANSFER') return <IconArrowsExchange size={12} />;
  if (type === 'ADJUST') return <IconArrowDownLeft size={12} />;
  return <IconArrowUpRight size={12} />;
};

// Cantidad con signo según el sentido del movimiento.
const quantityLabel = (movement: StockMovementItem) => {
  const signed =
    movement.fromCubicleId !== null && movement.toCubicleId === null
      ? -Math.abs(movement.quantity)
      : Math.abs(movement.quantity);
  return signed > 0 ? `+${signed}` : String(signed);
};

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function StockMovements() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const { hasPermission } = useAuth();
  const canCreate = hasPermission('inventory.create');

  // Tienda del alcance: la del token o la que elija un jefe de área o superior.
  const {
    options: storeOptions,
    storeId,
    setStoreId,
    storeIdNumber,
    loading: storeLoading,
  } = useStoreScope();

  const [movements, setMovements] = useState<StockMovementItem[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [cubicles, setCubicles] = useState<CubicleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<MovementDraft>(emptyDraft);

  // Trae los movimientos, las variantes y los cubículos disponibles.
  const loadData = useCallback(async () => {
    if (storeIdNumber === undefined) {
      return;
    }
    try {
      setError(null);
      const [movementPage, stockPage, racks] = await Promise.all([
        listMovements({ page: 1, pageSize: 100, storeId: storeIdNumber }),
        listStock({ page: 1, pageSize: 100, storeId: storeIdNumber }),
        listRacks(storeIdNumber),
      ]);
      setMovements(movementPage.items);
      setVariants(
        stockPage.items.map((item) => ({
          value: String(item.clotheVariantId),
          label: `${item.clotheName} · ${item.sizeName} · ${item.colorName} (${item.sku})`,
        }))
      );
      setCubicles(
        racks.flatMap((rack) =>
          rack.cubicles
            .filter((cubicle) => cubicle.active)
            .map((cubicle) => ({
              value: String(cubicle.id),
              label: `${rack.rackNumber} · ${cubicle.cubicleNumber}${
                cubicle.name ? ` (${cubicle.name})` : ''
              }`,
            }))
        )
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'No se pudieron cargar los movimientos.'
      );
    } finally {
      setLoading(false);
    }
  }, [storeIdNumber]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Tipos presentes en los datos, para el filtro.
  const typeOptions = useMemo(
    () => ['Todos', ...new Set(movements.map((movement) => TYPE_LABELS[movement.movementType] ?? movement.movementType))],
    [movements]
  );

  // Movimientos que cumplen la búsqueda y el filtro de tipo.
  const filteredMovements = useMemo(() => {
    const term = search.trim().toLowerCase();
    return movements.filter((movement) => {
      const matchesTerm =
        term.length === 0 ||
        movement.clotheName.toLowerCase().includes(term) ||
        movement.sku.toLowerCase().includes(term) ||
        (movement.reason ?? '').toLowerCase().includes(term) ||
        (movement.employeeName ?? '').toLowerCase().includes(term);
      const matchesType =
        typeFilter === 'Todos' ||
        (TYPE_LABELS[movement.movementType] ?? movement.movementType) === typeFilter;
      return matchesTerm && matchesType;
    });
  }, [movements, search, typeFilter]);

  // Resumen del encabezado: unidades que entraron y que salieron.
  const totalIn = movements
    .filter((movement) => movement.fromCubicleId === null)
    .reduce((sum, movement) => sum + Math.abs(movement.quantity), 0);
  const totalOut = movements
    .filter((movement) => movement.toCubicleId === null)
    .reduce((sum, movement) => sum + Math.abs(movement.quantity), 0);

  // Abre el formulario en blanco.
  const handleOpenCreate = () => {
    setDraft({
      ...emptyDraft,
      variantId: variants[0]?.value ?? '',
      fromCubicleId: cubicles[0]?.value ?? '',
      toCubicleId: cubicles[0]?.value ?? '',
    });
    openForm();
  };

  // Registra el movimiento contra la API (TRANSFER o ADJUST).
  const handleSave = async () => {
    if (!draft.variantId || draft.quantity < 1 || saving) return;

    setSaving(true);
    setError(null);
    try {
      const isAdjust = draft.type !== 'TRANSFER';
      const isOutput = draft.type === 'ADJUST_OUT';

      if (isAdjust && isOutput && !draft.reason.trim()) {
        throw new Error('Una merma necesita un motivo.');
      }
      if (!isOutput && !draft.toCubicleId) {
        throw new Error('Selecciona el cubículo de destino.');
      }
      if (draft.type !== 'ADJUST_IN' && !draft.fromCubicleId) {
        throw new Error('Selecciona el cubículo de origen.');
      }

      await createMovement({
        movementType: isAdjust ? 'ADJUST' : 'TRANSFER',
        clotheVariantId: Number(draft.variantId),
        quantity: Math.abs(draft.quantity),
        fromCubicleId:
          draft.type === 'ADJUST_IN' ? null : Number(draft.fromCubicleId),
        toCubicleId: isOutput ? null : Number(draft.toCubicleId),
        reason: draft.reason.trim() || null,
      });

      closeForm();
      await loadData();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'No se pudo registrar el movimiento.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading || storeLoading) {
    return <PageSkeleton variant="list" />;
  }

  if (!storeId) {
    return (
      <section className="movementsPage">
        <Alert color="orange" icon={<IconAlertCircle size={16} />}>
          Tu cuenta no tiene una tienda disponible para consultar los movimientos.
        </Alert>
      </section>
    );
  }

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
            {movements.length} movimientos · {totalIn} unidades entraron · {totalOut} unidades
            salieron
          </Text>
        </div>
        {canCreate && (
          <Button leftSection={<IconPlus size={16} />} onClick={handleOpenCreate}>
            Registrar movimiento
          </Button>
        )}
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="movementsFilters" gap="sm">
          <TextInput
            className="movementsSearch"
            placeholder="Buscar por producto, SKU, motivo o responsable"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          {storeOptions.length > 1 && (
            <Select
              data={storeOptions}
              value={storeId}
              onChange={(value) => setStoreId(value ?? '')}
              allowDeselect={false}
              w={230}
              searchable
              aria-label="Tienda"
            />
          )}
          <Select
            data={typeOptions}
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
                <Table.Th>Motivo</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredMovements.map((movement) => {
                const typeLabel = TYPE_LABELS[movement.movementType] ?? movement.movementType;

                return (
                  <Table.Tr key={movement.id}>
                    <Table.Td>
                      <Text size="sm">{formatDateTime(movement.registrationDate)}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge
                        variant="light"
                        color={TYPE_COLORS[movement.movementType] ?? 'gray'}
                        leftSection={typeIcon(movement.movementType)}
                      >
                        {typeLabel}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {movement.clotheName}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {movement.sku}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text
                        size="sm"
                        fw={600}
                        className={`movementQty movementQty--${movement.movementType.toLowerCase()}`}
                      >
                        {quantityLabel(movement)}
                      </Text>
                    </Table.Td>
                    <Table.Td>{movement.fromCubicleName ?? '—'}</Table.Td>
                    <Table.Td>{movement.toCubicleName ?? '—'}</Table.Td>
                    <Table.Td>{movement.employeeName ?? '—'}</Table.Td>
                    <Table.Td>
                      <Text size="xs" c="dimmed" className="movementReference">
                        {movement.reason ?? '—'}
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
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
            data={[
              { value: 'TRANSFER', label: 'Transferencia entre cubículos' },
              { value: 'ADJUST_IN', label: 'Ajuste de entrada' },
              { value: 'ADJUST_OUT', label: 'Ajuste de salida (merma)' },
            ]}
            value={draft.type}
            onChange={(value) =>
              setDraft((current) => ({
                ...current,
                type: (value as FormMovementType) ?? current.type,
              }))
            }
            allowDeselect={false}
            required
          />
          <Select
            label="Producto"
            placeholder="Selecciona la variante"
            data={variants}
            value={draft.variantId || null}
            onChange={(value) =>
              setDraft((current) => ({ ...current, variantId: value ?? '' }))
            }
            searchable
            allowDeselect={false}
            required
          />
          <NumberInput
            label="Cantidad"
            min={1}
            value={draft.quantity}
            onChange={(value) =>
              setDraft((current) => ({ ...current, quantity: toNumber(value) }))
            }
          />
          {draft.type !== 'ADJUST_IN' && (
            <Select
              label="Cubículo de origen"
              data={cubicles}
              value={draft.fromCubicleId || null}
              onChange={(value) =>
                setDraft((current) => ({ ...current, fromCubicleId: value ?? '' }))
              }
              searchable
              allowDeselect={false}
            />
          )}
          {draft.type !== 'ADJUST_OUT' && (
            <Select
              label="Cubículo de destino"
              data={cubicles}
              value={draft.toCubicleId || null}
              onChange={(value) =>
                setDraft((current) => ({ ...current, toCubicleId: value ?? '' }))
              }
              searchable
              allowDeselect={false}
            />
          )}
          <TextInput
            label="Motivo"
            placeholder={draft.type === 'ADJUST_OUT' ? 'Obligatorio en una merma' : 'Opcional'}
            value={draft.reason}
            onChange={(event) =>
              setDraft((current) => ({ ...current, reason: event.currentTarget.value }))
            }
            required={draft.type === 'ADJUST_OUT'}
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSave()} loading={saving}>
              Registrar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default StockMovements;
