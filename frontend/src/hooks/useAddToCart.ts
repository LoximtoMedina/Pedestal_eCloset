import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Product } from '../components/ProductCard/ProductCard';
import { useCart } from '../context/CartContext';
import { getClothe } from '../services/shopService';
import { firstAvailableVariant } from '../utils/shopProduct';
import { useAuth } from './authHook';

// Resultado de intentar agregar: la página decide dónde y cómo mostrarlo.
export type AddToCartOutcome =
  | { kind: 'ok'; text: string }
  | { kind: 'error'; text: string }
  | { kind: 'redirect' };

/**
 * Agrega una prenda al carrito desde una tarjeta. El listado no trae variantes,
 * así que pide el detalle y usa la primera variante con existencia.
 * Sin sesión manda a /login y al entrar vuelve a `redirectTo`.
 */
export function useAddToCart() {
  const { addVariant } = useCart();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  // prenda que se está agregando, para marcar la cuadrícula como ocupada
  const [pendingId, setPendingId] = useState<number | null>(null);

  const addProduct = useCallback(
    async (product: Product, redirectTo: string): Promise<AddToCartOutcome> => {
      if (!isAuthenticated) {
        navigate('/login', { state: { redirectTo } });
        return { kind: 'redirect' };
      }

      setPendingId(product.id);

      try {
        const detail = await getClothe(product.id);
        const variant = firstAvailableVariant(detail.variants);

        if (!variant) {
          return { kind: 'error', text: `${detail.name} no tiene tallas con existencia.` };
        }

        await addVariant(variant.id, 1);

        return {
          kind: 'ok',
          text: `Agregado: ${detail.name} (${variant.sizeName} · ${variant.colorName}).`,
        };
      } catch (error: unknown) {
        return {
          kind: 'error',
          text: error instanceof Error ? error.message : 'No se pudo agregar al carrito.',
        };
      } finally {
        setPendingId(null);
      }
    },
    [addVariant, isAuthenticated, navigate]
  );

  return { addProduct, pendingId };
}
