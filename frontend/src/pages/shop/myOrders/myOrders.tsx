import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconHeadset,
} from "@tabler/icons-react";
import { PRODUCTS } from "../../../data/productos";
import { formatPrice } from "../../../utils/formatoPrecio";
import "./myOrders.css";
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { usePageLoading } from '../../../hooks/usePageLoading';

/* ===================================
   DATOS DE EJEMPLO
   (por ahora fijos; cuando exista la API saldrán de los pedidos del usuario)
=================================== */

type OrderStatus = "preparing" | "shipping" | "delivered" | "canceled";

/** Un producto dentro del pedido: id del catálogo y cuántas unidades lleva. */
type OrderLine = { productId: number; quantity: number };

/** Un pedido del cliente. */
type Order = {
  code: string; // número de pedido que ve el cliente
  date: string; // fecha de la compra, formato "AAAA-MM-DD"
  status: OrderStatus;
  lines: OrderLine[];
  arrival?: string; // fecha de entrega (pedidos que todavía no llegan)
  canceledOn?: string; // fecha de cancelación (solo pedidos cancelados)
};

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

/** Pestañas de filtro de arriba. */
const FILTERS: { key: "all" | OrderStatus; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "preparing", label: "En preparación" },
  { key: "shipping", label: "En camino" },
  { key: "delivered", label: "Entregado" },
  { key: "canceled", label: "Cancelado" },
];

type SortOrder = "newest" | "oldest" | "total-desc" | "total-asc";

/** Pedidos de muestra, uno por cada estado. */
const SAMPLE_ORDERS: Order[] = [
  {
    code: "PED-00123",
    date: "2026-03-15",
    status: "delivered",
    lines: [
      { productId: 1, quantity: 2 },
      { productId: 2, quantity: 1 },
      { productId: 4, quantity: 1 },
    ],
    arrival: "Entregado el 18 de marzo de 2026",
  },
  {
    code: "PED-00122",
    date: "2026-03-10",
    status: "shipping",
    lines: [
      { productId: 3, quantity: 1 },
      { productId: 1, quantity: 1 },
      { productId: 4, quantity: 1 },
    ],
    arrival: "Llega el 13 de marzo de 2026",
  },
  {
    code: "PED-00121",
    date: "2026-03-05",
    status: "preparing",
    lines: [
      { productId: 5, quantity: 1 },
      { productId: 7, quantity: 1 },
    ],
    arrival: "Llega el 16 de marzo de 2026",
  },
  {
    code: "PED-00120",
    date: "2026-03-02",
    status: "canceled",
    lines: [{ productId: 8, quantity: 1 }],
    canceledOn: "2 de marzo de 2026",
  },
];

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

/** Convierte "2026-03-15" en "15 de marzo de 2026". */
const formatDate = (isoDate: string) => {
  const [year, month, day] = isoDate.split("-").map(Number);
  return `${day} de ${MONTHS[month - 1]} de ${year}`;
};

/** Busca el producto del catálogo para sacar su foto. */
const findProduct = (productId: number) =>
  PRODUCTS.find((product) => product.id === productId);

/** Total del pedido: precio de cada producto × unidades. */
const orderTotal = (order: Order) =>
  order.lines.reduce(
    (sum, line) => sum + (findProduct(line.productId)?.price ?? 0) * line.quantity,
    0,
  );

/** Cuántas unidades lleva el pedido en total. */
const orderUnits = (order: Order) =>
  order.lines.reduce((sum, line) => sum + line.quantity, 0);

/* ===================================
   TARJETA DE UN PEDIDO
=================================== */

