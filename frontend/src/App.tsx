/* ==========================================================================
   1. ESTILOS BASE Y DE LIBRERÍAS (MANTINE + ESTILOS GLOBALES DE LA APP)
   ========================================================================== */
import '@mantine/core/styles.css';
import '@mantine/carousel/styles.css';
import '@mantine/notifications/styles.css';
import './App.css';
import './styles/darkMode.css';


/* ==========================================================================
   2. PROVEEDORES DE APLICACIÓN Y NAVEGACIÓN
   ========================================================================== */
import { useEffect } from 'react';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { BrowserRouter, useLocation } from 'react-router';
import { AuthProvider } from './context/authContext';
import { CartProvider } from './context/CartContext';
import AppRoutes from './routes/appRoutes';
import ManualLink from './components/manualLink/manualLink';


/* ==========================================================================
   3. DESPLAZAMIENTO AL INICIO AL CAMBIAR DE PÁGINA
   --------------------------------------------------------------------------
   react-router conserva la posición del scroll: al tocar un enlace desde el
   pie de una página larga se llegaba al pie de la siguiente. Cada navegación
   vuelve arriba, salvo cuando la URL pide una sección concreta (#ofertas,
   #contacto...): en ese caso manda el ancla y la página hace su scroll.
   ========================================================================== */
function ScrollToTop() {
  const { key, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo(0, 0);
  }, [key, hash]);

  return null;
}

/* ==========================================================================
   4. COMPONENTE RAÍZ DE LA APLICACIÓN
   --------------------------------------------------------------------------
   Envuelve la app con:
   - AuthProvider: maneja el estado de sesión y usuario de forma global.
   - MantineProvider: provee el tema (claro, oscuro o el del sistema) y los
     componentes de interfaz de Mantine.
   - BrowserRouter: habilita el enrutamiento basado en la URL del navegador.
   ========================================================================== */
function App() {
  return (
    <AuthProvider>
      {/* el carrito depende de la sesión: va dentro de AuthProvider */}
      <CartProvider>
        <MantineProvider defaultColorScheme="auto">
          <BrowserRouter>
            <ScrollToTop />
            <AppRoutes />
            {/* avisos emergentes de toda la app */}
            <Notifications position="top-right" />
            {/* acceso al manual de usuario desde cualquier pantalla */}
            <ManualLink />
          </BrowserRouter>
        </MantineProvider>
      </CartProvider>
    </AuthProvider>
  );
}

export default App;