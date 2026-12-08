import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEventHandler,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "react-router";
import { notifications } from "@mantine/notifications";
import {
  IconArrowLeft,
  IconCheck,
  IconCircleCheck,
  IconCreditCard,
  IconGift,
  IconLock,
  IconMapPin,
  IconPackage,
  IconShieldCheck,
  IconShoppingBag,
  IconTruckDelivery,
} from "@tabler/icons-react";
import { useCart, type CartLine } from "../../../context/CartContext";
import {
  capturePayPalOrder,
  checkout,
  createPayPalOrder,
  getPayPalConfig,
  listAvailableCoupons,
  previewCheckout,
  type AvailableCoupon,
  type BillSummary,
  type CheckoutPreview,
  type PayPalConfig,
} from "../../../services/shopService";
import {
  createAddress,
  createCard,
  listAddresses,
  listCards,
  type AddressItem,
  type CardItem,
} from "../../../services/userService";
import { formatPrice } from "../../../utils/formatoPrecio";
import "./checkout.css";
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { usePageLoading } from '../../../hooks/usePageLoading';

/* ===================================
   CONFIGURACIÓN
=================================== */

// marcas y tipos que admiten las tablas del backend
const CARD_BRANDS = ["VISA", "MASTERCARD", "AMEX"];
const CARD_TYPES = ["CREDIT", "DEBIT"];

/* ===================================
   PAYPAL
=================================== */

// Tipos mínimos del SDK que se carga desde el CDN de PayPal.
type PayPalButtonsInstance = { render: (container: HTMLElement) => Promise<void> };

type PayPalSdk = {
  Buttons: (options: {
    style?: Record<string, string | number>;
    onClick?: () => boolean;
    createOrder: () => Promise<string>;
    onApprove: (data: { orderID: string }) => Promise<void>;
    onCancel?: () => void;
    onError?: (error: unknown) => void;
  }) => PayPalButtonsInstance;
};

declare global {
  interface Window {
    paypal?: PayPalSdk;
  }
}

const PAYPAL_SDK_ID = "paypal-sdk-js";

// El Client ID es público (el Secret se queda en el backend): se carga una vez.
function loadPayPalSdk(clientId: string, currency: string) {
  return new Promise<void>((resolve, reject) => {
    if (window.paypal) {
      resolve();
      return;
    }

    const existing = document.getElementById(PAYPAL_SDK_ID);
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("No se pudo cargar PayPal.")));
      return;
    }

    const params = new URLSearchParams({
      "client-id": clientId,
      currency,
      intent: "capture",
      components: "buttons",
    });

    const script = document.createElement("script");
    script.id = PAYPAL_SDK_ID;
    script.src = `https://www.paypal.com/sdk/js?${params.toString()}`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("No se pudo cargar PayPal."));
    document.head.appendChild(script);
  });
}

