import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Divider,
  Drawer,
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
import { notifications } from '@mantine/notifications';
import {
  IconAlertCircle,
  IconCash,
  IconCheck,
  IconHistory,
  IconPlus,
  IconReceipt,
  IconSearch,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import { useViewportType } from '../../hooks/useViewportType';
import { formatPrice } from '../../utils/formatoPrecio';
import { listStores } from '../../services/adminService';
import {
  closeShift,
  getCurrentShift,
  listBills,
  listRegisters,
  openShift,
  searchCustomers,
  searchProducts,
  type CashRegister,
  type PosCustomer,
  type PosProduct,
  type PosReceipt,
  type ShiftSummary,
} from '../../services/posService';
import './posTerminal.css';

/* ==========================================================================
   TIPOS DE LA VENTA EN CURSO
   El cobro no está conectado: falta el endpoint que liste los métodos de pago
   (el backend exige PaymentMethodId), así que la venta se arma pero no se cierra.
=========================================================================== */

interface SaleItem {
  variantId: number;
  sku: string;
  name: string;
  size: string;
  color: string;
  price: number;
  qty: number;
}

// Mensaje legible de cualquier error del cliente HTTP.
const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error && error.message.trim() ? error.message : fallback;

// Fecha y hora cortas para el historial.
const formatDateTime = (value: string) => {
  const date = new Date(value);
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()} ${date
    .getHours()
    .toString()
    .padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
};

function PosTerminal() {
  const viewport = useViewportType();
  const isCompact = viewport === 'mobile' || viewport === 'tablet';

  // tienda activa del POS (el backend la resuelve del token si no se envía)
  const [stores, setStores] = useState<{ value: string; label: string }[]>([]);
  const [storeId, setStoreId] = useState<string | null>(null);

  // turno de caja
  const [shift, setShift] = useState<ShiftSummary | null>(null);
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [shiftError, setShiftError] = useState<string | null>(null);
  // el turno exige que la sesión tenga empleado; el admin no lo tiene
  const [shiftBlocked, setShiftBlocked] = useState<string | null>(null);
  const [workingShift, setWorkingShift] = useState(false);

  // búsqueda de productos
  const [productQuery, setProductQuery] = useState('');
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [searching, setSearching] = useState(false);

  // búsqueda de clientes
  const [customerQuery, setCustomerQuery] = useState('');
  const [customers, setCustomers] = useState<PosCustomer[]>([]);
  const [customer, setCustomer] = useState<PosCustomer | null>(null);

  // venta en curso
  const [items, setItems] = useState<SaleItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // historial de facturas
  const [bills, setBills] = useState<PosReceipt[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [shiftModalOpened, { open: openShiftModal, close: closeShiftModal }] =
    useDisclosure(false);
  const [historyOpened, { open: openHistory, close: closeHistory }] = useDisclosure(false);
  const [mobileTicketOpened, { open: openMobileTicket, close: closeMobileTicket }] =
    useDisclosure(false);

  // monto con el que se abre o cierra la caja
  const [cashAmount, setCashAmount] = useState(0);
  const [pickedRegister, setPickedRegister] = useState<string | null>(null);

  const storeParam = storeId ? Number(storeId) : undefined;

  // productos de la tienda: se piden al abrir y con cada búsqueda
  const loadProducts = useCallback(
    async (term: string) => {
      setSearching(true);
      try {
        setProducts(await searchProducts(term, storeParam));
      } catch (error: unknown) {
        setNotice(messageOf(error, 'No se pudieron buscar productos.'));
      } finally {
        setSearching(false);
      }
    },
    [storeParam]
  );

  // tiendas (solo si el rol puede listarlas), cajas y turno actual
  useEffect(() => {
    let cancelled = false;

    listStores({ page: 1, pageSize: 100 })
      .then((page) => {
        if (cancelled) return;
        setStores(page.items.map((store) => ({ value: String(store.id), label: store.name })));
      })
      .catch(() => {
        // sin permiso de administración el POS usa la tienda del token
      });

    listRegisters()
      .then((rows) => {
        if (!cancelled) setRegisters(rows);
      })
      .catch(() => {
        // las cajas se piden al abrir el turno si aquí falla
      });

    getCurrentShift()
      .then((current) => {
        if (!cancelled) setShift(current);
      })
      .catch((error: unknown) => {
        // el backend pide el claim employeeId para consultar el turno
        if (!cancelled) setShiftBlocked(messageOf(error, 'No se pudo consultar el turno.'));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // al cambiar de tienda se refrescan los productos
  useEffect(() => {
    let cancelled = false;

    searchProducts('', storeParam)
      .then((rows) => {
        if (!cancelled) {
          setProducts(rows);
          setNotice(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setNotice(messageOf(error, 'No se pudieron cargar los productos.'));
      });

    return () => {
      cancelled = true;
    };
  }, [storeParam]);

  // clientes que coinciden con lo escrito
  const runCustomerSearch = async () => {
    try {
      setCustomers(await searchCustomers(customerQuery.trim()));
    } catch (error: unknown) {
      setNotice(messageOf(error, 'No se pudieron buscar clientes.'));
    }
  };

  // agrega la variante a la venta (suma si ya está)
  const handleAddProduct = (product: PosProduct) => {
    setNotice(null);

    setItems((current) => {
      const found = current.find((row) => row.variantId === product.clotheVariantId);

      if (found) {
        if (found.qty >= product.availableStock) return current;
        return current.map((row) =>
          row.variantId === product.clotheVariantId ? { ...row, qty: row.qty + 1 } : row
        );
      }

      if (product.availableStock < 1) return current;

      return [
        ...current,
        {
          variantId: product.clotheVariantId,
          sku: product.sku,
          name: product.clotheName,
          size: product.sizeName ?? '—',
          color: product.colorName ?? '—',
          price: product.unitPrice,
          qty: 1,
        },
      ];
    });
  };

  const handleRemoveRow = (variantId: number) => {
    setItems((current) => current.filter((row) => row.variantId !== variantId));
  };

  const handleNewSale = () => {
    setItems([]);
    setCustomer(null);
    setNotice(null);
  };

  const subtotal = useMemo(
    () => items.reduce((sum, row) => sum + row.price * row.qty, 0),
    [items]
  );

  // abre el turno con la caja elegida y el monto inicial
  const handleOpenShift = async () => {
    if (!pickedRegister) return;

    setWorkingShift(true);
    setShiftError(null);

    try {
      const opened = await openShift({
        cashRegisterId: Number(pickedRegister),
        openingAmount: cashAmount,
      });
      setShift(opened);
      closeShiftModal();
      notifications.show({
        title: 'Turno abierto',
        message: `${opened.cashRegisterName} · ${formatPrice(opened.openingAmount)}`,
        color: 'teal',
        icon: <IconCheck size={16} />,
      });
    } catch (error: unknown) {
      setShiftError(messageOf(error, 'No se pudo abrir el turno.'));
    } finally {
      setWorkingShift(false);
    }
  };

  // cierra el turno abierto con el efectivo contado
  const handleCloseShift = async () => {
    if (!shift) return;

    setWorkingShift(true);
    setShiftError(null);

    try {
      const closed = await closeShift(shift.cashShiftId, { closingAmount: cashAmount });
      setShift(null);
      closeShiftModal();
      notifications.show({
        title: 'Turno cerrado',
        message: `Efectivo esperado ${formatPrice(closed.expectedCash)} · diferencia ${
          closed.cashDifference === null ? '—' : formatPrice(closed.cashDifference)
        }`,
        color: 'dark',
      });
    } catch (error: unknown) {
      setShiftError(messageOf(error, 'No se pudo cerrar el turno.'));
    } finally {
      setWorkingShift(false);
    }
  };

  // historial de facturas de la tienda
  const loadBills = async () => {
    setHistoryError(null);

    try {
      setBills(await listBills(storeParam));
    } catch (error: unknown) {
      setHistoryError(messageOf(error, 'No se pudo cargar el historial.'));
    }
  };

  const leftTicketColumn = (
    <div className="pedestalPosLeftPanel">
      {/* Buscador de Cliente y Producto */}
      <div className="pedestalPosSearchRow">
        <TextInput
          aria-label="Buscar cliente"
          placeholder="Cliente: documento, nombre o correo"
          leftSection={<IconUser size={16} />}
          value={customerQuery}
          onChange={(event) => setCustomerQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void runCustomerSearch();
          }}
          rightSection={
            <ActionIcon variant="subtle" aria-label="Buscar cliente" onClick={() => void runCustomerSearch()}>
              <IconSearch size={16} />
            </ActionIcon>
          }
          className="pedestalPosCustomerSelect"
        />

        <TextInput
          placeholder="Buscar producto o código"
          leftSection={<IconSearch size={16} />}
          value={productQuery}
          onChange={(event) => setProductQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void loadProducts(productQuery);
          }}
          rightSection={
            <ActionIcon
              variant="subtle"
              aria-label="Buscar producto"
              loading={searching}
              onClick={() => void loadProducts(productQuery)}
            >
              <IconSearch size={16} />
            </ActionIcon>
          }
          className="pedestalPosProductSearch"
        />
      </div>

      {/* Cliente elegido, con los datos que devuelve el backend */}
      <div className="pedestalPosCustomerCard">
        <div className="pedestalPosCustomerTop">
          <div className="pedestalPosAvatar">
            <IconUser size={26} stroke={1.6} />
          </div>
          <div>
            <Title order={4} className="pedestalPosCustomerName">
              {customer?.fullName ?? 'Consumidor final'}
            </Title>
            <Text size="xs" c="dimmed">
              {customer ? (customer.documentId ?? 'Sin documento') : 'Sin cliente asociado'}
            </Text>
          </div>
        </div>

        <div className="pedestalPosCustomerStats">
          <div>
            <Text size="10px" fw={700} c="dimmed" className="pedestalPosStatLabel">
              CORREO
            </Text>
            <Text fw={700} size="xs">
              {customer?.email ?? '—'}
            </Text>
          </div>
          <div>
            <Text size="10px" fw={700} c="dimmed" className="pedestalPosStatLabel">
              TELÉFONO
            </Text>
            <Text fw={700} size="xs">
              {customer?.phone ?? '—'}
            </Text>
          </div>
          <div>
            <Text size="10px" fw={700} c="dimmed" className="pedestalPosStatLabel">
              RESULTADOS
            </Text>
            <Text fw={700} size="xs">
              {customers.length}
            </Text>
          </div>
        </div>

        <Select
          aria-label="Elegir cliente de los resultados"
          placeholder="Elige un cliente de la búsqueda"
          data={customers.map((row) => ({
            value: String(row.personId),
            label: `${row.fullName}${row.documentId ? ` · ${row.documentId}` : ''}`,
          }))}
          value={customer ? String(customer.personId) : null}
          onChange={(value) =>
            setCustomer(customers.find((row) => String(row.personId) === value) ?? null)
          }
          searchable
          clearable
        />
      </div>

      {notice && (
        <Text size="xs" c="red" mb={6} role="alert">
          {notice}
        </Text>
      )}

      {/* Tabla de artículos en la venta */}
      <div className="pedestalPosLinesWrapper">
        <Table verticalSpacing="xs" highlightOnHover className="pedestalPosLinesTable">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Prenda</Table.Th>
              <Table.Th>SKU</Table.Th>
              <Table.Th ta="center">Cant.</Table.Th>
              <Table.Th ta="right">Precio</Table.Th>
              <Table.Th w={32} />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={5}>
                  <Text size="xs" c="dimmed" ta="center" py="lg">
                    Sin prendas en la orden actual
                  </Text>
                </Table.Td>
              </Table.Tr>
            ) : (
              items.map((row) => (
                <Table.Tr key={row.variantId}>
                  <Table.Td>
                    <Text size="xs" fw={600} lineClamp={1}>
                      {row.name}
                    </Text>
                    <Text size="10px" c="dimmed">
                      {row.size} · {row.color}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Text size="xs" c="dimmed">
                      {row.sku}
                    </Text>
                  </Table.Td>
                  <Table.Td ta="center">
                    <Text size="xs" fw={600}>
                      {row.qty}
                    </Text>
                  </Table.Td>
                  <Table.Td ta="right">
                    <Text size="xs" fw={700}>
                      {formatPrice(row.price * row.qty)}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <ActionIcon
                      size="xs"
                      variant="subtle"
                      color="red"
                      aria-label={`Quitar ${row.sku}`}
                      onClick={() => handleRemoveRow(row.variantId)}
                    >
                      <IconTrash size={13} />
                    </ActionIcon>
                  </Table.Td>
                </Table.Tr>
              ))
            )}
          </Table.Tbody>
        </Table>
      </div>

      {/* Totales inferiores */}
      <div className="pedestalPosSummaryBox">
        <Group justify="space-between" align="baseline">
          <Text fw={800} size="lg" className="pedestalPosTotalHeading">
            SUBTOTAL
          </Text>
          <Text fw={800} size="xl" className="pedestalPosTotalValue">
            {formatPrice(subtotal)}
          </Text>
        </Group>

        <Text size="xs" c="dimmed" mt={6}>
          El impuesto, los descuentos y el cupón los calcula el servidor al cobrar.
        </Text>
      </div>
    </div>
  );

  const rightPadColumn = (
    <div className="pedestalPosRightPanel">
      {/* Cuadrícula de variantes con existencia */}
      <div className="pedestalPosQuickGrid">
        {products.length === 0 ? (
          <Text size="xs" c="dimmed" py="lg">
            {searching ? 'Buscando prendas…' : 'No hay prendas para esta búsqueda.'}
          </Text>
        ) : (
          products.slice(0, 24).map((product) => (
            <button
              key={product.clotheVariantId}
              type="button"
              onClick={() => handleAddProduct(product)}
              className="pedestalPosProductTile"
              title={`${product.clotheName} · ${product.sizeName ?? ''} ${
                product.colorName ?? ''
              } · stock ${product.availableStock}`}
              disabled={product.availableStock < 1}
            >
              <span className="pedestalPosProductImg">
                {product.clotheName.slice(0, 2).toUpperCase()}
              </span>
              <span className="pedestalPosProductPriceTag">{formatPrice(product.unitPrice)}</span>
            </button>
          ))
        )}
      </div>

      {/* Botonera operativa */}
      <div className="pedestalPosActionsGrid">
        <button type="button" className="pedestalPosActionTile" onClick={handleNewSale}>
          <IconPlus size={18} />
          <span>Nueva venta</span>
        </button>

        <button
          type="button"
          className="pedestalPosActionTile"
          onClick={() => {
            if (shiftBlocked) {
              setNotice(shiftBlocked);
              return;
            }

            setCashAmount(0);
            setPickedRegister(shift ? String(shift.cashRegisterId) : null);
            setShiftError(null);
            openShiftModal();
          }}
        >
          <IconCash size={18} />
          <span>{shift ? 'Cerrar turno' : 'Abrir turno'}</span>
        </button>

        <button
          type="button"
          className="pedestalPosActionTile"
          onClick={() => {
            void loadBills();
            openHistory();
          }}
        >
          <IconHistory size={18} />
          <span>Historial</span>
        </button>

        <button
          type="button"
          className="pedestalPosActionTile"
          onClick={() => setNotice('El cobro espera el endpoint que liste los métodos de pago.')}
        >
          <IconReceipt size={18} />
          <span>Cobro</span>
        </button>
      </div>

      {/* Barra inferior: limpiar venta + pagar (pendiente) */}
      <div className="pedestalPosBottomBar">
        <button type="button" onClick={handleNewSale} className="pedestalPosCancelSaleBtn">
          <IconTrash size={18} />
          <span>VENTA</span>
        </button>

        <button
          type="button"
          disabled={items.length === 0}
          onClick={() => setNotice('El cobro espera el endpoint que liste los métodos de pago.')}
          className="pedestalPosPaySaleBtn"
        >
          COBRAR · {formatPrice(subtotal)}
        </button>
      </div>
    </div>
  );

  return (
    <section className={`pedestalPosTerminalSection pedestalPosTerminalSection--${viewport}`}>
      {/* Barra superior oscura estilo POS */}
      <header className="pedestalPosTopHeader">
        <Group gap="sm">
          <Text fw={800} size="md" className="pedestalPosBrandMark">
            ECLOSET POS
          </Text>

          {stores.length > 0 ? (
            <Select
              aria-label="Tienda del POS"
              data={stores}
              value={storeId}
              onChange={(value) => setStoreId(value)}
              placeholder="Tienda del token"
              size="xs"
              w={220}
              clearable
            />
          ) : (
            <Text size="xs" className="pedestalPosBranchSub">
              PEDESTAL · Tienda de la sesión
            </Text>
          )}

          <Badge variant="outline" color={shift ? 'teal' : 'gray'} size="sm">
            {shift
              ? `Turno ${shift.cashRegisterName}`
              : shiftBlocked
                ? 'Turno: requiere empleado'
                : 'Sin turno abierto'}
          </Badge>
        </Group>

        <Group gap="xs">
          {isCompact && (
            <Button
              size="xs"
              variant="white"
              color="dark"
              leftSection={<IconReceipt size={15} />}
              onClick={openMobileTicket}
            >
              Orden ({items.reduce((acc, row) => acc + row.qty, 0)})
            </Button>
          )}
        </Group>
      </header>

      <div className="pedestalPosMainSplit">
        {!isCompact && leftTicketColumn}
        {rightPadColumn}
      </div>

      {isCompact && (
        <Drawer
          opened={mobileTicketOpened}
          onClose={closeMobileTicket}
          title="Orden y Cliente"
          position="left"
          size="90%"
        >
          {leftTicketColumn}
        </Drawer>
      )}

      {/* Abrir o cerrar el turno de caja */}
      <Modal
        opened={shiftModalOpened}
        onClose={closeShiftModal}
        title={shift ? 'Cerrar turno' : 'Abrir turno'}
        centered
      >
        <Stack gap="md">
          {shiftError && (
            <Alert color="red" icon={<IconAlertCircle size={16} />}>
              {shiftError}
            </Alert>
          )}

          {shift ? (
            <Stack gap={4}>
              <Text size="sm">
                Caja <strong>{shift.cashRegisterName}</strong>
              </Text>
              <Text size="xs" c="dimmed">
                Abierto {formatDateTime(shift.openedAt)} por {shift.employeeName}
              </Text>
              <Text size="xs" c="dimmed">
                Efectivo esperado {formatPrice(shift.expectedCash)} · tarjeta{' '}
                {formatPrice(shift.cardSales)}
              </Text>
            </Stack>
          ) : (
            <Select
              label="Caja"
              placeholder="Elige la caja"
              data={registers.map((register) => ({
                value: String(register.id),
                label: register.name,
              }))}
              value={pickedRegister}
              onChange={setPickedRegister}
            />
          )}

          <NumberInput
            label={shift ? 'Efectivo contado al cerrar' : 'Fondo inicial'}
            min={0}
            decimalScale={2}
            value={cashAmount}
            onChange={(value) => setCashAmount(typeof value === 'number' ? value : 0)}
          />

          <Group justify="flex-end">
            <Button variant="default" onClick={closeShiftModal}>
              Cancelar
            </Button>
            <Button
              onClick={() => void (shift ? handleCloseShift() : handleOpenShift())}
              loading={workingShift}
              disabled={!shift && !pickedRegister}
            >
              {shift ? 'Cerrar turno' : 'Abrir turno'}
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Historial de facturas de la tienda */}
      <Modal opened={historyOpened} onClose={closeHistory} title="Historial de facturas" size="xl" centered>
        {historyError && (
          <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
            {historyError}
          </Alert>
        )}

        <Table verticalSpacing="xs" highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Factura</Table.Th>
              <Table.Th>Cliente</Table.Th>
              <Table.Th>Fecha</Table.Th>
              <Table.Th>Estado</Table.Th>
              <Table.Th ta="right">Total</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {bills.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={5}>
                  <Text size="sm" c="dimmed" ta="center" py="md">
                    Todavía no hay facturas en esta tienda.
                  </Text>
                </Table.Td>
              </Table.Tr>
            ) : (
              bills.map((bill) => (
                <Table.Tr key={bill.billId}>
                  <Table.Td>
                    <Text size="xs" fw={600}>
                      {bill.billCode}
                    </Text>
                  </Table.Td>
                  <Table.Td>{bill.customerName}</Table.Td>
                  <Table.Td>
                    <Text size="xs">{formatDateTime(bill.registrationDate)}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={bill.status === 'PAID' ? 'teal' : 'gray'}>
                      {bill.status}
                    </Badge>
                  </Table.Td>
                  <Table.Td ta="right">{formatPrice(bill.total)}</Table.Td>
                </Table.Tr>
              ))
            )}
          </Table.Tbody>
        </Table>
      </Modal>

      {/* Aviso del cobro pendiente */}
      <Paper p="xs" radius="sm" withBorder style={{ margin: '0 12px 12px' }}>
        <Divider mb={6} />
        <Text size="xs" c="dimmed">
          Cobro pendiente: el backend exige <code>PaymentMethodId</code> y no hay endpoint que
          liste los métodos de pago. La venta se arma y el turno se controla; cobrar queda para
          cuando exista ese listado.
        </Text>
      </Paper>
    </section>
  );
}

export default PosTerminal;