function OrderCard({ order }: { order: Order }) {
  const units = orderUnits(order);
  const total = orderTotal(order);
  const currentStep = STATUS_STEP[order.status];

  // paneles que se abren desde la tarjeta
  const [showDetail, setShowDetail] = useState(false);
  const [showRefund, setShowRefund] = useState(false);

  // hasta tres fotos; si el pedido lleva más productos, se resume con "+N"
  const visibleLines = order.lines.slice(0, 3);
  const hiddenUnits =
    units - visibleLines.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <article className="order-card">
      {/* fila de arriba: número y fecha del pedido, y el enlace al detalle */}
      <div className="order-card__head">
        <div>
          <h2 className="order-card__code">Pedido #{order.code}</h2>
          <p className="order-card__date">{formatDate(order.date)}</p>
        </div>

        {/* abre o cierra el detalle de los productos del pedido */}
        <button
          type="button"
          className="order-card__link"
          aria-expanded={showDetail}
          onClick={() => setShowDetail((open) => !open)}
        >
          {showDetail ? "Ocultar detalles" : "Ver detalles"}
          <IconArrowRight size={16} stroke={1.8} />
        </button>
      </div>

      {/* fila principal: fotos, cantidad y total, estado del pedido */}
      <div className="order-card__body">
        {/* fotos de los productos */}
        <div className="order-card__thumbs">
          {visibleLines.map((line) => {
            const product = findProduct(line.productId);

            return (
              <div className="order-card__thumb" key={line.productId}>
                {product?.image ? (
                  <img src={product.image} alt={product.name} loading="lazy" />
                ) : (
                  <span>IMG</span>
                )}
              </div>
            );
          })}

          {hiddenUnits > 0 && (
            <span className="order-card__thumb-more">+{hiddenUnits}</span>
          )}
        </div>

        {/* cuántos productos y cuánto costó */}
        <div className="order-card__info">
          <p>
            {units} {units === 1 ? "producto" : "productos"}
          </p>
          <p className="order-card__total">{formatPrice(total)}</p>
        </div>

        {/* etiqueta de estado y su detalle */}
        <div className="order-card__status">
          <span className={`status-pill status-pill--${order.status}`}>
            {STATUS_LABELS[order.status]}
          </span>

          {/* pedido en camino: línea de seguimiento con los cuatro pasos */}
          {order.status === "shipping" && (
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

          {/* fecha de entrega para los pedidos que aún no llegan */}
          {order.arrival && order.status !== "canceled" && (
            <p className="order-card__note">{order.arrival}</p>
          )}

          {/* pedido cancelado: aviso del reembolso */}
          {order.status === "canceled" && order.canceledOn && (
            <div className="order-card__canceled">
              <p>
                Este pedido se canceló el {order.canceledOn}. Te mostramos cómo va
                tu reembolso.
              </p>

              {/* abre o cierra el detalle del reembolso */}
              <button
                type="button"
                className="order-card__canceled-link"
                aria-expanded={showRefund}
                onClick={() => setShowRefund((open) => !open)}
              >
                {showRefund ? "Ocultar reembolso" : "Ver reembolso"}
              </button>

              {/* detalle del reembolso del pedido cancelado */}
              {showRefund && (
                <dl className="order-refund">
                  <div>
                    <dt>Monto</dt>
                    <dd>{formatPrice(total)}</dd>
                  </div>
                  <div>
                    <dt>Método</dt>
                    <dd>Mismo método de pago</dd>
                  </div>
                  <div>
                    <dt>Solicitado</dt>
                    <dd>{order.canceledOn}</dd>
                  </div>
                  <div>
                    <dt>Estado</dt>
                    <dd>En proceso · 3 a 5 días hábiles</dd>
                  </div>
                </dl>
              )}
            </div>
          )}
        </div>
      </div>

      {/* detalle del pedido: productos, unidades y totales */}
      {showDetail && (
        <div className="order-detail">
          <h3 className="order-detail__title">Productos del pedido</h3>

          <ul className="order-detail__lines">
            {order.lines.map((line) => {
              const product = findProduct(line.productId);
              const unitPrice = product?.price ?? 0;

              return (
                <li className="order-detail__line" key={line.productId}>
                  <div className="order-detail__thumb">
                    {product?.image ? (
                      <img src={product.image} alt={product.name} loading="lazy" />
                    ) : (
                      <span>IMG</span>
                    )}
                  </div>

                  <div className="order-detail__lineInfo">
                    <strong>{product?.name ?? "Producto"}</strong>
                    <span>
                      {line.quantity} × {formatPrice(unitPrice)}
                    </span>
                  </div>

                  <span className="order-detail__lineTotal">
                    {formatPrice(unitPrice * line.quantity)}
                  </span>
                </li>
              );
            })}
          </ul>

          <dl className="order-detail__summary">
            <div>
              <dt>Fecha</dt>
              <dd>{formatDate(order.date)}</dd>
            </div>
            <div>
              <dt>Unidades</dt>
              <dd>{units}</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd>{STATUS_LABELS[order.status]}</dd>
            </div>
            <div className="order-detail__summaryTotal">
              <dt>Total</dt>
              <dd>{formatPrice(total)}</dd>
            </div>
          </dl>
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

  const [filter, setFilter] = useState<"all" | OrderStatus>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");

  // pedidos de la pestaña elegida, ya ordenados
  const visibleOrders = useMemo(() => {
    const filtered =
      filter === "all"
        ? SAMPLE_ORDERS
        : SAMPLE_ORDERS.filter((order) => order.status === filter);

    if (sortOrder === "oldest") {
      return [...filtered].sort((a, b) => a.date.localeCompare(b.date));
    }
    if (sortOrder === "total-desc") {
      return [...filtered].sort((a, b) => orderTotal(b) - orderTotal(a));
    }
    if (sortOrder === "total-asc") {
      return [...filtered].sort((a, b) => orderTotal(a) - orderTotal(b));
    }

    // "newest": el más reciente primero
    return [...filtered].sort((a, b) => b.date.localeCompare(a.date));
  }, [filter, sortOrder]);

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

        {/* lista de pedidos, o mensaje si la pestaña no tiene ninguno */}
        {visibleOrders.length > 0 ? (
          <div className="my-orders-list">
            {visibleOrders.map((order) => (
              <OrderCard key={order.code} order={order} />
            ))}
          </div>
        ) : (
          <div className="my-orders-empty">
            <h2>No tienes pedidos aquí</h2>
            <p>Cuando compres algo, lo vas a ver en esta lista.</p>
            <Link to="/shop/catalog">Ir al catálogo</Link>
          </div>
        )}
      </div>
    </main>
  );
}

export default MyOrders;
