/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE ÓRDENES DE COMPRA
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
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAlertCircle,
  IconBan,
  IconCheck,
  IconEye,
  IconPlus,
  IconSearch,
  IconSend,
  IconTrash,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { formatPrice } from '../../../utils/formatoPrecio';
import { listStores } from '../../../services/adminService';
import { listRacks } from '../../../services/inventoryService';
import {
  cancelPurchaseOrder,
  createPurchaseOrder,
  getPurchaseOrder,
  listPurchaseOrders,
  listSuppliers,
  receivePurchaseOrder,
  sendPurchaseOrder,
  type PurchaseOrderDetail,
  type PurchaseOrderListItem,
  type PurchaseOrderStatus,
  type ReceiveOrderLinePayload,
} from '../../../services/purchasesService';
import { getCatalog, getClothe } from '../../../services/shopService';
import './purchaseOrders.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LAS ÓRDENES
   ========================================================================== */

// Etapa de la orden y su texto en pantalla.
const STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  DRAFT: 'Borrador',
  SENT: 'Enviada',
  RECEIVED: 'Recibida',
  CANCELLED: 'Cancelada',
};

// Color de la píldora según la etapa de la orden.
const STATUS_COLORS: Record<PurchaseOrderStatus, string> = {
  DRAFT: 'gray',
  SENT: 'blue',
  RECEIVED: 'teal',
  CANCELLED: 'red',
};

// Estados por los que pasa una orden.
const STATUS_OPTIONS = (Object.keys(STATUS_LABELS) as PurchaseOrderStatus[]).map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
}));

// El backend devuelve las fechas en ISO; la tabla solo muestra el día.
const formatDate = (value: string | null) => (value ? value.slice(0, 10) : '—');

// Día de hoy en formato ISO corto, para la fecha de la orden.
const today = () => new Date().toISOString().slice(0, 10);

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

// Línea del formulario de alta, antes de enviarla al backend.
interface OrderLineDraft {
  variantId: number;
  sku: string;
  name: string;
  quantity: number;
  unitCost: number;
}

/* ==========================================================================
   3. ALTA DE ORDEN DE COMPRA
   El backend exige proveedor, tienda y al menos una línea con variante,
   cantidad y costo unitario; el total lo calcula el servicio.
   ========================================================================== */
