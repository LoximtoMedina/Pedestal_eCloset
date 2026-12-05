/* ==========================================================================
   1. DEPENDENCIAS
   ========================================================================== */
import { useEffect, useState } from 'react';

/* ==========================================================================
   2. HOOK: estado de carga inicial
   --------------------------------------------------------------------------
   Por ahora los datos son locales, así que se simula la espera de la API.
   Cuando existan los endpoints, se reemplaza el temporizador por la
   petición real manteniendo la misma bandera.
   ========================================================================== */
export function usePageLoading(delay = 600): boolean {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLoading(false), delay);

    return () => window.clearTimeout(timer);
  }, [delay]);

  return isLoading;
}