/** Botones de PayPal: el backend crea la orden y captura el pago. */
function PayPalCheckout({
  config,
  totalUsd,
  disabled,
  onCreateOrder,
  onApproveOrder,
  onError,
}: {
  config: PayPalConfig;
  totalUsd: number | null;
  disabled: boolean;
  onCreateOrder: () => Promise<string>;
  onApproveOrder: (orderId: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onCreateOrder, onApproveOrder, onError, disabled });
  handlers.current = { onCreateOrder, onApproveOrder, onError, disabled };

  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;

    loadPayPalSdk(config.clientId, config.currency)
      .then(async () => {
        const mount = container.current;
        const sdk = window.paypal;

        if (cancelled || !mount || !sdk) return;

        mount.innerHTML = "";

        await sdk
          .Buttons({
            style: { layout: "vertical", color: "gold", shape: "rect", label: "paypal", height: 44 },
            onClick: () => {
              if (handlers.current.disabled) {
                handlers.current.onError("Elige una dirección de envío para pagar con PayPal.");
                return false;
              }
              return true;
            },
            createOrder: () => handlers.current.onCreateOrder(),
            onApprove: (data) => handlers.current.onApproveOrder(data.orderID),
            onCancel: () => handlers.current.onError("Cancelaste el pago en PayPal."),
            onError: () => handlers.current.onError("PayPal no pudo completar el pago."),
          })
          .render(mount);
      })
      .then(() => {
        if (!cancelled) setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });

    return () => {
      cancelled = true;
    };
  }, [config.clientId, config.currency]);

  return (
    <div className="paypal-box">
      <div ref={container} className="paypal-box__buttons" />

      {state === "loading" && <p className="checkout-hint">Cargando PayPal…</p>}

      {state === "error" && (
        <p className="checkout-hint">No se pudo cargar PayPal. Revisa tu conexión e intenta de nuevo.</p>
      )}

      <p className="paypal-box__note">
        {totalUsd !== null
          ? `Se cobrará el equivalente en dólares: ≈ $${totalUsd.toFixed(2)} ${config.currency}.`
          : "El total se convierte a dólares al confirmar el pedido."}
      </p>

      <p className="paypal-box__note paypal-box__note--muted">
        {config.sandbox
          ? "Modo sandbox: es una pasarela de prueba, no se cobra dinero real."
          : "Pago procesado por PayPal."}
      </p>
    </div>
  );
}

/** Mensaje legible de cualquier error lanzado por el cliente HTTP. */
const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error && error.message.trim() ? error.message : fallback;

/* ===================================
   PIEZAS DE LA PÁGINA
=================================== */

/** Un campo de texto con su etiqueta. */
function Field({
  id,
  label,
  ...props
}: { id: string; label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} {...props} />
    </div>
  );
}

/** Una opción con botón de radio (dirección o tarjeta). */
function RadioOption({
  name,
  value,
  checked,
  onChange,
  title,
  detail,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: ChangeEventHandler<HTMLInputElement>;
  title: string;
  detail?: string;
  children?: ReactNode;
}) {
  return (
    <label className={`opcion ${checked ? "is-selected" : ""}`}>
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
      />

      <span className="opcion__texto">
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </span>

      {children && <span className="opcion__extra">{children}</span>}
    </label>
  );
}