function NewOrderModal({
  opened,
  onClose,
  stores,
  onCreated,
}: {
  opened: boolean;
  onClose: () => void;
  stores: { value: string; label: string }[];
  onCreated: () => Promise<void>;
}) {
  const [suppliers, setSuppliers] = useState<{ value: string; label: string }[]>([]);
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const [storeId, setStoreId] = useState<string | null>(stores[0]?.value ?? null);
  const [orderDate, setOrderDate] = useState(today());
  const [notes, setNotes] = useState('');

  // buscador de prendas y sus variantes
  const [clotheQuery, setClotheQuery] = useState('');
  const [clotheOptions, setClotheOptions] = useState<{ value: string; label: string }[]>([]);
  const [pickedClothe, setPickedClothe] = useState<string | null>(null);
  const [variantOptions, setVariantOptions] = useState<{ value: string; label: string }[]>([]);
  const [pickedVariant, setPickedVariant] = useState<string | null>(null);
  const [lineQuantity, setLineQuantity] = useState(1);
  const [lineCost, setLineCost] = useState(0);

  const [lines, setLines] = useState<OrderLineDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // proveedores disponibles para la orden
  useEffect(() => {
    if (!opened) return;

    let cancelled = false;

    listSuppliers({ page: 1, pageSize: 100 })
      .then((page) => {
        if (cancelled) return;
        setSuppliers(
          page.items
            .filter((supplier) => supplier.active)
            .map((supplier) => ({ value: String(supplier.id), label: supplier.name }))
        );
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error ? caught.message : 'No se pudieron cargar los proveedores.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [opened]);

  // busca prendas del catálogo para elegir la variante que se compra
  const searchClothes = async () => {
    setError(null);

    try {
      const page = await getCatalog({ page: 1, pageSize: 20, search: clotheQuery.trim() });
      setClotheOptions(page.items.map((item) => ({ value: String(item.id), label: item.name })));
      setPickedClothe(null);
      setVariantOptions([]);
      setPickedVariant(null);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'No se pudo buscar en el catálogo.');
    }
  };

  // trae las tallas/colores de la prenda elegida
  const pickClothe = async (value: string | null) => {
    setPickedClothe(value);
    setPickedVariant(null);
    setVariantOptions([]);
    if (!value) return;

    try {
      const detail = await getClothe(Number(value));
      setVariantOptions(
        detail.variants.map((variant) => ({
          value: String(variant.id),
          label: `${variant.sku} · ${variant.sizeName} · ${variant.colorName}`,
        }))
      );
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'No se pudieron cargar las variantes.');
    }
  };

  // agrega la línea al borrador
  const addLine = () => {
    if (!pickedVariant || lineQuantity < 1) return;

    const variant = variantOptions.find((option) => option.value === pickedVariant);
    const clothe = clotheOptions.find((option) => option.value === pickedClothe);

    setLines((current) => [
      ...current,
      {
        variantId: Number(pickedVariant),
        sku: variant?.label.split(' · ')[0] ?? pickedVariant,
        name: clothe?.label ?? 'Prenda',
        quantity: lineQuantity,
        unitCost: lineCost,
      },
    ]);

    setPickedVariant(null);
    setLineQuantity(1);
    setLineCost(0);
  };

  // crea la orden: el total lo calcula el backend desde las líneas
  const handleCreate = async () => {
    if (!supplierId || !storeId || lines.length === 0 || saving) return;

    setSaving(true);
    setError(null);

    try {
      await createPurchaseOrder({
        supplierId: Number(supplierId),
        storeId: Number(storeId),
        orderDate,
        notes: notes.trim() || null,
        lines: lines.map((line) => ({
          clotheVariantId: line.variantId,
          quantity: line.quantity,
          unitCost: line.unitCost,
        })),
      });

      setSupplierId(null);
      setNotes('');
      setLines([]);
      setClotheOptions([]);
      setPickedClothe(null);
      setVariantOptions([]);
      onClose();
      await onCreated();
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'No se pudo crear la orden.');
    } finally {
      setSaving(false);
    }
  };

  const draftTotal = lines.reduce((sum, line) => sum + line.quantity * line.unitCost, 0);

  return (
    <Modal opened={opened} onClose={onClose} title="Nueva orden de compra" size="xl" centered>
      <Stack gap="sm">
        {error && (
          <Alert color="red" icon={<IconAlertCircle size={16} />}>
            {error}
          </Alert>
        )}

        <Group grow align="flex-end">
          <Select
            label="Proveedor"
            placeholder="Elige un proveedor"
            data={suppliers}
            value={supplierId}
            onChange={setSupplierId}
            searchable
            required
          />
          <Select
            label="Tienda destino"
            data={stores}
            value={storeId}
            onChange={setStoreId}
            required
          />
          <TextInput
            type="date"
            label="Fecha"
            value={orderDate}
            onChange={(event) => setOrderDate(event.currentTarget.value)}
          />
        </Group>

        <Textarea
          label="Notas"
          placeholder="Instrucciones para el proveedor (opcional)"
          autosize
          minRows={2}
          value={notes}
          onChange={(event) => setNotes(event.currentTarget.value)}
        />

        <div>
          <Text size="sm" fw={600} mb={6}>
            Líneas de la orden
          </Text>

          <Group align="flex-end" grow>
            <TextInput
              label="Buscar prenda"
              placeholder="Nombre de la prenda"
              value={clotheQuery}
              onChange={(event) => setClotheQuery(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void searchClothes();
              }}
            />
            <Button variant="default" onClick={() => void searchClothes()}>
              Buscar
            </Button>
            <Select
              label="Prenda"
              placeholder="Elige la prenda"
              data={clotheOptions}
              value={pickedClothe}
              onChange={(value) => void pickClothe(value)}
              searchable
            />
            <Select
              label="Variante"
              placeholder="Talla y color"
              data={variantOptions}
              value={pickedVariant}
              onChange={setPickedVariant}
              searchable
            />
          </Group>

          <Group align="flex-end" mt="sm" grow>
            <NumberInput
              label="Cantidad"
              min={1}
              value={lineQuantity}
              onChange={(value) => setLineQuantity(toNumber(value))}
            />
            <NumberInput
              label="Costo unitario"
              min={0}
              decimalScale={2}
              value={lineCost}
              onChange={(value) => setLineCost(toNumber(value))}
            />
            <Button
              leftSection={<IconPlus size={16} />}
              onClick={addLine}
              disabled={!pickedVariant || lineQuantity < 1}
            >
              Agregar línea
            </Button>
          </Group>

          <Table mt="sm" verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Prenda</Table.Th>
                <Table.Th>SKU</Table.Th>
                <Table.Th>Cantidad</Table.Th>
                <Table.Th>Costo</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {lines.map((line, index) => (
                <Table.Tr key={`${line.variantId}-${index}`}>
                  <Table.Td>{line.name}</Table.Td>
                  <Table.Td>
                    <Text size="xs">{line.sku}</Text>
                  </Table.Td>
                  <Table.Td>{line.quantity}</Table.Td>
                  <Table.Td>{formatPrice(line.unitCost)}</Table.Td>
                  <Table.Td>
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      aria-label={`Quitar línea ${line.sku}`}
                      onClick={() =>
                        setLines((current) => current.filter((_, position) => position !== index))
                      }
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Table.Td>
                </Table.Tr>
              ))}
              {lines.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={5}>
                    <Text size="sm" c="dimmed" ta="center" py="sm">
                      Todavía no hay líneas en la orden.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>

        <Group justify="space-between" align="center">
          <Text size="sm" fw={600}>
            Total {formatPrice(draftTotal)}
          </Text>
          <Group gap="xs">
            <Button variant="default" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handleCreate()}
              loading={saving}
              disabled={!supplierId || !storeId || lines.length === 0}
            >
              Crear orden
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function PurchaseOrders() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const [rows, setRows] = useState<PurchaseOrderListItem[]>([]);
  const [stores, setStores] = useState<{ value: string; label: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [storeFilter, setStoreFilter] = useState('Todas las tiendas');

  // alta de una orden nueva
  const [createOpened, { open: openCreate, close: closeCreate }] = useDisclosure(false);

  // detalle de la orden abierta
  const [detailOpened, { open: openDetail, close: closeDetail }] = useDisclosure(false);
  const [detail, setDetail] = useState<PurchaseOrderDetail | null>(null);
  const [working, setWorking] = useState(false);

  // recepción de la orden (SENT → RECEIVED): una fila por línea
  const [receiveOpened, { open: openReceive, close: closeReceive }] = useDisclosure(false);
  const [cubicleOptions, setCubicleOptions] = useState<{ value: string; label: string }[]>([]);
  const [receiveDrafts, setReceiveDrafts] = useState<
    {
      detailId: number;
      label: string;
      pending: number;
      batchNumber: string;
      cubicleId: string;
      quantity: number;
      elaborationDate: string;
    }[]
  >([]);

  // Trae las órdenes desde GET /api/purchases/orders.
  const loadOrders = useCallback(async () => {
    try {
      setError(null);
      const page = await listPurchaseOrders({ page: 1, pageSize: 100 });
      setRows(page.items);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudieron cargar las órdenes.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // carga inicial: órdenes y catálogo de tiendas para el filtro
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      listPurchaseOrders({ page: 1, pageSize: 100 }),
      // el filtro por tienda necesita los nombres; sin permiso se queda vacío
      listStores({ page: 1, pageSize: 100 }).catch(() => null),
    ])
      .then(([page, storePage]) => {
        if (cancelled) return;
        setRows(page.items);
        setStores(
          storePage
            ? storePage.items.map((store) => ({ value: String(store.id), label: store.name }))
            : []
        );
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error ? caught.message : 'No se pudieron cargar las órdenes.'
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

  // Órdenes que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.orderNumber.toLowerCase().includes(term) ||
        row.supplierName.toLowerCase().includes(term);
      const matchesStatus = statusFilter === 'Todos' || row.status === statusFilter;
      const matchesStore =
        storeFilter === 'Todas las tiendas' || String(row.storeId) === storeFilter;
      return matchesTerm && matchesStatus && matchesStore;
    });
  }, [rows, search, statusFilter, storeFilter]);

  // Indicadores de la parte superior.
  const openRows = rows.filter((row) => row.status === 'DRAFT' || row.status === 'SENT');
  const committedTotal = openRows.reduce((sum, row) => sum + row.total, 0);
  const unitsOnTheWay = openRows.reduce((sum, row) => sum + row.itemCount, 0);
  const receivedCount = rows.filter((row) => row.status === 'RECEIVED').length;

  // Abre el detalle y pide las líneas al backend.
  const handleOpenDetail = async (row: PurchaseOrderListItem) => {
    setError(null);
    setDetail(null);
    openDetail();

    try {
      setDetail(await getPurchaseOrder(row.id));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudo cargar la orden.'
      );
    }
  };

  // Envía la orden al proveedor (DRAFT → SENT).
  const handleSend = async () => {
    if (!detail || working) return;

    setWorking(true);
    setError(null);

    try {
      setDetail(await sendPurchaseOrder(detail.id));
      await loadOrders();
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'No se pudo enviar la orden.');
    } finally {
      setWorking(false);
    }
  };

  // Actualiza una fila del formulario de recepción.
  const updateReceiveDraft = (
    index: number,
    patch: Partial<{
      batchNumber: string;
      cubicleId: string;
      quantity: number;
      elaborationDate: string;
    }>
  ) => {
    setReceiveDrafts((current) =>
      current.map((draft, position) =>
        position === index ? { ...draft, ...patch } : draft
      )
    );
  };

  // Abre la recepción: pide los cubículos de la tienda y prepara una fila por línea.
  const handleOpenReceive = async () => {
    if (!detail || working) return;

    setWorking(true);
    setError(null);
    try {
      const racks = await listRacks(detail.storeId);
      const cubicles = racks.flatMap((rack) =>
        rack.cubicles
          .filter((cubicle) => cubicle.active)
          .map((cubicle) => ({
            value: String(cubicle.id),
            label: `${rack.rackNumber} · ${cubicle.cubicleNumber}${
              cubicle.name ? ` (${cubicle.name})` : ''
            }`,
          }))
      );

      if (cubicles.length === 0) {
        setError('La tienda no tiene cubículos activos; crea una estantería antes de recibir.');
        return;
      }

      setCubicleOptions(cubicles);
      setReceiveDrafts(
        detail.lines.map((line) => ({
          detailId: line.id,
          label: `${line.clotheName} · ${line.sku}`,
          pending: Math.max(0, line.quantity - line.receivedQuantity),
          batchNumber: `${detail.orderNumber}-${line.id}`,
          cubicleId: cubicles[0].value,
          quantity: Math.max(0, line.quantity - line.receivedQuantity),
          elaborationDate: '',
        }))
      );
      openReceive();
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'No se pudieron cargar los cubículos de la tienda.'
      );
    } finally {
      setWorking(false);
    }
  };

  // Confirma la recepción: genera lotes, suma stock y cierra la orden.
  const handleReceive = async () => {
    if (!detail || working) return;

    const lines: ReceiveOrderLinePayload[] = receiveDrafts
      .filter((draft) => draft.quantity > 0 && draft.cubicleId)
      .map((draft) => ({
        purchaseOrderDetailId: draft.detailId,
        batchNumber: draft.batchNumber.trim() || `${detail.orderNumber}-${draft.detailId}`,
        cubicleId: Number(draft.cubicleId),
        quantityReceived: draft.quantity,
        elaborationDate: draft.elaborationDate || null,
      }));

    if (lines.length === 0) {
      setError('Indica al menos una cantidad para recibir.');
      return;
    }

    setWorking(true);
    setError(null);
    try {
      setDetail(await receivePurchaseOrder(detail.id, lines));
      closeReceive();
      await loadOrders();
    } catch (receiveError) {
      setError(
        receiveError instanceof Error ? receiveError.message : 'No se pudo recibir la orden.'
      );
    } finally {
      setWorking(false);
    }
  };

  // Cancela la orden; el backend repone los estados.
  const handleCancel = async () => {
    if (!detail || working) return;

    setWorking(true);
    setError(null);

    try {
      setDetail(await cancelPurchaseOrder(detail.id));
      await loadOrders();
    } catch (cancelError) {
      setError(
        cancelError instanceof Error ? cancelError.message : 'No se pudo cancelar la orden.'
      );
    } finally {
      setWorking(false);
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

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
            Pedidos a proveedores, monto comprometido y recepción de mercancía.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={openCreate}>
          Nueva orden
        </Button>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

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
            {formatPrice(committedTotal)}
          </Text>
        </Paper>
        <Paper className="purchaseOrdersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Líneas en camino
          </Text>
          <Text fw={700} size="lg">
            {unitsOnTheWay}
          </Text>
        </Paper>
        <Paper className="purchaseOrdersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Recibidas
          </Text>
          <Text fw={700} size="lg" c="teal">
            {receivedCount}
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
            data={[{ value: 'Todos', label: 'Todos' }, ...STATUS_OPTIONS]}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={190}
            aria-label="Filtrar por estado"
          />
          <Select
            data={[{ value: 'Todas las tiendas', label: 'Todas las tiendas' }, ...stores]}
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
                <Table.Th>Líneas</Table.Th>
                <Table.Th>Total</Table.Th>
                <Table.Th>Pedida</Table.Th>
                <Table.Th>Recibida</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => (
                <Table.Tr key={row.id}>
                  <Table.Td>
                    <Text size="sm" fw={600} className="purchaseOrdersFolio">
                      {row.orderNumber}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.supplierName}</Table.Td>
                  <Table.Td>{row.storeName}</Table.Td>
                  <Table.Td>{row.itemCount}</Table.Td>
                  <Table.Td>{formatPrice(row.total)}</Table.Td>
                  <Table.Td>
                    <Text size="sm">{formatDate(row.orderDate)}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{formatDate(row.receivedDate)}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={STATUS_COLORS[row.status]}>
                      {STATUS_LABELS[row.status]}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        aria-label={`Ver orden ${row.orderNumber}`}
                        onClick={() => void handleOpenDetail(row)}
                      >
                        <IconEye size={16} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={9}>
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

      {/* Alta de una orden nueva */}
      <NewOrderModal
        opened={createOpened}
        onClose={closeCreate}
        stores={stores}
        onCreated={loadOrders}
      />

      {/* Detalle de la orden con sus líneas y acciones */}
      <Modal
        opened={detailOpened}
        onClose={closeDetail}
        title={detail ? `Orden ${detail.orderNumber}` : 'Orden de compra'}
        size="xl"
        centered
      >
        {!detail ? (
          <Text size="sm" c="dimmed">
            Cargando orden…
          </Text>
        ) : (
          <Stack>
            <Group grow align="flex-start">
              <div>
                <Text size="xs" c="dimmed">
                  Proveedor
                </Text>
                <Text size="sm" fw={500}>
                  {detail.supplierName}
                </Text>
              </div>
              <div>
                <Text size="xs" c="dimmed">
                  Destino
                </Text>
                <Text size="sm" fw={500}>
                  {detail.storeName}
                </Text>
              </div>
              <div>
                <Text size="xs" c="dimmed">
                  Estado
                </Text>
                <Badge variant="light" color={STATUS_COLORS[detail.status]}>
                  {STATUS_LABELS[detail.status]}
                </Badge>
              </div>
            </Group>

            <Group grow align="flex-start">
              <div>
                <Text size="xs" c="dimmed">
                  Fecha de la orden
                </Text>
                <Text size="sm">{formatDate(detail.orderDate)}</Text>
              </div>
              <div>
                <Text size="xs" c="dimmed">
                  Recibida
                </Text>
                <Text size="sm">{formatDate(detail.receivedDate)}</Text>
              </div>
              <div>
                <Text size="xs" c="dimmed">
                  Empleado
                </Text>
                <Text size="sm">{detail.employeeName ?? '—'}</Text>
              </div>
            </Group>

            {detail.notes && (
              <div>
                <Text size="xs" c="dimmed">
                  Notas
                </Text>
                <Text size="sm">{detail.notes}</Text>
              </div>
            )}

            <Table verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>SKU</Table.Th>
                  <Table.Th>Prenda</Table.Th>
                  <Table.Th>Cantidad</Table.Th>
                  <Table.Th>Costo</Table.Th>
                  <Table.Th>Subtotal</Table.Th>
                  <Table.Th>Recibido</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {detail.lines.map((line) => (
                  <Table.Tr key={line.id}>
                    <Table.Td>
                      <Text size="xs">{line.sku}</Text>
                    </Table.Td>
                    <Table.Td>{line.clotheName}</Table.Td>
                    <Table.Td>{line.quantity}</Table.Td>
                    <Table.Td>{formatPrice(line.unitCost)}</Table.Td>
                    <Table.Td>{formatPrice(line.subTotal)}</Table.Td>
                    <Table.Td>{line.receivedQuantity}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>

            <Group justify="space-between">
              <Text size="sm" fw={600}>
                Total {formatPrice(detail.total)}
              </Text>

              <Group gap="xs">
                {(detail.status === 'DRAFT' || detail.status === 'SENT') && (
                  <Button
                    variant="light"
                    color="red"
                    leftSection={<IconBan size={16} />}
                    onClick={() => void handleCancel()}
                    loading={working}
                  >
                    Cancelar orden
                  </Button>
                )}

                {detail.status === 'DRAFT' && (
                  <Button
                    leftSection={<IconSend size={16} />}
                    onClick={() => void handleSend()}
                    loading={working}
                  >
                    Enviar al proveedor
                  </Button>
                )}

                {detail.status === 'SENT' && (
                  <Button
                    leftSection={<IconCheck size={16} />}
                    onClick={() => void handleOpenReceive()}
                    loading={working}
                  >
                    Recibir mercancía
                  </Button>
                )}
              </Group>
            </Group>
          </Stack>
        )}
      </Modal>

      {/* Recepción de la orden: lote, cubículo y cantidad por línea */}
      <Modal
        opened={receiveOpened}
        onClose={closeReceive}
        title={`Recibir orden ${detail?.orderNumber ?? ''}`}
        centered
        size="lg"
      >
        <Stack gap="sm">
          <Text size="xs" c="dimmed">
            Cada línea genera un lote y suma existencias en el cubículo elegido.
          </Text>

          {receiveDrafts.map((draft, index) => (
            <Paper key={draft.detailId} p="sm" radius="md" withBorder>
              <Text size="sm" fw={600}>
                {draft.label}
              </Text>
              <Text size="xs" c="dimmed" mb={6}>
                Pendiente por recibir: {draft.pending}
              </Text>

              <Group grow align="flex-end">
                <TextInput
                  label="Lote"
                  value={draft.batchNumber}
                  onChange={(event) =>
                    updateReceiveDraft(index, { batchNumber: event.currentTarget.value })
                  }
                />
                <Select
                  label="Cubículo"
                  data={cubicleOptions}
                  value={draft.cubicleId || null}
                  onChange={(value) =>
                    updateReceiveDraft(index, { cubicleId: value ?? '' })
                  }
                  searchable
                  allowDeselect={false}
                />
              </Group>

              <Group grow align="flex-end" mt="xs">
                <NumberInput
                  label="Cantidad recibida"
                  min={1}
                  max={draft.pending}
                  value={draft.quantity}
                  onChange={(value) =>
                    updateReceiveDraft(index, {
                      quantity: typeof value === 'number' ? value : Number(value) || 0,
                    })
                  }
                />
                <TextInput
                  type="date"
                  label="Elaboración"
                  value={draft.elaborationDate}
                  onChange={(event) =>
                    updateReceiveDraft(index, { elaborationDate: event.currentTarget.value })
                  }
                />
              </Group>
            </Paper>
          ))}

          <Group justify="flex-end">
            <Button variant="default" onClick={closeReceive}>
              Cancelar
            </Button>
            <Button onClick={() => void handleReceive()} loading={working}>
              Recibir y actualizar stock
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default PurchaseOrders;
