/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE TRASPASOS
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
  Textarea,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconAlertCircle, IconArrowsExchange, IconCheck, IconX } from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import { useAuth } from '../../../hooks/authHook';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { listStores } from '../../../services/adminService';
import {
  listStock,
  listTransfers,
  requestTransfer,
  respondTransfer,
  type TransferBoard,
  type TransferListItem,
} from '../../../services/inventoryService';
import './transfers.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES
   ========================================================================== */

// Borrador del formulario para pedir stock a otra tienda.
interface TransferDraft {
  variantId: string | null;
  fromStoreId: string | null;
  quantity: number;
  note: string;
}

// Estado posible de una solicitud (columna Status de la tabla).
const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
  CANCELLED: 'Cancelada',
};

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'orange',
  APPROVED: 'teal',
  REJECTED: 'red',
  CANCELLED: 'gray',
};

// Solicitud vacía que precarga el formulario.
const emptyDraft: TransferDraft = { variantId: null, fromStoreId: null, quantity: 1, note: '' };

// El backend devuelve las fechas en ISO; la tabla muestra día y hora.
const formatDateTime = (value: string | null) =>
  value ? new Date(value).toLocaleString('es-HN', { dateStyle: 'short', timeStyle: 'short' }) : '—';

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Transfers() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const { hasPermission } = useAuth();
  const canCreate = hasPermission('inventory.create');
  const canUpdate = hasPermission('inventory.update');

  const [board, setBoard] = useState<TransferBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [stores, setStores] = useState<{ value: string; label: string }[]>([]);
  const [variants, setVariants] = useState<{ value: string; label: string }[]>([]);
  const [draft, setDraft] = useState<TransferDraft>(emptyDraft);
  const [requestOpened, { open: openRequest, close: closeRequest }] = useDisclosure(false);
  const [rejectTarget, setRejectTarget] = useState<TransferListItem | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  // Tiendas visibles para la sesión: sirven para elegir la tienda del tablero.
  useEffect(() => {
    void listStores({ page: 1, pageSize: 100 })
      .then((page) =>
        setStores(page.items.map((store) => ({ value: String(store.id), label: store.name })))
      )
      .catch(() => setStores([]));
  }, []);

  // Tablero de la tienda seleccionada (sin selección usa la del token).
  const loadBoard = useCallback(async () => {
    try {
      setError(null);
      const data = await listTransfers(storeId === null ? undefined : Number(storeId));
      setBoard(data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el tablero.');
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  // Variantes disponibles en la tienda del tablero, para el formulario.
  useEffect(() => {
    const currentStoreId = board?.storeId;
    if (currentStoreId === undefined) return;

    void listStock({ storeId: currentStoreId, page: 1, pageSize: 200 })
      .then((page) =>
        setVariants(
          page.items.map((item) => ({
            value: String(item.clotheVariantId),
            label: `${item.clotheName} · ${item.sizeName} / ${item.colorName} (${item.totalQuantity} u.)`,
          }))
        )
      )
      .catch(() => setVariants([]));
  }, [board?.storeId]);

  // Tiendas de origen posibles: todas menos la propia.
  const originStores = useMemo(
    () => stores.filter((store) => store.value !== String(board?.storeId ?? '')),
    [stores, board?.storeId]
  );

  // Una solicitud está pendiente mientras no tenga respuesta.
  const pendingIncoming = board?.incoming.filter((row) => row.status === 'PENDING').length ?? 0;
  const pendingOutgoing = board?.outgoing.filter((row) => row.status === 'PENDING').length ?? 0;

  // Abre el formulario de solicitud con los datos vacíos.
  const handleOpenRequest = () => {
    setDraft(emptyDraft);
    openRequest();
  };

  // Registra la solicitud; queda pendiente hasta que la tienda de origen responda.
  const handleRequest = async () => {
    if (!board || saving) return;
    if (draft.variantId === null || draft.fromStoreId === null || draft.quantity <= 0) return;

    setSaving(true);
    setError(null);
    try {
      await requestTransfer({
        clotheVariantId: Number(draft.variantId),
        fromStoreId: Number(draft.fromStoreId),
        toStoreId: board.storeId,
        quantity: draft.quantity,
        note: draft.note.trim() || null,
      });

      closeRequest();
      await loadBoard();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo registrar la solicitud.');
    } finally {
      setSaving(false);
    }
  };

  // Aprueba la solicitud: el backend mueve el stock entre las dos tiendas.
  const handleApprove = async (row: TransferListItem) => {
    setError(null);
    try {
      await respondTransfer(row.id, { accept: true, note: null });
      await loadBoard();
    } catch (responseError) {
      setError(
        responseError instanceof Error ? responseError.message : 'No se pudo aprobar la solicitud.'
      );
    }
  };

  // Rechaza la solicitud con el motivo que escribió el jefe de tienda.
  const handleReject = async () => {
    if (!rejectTarget || saving) return;

    setSaving(true);
    setError(null);
    try {
      await respondTransfer(rejectTarget.id, {
        accept: false,
        note: rejectNote.trim() || null,
      });
      setRejectTarget(null);
      setRejectNote('');
      await loadBoard();
    } catch (responseError) {
      setError(
        responseError instanceof Error ? responseError.message : 'No se pudo rechazar la solicitud.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="transfersPage">
      {/* Encabezado de la página */}
      <header className="transfersPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Inventario
          </Text>
          <Title order={3}>Traspasos</Title>
          <Text size="sm" c="dimmed">
            Pide stock a otra tienda y responde las solicitudes que llegan a la tuya.
          </Text>
        </div>
        <Group gap="sm">
          {stores.length > 1 && (
            <Select
              placeholder="Todas las tiendas"
              data={stores}
              value={storeId}
              onChange={setStoreId}
              clearable
              w={220}
              aria-label="Tienda del tablero"
            />
          )}
          {canCreate && (
            <Button
              leftSection={<IconArrowsExchange size={16} />}
              onClick={handleOpenRequest}
              disabled={!board}
            >
              Pedir a otra tienda
            </Button>
          )}
        </Group>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Indicadores rápidos */}
      <div className="transfersStats">
        <Paper className="transfersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Tienda
          </Text>
          <Text fw={700} size="lg">
            {board?.storeName ?? '—'}
          </Text>
        </Paper>
        <Paper className="transfersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Por responder
          </Text>
          <Text fw={700} size="lg" c="orange">
            {pendingIncoming}
          </Text>
        </Paper>
        <Paper className="transfersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Esperando respuesta
          </Text>
          <Text fw={700} size="lg" c="blue">
            {pendingOutgoing}
          </Text>
        </Paper>
      </div>

      {/* Solicitudes hechas a otras tiendas */}
      <Paper p="md" radius="md" withBorder>
        <Text fw={600} mb="xs">
          Solicitudes a otras tiendas
        </Text>
        <div className="transfersTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Número</Table.Th>
                <Table.Th>Prenda</Table.Th>
                <Table.Th>Cantidad</Table.Th>
                <Table.Th>Tienda de origen</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th>Solicitada</Table.Th>
                <Table.Th>Respuesta</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {board?.outgoing.map((row) => (
                <Table.Tr key={row.id}>
                  <Table.Td>{row.requestNumber}</Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {row.clotheName}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {row.sizeName} / {row.colorName} · {row.sku}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.quantity}</Table.Td>
                  <Table.Td>{row.fromStoreName}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={STATUS_COLORS[row.status] ?? 'gray'}>
                      {STATUS_LABELS[row.status] ?? row.status}
                    </Badge>
                  </Table.Td>
                  <Table.Td>{formatDateTime(row.requestedAt)}</Table.Td>
                  <Table.Td>{row.responseNote || formatDateTime(row.respondedAt)}</Table.Td>
                </Table.Tr>
              ))}
              {(board?.outgoing.length ?? 0) === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={7}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      Todavía no pediste stock a otras tiendas.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Solicitudes que otras tiendas hicieron a esta tienda */}
      <Paper p="md" radius="md" withBorder>
        <Text fw={600} mb="xs">
          Solicitudes recibidas
        </Text>
        <div className="transfersTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Número</Table.Th>
                <Table.Th>Prenda</Table.Th>
                <Table.Th>Cantidad</Table.Th>
                <Table.Th>Tienda solicitante</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th>Solicitada</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {board?.incoming.map((row) => (
                <Table.Tr key={row.id}>
                  <Table.Td>{row.requestNumber}</Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {row.clotheName}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {row.sizeName} / {row.colorName} · {row.sku}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.quantity}</Table.Td>
                  <Table.Td>{row.toStoreName}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={STATUS_COLORS[row.status] ?? 'gray'}>
                      {STATUS_LABELS[row.status] ?? row.status}
                    </Badge>
                  </Table.Td>
                  <Table.Td>{formatDateTime(row.requestedAt)}</Table.Td>
                  <Table.Td>
                    {row.status === 'PENDING' && (
                      <Group gap={4} justify="flex-end" wrap="nowrap">
                        {canUpdate && (
                          <>
                            <Button
                              size="compact-sm"
                              variant="light"
                              color="teal"
                              leftSection={<IconCheck size={14} />}
                              onClick={() => void handleApprove(row)}
                            >
                              Aprobar
                            </Button>
                            <Button
                              size="compact-sm"
                              variant="light"
                              color="red"
                              leftSection={<IconX size={14} />}
                              onClick={() => {
                                setRejectTarget(row);
                                setRejectNote('');
                              }}
                            >
                              Rechazar
                            </Button>
                          </>
                        )}
                      </Group>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
              {(board?.incoming.length ?? 0) === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={7}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay solicitudes de otras tiendas.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario para pedir stock a otra tienda */}
      <Modal opened={requestOpened} onClose={closeRequest} title="Pedir stock a otra tienda" centered>
        <Stack gap="sm">
          <Select
            label="Prenda de tu tienda"
            placeholder="Selecciona la variante"
            data={variants}
            value={draft.variantId}
            onChange={(value) => setDraft((current) => ({ ...current, variantId: value }))}
            searchable
            nothingFoundMessage="Sin stock en esta tienda"
          />
          <Select
            label="Tienda de origen"
            placeholder="¿Quién entrega el stock?"
            data={originStores}
            value={draft.fromStoreId}
            onChange={(value) => setDraft((current) => ({ ...current, fromStoreId: value }))}
            searchable
          />
          <NumberInput
            label="Cantidad"
            min={1}
            value={draft.quantity}
            onChange={(value) =>
              setDraft((current) => ({
                ...current,
                quantity: typeof value === 'number' ? value : Number(value) || 1,
              }))
            }
          />
          <Textarea
            label="Nota"
            autosize
            minRows={2}
            placeholder="Motivo de la solicitud"
            value={draft.note}
            onChange={(event) => setDraft((current) => ({ ...current, note: event.currentTarget.value }))}
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeRequest}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handleRequest()}
              loading={saving}
              disabled={draft.variantId === null || draft.fromStoreId === null || draft.quantity <= 0}
            >
              Enviar solicitud
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Motivo del rechazo */}
      <Modal
        opened={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        title={`Rechazar ${rejectTarget?.requestNumber ?? ''}`}
        centered
      >
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            El motivo se guarda con la solicitud y lo ve la tienda que la pidió.
          </Text>
          <Textarea
            label="Motivo"
            autosize
            minRows={2}
            value={rejectNote}
            onChange={(event) => setRejectNote(event.currentTarget.value)}
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={() => setRejectTarget(null)}>
              Cancelar
            </Button>
            <Button color="red" onClick={() => void handleReject()} loading={saving}>
              Rechazar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Transfers;
