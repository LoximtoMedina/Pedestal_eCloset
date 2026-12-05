import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Modal } from "@mantine/core";
import {
  IconArrowRight,
  IconChevronDown,
  IconChevronUp,
  IconCreditCard,
  IconHeadset,
  IconMinus,
  IconPackage,
  IconPlus,
  IconShieldCheck,
  IconShoppingBag,
  IconTruckDelivery,
  IconZoomIn,
} from "@tabler/icons-react";
import ProductCard, { type Product } from "../../../components/ProductCard/ProductCard";
import { useCart } from "../../../context/CartContext";
import { useAuth } from "../../../hooks/authHook";
import { useShopHeaderItems } from "../../../hooks/useShopHeaderItems";
import {
  getCatalog,
  getClothe,
  type ClotheDetail,
  type ClotheListItem,
  type Variant,
} from "../../../services/shopService";
import { formatPrice } from "../../../utils/formatoPrecio";
import "./productDetail.css";
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { usePageLoading } from '../../../hooks/usePageLoading';

// ruta base del detalle: se le agrega el id del producto
const DETAIL_ROUTE = "/shop/catalog/product-detail";

// máximo de unidades que se pueden pedir de una vez
const MAX_QUANTITY = 10;

// beneficios que se listan al lado de la ficha
const BENEFITS = [
  {
    Icon: IconTruckDelivery,
    title: "Envíos a toda Honduras",
    text: "Recibe tu pedido en 2 a 5 días hábiles.",
  },
  {
    Icon: IconPackage,
    title: "Empaque de calidad",
    text: "Tus productos llegan protegidos en perfectas condiciones.",
  },
  {
    Icon: IconShieldCheck,
    title: "Compra segura",
    text: "Tus datos están protegidos.",
  },
  {
    Icon: IconCreditCard,
    title: "Múltiples métodos de pago",
    text: "Tarjeta, transferencia o contra entrega.",
  },
];

/* ===================================
   PIEZAS DE LA PÁGINA
=================================== */

/*
  Galería: miniaturas a la izquierda y foto grande a la derecha.

  ┌────┬──────────────────────┐
  │ ▲  │                      │
  │ 1  │      foto grande     │
  │ 2  │                  🔍  │
  │ ▼  │                      │
  └────┴──────────────────────┘
*/
function Gallery({ images, name }: { images: string[]; name: string }) {
  // si la prenda todavía no tiene fotos, se muestran cuatro espacios vacíos
  const photos: (string | null)[] = images.length > 0 ? images : [null, null, null, null];

  const [current, setCurrent] = useState(0);

  // capa con la foto ampliada
  const [zoomed, setZoomed] = useState(false);

  // mueve la foto grande una posición, dando la vuelta al llegar al final
  const move = (delta: number) =>
    setCurrent((current + delta + photos.length) % photos.length);

  return (
    <div className="gallery">
      {/* columna de miniaturas */}
      <div className="gallery__thumbs">
        <button
          type="button"
          className="gallery__arrow"
          aria-label="Foto anterior"
          onClick={() => move(-1)}
        >
          <IconChevronUp size={18} stroke={1.8} />
        </button>

        {photos.map((photo, index) => (
          <button
            type="button"
            key={index}
            className={`gallery__thumb ${index === current ? "is-active" : ""}`}
            aria-label={`Ver foto ${index + 1}`}
            aria-current={index === current}
            onClick={() => setCurrent(index)}
          >
            {photo ? <img src={photo} alt="" /> : <span>{index + 1}</span>}
          </button>
        ))}

        <button
          type="button"
          className="gallery__arrow"
          aria-label="Foto siguiente"
          onClick={() => move(1)}
        >
          <IconChevronDown size={18} stroke={1.8} />
        </button>
      </div>

      {/* foto grande + botón de zoom */}
      <div className="gallery__main">
        {photos[current] ? (
          <img src={photos[current]!} alt={`${name}, foto ${current + 1}`} />
        ) : (
          <span>IMG</span>
        )}

        {/* abre la foto actual en grande */}
        <button
          type="button"
          className="gallery__zoom"
          aria-label="Ampliar imagen"
          onClick={() => setZoomed(true)}
        >
          <IconZoomIn size={20} stroke={1.8} />
        </button>

        {/* foto ampliada en una capa modal */}
        <Modal
          opened={zoomed}
          onClose={() => setZoomed(false)}
          title={photos[current] ? `Foto ${current + 1} de ${photos.length}` : name}
          centered
          size="xl"
        >
          {photos[current] ? (
            <img
              className="gallery__zoomImage"
              src={photos[current]!}
              alt={`${name}, foto ${current + 1} ampliada`}
            />
          ) : (
            <span>IMG</span>
          )}
        </Modal>
      </div>
    </div>
  );
}

