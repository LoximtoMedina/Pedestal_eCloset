import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconHeadset,
} from "@tabler/icons-react";
import {
  cancelOrder,
  getOrder,
  listOrders,
  type OrderDetail,
  type OrderListItem,
} from "../../../services/userService";
import { formatPrice } from "../../../utils/formatoPrecio";
import "./myOrders.css";
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { usePageLoading } from '../../../hooks/usePageLoading';

/* ===================================
   ESTADOS DEL PEDIDO
   El backend no manda un estado único de "seguimiento": se combina el estado
   de la factura (PENDING, PAID, CANCELLED) con el del envío (PREPARING,
   SHIPPED, DELIVERED, RETURNED).
=================================== */

type OrderStatus = "preparing" | "shipping" | "delivered" | "canceled";

/** Texto de cada estado, para la etiqueta de color. */
const STATUS_LABELS: Record<OrderStatus, string> = {
  preparing: "En preparación",
  shipping: "En camino",
  delivered: "Entregado",
  canceled: "Cancelado",
};

/** Pasos del seguimiento de un pedido, en orden. */
const ORDER_STEPS = ["Pedido realizado", "En preparación", "En camino", "Entregado"];

/** En qué paso va cada estado (el cancelado no avanza). */
const STATUS_STEP: Record<OrderStatus, number> = {
  preparing: 2,
  shipping: 3,
  delivered: 4,
  canceled: 0,
};

/** Nombre legible del estado del envío que devuelve el backend. */
const SHIPMENT_LABELS: Record<string, string> = {
  PREPARING: "En preparación",
  SHIPPED: "En camino",
  DELIVERED: "Entregado",
  RETURNED: "Devuelto",
};

/** Pestañas de filtro de arriba. */
const FILTERS: { key: "all" | OrderStatus; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "preparing", label: "En preparación" },
  { key: "shipping", label: "En camino" },
  { key: "delivered", label: "Entregado" },
  { key: "canceled", label: "Cancelado" },
];

type SortOrder = "newest" | "oldest" | "total-desc" | "total-asc";

/**
 * Estado visible del pedido: la factura cancelada gana, luego manda el envío.
 * Un pedido pagado sin envío todavía está "en preparación".
 */
const statusOf = (order: OrderListItem): OrderStatus => {
  const bill = order.status.toUpperCase();
  const shipment = order.shipmentStatus?.toUpperCase() ?? "";

  if (bill === "CANCELLED" || shipment === "RETURNED") return "canceled";
  if (shipment === "DELIVERED") return "delivered";
  if (shipment === "SHIPPED") return "shipping";

  return "preparing";
};

