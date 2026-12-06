/* ==========================================================================
   1. DEPENDENCIAS
   ========================================================================== */
import { useEffect, useState } from 'react';

/* ==========================================================================
   2. HOOK: estado de carga inicial
   --------------------------------------------------------------------------
   No hay espera artificial: cada página pide sus datos a la API y este
   esqueleto solo cubre el primer render (delay 0 = siguiente tick).
   ========================================================================== */
export function usePageLoading(delay = 0): boolean {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLoading(false), delay);

    return () => window.clearTimeout(timer);
  }, [delay]);

  return isLoading;
}
