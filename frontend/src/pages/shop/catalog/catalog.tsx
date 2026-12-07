import { useEffect, useMemo, useState, type ReactNode } from "react";
import { IconChevronUp } from "@tabler/icons-react";
import ProductCard, { type Product } from "../../../components/ProductCard/ProductCard";
import { useAddToCart } from "../../../hooks/useAddToCart";
import { useShopHeaderItems } from "../../../hooks/useShopHeaderItems";
import {
  getCatalog,
  getCatalogFilters,
  type CatalogFilters,
  type ClotheListItem,
} from "../../../services/shopService";
import { toCardProduct } from "../../../utils/shopProduct";
import "./catalog.css";
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { usePageLoading } from '../../../hooks/usePageLoading';

/* ===================================
   CONFIGURACIÓN
=================================== */

// prendas por página: el backend pagina y aquí se acumulan al "cargar más"
const PAGE_SIZE = 24;

type SortOrder =
  | "popular"
  | "newest"
  | "price-asc"
  | "price-desc"
  | "name-asc"
  | "name-desc";

// cortes redondos (5, 10, 25, 50, 100…) para que los tramos se lean como precios reales
const PRICE_STEPS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000];

interface PriceBucket {
  key: string;
  min: number;
  max: number;
  label: string;
}

const money = (value: number) => `L ${Math.round(value).toLocaleString("en-US")}`;

/**
 * Divide el rango real del catálogo en tramos redondos (3 a 5) para ofrecerlos
 * como cuadros de precio en lugar de un deslizador de dos extremos.
 */
function buildPriceBuckets(minPrice: number, maxPrice: number): PriceBucket[] {
  const min = Math.floor(minPrice);
  const max = Math.ceil(maxPrice);
  if (max <= min) return [];

  // paso que deja la cantidad de tramos más cercana a 4
  const step = PRICE_STEPS.reduce((best, candidate) => {
    const distance = (value: number) => Math.abs(Math.ceil((max - min) / value) - 4);
    return distance(candidate) < distance(best) ? candidate : best;
  }, PRICE_STEPS[0]);

  const buckets: PriceBucket[] = [];
  // el primer tramo arranca en un múltiplo redondo del paso
  let from = Math.floor(min / step) * step;

  while (from < max && buckets.length < 5) {
    // el último tramo termina en el precio máximo real del catálogo
    const to = buckets.length === 4 ? max : Math.min(from + step, max);

    buckets.push({
      key: `${from}-${to}`,
      min: from,
      max: to,
      label: `${money(from)} – ${money(to)}`,
    });

    from = to;
  }

  return buckets;
}

/* ===================================
   SECCIÓN COLAPSABLE DE FILTROS
=================================== */

function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  // los filtros arrancan minimizados y se abren al tocar el título
  const [open, setOpen] = useState(false);

  return (
    <div className="filter-section">
      <button
        type="button"
        className="filter-section__head"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>{title}</span>
        <IconChevronUp size={16} stroke={1.8} className={open ? "" : "is-closed"} />
      </button>

      {open && <div className="filter-section__body">{children}</div>}
    </div>
  );
}

/* ===================================
   PÁGINA
=================================== */