/* ===================================
   AYUDAS
=================================== */

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** Convierte la fecha ISO del backend en "15 de marzo de 2026". */
const formatDate = (isoDate: string) => {
  const date = new Date(isoDate);
  return `${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
};

/** Fecha corta para las notas del envío. */
const formatShortDate = (isoDate: string) => {
  const date = new Date(isoDate);
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
};

/* ===================================
   TARJETA DE UN PEDIDO
=================================== */

function OrderCard({ order, onChanged }: { order: OrderListItem; onChanged: () => void }) {
  const status = statusOf(order);
  const currentStep = STATUS_STEP[status];

  // el detalle se pide al backend la primera vez que se abre
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const handleCancel = async () => {
    if (cancelling) return;
    if (!window.confirm("¿Cancelar este pedido? El stock se repondrá automáticamente.")) return;

    setCancelling(true);
    setDetailError(null);
    try {
      await cancelOrder(order.billId);
      onChanged();
    } catch (caught) {
      setDetailError(
        caught instanceof Error ? caught.message : "No se pudo cancelar el pedido."
      );
    } finally {
      setCancelling(false);
    }
  };

  const toggleDetail = async () => {
    const next = !showDetail;
    setShowDetail(next);

    if (!next || detail || loadingDetail) return;

    setLoadingDetail(true);
    setDetailError(null);

    try {
      setDetail(await getOrder(order.billId));
    } catch (caught: unknown) {
      setDetailError(
        caught instanceof Error ? caught.message : "No se pudo cargar el detalle del pedido."
      );
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <article className="order-card">
      {/* fila de arriba: número y fecha del pedido, y el enlace al detalle */}
      <div className="order-card__head">
        <div>
          <h2 className="order-card__code">Pedido #{order.billCode}</h2>
          <p className="order-card__date">{formatDate(order.registrationDate)}</p>
        </div>

        {/* abre o cierra el detalle de los productos del pedido */}
        <button
          type="button"
          className="order-card__link"
          aria-expanded={showDetail}
          onClick={() => void toggleDetail()}
        >
          {showDetail ? "Ocultar detalles" : "Ver detalles"}
          <IconArrowRight size={16} stroke={1.8} />
        </button>
      </div>

      {/* fila principal: cuántos productos, total y estado del pedido */}
      <div className="order-card__body">
        <div className="order-card__info">
          <p>
            {order.itemCount} {order.itemCount === 1 ? "producto" : "productos"}
          </p>
          <p className="order-card__total">{formatPrice(order.total)}</p>
        </div>

        {/* etiqueta de estado y su detalle */}
        <div className="order-card__status">
          <span className={`status-pill status-pill--${status}`}>{STATUS_LABELS[status]}</span>

          {status === "preparing" && (
            <button
              type="button"
              className="order-card__link"
              disabled={cancelling}
              onClick={() => void handleCancel()}
            >
              {cancelling ? "Cancelando…" : "Cancelar pedido"}
            </button>
          )}

          {/* pedido en camino: línea de seguimiento con los cuatro pasos */}
          {status === "shipping" && (
            <ol className="order-track" aria-label="Seguimiento del pedido">
              {ORDER_STEPS.map((stepName, index) => {
                const position = index + 1;
                const state =
                  position < currentStep
                    ? "done"
                    : position === currentStep
                      ? "current"
                      : "pending";

                return (
                  <li key={stepName} className={`order-track__item is-${state}`}>
                    <span className="order-track__dot">
                      {state === "done" ? <IconCheck size={9} stroke={3} /> : null}
                    </span>
                    <span className="order-track__label">{stepName}</span>
                  </li>
                );
              })}
            </ol>
          )}

          {/* datos reales del envío, cuando el backend los tiene */}
          {detail?.shipment && (
            <p className="order-card__note">
              {SHIPMENT_LABELS[detail.shipment.status] ?? detail.shipment.status}
              {detail.shipment.deliveredDate
                ? ` · ${formatShortDate(detail.shipment.deliveredDate)}`
                : detail.shipment.shippedDate
                  ? ` · salió el ${formatShortDate(detail.shipment.shippedDate)}`
                  : ""}
            </p>
          )}

          {/* pedido cancelado: solo se avisa el estado real de la factura */}
          {status === "canceled" && (
            <div className="order-card__canceled">
              <p>Este pedido fue cancelado. No se cobró ningún monto pendiente.</p>
            </div>
          )}
        </div>
      </div>

      {/* detalle del pedido: líneas, totales, pago y envío */}
      {showDetail && (
        <div className="order-detail">
          <h3 className="order-detail__title">Productos del pedido</h3>

          {loadingDetail && <p className="order-card__note">Cargando detalle…</p>}

          {detailError && (
            <p className="order-card__note" role="alert">
              {detailError}
            </p>
          )}

          {detail && (
            <>
              <ul className="order-detail__lines">
                {detail.lines.map((line) => (
                  <li className="order-detail__line" key={line.clotheVariantId}>
                    <div className="order-detail__thumb">
                      <span>{line.clotheName.slice(0, 2).toUpperCase()}</span>
                    </div>

                    <div className="order-detail__lineInfo">
                      <strong>{line.clotheName}</strong>
                      <span>
                        {line.sku} · {line.quantity} × {formatPrice(line.unitPrice)}
                      </span>
                    </div>

                    <span className="order-detail__lineTotal">{formatPrice(line.total)}</span>
                  </li>
                ))}
              </ul>

              <dl className="order-detail__summary">
                <div>
                  <dt>Fecha</dt>
                  <dd>{formatDate(detail.registrationDate)}</dd>
                </div>
                <div>
                  <dt>Subtotal</dt>
                  <dd>{formatPrice(detail.subTotal)}</dd>
                </div>

                {detail.discountTotal > 0 && (
                  <div>
                    <dt>Descuentos</dt>
                    <dd>-{formatPrice(detail.discountTotal)}</dd>
                  </div>
                )}

                {detail.couponTotal > 0 && (
                  <div>
                    <dt>Cupón</dt>
                    <dd>-{formatPrice(detail.couponTotal)}</dd>
                  </div>
                )}

                {detail.taxTotal > 0 && (
                  <div>
                    <dt>Impuesto</dt>
                    <dd>{formatPrice(detail.taxTotal)}</dd>
                  </div>
                )}

                <div>
                  <dt>Envío</dt>
                  <dd>
                    {detail.shippingTotal === 0 ? "Gratis" : formatPrice(detail.shippingTotal)}
                  </dd>
                </div>

                {detail.payments.length > 0 && (
                  <div>
                    <dt>Pago</dt>
                    <dd>{detail.payments.map((payment) => payment.paymentMethodName).join(", ")}</dd>
                  </div>
                )}

                {detail.shipment && (
                  <div>
                    <dt>Dirección</dt>
                    <dd>
                      {detail.shipment.direction}
                      {detail.shipment.city ? `, ${detail.shipment.city}` : ""}
                    </dd>
                  </div>
                )}

                <div className="order-detail__summaryTotal">
                  <dt>Total</dt>
                  <dd>{formatPrice(detail.total)}</dd>
                </div>
              </dl>
            </>
          )}
        </div>
      )}
    </article>
  );
}

/* ===================================
   PÁGINA
=================================== */

function MyOrders() {
  // estado de carga inicial mientras llegan los datos
  const isLoading = usePageLoading();

  const [orders, setOrders] = useState<OrderListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [filter, setFilter] = useState<"all" | OrderStatus>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");

  // pedidos de la persona de la sesión (el backend pagina; el cliente filtra)
  useEffect(() => {
    let cancelled = false;

    // se piden de una vez para poder filtrar y ordenar sin ir al servidor
    listOrders({ pageSize: 100 })
      .then((result) => {
        if (cancelled) return;
        setOrders(result.items);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error ? caught.message : "No se pudieron cargar tus pedidos."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  // pedidos de la pestaña elegida, ya ordenados
  const visibleOrders = useMemo(() => {
    const loaded = orders ?? [];
    const filtered =
      filter === "all" ? loaded : loaded.filter((order) => statusOf(order) === filter);

    if (sortOrder === "oldest") {
      return [...filtered].sort((a, b) => a.registrationDate.localeCompare(b.registrationDate));
    }
    if (sortOrder === "total-desc") {
      return [...filtered].sort((a, b) => b.total - a.total);
    }
    if (sortOrder === "total-asc") {
      return [...filtered].sort((a, b) => a.total - b.total);
    }

    // "newest": el más reciente primero
    return [...filtered].sort((a, b) => b.registrationDate.localeCompare(a.registrationDate));
  }, [orders, filter, sortOrder]);

  // mientras carga se muestra el esqueleto
  if (isLoading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <main className="my-orders-page">
      <div className="my-orders-container">
        {/* encabezado: título y tarjeta de ayuda */}
        <div className="my-orders-head">
          <div>
            <p className="my-orders-eyebrow">Mi cuenta</p>
            <h1>Mis pedidos</h1>
            <p>Aquí puedes ver el estado de tus pedidos y dar seguimiento a tus compras.</p>
          </div>

          {/* lleva a la sección de contacto del inicio */}
          <Link to="/#contact" className="my-orders-help">
            <IconHeadset size={26} stroke={1.6} aria-hidden="true" />

            <div>
              <strong>¿Necesitas ayuda?</strong>
              <span>Visita las preguntas frecuentes o contáctanos.</span>
            </div>

            <IconChevronRight size={18} stroke={1.8} aria-hidden="true" />
          </Link>
        </div>

        {/* pestañas de estado y selector de orden */}
        <div className="my-orders-toolbar">
          <div className="my-orders-tabs" role="tablist" aria-label="Filtrar pedidos">
            {FILTERS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                className={`my-orders-tab ${filter === tab.key ? "is-active" : ""}`}
                onClick={() => setFilter(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="my-orders-sort">
            <label htmlFor="orden-pedidos" className="sr-only">
              Ordenar pedidos
            </label>

            <div className="my-orders-select">
              <select
                id="orden-pedidos"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value as SortOrder)}
              >
                <option value="newest">Más recientes</option>
                <option value="oldest">Más antiguos</option>
                <option value="total-desc">Total: mayor a menor</option>
                <option value="total-asc">Total: menor a mayor</option>
              </select>

              <IconChevronDown size={16} stroke={1.8} aria-hidden="true" />
            </div>
          </div>
        </div>

        {error && (
          <div className="my-orders-empty" role="alert">
            <h2>No se pudieron cargar tus pedidos</h2>
            <p>{error}</p>
            <button type="button" onClick={() => setReloadToken((token) => token + 1)}>
              Reintentar
            </button>
          </div>
        )}

        {/* lista de pedidos, o mensaje si la pestaña no tiene ninguno */}
        {!error &&
          (visibleOrders.length > 0 ? (
            <div className="my-orders-list">
              {visibleOrders.map((order) => (
                <OrderCard
                  key={order.billId}
                  order={order}
                  onChanged={() => setReloadToken((token) => token + 1)}
                />
              ))}
            </div>
          ) : (
            <div className="my-orders-empty">
              <h2>No tienes pedidos aquí</h2>
              <p>Cuando compres algo, lo vas a ver en esta lista.</p>
              <Link to="/shop/catalog">Ir al catálogo</Link>
            </div>
          ))}
      </div>
    </main>
  );
}

export default MyOrders;
