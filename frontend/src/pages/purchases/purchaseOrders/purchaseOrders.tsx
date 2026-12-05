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
  IconBan,
  IconEye,
  IconSearch,
  IconSend,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { formatPrice } from '../../../utils/formatoPrecio';
import { listStores } from '../../../services/adminService';
import {
  cancelPurchaseOrder,
  getPurchaseOrder,
  listPurchaseOrders,
  sendPurchaseOrder,
  type PurchaseOrderDetail,
  type PurchaseOrderListItem,
  type PurchaseOrderStatus,
} from '../../../services/purchasesService';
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

  // detalle de la orden abierta
  const [detailOpened, { open: openDetail, close: closeDetail }] = useDisclosure(false);
  const [detail, setDetail] = useState<PurchaseOrderDetail | null>(null);
  const [working, setWorking] = useState(false);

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
              </Group>
            </Group>
          </Stack>
        )}
      </Modal>
    </section>
  );
}

export default PurchaseOrders;