/** Tarjeta con icono, título y subtítulo que envuelve un grupo de campos. */
function CheckoutSection({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const titleId = useId();

  return (
    <section className="checkout-section" aria-labelledby={titleId}>
      <div className="checkout-section__head">
        <span className="checkout-section__icon">{icon}</span>

        <div>
          <h2 id={titleId}>{title}</h2>
          <p>{subtitle}</p>
        </div>
      </div>

      <div className="checkout-section__body">{children}</div>
    </section>
  );
}

/** Beneficios que se repiten debajo del resumen del pedido. */
const SUMMARY_BENEFITS = [
  {
    Icon: IconTruckDelivery,
    title: "Envíos a toda Honduras",
    text: "Recibe tu pedido en 2 a 5 días hábiles.",
  },
  {
    Icon: IconPackage,
    title: "Empaque de calidad",
    text: "Tus productos llegan protegidos.",
  },
  {
    Icon: IconShieldCheck,
    title: "Compra segura",
    text: "Tus datos están protegidos.",
  },
];

/** Columna derecha: productos del carrito y los totales que calcula el backend. */
function OrderSummaryPanel({
  items,
  preview,
  calculating,
}: {
  items: CartLine[];
  preview: CheckoutPreview | null;
  calculating: boolean;
}) {
  const cartSubtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const subtotal = preview?.subTotal ?? cartSubtotal;

  return (
    <aside className="order-summary" aria-label="Resumen del pedido">
      <div className="order-summary__head">
        <IconShoppingBag size={26} stroke={1.8} />
        <h2>Resumen del pedido</h2>
        <Link to="/shop/cart" className="order-summary__link">
          Editar carrito
        </Link>
      </div>

      <ul className="order-summary__items">
        {items.map((item) => (
          <li key={item.id} className="order-summary__item">
            <div className="order-summary__thumb">
              {item.image && <img src={item.image} alt={item.name} loading="lazy" />}
            </div>

            <div>
              <p className="order-summary__name">{item.name}</p>
              <p className="order-summary__meta">
                Talla {item.size} · {item.color}
              </p>
              <p className="order-summary__price">{formatPrice(item.price)}</p>
            </div>

            <span className="order-summary__qty">x{item.quantity}</span>
          </li>
        ))}
      </ul>

      <div className="order-summary__row">
        <span>Subtotal</span>
        <span>{formatPrice(subtotal)}</span>
      </div>

      {preview && preview.discountTotal > 0 && (
        <div className="order-summary__row">
          <span>Descuentos</span>
          <span>-{formatPrice(preview.discountTotal)}</span>
        </div>
      )}

      {preview && preview.couponTotal > 0 && (
        <div className="order-summary__row">
          <span>Cupón {preview.couponCode}</span>
          <span>-{formatPrice(preview.couponTotal)}</span>
        </div>
      )}

      {preview && preview.taxTotal > 0 && (
        <div className="order-summary__row">
          <span>Impuesto</span>
          <span>{formatPrice(preview.taxTotal)}</span>
        </div>
      )}

      <div className="order-summary__row">
        <span>Envío</span>
        <span>
          {calculating
            ? "Calculando…"
            : preview && preview.shippingTotal > 0
              ? formatPrice(preview.shippingTotal)
              : "Gratis"}
        </span>
      </div>

      <div className="order-summary__total">
        <span>Total</span>
        <span>{formatPrice(preview?.total ?? subtotal)}</span>
      </div>

      <div className="order-summary__benefits">
        {SUMMARY_BENEFITS.map(({ Icon, title, text }) => (
          <div className="order-summary__benefit" key={title}>
            <Icon size={28} stroke={1.6} />
            <div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </div>

      <Link to="/shop/cart" className="order-summary__back">
        <IconArrowLeft size={18} stroke={1.8} />
        Volver al carrito
      </Link>
    </aside>
  );
}

/** Lista corta de productos (la usa la confirmación). */
function OrderLinesSummary({ items }: { items: CartLine[] }) {
  return (
    <ul className="review-items">
      {items.map((item) => (
        <li key={item.id} className="review-items__row">
          <div className="review-items__thumb">
            {item.image && <img src={item.image} alt={item.name} loading="lazy" />}
          </div>

          <div className="review-items__info">
            <p>{item.name}</p>
            <span>
              Talla {item.size} · {item.color} · x{item.quantity}
            </span>
          </div>

          <p className="review-items__price">{formatPrice(item.price * item.quantity)}</p>
        </li>
      ))}
    </ul>
  );
}

/** Pantalla final: la factura que devolvió el backend. */
function OrderConfirmedPanel({ bill, items }: { bill: BillSummary; items: CartLine[] }) {
  const units = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <section className="order-confirmed">
      <span className="order-confirmed__icon">
        <IconCircleCheck size={44} stroke={1.6} />
      </span>

      <h1>¡Pedido confirmado!</h1>
      <p className="order-confirmed__text">
        Tu compra quedó registrada con la factura <strong>{bill.billCode}</strong>.
      </p>
      <p className="order-confirmed__code">
        {bill.status} · {bill.shipmentStatus}
      </p>

      <div className="order-confirmed__grid">
        {items.length > 0 && (
          <article className="review-card review-card--items">
            <h3>
              Tu pedido ({units} {units === 1 ? "producto" : "productos"})
            </h3>
            <OrderLinesSummary items={items} />

            <div className="review-totals">
              <div className="order-summary__row">
                <span>Subtotal</span>
                <span>{formatPrice(bill.subTotal)}</span>
              </div>

              {bill.discountTotal > 0 && (
                <div className="order-summary__row">
                  <span>Descuentos</span>
                  <span>-{formatPrice(bill.discountTotal)}</span>
                </div>
              )}

              {bill.couponTotal > 0 && (
                <div className="order-summary__row">
                  <span>Cupón</span>
                  <span>-{formatPrice(bill.couponTotal)}</span>
                </div>
              )}

              {bill.taxTotal > 0 && (
                <div className="order-summary__row">
                  <span>Impuesto</span>
                  <span>{formatPrice(bill.taxTotal)}</span>
                </div>
              )}

              <div className="order-summary__row">
                <span>Envío</span>
                <span>
                  {bill.shippingTotal === 0 ? "Gratis" : formatPrice(bill.shippingTotal)}
                </span>
              </div>

              <div className="order-summary__total">
                <span>Total</span>
                <span>{formatPrice(bill.total)}</span>
              </div>
            </div>
          </article>
        )}

        <article className="review-card">
          <h3>Pago</h3>
          <dl>
            <div>
              <dt>Referencia</dt>
              <dd>{bill.paymentReference || "—"}</dd>
            </div>
            <div>
              <dt>Factura</dt>
              <dd>{bill.billCode}</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd>{bill.status}</dd>
            </div>
          </dl>
        </article>
      </div>

      <div className="review-actions">
        <Link to="/shop/my-orders" className="review-btn review-btn--primary">
          Ver mis pedidos
        </Link>

        <Link to="/shop/catalog" className="review-btn review-btn--ghost">
          Seguir comprando
        </Link>
      </div>
    </section>
  );
}

/* ===================================
   PÁGINA
=================================== */

function Checkout() {
  // estado de carga inicial mientras llegan los datos
  const isLoading = usePageLoading();

  const { items, refresh } = useCart();

  // dirección y tarjeta guardadas del cliente
  const [addresses, setAddresses] = useState<AddressItem[] | null>(null);
  const [cards, setCards] = useState<CardItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  // elegidas por el cliente; null = la predeterminada
  const [addressId, setAddressId] = useState<number | null>(null);
  const [cardId, setCardId] = useState<number | null>(null);

  // redirección a Mi Usuario cuando falta dirección o método de pago
  const navigate = useNavigate();

  // método de pago: tarjeta guardada o PayPal (sandbox)
  const [method, setMethod] = useState<"card" | "paypal">("card");
  const [paypalConfig, setPaypalConfig] = useState<PayPalConfig | null>(null);

  // cupón elegido y cupón aplicado (el aplicado es el que viaja al backend)
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState("");
  // cupones vigentes del cliente para el selector
  const [coupons, setCoupons] = useState<AvailableCoupon[]>([]);

  // formularios para agregar dirección o tarjeta
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [cardFormOpen, setCardFormOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // totales del backend para la selección actual
  const [previewState, setPreviewState] = useState<{
    key: string;
    preview: CheckoutPreview | null;
    error: string | null;
  } | null>(null);

  // confirmación
  const [placing, setPlacing] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [bill, setBill] = useState<BillSummary | null>(null);
  // prendas del pedido confirmado: el carrito se vacía después
  const [billedItems, setBilledItems] = useState<CartLine[]>([]);

  const selectedAddressId =
    addressId ?? addresses?.find((item) => item.isDefault)?.id ?? addresses?.[0]?.id ?? null;
  const selectedCardId =
    cardId ?? cards?.find((item) => item.isDefault)?.id ?? cards?.[0]?.id ?? null;

  // PayPal solo se ofrece cuando el backend tiene credenciales configuradas.
  const paypalEnabled = Boolean(paypalConfig?.enabled && paypalConfig.clientId);
  const activeMethod = method === "paypal" && paypalEnabled ? "paypal" : "card";

  const previewKey = selectedAddressId
    ? `${selectedAddressId}:${activeMethod === "card" ? `card-${selectedCardId ?? "none"}` : "paypal"}:${coupon}`
    : null;

  // direcciones y tarjetas guardadas
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      listAddresses(),
      listCards(),
      listAvailableCoupons().catch(() => []),
      getPayPalConfig().catch(() => null),
    ])
      .then(([nextAddresses, nextCards, nextCoupons, paypal]) => {
        if (cancelled) return;
        setAddresses(nextAddresses);
        setCards(nextCards);
        setCoupons(nextCoupons);
        setPaypalConfig(paypal);
        setLoadError(null);

        // sin dirección o sin método de pago el checkout no continúa: se avisa y se
        // manda a Mi Usuario, que es donde se administran ambos
        if (nextAddresses.length === 0) {
          notifications.show({
            color: "red",
            message: "No tienes una dirección de envío. Agrégala en Mi Usuario.",
          });
          navigate("/user/profile");
          return;
        }

        // sin tarjetas guardadas, PayPal queda elegido para que sus botones se vean de una vez
        if (nextCards.length === 0 && paypal?.enabled && paypal.clientId) {
          setMethod("paypal");
        }

        // PayPal no necesita tarjeta guardada: sin tarjetas igual se puede pagar.
        if (nextCards.length === 0 && !(paypal?.enabled && paypal.clientId)) {
          notifications.show({
            color: "red",
            message: "No tienes un método de pago. Agrégalo en Mi Usuario.",
          });
          navigate("/user/profile");
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setLoadError(messageOf(caught, "No se pudieron cargar tus datos de envío y pago."));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  // totales reales: el backend recalcula stock, descuentos, cupón e impuesto
  useEffect(() => {
    if (!previewKey || !selectedAddressId) return;
    if (activeMethod === "card" && !selectedCardId) return;

    let cancelled = false;

    previewCheckout(
      activeMethod === "paypal"
        ? { directionId: selectedAddressId, couponCode: coupon || undefined, method: "paypal" }
        : {
            cardId: selectedCardId,
            directionId: selectedAddressId,
            couponCode: coupon || undefined,
            method: "card",
          },
    )
      .then((preview) => {
        if (!cancelled) setPreviewState({ key: previewKey, preview, error: null });
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setPreviewState({
            key: previewKey,
            preview: null,
            error: messageOf(caught, "No se pudo calcular el total del pedido."),
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [previewKey, selectedAddressId, selectedCardId, coupon, activeMethod]);

  const preview = previewState?.key === previewKey ? previewState.preview : null;
  const previewError = previewState?.key === previewKey ? previewState.error : null;
  const calculating = Boolean(previewKey) && previewState?.key !== previewKey;

  // Equivalente en dólares para mostrar lo que cobrará PayPal.
  const paypalTotalUsd =
    paypalConfig && paypalConfig.exchangeRate > 0 && preview
      ? Math.round((preview.total / paypalConfig.exchangeRate) * 100) / 100
      : null;

  // guarda una dirección nueva y la deja elegida
  const submitAddress = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const city = String(data.get("ciudad") ?? "").trim();

    setFormError(null);

    try {
      const created = await createAddress({
        direction: String(data.get("direccion") ?? "").trim(),
        city: city || null,
        directionType: "SHIPPING",
        isDefault: (addresses?.length ?? 0) === 0,
      });

      setAddresses((previous) => [...(previous ?? []), created]);
      setAddressId(created.id);
      setAddressFormOpen(false);
    } catch (caught: unknown) {
      setFormError(messageOf(caught, "No se pudo guardar la dirección."));
    }
  };

  // guarda una tarjeta nueva y la deja elegida
  const submitCard = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    setFormError(null);

    try {
      const created = await createCard({
        holderName: String(data.get("titular") ?? "").trim(),
        brand: String(data.get("marca") ?? ""),
        cardType: String(data.get("tipo") ?? ""),
        last4: String(data.get("ultimos4") ?? "").trim(),
        expirationDate: String(data.get("vence") ?? ""),
        isDefault: (cards?.length ?? 0) === 0,
      });

      setCards((previous) => [...(previous ?? []), created]);
      setCardId(created.id);
      setCardFormOpen(false);
    } catch (caught: unknown) {
      setFormError(messageOf(caught, "No se pudo guardar la tarjeta."));
    }
  };

  // confirma el pedido: el backend crea la factura y cierra el carrito
  const placeOrder = async () => {
    if (!selectedAddressId || !selectedCardId) {
      setOrderError("Elige una dirección de envío y una tarjeta.");
      return;
    }

    setPlacing(true);
    setOrderError(null);

    try {
      const summary = await checkout({
        cardId: selectedCardId,
        directionId: selectedAddressId,
        couponCode: coupon || undefined,
        method: "card",
      });

      setBilledItems(items);
      setBill(summary);
      // el carrito quedó convertido en factura: se relee para vaciarlo
      await refresh();
      window.scrollTo(0, 0);
    } catch (caught: unknown) {
      setOrderError(messageOf(caught, "No se pudo confirmar el pedido."));
    } finally {
      setPlacing(false);
    }
  };

  // PayPal: el backend crea la orden con el total que él mismo calculó
  const startPayPalOrder = async () => {
    if (!selectedAddressId) {
      setOrderError("Elige una dirección de envío antes de pagar con PayPal.");
      throw new Error("Falta la dirección de envío.");
    }

    setOrderError(null);

    const order = await createPayPalOrder({
      directionId: selectedAddressId,
      couponCode: coupon || undefined,
    });

    return order.orderId;
  };

  // PayPal aprobó el pago: se captura y la factura la crea el backend
  const approvePayPalOrder = async (orderId: string) => {
    if (!selectedAddressId) return;

    setPlacing(true);
    setOrderError(null);

    try {
      const summary = await capturePayPalOrder({
        orderId,
        directionId: selectedAddressId,
        couponCode: coupon || undefined,
      });

      setBilledItems(items);
      setBill(summary);
      await refresh();
      window.scrollTo(0, 0);
    } catch (caught: unknown) {
      setOrderError(messageOf(caught, "PayPal no pudo completar el pedido."));
    } finally {
      setPlacing(false);
    }
  };


  // pedido confirmado
  if (bill) {
    return (
      <main className="checkout-page">
        <div className="checkout-container">
          <OrderConfirmedPanel bill={bill} items={billedItems} />
        </div>
      </main>
    );
  }

  // mientras carga se muestra el esqueleto
  if (isLoading) {
    return <PageSkeleton variant="form" />;
  }

  // sin prendas no hay nada que pagar
  if (items.length === 0) {
    return (
      <main className="checkout-page">
        <div className="checkout-container">
          <section className="order-confirmed">
            <h1>Tu carrito está vacío</h1>
            <p className="order-confirmed__text">
              Agrega prendas desde el catálogo para finalizar una compra.
            </p>
            <div className="review-actions">
              <Link to="/shop/catalog" className="review-btn review-btn--primary">
                Ir al catálogo
              </Link>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="checkout-page">
      <div className="checkout-container">
        <div className="checkout-head">
          <div>
            <h1>Finalizar compra</h1>
            <p>Elige dónde recibes tu pedido y cómo pagas.</p>
          </div>

        </div>

        {loadError && (
          <p className="checkout-error" role="alert">
            {loadError}{" "}
            <button type="button" onClick={() => setReloadToken((token) => token + 1)}>
              Reintentar
            </button>
          </p>
        )}

        <div className="checkout-layout">
          {/* ---------- resumen (izquierda) ---------- */}
          <OrderSummaryPanel items={items} preview={preview} calculating={calculating} />

          <div className="checkout-forms">
            {/* ---------- columna 1: dirección ---------- */}
            <div className="checkout-col">
              <CheckoutSection
                icon={<IconMapPin size={32} stroke={1.6} />}
                title="Dirección de envío"
                subtitle="Usa una dirección guardada o agrega una nueva."
              >
                {addresses && addresses.length > 0 ? (
                  <fieldset className="opciones">
                    <legend className="sr-only">Dirección de envío</legend>

                    {addresses.map((address) => (
                      <RadioOption
                        key={address.id}
                        name="direccion"
                        value={String(address.id)}
                        checked={selectedAddressId === address.id}
                        onChange={() => setAddressId(address.id)}
                        title={address.direction}
                        detail={address.city ?? undefined}
                      >
                        {address.isDefault ? "Predeterminada" : undefined}
                      </RadioOption>
                    ))}
                  </fieldset>
                ) : (
                  <p className="checkout-hint">
                    Todavía no tienes direcciones guardadas: agrega la primera.
                  </p>
                )}

                {addressFormOpen ? (
                  <form className="checkout-subform" onSubmit={submitAddress}>
                    <div className="field-row">
                      <Field id="direccion" label="Dirección" placeholder="Calle, número, colonia" required />
                      <Field id="ciudad" label="Ciudad" placeholder="Ej. Tegucigalpa" />
                    </div>

                    <div className="checkout-subform__actions">
                      <button type="button" className="review-btn review-btn--ghost" onClick={() => setAddressFormOpen(false)}>
                        Cancelar
                      </button>
                      <button type="submit" className="review-btn review-btn--primary">
                        Guardar dirección
                      </button>
                    </div>
                  </form>
                ) : (
                  <button type="button" className="checkout-add" onClick={() => setAddressFormOpen(true)}>
                    Agregar otra dirección
                  </button>
                )}
              </CheckoutSection>
            </div>

            {/* ---------- columna 2: pago y cupón ---------- */}
            <div className="checkout-col">
              <CheckoutSection
                icon={<IconCreditCard size={32} stroke={1.6} />}
                title="Método de pago"
                subtitle={
                  activeMethod === "paypal"
                    ? "Paga con tu cuenta PayPal: el cobro se hace en dólares."
                    : "El cobro va a la tarjeta guardada que elijas."
                }
              >
                {paypalEnabled && (
                  <fieldset className="opciones metodos">
                    <legend className="sr-only">Método de pago</legend>

                    <RadioOption
                      name="metodo"
                      value="card"
                      checked={activeMethod === "card"}
                      onChange={() => setMethod("card")}
                      title="Tarjeta"
                      detail="Débito o crédito guardada en tu cuenta"
                    />

                    <RadioOption
                      name="metodo"
                      value="paypal"
                      checked={activeMethod === "paypal"}
                      onChange={() => setMethod("paypal")}
                      title="PayPal"
                      detail={
                        paypalConfig?.sandbox
                          ? "Sandbox: pasarela de prueba"
                          : "Paga con tu cuenta PayPal"
                      }
                    />
                  </fieldset>
                )}

                {!paypalEnabled && (
                  <p className="checkout-hint">
                    PayPal no está disponible en este servidor. Se puede pagar con tarjeta.
                  </p>
                )}

                {activeMethod === "paypal" && paypalConfig ? (
                  <PayPalCheckout
                    config={paypalConfig}
                    totalUsd={paypalTotalUsd}
                    disabled={!selectedAddressId}
                    onCreateOrder={startPayPalOrder}
                    onApproveOrder={approvePayPalOrder}
                    onError={setOrderError}
                  />
                ) : (
                  <>
                {cards && cards.length > 0 ? (
                  <fieldset className="opciones">
                    <legend className="sr-only">Tarjeta de pago</legend>

                    {cards.map((card) => (
                      <RadioOption
                        key={card.id}
                        name="tarjeta"
                        value={String(card.id)}
                        checked={selectedCardId === card.id}
                        onChange={() => setCardId(card.id)}
                        title={`${card.brand} ${card.maskedNumber}`}
                        detail={`${card.holderName} · ${card.cardType} · vence ${card.expirationDate}`}
                      />
                    ))}
                  </fieldset>
                ) : (
                  <p className="checkout-hint">
                    No hay tarjetas guardadas: agrega una para pagar.
                  </p>
                )}

                {cardFormOpen ? (
                  <form className="checkout-subform" onSubmit={submitCard}>
                    <div className="field-row">
                      <Field id="titular" label="Titular" placeholder="Como aparece en la tarjeta" required />
                      <Field
                        id="ultimos4"
                        label="Últimos 4 dígitos"
                        placeholder="1234"
                        inputMode="numeric"
                        pattern="[0-9]{4}"
                        maxLength={4}
                        required
                      />
                    </div>

                    <div className="field-row">
                      <div className="field">
                        <label htmlFor="marca">Marca</label>
                        <select id="marca" name="marca" required defaultValue="VISA">
                          {CARD_BRANDS.map((brand) => (
                            <option key={brand} value={brand}>
                              {brand}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label htmlFor="tipo">Tipo</label>
                        <select id="tipo" name="tipo" required defaultValue="CREDIT">
                          {CARD_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {type === "CREDIT" ? "Crédito" : "Débito"}
                            </option>
                          ))}
                        </select>
                      </div>

                      <Field id="vence" label="Vence" type="date" required />
                    </div>

                    <div className="checkout-subform__actions">
                      <button type="button" className="review-btn review-btn--ghost" onClick={() => setCardFormOpen(false)}>
                        Cancelar
                      </button>
                      <button type="submit" className="review-btn review-btn--primary">
                        Guardar tarjeta
                      </button>
                    </div>
                  </form>
                ) : (
                  <button type="button" className="checkout-add" onClick={() => setCardFormOpen(true)}>
                    Agregar tarjeta
                  </button>
                )}

                <p className="secure">
                  <IconLock size={16} stroke={1.8} />
                  Solo se guardan la marca y los últimos 4 dígitos.
                </p>
                  </>
                )}
              </CheckoutSection>

              <CheckoutSection
                icon={<IconGift size={32} stroke={1.6} />}
                title="Código promocional"
                subtitle="Si tienes un cupón, aplícalo antes de confirmar."
              >
                <div className="field-row">
                  {/* combobox con los cupones vigentes del cliente */}
                  <div className="field">
                    <label htmlFor="cupon">Cupón</label>
                    <select
                      id="cupon"
                      value={couponInput}
                      disabled={coupons.length === 0}
                      onChange={(event) => setCouponInput(event.target.value)}
                    >
                      <option value="">Sin cupón</option>
                      {coupons.map((item) => (
                        <option key={item.id} value={item.code}>
                          {item.name} ({item.code})
                          {item.usesLeft === null ? "" : ` · ${item.usesLeft} usos`}
                        </option>
                      ))}
                    </select>
                    {coupons.length === 0 && (
                      <small className="checkout-hint">
                        No tienes cupones disponibles por ahora.
                      </small>
                    )}
                  </div>
                </div>

                <div className="checkout-subform__actions">
                  <button
                    type="button"
                    className="review-btn review-btn--ghost"
                    onClick={() => {
                      setCoupon("");
                      setCouponInput("");
                    }}
                  >
                    Quitar
                  </button>
                  <button
                    type="button"
                    className="review-btn review-btn--primary"
                    disabled={coupons.length === 0}
                    onClick={() => setCoupon(couponInput.trim().toUpperCase())}
                  >
                    Aplicar cupón
                  </button>
                </div>

                {preview?.couponCode && (
                  <p className="checkout-hint">Cupón aplicado: {preview.couponCode}</p>
                )}
              </CheckoutSection>

              {(previewError || orderError || formError) && (
                <p className="checkout-error" role="alert">
                  {orderError ?? formError ?? previewError}
                </p>
              )}

              {activeMethod === "card" ? (
                <button
                  type="button"
                  className="checkout-btn"
                  disabled={placing || !preview}
                  onClick={() => void placeOrder()}
                >
                  {placing ? "Confirmando…" : "Confirmar pedido"}
                  <IconCheck size={20} stroke={2} />
                </button>
              ) : (
                <p className="checkout-hint">
                  El pedido se confirma con los botones de PayPal de arriba.
                </p>
              )}
            </div>
          </div>

        </div>
      </div>
    </main>
  );
}

export default Checkout;