function Catalog() {
  // estado de carga inicial mientras llegan los datos
  const isLoading = usePageLoading();

  const { addProduct, pendingId } = useAddToCart();

  // aviso del carrito: agregado o error del backend
  const [cartMessage, setCartMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // en pantallas chicas los filtros arrancan ocultos
  const [filtersOpen, setFiltersOpen] = useState(false);

  // opciones de los filtros tal como las devuelve el backend
  const [filters, setFilters] = useState<CatalogFilters | null>(null);
  const [filtersError, setFiltersError] = useState<string | null>(null);
  const [filtersToken, setFiltersToken] = useState(0);

  // filtros elegidos; null = sin filtrar (el backend acepta uno de cada uno)
  const [categoryId, setCategoryId] = useState<number | null>(null);
  // marca elegida ("" = todas, el backend filtra por una a la vez)
  const [brand, setBrand] = useState<string>("");
  const [sizeId, setSizeId] = useState<number | null>(null);
  const [colorId, setColorId] = useState<number | null>(null);
  // tramo de precio elegido (null = todos los precios)
  const [priceBucketKey, setPriceBucketKey] = useState<string | null>(null);

  const [sortOrder, setSortOrder] = useState<SortOrder>("popular");

  // catálogo paginado que devuelve la API
  const [items, setItems] = useState<ClotheListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  // última página que ya llegó: la carga se deduce de aquí, sin setState al inicio del efecto
  const [loadedPage, setLoadedPage] = useState(0);
  const [listError, setListError] = useState<string | null>(null);
  // cambia para repetir la petición de la misma página
  const [reloadToken, setReloadToken] = useState(0);

  // el header de la tienda muestra el enlace al carrito mientras se está aquí
  useShopHeaderItems();

  // tramos armados con el precio real del catálogo (mientras no llegan, no hay)
  const priceBuckets = useMemo(
    () => (filters ? buildPriceBuckets(filters.minPrice, filters.maxPrice) : []),
    [filters]
  );
  const selectedPriceBucket =
    priceBuckets.find((bucket) => bucket.key === priceBucketKey) ?? null;

  // opciones de los filtros (tipos, tallas, colores y rango de precio)
  useEffect(() => {
    let cancelled = false;

    getCatalogFilters()
      .then((data) => {
        if (cancelled) return;
        setFilters(data);
        setFiltersError(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setFiltersError(
          error instanceof Error ? error.message : "No se pudieron cargar los filtros."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [filtersToken]);

  // prendas de la página actual; se pide de nuevo al cambiar cualquier filtro
  useEffect(() => {
    let cancelled = false;

    getCatalog({
      clotheTypeId: categoryId ?? undefined,
      brand: brand || undefined,
      sizeId: sizeId ?? undefined,
      colorId: colorId ?? undefined,
      minPrice: selectedPriceBucket?.min,
      maxPrice: selectedPriceBucket?.max,
      page,
      pageSize: PAGE_SIZE,
    })
      .then((result) => {
        if (cancelled) return;
        // la página 1 reemplaza la lista; las siguientes se acumulan
        setItems((previous) => (page === 1 ? result.items : [...previous, ...result.items]));
        setTotal(result.total);
        setListError(null);
        setLoadedPage(page);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setListError(error instanceof Error ? error.message : "No se pudo cargar el catálogo.");
        setLoadedPage(page);
      });

    return () => {
      cancelled = true;
    };
  }, [categoryId, brand, sizeId, colorId, selectedPriceBucket, page, reloadToken]);

  // vuelve a la primera página y vacía la lista acumulada
  const resetList = () => {
    setPage(1);
    setLoadedPage(0);
    setItems([]);
    // si la página ya era la 1, fuerza la petición para no dejar la lista vacía
    setReloadToken((token) => token + 1);
  };

  const selectCategory = (id: number | null) => {
    setCategoryId(id);
    resetList();
  };

  // elegir una marca; la misma marca otra vez vuelve a "Todas"
  const selectBrand = (value: string) => {
    setBrand((current) => (current === value ? "" : value));
    resetList();
  };

  const selectSize = (id: number) => {
    setSizeId(sizeId === id ? null : id);
    resetList();
  };

  const selectColor = (id: number) => {
    setColorId(colorId === id ? null : id);
    resetList();
  };

  // elegir un tramo; volver a tocar el tramo activo quita el filtro
  const selectPriceBucket = (key: string | null) => {
    setPriceBucketKey((current) => (current === key ? null : key));
    resetList();
  };

  // hay una petición en curso mientras no llegue la página pedida
  const loadingList = loadedPage < page;

  // deja todos los filtros como al principio
  const clearFilters = () => {
    setCategoryId(null);
    setBrand("");
    setSizeId(null);
    setColorId(null);
    setPriceBucketKey(null);
    resetList();
  };

  // agrega al carrito y muestra el aviso que devuelve el intento
  const addToCart = async (product: Product) => {
    setCartMessage(null);

    const outcome = await addProduct(product, "/shop/catalog");
    if (outcome.kind === "redirect") return;

    setCartMessage({ kind: outcome.kind, text: outcome.text });
  };


  // productos de la página ya ordenados (el backend no recibe el orden)
  const visibleProducts = useMemo(() => {
    const products = items.map(toCardProduct);

    if (sortOrder === "price-asc") return [...products].sort((a, b) => a.price - b.price);
    if (sortOrder === "price-desc") return [...products].sort((a, b) => b.price - a.price);
    if (sortOrder === "newest") return [...products].sort((a, b) => b.id - a.id);
    if (sortOrder === "name-asc") return [...products].sort((a, b) => a.name.localeCompare(b.name));
    if (sortOrder === "name-desc") return [...products].sort((a, b) => b.name.localeCompare(a.name));
    return products;
  }, [items, sortOrder]);

  // mientras carga se muestra el esqueleto
  if (isLoading) {
    return <PageSkeleton variant="grid" />;
  }

  return (
    <main className="catalog-page">
      {/* HERO */}
      <section className="catalog-hero">
        {/* la foto se declara en .hero-image (catalog.css) */}
        <div className="hero-image" />

        <div className="hero-content">
          <span className="hero-subtitle">NUEVA COLECCIÓN</span>

          <h1>Estilo sin límites</h1>

          <p>Prendas que se adaptan a tu historia.</p>

          <button
            type="button"
            className="hero-btn"
            onClick={() =>
              document
                .getElementById('catalog-products')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          >
            Explorar ahora
          </button>
        </div>

        <div className="hero-side-text" aria-hidden="true">
          <span>MÁS</span>
          <span>QUE</span>
          <span>ROPA</span>
        </div>
      </section>

      <div className="catalog-container">
        <section className="catalog-content">
          {/* botón para mostrar u ocultar los filtros en el celular */}
          <button
            type="button"
            className="filters-toggle"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <span>Filtros</span>
            <span>{filtersOpen ? "Ocultar" : "Mostrar"}</span>
          </button>

          {/* ---------- FILTROS ---------- */}
          <aside className={`catalog-filters ${filtersOpen ? "is-open" : ""}`}>
            <h3 className="filters-title">Filtrar productos</h3>

            {filtersError && (
              <div className="filters-error" role="alert">
                <p>{filtersError}</p>
                <button type="button" onClick={() => setFiltersToken((token) => token + 1)}>
                  Reintentar
                </button>
              </div>
            )}

            {/* categoría (el backend filtra por un tipo a la vez) */}
            <FilterSection title="Categoría">
              <ul className="filter-list">
                <li>
                  <label>
                    <input
                      type="checkbox"
                      checked={categoryId === null}
                      onChange={() => selectCategory(null)}
                    />
                    Todo
                  </label>
                </li>

                {(filters?.types ?? []).map((type) => (
                  <li key={type.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={categoryId === type.id}
                        onChange={() => selectCategory(type.id)}
                      />
                      {type.name}
                    </label>
                  </li>
                ))}
              </ul>
            </FilterSection>

            {/* marca (una a la vez, como en la API) */}
            <FilterSection title="Marca">
              <ul className="filter-list">
                <li>
                  <label>
                    <input
                      type="checkbox"
                      checked={brand === ""}
                      onChange={() => selectBrand("")}
                    />
                    Todas
                  </label>
                </li>

                {(filters?.brands ?? []).map((option) => (
                  <li key={option}>
                    <label>
                      <input
                        type="checkbox"
                        checked={brand === option}
                        onChange={() => selectBrand(option)}
                      />
                      {option}
                    </label>
                  </li>
                ))}
              </ul>
            </FilterSection>

            {/* talla (una a la vez, como en la API) */}
            <FilterSection title="Talla">
              <div className="sizes">
                {(filters?.sizes ?? []).map((size) => (
                  <button
                    type="button"
                    key={size.id}
                    className={sizeId === size.id ? "is-selected" : ""}
                    aria-pressed={sizeId === size.id}
                    onClick={() => selectSize(size.id)}
                  >
                    {size.name}
                  </button>
                ))}
              </div>
            </FilterSection>

            {/* color (uno a la vez, como en la API) */}
            <FilterSection title="Color">
              <div className="swatches">
                {(filters?.colors ?? []).map((color) => (
                  <button
                    type="button"
                    key={color.id}
                    className={`swatch swatch--filter ${colorId === color.id ? "is-selected" : ""}`}
                    aria-pressed={colorId === color.id}
                    onClick={() => selectColor(color.id)}
                    style={{ background: color.hexCode ?? "#cfc8bf" }}
                    aria-label={color.name}
                    title={color.name}
                  />
                ))}
              </div>
            </FilterSection>

            {/* precio: tramos fijos del catálogo en cuadros seleccionables */}
            <FilterSection title="Precio">
              <div className="price-ranges" role="group" aria-label="Rango de precio">
                <button
                  type="button"
                  className={`price-range ${selectedPriceBucket === null ? "is-selected" : ""}`}
                  aria-pressed={selectedPriceBucket === null}
                  onClick={() => selectPriceBucket(null)}
                >
                  <span className="price-range__label">Todos los precios</span>
                  <span className="price-range__dot" aria-hidden="true" />
                </button>

                {priceBuckets.map((bucket) => (
                  <button
                    key={bucket.key}
                    type="button"
                    className={`price-range ${
                      selectedPriceBucket?.key === bucket.key ? "is-selected" : ""
                    }`}
                    aria-pressed={selectedPriceBucket?.key === bucket.key}
                    onClick={() => selectPriceBucket(bucket.key)}
                  >
                    <span className="price-range__label">{bucket.label}</span>
                    <span className="price-range__dot" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </FilterSection>

            <button type="button" className="clear-filters" onClick={clearFilters}>
              Limpiar filtros
            </button>
          </aside>

          {/* ---------- PRODUCTOS ---------- */}
          <div id="catalog-products" className="catalog-products">
            <div className="catalog-header">
              <div className="catalog-title">
                <h2>Catálogo</h2>
                <p>Descubre nuestras prendas y encuentra tu próximo favorito.</p>
              </div>

              <div className="catalog-controls">
                {/* orden */}
                <div className="catalog-sort">
                  <label htmlFor="orden">Ordenar por:</label>
                  <select
                    id="orden"
                    value={sortOrder}
                    onChange={(event) => setSortOrder(event.target.value as SortOrder)}
                  >
                    <option value="popular">Más populares</option>
                    <option value="newest">Más nuevos</option>
                    <option value="price-asc">Precio: menor a mayor</option>
                    <option value="price-desc">Precio: mayor a menor</option>
                    <option value="name-asc">Nombre: A a Z</option>
                    <option value="name-desc">Nombre: Z a A</option>
                  </select>
                </div>

                {/* cuántas prendas devuelve la API con los filtros actuales */}
                <span className="catalog-count">
                  {total} {total === 1 ? "producto" : "productos"}
                </span>
              </div>
            </div>

            {/* aviso de "agregado al carrito" o del error que devolvió el backend */}
            {cartMessage && (
              <p
                className={`cart-feedback cart-feedback--${cartMessage.kind}`}
                role={cartMessage.kind === "error" ? "alert" : "status"}
              >
                {cartMessage.text}
              </p>
            )}

            {/* error del listado */}
            {listError ? (
              <div className="catalog-empty" role="alert">
                <h3>No se pudo cargar el catálogo</h3>
                <p>{listError}</p>
                <button
                  type="button"
                  className="load-more"
                  onClick={() => setReloadToken((token) => token + 1)}
                >
                  Reintentar
                </button>
              </div>
            ) : visibleProducts.length > 0 ? (
              <>
                <div className="products-grid" aria-busy={pendingId !== null}>
                  {visibleProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      link={`/shop/catalog/product-detail/${product.id}`}
                      onAddToCart={(item) => void addToCart(item)}
                    />
                  ))}
                </div>

                {/* el backend pagina: se acumulan cuando quedan más prendas */}
                {items.length < total && (
                  <button
                    type="button"
                    className="load-more"
                    disabled={loadingList}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    {loadingList ? "Cargando…" : "Cargar más productos"}
                  </button>
                )}
              </>
            ) : loadingList ? (
              <div className="catalog-empty">
                <h3>Cargando productos</h3>
                <p>Estamos consultando el catálogo de Pedestal.</p>
              </div>
            ) : (
              <div className="catalog-empty">
                <h3>No encontramos productos</h3>
                <p>Prueba quitando algún filtro o ampliando el rango de precio.</p>
                <button type="button" className="load-more" onClick={clearFilters}>
                  Limpiar filtros
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

export default Catalog;
