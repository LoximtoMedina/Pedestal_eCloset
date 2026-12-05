/* ==========================================================================
   TIENDA EN ALCANCE
   Las APIs de inventario exigen una tienda: usan la del token o, si la cuenta
   no tiene tienda asignada (jefes de área para arriba), el parámetro storeId.
   Este hook resuelve ambas cosas para las pantallas que necesitan una tienda.
   ========================================================================== */
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from './authHook';
import { listStores } from '../services/adminService';

export interface StoreScopeOption {
  value: string;
  label: string;
}

export interface StoreScope {
  // Opciones del selector (una sola si la cuenta tiene tienda fija).
  options: StoreScopeOption[];
  // Tienda seleccionada como texto (valor del Select) y como número para la API.
  storeId: string;
  setStoreId: (value: string) => void;
  storeIdNumber: number | undefined;
  // Verdadero mientras se resuelve la tienda de la cuenta.
  loading: boolean;
  // Tienda fija del token, si la hay.
  sessionStoreId: number | null;
}

export function useStoreScope(): StoreScope {
  const { user } = useAuth();
  const sessionStoreId = user?.storeId ?? null;

  const [options, setOptions] = useState<StoreScopeOption[]>([]);
  const [storeId, setStoreId] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    // Con tienda en el token no hay nada que elegir.
    if (sessionStoreId !== null) {
      setOptions([{ value: String(sessionStoreId), label: 'Mi tienda' }]);
      setStoreId(String(sessionStoreId));
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    listStores({ page: 1, pageSize: 100 })
      .then((page) => {
        if (cancelled) return;
        const storeOptions = page.items
          .filter((store) => store.active)
          .map((store) => ({ value: String(store.id), label: store.name }));
        setOptions(storeOptions);
        setStoreId((current) => current || storeOptions[0]?.value || '');
      })
      .catch(() => {
        if (!cancelled) setOptions([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionStoreId]);

  const storeIdNumber = useMemo(
    () => (storeId ? Number(storeId) : undefined),
    [storeId]
  );

  return { options, storeId, setStoreId, storeIdNumber, loading, sessionStoreId };
}
