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

/**
 * Paso de los deslizadores: el mayor que divida el rango exacto, para que los dos
 * extremos reales del catálogo se puedan alcanzar sin que el pulgar se corra.
 */
const priceStepFor = (min: number, max: number) => {
  const span = Math.round(max - min);
  return [50, 25, 10, 5, 1].find((step) => span % step === 0) ?? 1;
};

const money = (value: number) => `L ${Math.round(value).toLocaleString("en-US")}`;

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

  // filtros elegidos; las listas vacías significan "todos"
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [sizeIds, setSizeIds] = useState<number[]>([]);
  const [colorIds, setColorIds] = useState<number[]>([]);
  // rango de precio elegido (null mientras llegan los extremos del catálogo)
  const [priceRange, setPriceRange] = useState<[number, number] | null>(null);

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

  // extremos reales del catálogo y posición del relleno del deslizador
  const minPrice = priceRange?.[0] ?? 0;
  const maxPrice = priceRange?.[1] ?? 1;
  const priceStep = priceStepFor(minPrice, maxPrice);
  const catalogMin = filters ? Math.floor(filters.minPrice) : minPrice;
  const catalogMax = filters ? Math.ceil(filters.maxPrice) : maxPrice;
  const catalogSpan = Math.max(catalogMax - catalogMin, 1);
  const leftPercent = ((minPrice - catalogMin) / catalogSpan) * 100;
  const rightPercent = 100 - ((maxPrice - catalogMin) / catalogSpan) * 100;

  // opciones de los filtros (tipos, tallas, colores y rango de precio)
  useEffect(() => {
    let cancelled = false;

    getCatalogFilters()
      .then((data) => {
        if (cancelled) return;
        setFilters(data);
        setFiltersError(null);
        // el rango arranca en los extremos reales del catálogo
        setPriceRange([Math.floor(data.minPrice), Math.ceil(data.maxPrice)]);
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
    if (!priceRange) return;

    let cancelled = false;

    getCatalog({
      clotheTypeIds: categoryIds.length ? categoryIds.join(",") : undefined,
      brands: brands.length ? brands.join("|") : undefined,
      sizeIds: sizeIds.length ? sizeIds.join(",") : undefined,
      colorIds: colorIds.length ? colorIds.join(",") : undefined,
      minPrice: priceRange[0],
      maxPrice: priceRange[1],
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
  }, [categoryIds, brands, sizeIds, colorIds, priceRange, page, reloadToken]);

  // vuelve a la primera página y vacía la lista acumulada
  const resetList = () => {
    setPage(1);
    setLoadedPage(0);
    setItems([]);
    // si la página ya era la 1, fuerza la petición para no dejar la lista vacía
    setReloadToken((token) => token + 1);
  };

  // agrega o quita una categoría de la selección múltiple
  const toggleCategory = (id: number) => {
    setCategoryIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
    resetList();
  };

  // agrega o quita una marca de la selección múltiple
  const toggleBrand = (value: string) => {
    setBrands((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
    );
    resetList();
  };

  const toggleSize = (id: number) => {
    setSizeIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
    resetList();
  };

  const toggleColor = (id: number) => {
    setColorIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
    resetList();
  };

  // mueve cualquiera de los dos extremos del rango de precio
  const updatePrice = (next: [number, number]) => {
    setPriceRange(next);
    resetList();
  };

  // hay una petición en curso mientras no llegue la página pedida
  const loadingList = loadedPage < page;

  // deja todos los filtros como al principio
  const clearFilters = () => {
    setCategoryIds([]);
    setBrands([]);
    setSizeIds([]);
    setColorIds([]);
    if (filters) {
      setPriceRange([Math.floor(filters.minPrice), Math.ceil(filters.maxPrice)]);
    }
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

            {/* categoría: se pueden combinar varios tipos */}
            <FilterSection title="Categoría">
              <ul className="filter-list">
                <li>
                  <label>
                    <input
                      type="checkbox"
                      checked={categoryIds.length === 0}
                      onChange={() => {
                        setCategoryIds([]);
                        resetList();
                      }}
                    />
                    Todo
                  </label>
                </li>

                {(filters?.types ?? []).map((type) => (
                  <li key={type.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={categoryIds.includes(type.id)}
                        onChange={() => toggleCategory(type.id)}
                      />
                      {type.name}
                    </label>
                  </li>
                ))}
              </ul>
            </FilterSection>

            {/* marca: se pueden combinar varias */}
            <FilterSection title="Marca">
              <ul className="filter-list">
                <li>
                  <label>
                    <input
                      type="checkbox"
                      checked={brands.length === 0}
                      onChange={() => {
                        setBrands([]);
                        resetList();
                      }}
                    />
                    Todas
                  </label>
                </li>

                {(filters?.brands ?? []).map((option) => (
                  <li key={option}>
                    <label>
                      <input
                        type="checkbox"
                        checked={brands.includes(option)}
                        onChange={() => toggleBrand(option)}
                      />
                      {option}
                    </label>
                  </li>
                ))}
              </ul>
            </FilterSection>

            {/* talla: se pueden combinar varias */}
            <FilterSection title="Talla">
              <div className="sizes">
                {(filters?.sizes ?? []).map((size) => (
                  <button
                    type="button"
                    key={size.id}
                    className={sizeIds.includes(size.id) ? "is-selected" : ""}
                    aria-pressed={sizeIds.includes(size.id)}
                    onClick={() => toggleSize(size.id)}
                  >
                    {size.name}
                  </button>
                ))}
              </div>
            </FilterSection>

            {/* color: se pueden combinar varios */}
            <FilterSection title="Color">
              <div className="swatches">
                {(filters?.colors ?? []).map((color) => (
                  <button
                    type="button"
                    key={color.id}
                    className={`swatch swatch--filter ${colorIds.includes(color.id) ? "is-selected" : ""}`}
                    aria-pressed={colorIds.includes(color.id)}
                    onClick={() => toggleColor(color.id)}
                    style={{ background: color.hexCode ?? "#cfc8bf" }}
                    aria-label={color.name}
                    title={color.name}
                  />
                ))}
              </div>
            </FilterSection>

            {/* precio: dos deslizadores superpuestos (mínimo y máximo) */}
            <FilterSection title="Precio">
              <div className="range">
                <div className="range__track" />
                <div
                  className="range__fill"
                  style={{ left: `${leftPercent}%`, right: `${rightPercent}%` }}
                />
                <input
                  type="range"
                  min={filters ? Math.floor(filters.minPrice) : 0}
                  max={filters ? Math.ceil(filters.maxPrice) : 0}
                  step={priceStep}
                  value={minPrice}
                  disabled={!filters}
                  aria-label="Precio mínimo"
                  style={{ zIndex: minPrice > maxPrice / 2 ? 5 : 3 }}
                  onChange={(event) =>
                    updatePrice([
                      Math.min(Number(event.target.value), maxPrice - priceStep),
                      maxPrice,
                    ])
                  }
                />
                <input
                  type="range"
                  min={filters ? Math.floor(filters.minPrice) : 0}
                  max={filters ? Math.ceil(filters.maxPrice) : 0}
                  step={priceStep}
                  value={maxPrice}
                  disabled={!filters}
                  aria-label="Precio máximo"
                  style={{ zIndex: 4 }}
                  onChange={(event) =>
                    updatePrice([
                      minPrice,
                      Math.max(Number(event.target.value), minPrice + priceStep),
                    ])
                  }
                />
              </div>

              <div className="range__values">
                <span>{money(minPrice)}</span>
                <span>{money(maxPrice)}</span>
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
