/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE STOCK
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
import { IconAdjustments, IconAlertCircle, IconSearch } from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import { useStoreScope } from '../../../hooks/useStoreScope';
import { useAuth } from '../../../hooks/authHook';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import {
  assignStock,
  listRacks,
  listShortage,
  listStock,
  type CubicleItem,
  type ShortageItem,
  type StockItem,
} from '../../../services/inventoryService';
import './stock.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DEL STOCK
   ========================================================================== */

// Semáforo de existencias de una variante.
type StockStatus = 'Óptimo' | 'Bajo' | 'Agotado';

// Color de la píldora según el semáforo.
const STATUS_COLORS: Record<StockStatus, string> = {
  Óptimo: 'teal',
  Bajo: 'orange',
  Agotado: 'red',
};

// Opciones del filtro de estado.
const STATUS_OPTIONS: StockStatus[] = ['Óptimo', 'Bajo', 'Agotado'];
const STATUS_FILTER_OPTIONS = ['Todos', ...STATUS_OPTIONS];

// Clasifica la variante con el semáforo que calcula el backend.
function getStockStatus(row: StockItem): StockStatus {
  if (row.totalQuantity === 0) return 'Agotado';
  if (row.lowStock) return 'Bajo';
  return 'Óptimo';
}

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Stock() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const { hasPermission } = useAuth();
  const canAdjust = hasPermission('inventory.update');

  // Tienda del alcance: la del token o la que elija un jefe de área o superior.
  const {
    options: storeOptions,
    storeId,
    setStoreId,
    storeIdNumber,
    loading: storeLoading,
  } = useStoreScope();

  const [rows, setRows] = useState<StockItem[]>([]);
  const [shortages, setShortages] = useState<ShortageItem[]>([]);
  const [cubicles, setCubicles] = useState<
    { cubicle: CubicleItem; rackNumber: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [adjustOpened, { open: openAdjust, close: closeAdjust }] = useDisclosure(false);
  const [editingRow, setEditingRow] = useState<StockItem | null>(null);
  const [adjustCubicleId, setAdjustCubicleId] = useState('');
  const [adjustValue, setAdjustValue] = useState(0);
  const [adjustReason, setAdjustReason] = useState('');

  // Trae el stock por variante y los cubículos donde se puede ubicar.
  const loadData = useCallback(async () => {
    if (storeIdNumber === undefined) {
      return;
    }
    try {
      setError(null);
      const [stockPage, racks, shortageList] = await Promise.all([
        listStock({ page: 1, pageSize: 100, storeId: storeIdNumber }),
        listRacks(storeIdNumber),
        listShortage(storeIdNumber),
      ]);
      setRows(stockPage.items);
      setShortages(shortageList);
      setCubicles(
        racks.flatMap((rack) =>
          rack.cubicles
            .filter((cubicle) => cubicle.active)
            .map((cubicle) => ({ cubicle, rackNumber: rack.rackNumber }))
        )
      );
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el stock.');
    } finally {
      setLoading(false);
    }
  }, [storeIdNumber]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Opciones de cubículo: estante · cubículo.
  const cubicleOptions = useMemo(
    () =>
      cubicles.map(({ cubicle, rackNumber }) => ({
        value: String(cubicle.id),
        label: `${rackNumber} · ${cubicle.cubicleNumber}${
          cubicle.name ? ` (${cubicle.name})` : ''
        }`,
      })),
    [cubicles]
  );

  // Variantes que cumplen la búsqueda y el filtro de estado.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.clotheName.toLowerCase().includes(term) ||
        row.sku.toLowerCase().includes(term) ||
        row.colorName.toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === 'Todos' || getStockStatus(row) === statusFilter;
      return matchesTerm && matchesStatus;
    });
  }, [rows, search, statusFilter]);

  // Indicadores de la parte superior.
  const totalAvailable = rows.reduce((sum, row) => sum + row.totalQuantity, 0);
  const lowStockCount = rows.filter((row) => getStockStatus(row) === 'Bajo').length;
  const soldOutCount = rows.filter((row) => row.totalQuantity === 0).length;
  const uncoveredShortageCount = shortages.filter((row) => row.suppliersAvailable === 0).length;

  // Abre el ajuste de existencias para una variante concreta.
  const handleOpenAdjust = (row: StockItem) => {
    setEditingRow(row);
    setAdjustValue(row.totalQuantity);
    setAdjustCubicleId(
      row.locations[0]
        ? String(row.locations[0].cubicleId)
        : cubicles[0]
          ? String(cubicles[0].cubicle.id)
          : ''
    );
    setAdjustReason('');
    openAdjust();
  };

  // Cierra el ajuste y olvida la variante en edición.
  const handleCloseAdjust = () => {
    closeAdjust();
    setEditingRow(null);
  };

  // Fija la cantidad de la variante en el cubículo elegido.
  const handleSaveAdjust = async () => {
    if (!editingRow || !adjustCubicleId || saving) return;

    setSaving(true);
    setError(null);
    try {
      await assignStock({
        clotheVariantId: editingRow.clotheVariantId,
        cubicleId: Number(adjustCubicleId),
        quantity: Math.max(0, adjustValue),
        reason: adjustReason.trim() || null,
      });
      handleCloseAdjust();
      await loadData();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'No se pudo ajustar el stock.'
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
      <section className="stockPage">
        <Alert color="orange" icon={<IconAlertCircle size={16} />}>
          Tu cuenta no tiene una tienda disponible para consultar el stock.
        </Alert>
      </section>
    );
  }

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
            Existencias por tienda, mínimo configurado y desglose por cubículo.
          </Text>
        </div>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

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
                <Table.Th>Ubicaciones</Table.Th>
                <Table.Th>Disponible</Table.Th>
                <Table.Th>Mínimo</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => {
                const status = getStockStatus(row);

                return (
                  <Table.Tr key={row.clotheVariantId}>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {row.clotheName}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {row.sku}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">
                        {row.sizeName} · {row.colorName}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" c="dimmed">
                        {row.locations.length === 0
                          ? 'Sin ubicación'
                          : row.locations
                              .map((location) => `${location.cubicleName}: ${location.quantity}`)
                              .join(' · ')}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text
                        size="sm"
                        fw={600}
                        className={row.totalQuantity === 0 ? 'stockAvailableEmpty' : undefined}
                      >
                        {row.totalQuantity}
                      </Text>
                    </Table.Td>
                    <Table.Td>{row.minStock}</Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={STATUS_COLORS[status]}>
                        {status}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      {canAdjust && (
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
                      )}
                    </Table.Td>
                  </Table.Tr>
                );
              })}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={7}>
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

      {/* Productos que la tienda no tiene y si algún proveedor los cubre */}
      <Paper p="md" radius="md" withBorder>
        <Group justify="space-between" align="flex-start" mb="sm">
          <div>
            <Title order={5}>Productos faltantes</Title>
            <Text size="sm" c="dimmed">
              Variantes por debajo del mínimo de la tienda y si sus proveedores pueden surtirlas.
            </Text>
          </div>
          <Badge variant="light" color={shortages.length > 0 ? 'orange' : 'teal'}>
            {shortages.length} faltante{shortages.length === 1 ? '' : 's'}
          </Badge>
        </Group>

        {uncoveredShortageCount > 0 && (
          <Alert color="orange" icon={<IconAlertCircle size={16} />} mb="sm">
            {uncoveredShortageCount === 1
              ? '1 producto faltante no lo cubre ningún proveedor de la tienda.'
              : `${uncoveredShortageCount} productos faltantes no los cubre ningún proveedor de la tienda.`}{' '}
            Revisá los proveedores antes de reponer.
          </Alert>
        )}

        <div className="stockTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Producto</Table.Th>
                <Table.Th>SKU</Table.Th>
                <Table.Th>En tienda</Table.Th>
                <Table.Th>Mínimo</Table.Th>
                <Table.Th>Faltan</Table.Th>
                <Table.Th>Proveedores</Table.Th>
                <Table.Th>Aviso</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {shortages.map((row) => (
                <Table.Tr key={row.clotheVariantId}>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {row.clotheName}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.sku}</Table.Td>
                  <Table.Td>{row.quantity}</Table.Td>
                  <Table.Td>{row.minStock}</Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={600} c="orange">
                      {row.missing}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge
                      variant="light"
                      color={row.suppliersAvailable === 0 ? 'red' : 'teal'}
                    >
                      {row.suppliersAvailable}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Text size="xs" c={row.suppliersAvailable === 0 ? 'red' : 'dimmed'}>
                      {row.advice}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              ))}
              {shortages.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={7}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      La tienda no tiene productos faltantes.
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
              {editingRow?.clotheName}
            </Text>
            <Text size="xs" c="dimmed">
              {editingRow?.sku} · {editingRow?.sizeName} · {editingRow?.colorName}
            </Text>
          </div>
          <Select
            label="Cubículo"
            placeholder="Selecciona dónde está la prenda"
            data={cubicleOptions}
            value={adjustCubicleId || null}
            onChange={(value) => setAdjustCubicleId(value ?? '')}
            searchable
            allowDeselect={false}
          />
          <NumberInput
            label="Unidades en ese cubículo"
            min={0}
            value={adjustValue}
            onChange={(value) => setAdjustValue(toNumber(value))}
          />
          <TextInput
            label="Motivo"
            placeholder="Ej. conteo físico, merma"
            value={adjustReason}
            onChange={(event) => setAdjustReason(event.currentTarget.value)}
          />
          <Text size="xs" c="dimmed">
            Mínimo configurado: {editingRow?.minStock}. El ajuste queda registrado como
            movimiento.
          </Text>
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={handleCloseAdjust}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handleSaveAdjust()}
              loading={saving}
              disabled={!adjustCubicleId}
            >
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Stock;