/** Convierte la prenda del listado en la tarjeta de "relacionados". */
const toCardProduct = (item: ClotheListItem): Product => ({
  id: item.id,
  name: item.name,
  price: item.priceFrom,
  category: item.clotheType,
  colors: [],
  image: item.imageUrl && /^https?:\/\//i.test(item.imageUrl) ? item.imageUrl : undefined,
});

/* ===================================
   CONTENIDO DEL PRODUCTO
   (se vuelve a crear desde cero cuando cambia el producto, por el `key` de abajo)
=================================== */

function ProductDetailView({ product }: { product: ClotheDetail }) {
  const navigate = useNavigate();
  const { addVariant } = useCart();
  const { isAuthenticated } = useAuth();

  // enlace al carrito en el header, igual que en el catálogo
  useShopHeaderItems();

  // solo si el backend guarda una URL; hoy ImageFileId trae el publicId de Cloudinary
  const images = useMemo(
    () => (product.imageUrl && /^https?:\/\//i.test(product.imageUrl) ? [product.imageUrl] : []),
    [product.imageUrl]
  );

  /* ---------- colores y tallas reales de las variantes ---------- */
  const colors = useMemo(() => {
    const map = new Map<number, { id: number; name: string; hex: string }>();

    product.variants.forEach((variant) => {
      if (!map.has(variant.colorId)) {
        map.set(variant.colorId, {
          id: variant.colorId,
          name: variant.colorName,
          hex: variant.hexCode ?? "#cfc8bf",
        });
      }
    });

    return [...map.values()];
  }, [product.variants]);

  const sizes = useMemo(() => {
    const map = new Map<number, string>();

    product.variants.forEach((variant) => {
      if (!map.has(variant.sizeId)) map.set(variant.sizeId, variant.sizeName);
    });

    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [product.variants]);

  const findVariant = (sizeId: number, colorId: number): Variant | undefined =>
    product.variants.find((variant) => variant.sizeId === sizeId && variant.colorId === colorId);

  const isAvailable = (variant: Variant | undefined) => variant !== undefined && variant.available > 0;

  const isColorAvailable = (colorId: number) =>
    product.variants.some((variant) => variant.colorId === colorId && variant.available > 0);

  /* ---------- selección inicial: primer color y talla con existencia ---------- */
  const initialColorId = (colors.find((color) => isColorAvailable(color.id)) ?? colors[0])?.id ?? 0;

  const initialVariant =
    product.variants.find((variant) => variant.colorId === initialColorId && variant.available > 0) ??
    product.variants[0];

  const [colorId, setColorId] = useState(initialColorId);
  const [sizeId, setSizeId] = useState(initialVariant?.sizeId ?? 0);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  // mensaje bajo los botones: agregado, error del backend o agotado
  const [status, setStatus] = useState<{ kind: "ok" | "error" | "muted"; text: string } | null>(null);

  const selectedColor = colors.find((color) => color.id === colorId);
  const variant = findVariant(sizeId, colorId);
  const outOfStock = !isAvailable(variant);
  const price = variant?.price ?? product.priceFrom;
  const maxQuantity = Math.min(MAX_QUANTITY, variant?.available ?? 0);

  // cada vez que se abre un producto, la página arranca desde arriba
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // si la talla elegida no existe en el color nuevo, pasa a la primera con existencia
  const selectColor = (nextColorId: number) => {
    setColorId(nextColorId);
    setStatus(null);

    const currentInNewColor = findVariant(sizeId, nextColorId);
    if (currentInNewColor && currentInNewColor.available > 0) {
      setQuantity(1);
      return;
    }

    const nextVariant = product.variants.find(
      (item) => item.colorId === nextColorId && item.available > 0
    );
    if (nextVariant) {
      setSizeId(nextVariant.sizeId);
      setQuantity(1);
    }
  };

  /* ---------- productos relacionados (misma categoría, sin datos inventados) ---------- */
  const [related, setRelated] = useState<ClotheListItem[]>([]);

  useEffect(() => {
    let cancelled = false;

    getCatalog({ clotheTypeId: product.clotheTypeId, pageSize: 8 })
      .then((result) => {
        if (cancelled) return;
        setRelated(result.items.filter((item) => item.id !== product.id).slice(0, 4));
      })
      .catch(() => {
        // si falla, la sección simplemente no aparece
        if (!cancelled) setRelated([]);
      });

    return () => {
      cancelled = true;
    };
  }, [product.id, product.clotheTypeId]);

  /* ---------- carrito ---------- */
  const addToCart = async (): Promise<boolean> => {
    // el carrito es del cliente: sin sesión se pide iniciar y se vuelve aquí
    if (!isAuthenticated) {
      navigate("/login", { state: { redirectTo: `${DETAIL_ROUTE}/${product.id}` } });
      return false;
    }

    if (!variant) {
      setStatus({ kind: "error", text: "Esta combinación no está disponible." });
      return false;
    }

    setAdding(true);

    try {
      await addVariant(variant.id, quantity);
      setStatus({ kind: "ok", text: "Agregado al carrito ✓" });
      return true;
    } catch (error: unknown) {
      setStatus({
        kind: "error",
        text: error instanceof Error ? error.message : "No se pudo agregar al carrito.",
      });
      return false;
    } finally {
      setAdding(false);
    }
  };

  const buyNow = async () => {
    if (await addToCart()) navigate("/shop/cart/checkout");
  };

  // agregar desde una tarjeta de "relacionados": misma regla que el catálogo
  const addFromCard = async (cardProduct: Product) => {
    if (!isAuthenticated) {
      navigate("/login", { state: { redirectTo: `${DETAIL_ROUTE}/${cardProduct.id}` } });
      return;
    }

    try {
      const detail = await getClothe(cardProduct.id);
      const firstAvailable = detail.variants.find((item) => item.available > 0);

      if (!firstAvailable) {
        setStatus({ kind: "error", text: `${detail.name} no tiene tallas con existencia.` });
        return;
      }

      await addVariant(firstAvailable.id, 1);
      setStatus({
        kind: "ok",
        text: `Agregado: ${detail.name} (${firstAvailable.sizeName} · ${firstAvailable.colorName}).`,
      });
    } catch (error: unknown) {
      setStatus({
        kind: "error",
        text: error instanceof Error ? error.message : "No se pudo agregar al carrito.",
      });
    }
  };

  // lleva al cliente a la sección "Contáctanos" del home
  const goToContact = () => navigate("/#contact");

  return (
    <main className="detail-page">
      <div className="detail-container">
        <section className="detail-layout">
          {/* ---------- columna izquierda: galería de fotos ---------- */}
          <Gallery images={images} name={product.name} />

          {/* ---------- columna central: ficha y compra ---------- */}
          <div className="detail-info">
            {product.brand && <span className="detail-badge">{product.brand.toUpperCase()}</span>}

            <h1>{product.name}</h1>
            <p className="detail-price">{formatPrice(price)}</p>

            {/* categoría y sku de la variante elegida */}
            <p className="detail-summary">
              {product.clotheType}
              {variant ? ` · ${variant.sizeName} · ${selectedColor?.name ?? ""}` : ""}
            </p>

            {/* COLOR */}
            {colors.length > 0 && (
              <div className="detail-option">
                <p className="detail-label">
                  Color: <span>{selectedColor?.name}</span>
                </p>
                <div className="detail-colors">
                  {colors.map((color) => {
                    const available = isColorAvailable(color.id);

                    return (
                      <button
                        type="button"
                        key={color.id}
                        className={`detail-swatch ${color.id === colorId ? "is-selected" : ""}`}
                        style={{ background: color.hex }}
                        aria-label={available ? color.name : `${color.name} (agotado)`}
                        aria-pressed={color.id === colorId}
                        title={color.name}
                        disabled={!available}
                        onClick={() => selectColor(color.id)}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* TALLA */}
            {sizes.length > 0 && (
              <div className="detail-option">
                <p className="detail-label">Talla:</p>
                <div className="detail-sizes">
                  {sizes.map((size) => (
                    <button
                      type="button"
                      key={size.id}
                      className={size.id === sizeId ? "is-selected" : ""}
                      aria-pressed={size.id === sizeId}
                      disabled={!isAvailable(findVariant(size.id, colorId))}
                      onClick={() => {
                        setSizeId(size.id);
                        setQuantity(1);
                        setStatus(null);
                      }}
                    >
                      {size.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* CANTIDAD */}
            <div className="detail-option detail-qty-row">
              <p className="detail-label">Cantidad:</p>
              <div className="detail-qty" role="group" aria-label="Cantidad">
                <button
                  type="button"
                  aria-label="Reducir cantidad"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity(quantity - 1)}
                >
                  <IconMinus size={16} stroke={2} />
                </button>
                <span aria-live="polite">{quantity}</span>
                <button
                  type="button"
                  aria-label="Aumentar cantidad"
                  disabled={quantity >= Math.max(maxQuantity, 1)}
                  onClick={() => setQuantity(quantity + 1)}
                >
                  <IconPlus size={16} stroke={2} />
                </button>
              </div>
            </div>

            {/* BOTONES DE COMPRA */}
            <div className="detail-actions">
              <button
                type="button"
                className="detail-btn detail-btn--primary"
                disabled={outOfStock || adding}
                onClick={() => void addToCart()}
              >
                <IconShoppingBag size={20} stroke={1.8} />
                {adding ? "Agregando…" : "Agregar al carrito"}
              </button>

              <button
                type="button"
                className="detail-btn detail-btn--outline"
                disabled={outOfStock || adding}
                onClick={() => void buyNow()}
              >
                Comprar ahora
              </button>
            </div>

            <p
              className={`detail-status detail-status--${status?.kind ?? "muted"}`}
              role="status"
            >
              {outOfStock
                ? "Agotado en esta combinación"
                : status?.text ?? (variant ? `${variant.available} unidades disponibles` : "")}
            </p>
          </div>

          {/* ---------- columna derecha: beneficios y ayuda ---------- */}
          <aside className="detail-aside">
            <div className="detail-card detail-benefits">
              {BENEFITS.map(({ Icon, title, text }) => (
                <div className="detail-benefit" key={title}>
                  <Icon size={32} stroke={1.6} />
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="detail-card detail-help">
              <IconHeadset size={32} stroke={1.6} />
              <div>
                <h3>¿Necesitas ayuda?</h3>
                <p>Contáctanos por WhatsApp o correo.</p>

                <button type="button" onClick={goToContact}>
                  Contactar
                </button>
              </div>
            </div>
          </aside>
        </section>

        {/* DESCRIPCIÓN (la del backend; si no hay, no se muestra la sección) */}
        {product.description && (
          <section className="detail-description">
            <h2>Descripción</h2>
            <p>{product.description}</p>
          </section>
        )}

        {/* RELACIONADOS */}
        {related.length > 0 && (
          <section className="detail-related">
            <div className="detail-related__head">
              <h2>Productos relacionados</h2>
              <Link to="/shop/catalog">
                Ver más
                <IconArrowRight size={16} stroke={1.8} />
              </Link>
            </div>

            <div className="detail-related__grid">
              {related.map((item) => (
                <ProductCard
                  key={item.id}
                  product={toCardProduct(item)}
                  link={`${DETAIL_ROUTE}/${item.id}`}
                  onAddToCart={(cardProduct) => void addFromCard(cardProduct)}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

/* ===================================
   PÁGINA: pide la prenda por el id de la ruta
=================================== */

function ProductDetailPage() {
  // estado de carga inicial mientras llegan los datos
  const isLoading = usePageLoading();

  const { id } = useParams();
  const productId = Number(id);

  // id ya resuelto: mientras no coincida con el de la ruta, se está cargando
  const [result, setResult] = useState<{
    id: number;
    detail: ClotheDetail | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;

    getClothe(productId)
      .then((detail) => {
        if (!cancelled) setResult({ id: productId, detail, error: null });
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setResult({
          id: productId,
          detail: null,
          error: caught instanceof Error ? caught.message : "No se pudo cargar el producto.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [productId]);

  const loading = result?.id !== productId;
  const product = result?.id === productId ? result.detail : null;
  const error = result?.id === productId ? result.error : null;

  // mientras carga se muestra el esqueleto
  if (isLoading || loading) {
    return <PageSkeleton variant="detail" />;
  }

  // si el id no existe, se muestra el mensaje de no encontrado
  if (!product) {
    return (
      <main className="detail-page">
        <div className="detail-container detail-missing">
          <h1>Producto no encontrado</h1>
          <p>{error ?? "Es posible que ya no esté disponible."}</p>
          <Link to="/shop/catalog">Volver al catálogo</Link>
        </div>
      </main>
    );
  }

  // el key reinicia color, talla y cantidad al pasar de un producto a otro
  return <ProductDetailView key={product.id} product={product} />;
}

export default ProductDetailPage;
