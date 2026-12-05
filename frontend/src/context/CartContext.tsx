import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "../hooks/authHook";
import {
  abandonCart,
  addCartItem,
  getCart,
  removeCartItem,
  updateCartItem,
  type CartDto,
  type CartItemDto,
} from "../services/shopService";

/*
  Carrito del cliente autenticado, respaldado por el backend
  (/api/shop/cart). Sin sesión no hay carrito: el catálogo manda a iniciar
  sesión antes de agregar.

  - Cada línea es una variante real (clotheVariantId = talla + color).
  - `id` es el id de la línea en el backend; con él se actualiza o se quita.
  - El backend valida existencias en cada cambio y devuelve el carrito completo,
    así que aquí solo se guarda lo que responde.
*/

/** Una línea del carrito: una variante (talla + color) con su cantidad. */
export type CartLine = {
  id: number; // id de la línea del carrito en el backend
  variantId: number; // clotheVariantId
  sku: string;
  name: string;
  size: string;
  color: string;
  price: number; // precio de UNA unidad, en lempiras
  quantity: number;
  image?: string;
};

type CartContextValue = {
  items: CartLine[];
  totalUnits: number; // suma de las cantidades
  subtotal: number; // suma de precio × cantidad
  error: string | null; // último error del carrito (permiso, stock, red)
  addVariant: (variantId: number, quantity?: number) => Promise<void>;
  changeQuantity: (id: number, delta: number) => Promise<void>; // +1 o -1 (mínimo 1)
  removeItem: (id: number) => Promise<void>;
  clear: () => Promise<void>;
  refresh: () => Promise<void>;
};

const CartContext = createContext<CartContextValue | null>(null);

/** Mensaje legible de cualquier error lanzado por el cliente HTTP. */
const messageOf = (error: unknown) =>
  error instanceof Error && error.message.trim()
    ? error.message
    : "No se pudo actualizar el carrito.";

/** Convierte la línea del backend en la línea que usan las vistas. */
const toLine = (item: CartItemDto): CartLine => ({
  id: item.id,
  variantId: item.clotheVariantId,
  sku: item.sku,
  name: item.clotheName,
  size: item.sizeName,
  color: item.colorName,
  price: item.unitPrice,
  quantity: item.quantity,
  // solo si el backend guarda una URL; hoy ImageFileId trae el publicId de Cloudinary
  image: item.imageUrl && /^https?:\/\//i.test(item.imageUrl) ? item.imageUrl : undefined,
});

/* ---------- provider ---------- */

export function CartProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();

  const [lines, setLines] = useState<CartLine[]>([]);
  const [error, setError] = useState<string | null>(null);

  const applyCart = useCallback((cart: CartDto) => {
    setLines(cart.items.map(toLine));
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return;

    try {
      applyCart(await getCart());
    } catch (caught) {
      setError(messageOf(caught));
    }
  }, [isAuthenticated, applyCart]);

  // al iniciar sesión se trae el carrito real; al salir se descarta lo guardado
  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;

    getCart()
      .then((cart) => {
        if (!cancelled) applyCart(cart);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(messageOf(caught));
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, applyCart]);

  // agrega una variante; el backend suma si ya existe esa talla y color
  const addVariant = useCallback(
    async (variantId: number, quantity = 1) => {
      try {
        applyCart(await addCartItem(variantId, quantity));
      } catch (error) {
        // el backend puede guardar la línea y fallar al armar la respuesta:
        // se relee el carrito y, si la variante ya está, el alta valió
        const cart = await getCart().catch(() => null);
        if (cart) {
          applyCart(cart);
          if (cart.items.some((item) => item.clotheVariantId === variantId)) return;
        }

        throw error;
      }
    },
    [applyCart]
  );

  // el delta se aplica sobre la cantidad actual de la línea
  const changeQuantity = useCallback(
    async (id: number, delta: number) => {
      const line = lines.find((item) => item.id === id);
      if (!line) return;

      const next = Math.max(1, line.quantity + delta);
      if (next === line.quantity) return;

      applyCart(await updateCartItem(id, next));
    },
    [lines, applyCart]
  );

  const removeItem = useCallback(
    async (id: number) => {
      applyCart(await removeCartItem(id));
    },
    [applyCart]
  );

  const clear = useCallback(async () => {
    await abandonCart();
    setLines([]);
    setError(null);
  }, []);

  const value = useMemo<CartContextValue>(() => {
    // sin sesión el carrito se ve vacío, aunque el backend ya no se consulte
    const items = isAuthenticated ? lines : [];

    return {
      items,
      totalUnits: items.reduce((sum, line) => sum + line.quantity, 0),
      subtotal: items.reduce((sum, line) => sum + line.price * line.quantity, 0),
      error,
      addVariant,
      changeQuantity,
      removeItem,
      clear,
      refresh,
    };
  }, [isAuthenticated, lines, error, addVariant, changeQuantity, removeItem, clear, refresh]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error("useCart debe usarse dentro de <CartProvider>");
  }

  return context;
}
