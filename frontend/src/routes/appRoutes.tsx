/* ==========================================================================
1. DEPENDENCIAS DE ENRUTAMIENTO Y CONTEXTO DE SESIÓN
   ========================================================================== */
import { useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router';
import { notifications } from '@mantine/notifications';
import { useAuth, getDashboardRoute } from '../hooks/authHook';
import {
  ADMIN_ONLY_ROLES,
  ADMIN_ROLES,
  AREA_DASHBOARD_ROLES,
  GLOBAL_ADMIN_ROLES,
  NATIONAL_DASHBOARD_ROLES,
  POS_ROLES,
  STORE_DASHBOARD_ROLES,
} from '../navigation/access';

/* 
==========================================================================
2. LAYOUTS, GUARDAS DE RUTA Y VISTAS
========================================================================== 
*/
import PublicLayout from '../layouts/publicLayout/publicLayout';
import DashboardLayout from '../layouts/dashboardLayout/dashboardLayout';
import ProtectedRoute from './protectedRoutes';

// Ruta de Admin
import RolesAdmin from '../pages/admin/roles/roles';
import AreasAdmin from '../pages/admin/areas/areas';
import NationsAdmin from '../pages/admin/nations/nations';
import ProductsAdmin from '../pages/admin/products/products';
import TablesManager from '../pages/admin/tables/tables';
import SummaryAdmin from '../pages/admin/summary/summary';
import StoresAdmin from '../pages/admin/stores/stores';

// Ruta de Auth
import Login from '../pages/auth/login/login';
import SignUp from '../pages/auth/signUp/signUp';

// Ruta de Dashboards
import AreaDashboard from '../pages/dashboards/areaDashboard/areaDashboard';
import NationalDashboard from '../pages/dashboards/nationalDashboard/nationalDashboard';
import StoreDashboard from '../pages/dashboards/storeDashboard/storeDashboard';

// Ruta de eCloset
import ModelPoses from '../pages/ecloset/modelPoses/modelPoses';
import OutfitPlanner from '../pages/ecloset/outfitPlanner/outfitPlanner';
import TryOn from '../pages/ecloset/tryOn/tryOn';

// Ruta de Home
import Home from '../pages/home/home';

// Ruta de Legal
import Legal from '../pages/legal/legal';

// Ruta de HR
import Assignments from '../pages/hr/assignments/assignments';
import Attendance from '../pages/hr/attendance/attendance';
import Employees from '../pages/hr/employees/employees';
import PayRoll from '../pages/hr/payRoll/payRoll';

// Ruta de POS
import POS from '../pages/pos/posTerminal';

// Ruta de Inventory
import Racks from '../pages/inventory/racks/racks';
import Stock from '../pages/inventory/stock/stock';
import StockMovements from '../pages/inventory/stockMovements/stockMovements';
import Transfers from '../pages/inventory/transfers/transfers';

// Ruta de Promotions
import Coupons from '../pages/promotions/coupons/coupons';
import Discounts from '../pages/promotions/discounts/discounts';

// Ruta de Purchases
import PurchaseOrders from '../pages/purchases/purchaseOrders/purchaseOrders';
import Suppliers from '../pages/purchases/suppliers/suppliers';

// Ruta de Shop
import Cart from '../pages/shop/cart/cart';
import Catalog from '../pages/shop/catalog/catalog';
import CheckOut from '../pages/shop/checkout/checkout';
import MyOrders from '../pages/shop/myOrders/myOrders';
import ProductDetail from '../pages/shop/productDetail/productDetail';

// Ruta de User
import Profile from '../pages/user/profile/profile';

/* ==========================================================================
3. ENRUTADOR PRINCIPAL DE LA APLICACIÓN
   ========================================================================== */
function AppRoutes() {
  const { isAuthenticated, user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // error visible del formulario de acceso (credenciales inválidas, cuenta bloqueada...)
  const [loginError, setLoginError] = useState<string | null>(null);
  // página que pidió la sesión (p. ej. el catálogo): allí se vuelve al entrar
  const redirectAfterLogin =
    (location.state as { redirectTo?: string } | null)?.redirectTo ?? '/';
  // "Resumen General" siempre lleva al resumen del alcance del rol; no se usa
  // initialRoute porque el backend manda a los jefes de tienda al punto de venta.
  const dashboardTarget = getDashboardRoute(user?.roles?.[0]);

  return (
    <Routes>
      {/* Rutas de auth */}
      <Route
        path="/login"
        element={
          isAuthenticated ? (
            <Navigate to={redirectAfterLogin} replace />
          ) : (
            <Login
              errorMessage={loginError}
              onRegisterClick={() => navigate('/signup')}
              onSubmit={(credentials) => {
                // inicia sesión contra el backend con el correo y la contraseña del formulario
                setLoginError(null);
                void login({
                  identifier: credentials.email,
                  password: credentials.password,
                  rememberMe: credentials.rememberMe,
                })
                  .then(() => navigate(redirectAfterLogin))
                  .catch((error: unknown) => {
                    // el backend responde «Usuario o contraseña incorrectos.» u otro detalle
                    setLoginError(
                      error instanceof Error && error.message.trim()
                        ? error.message
                        : 'No se pudo iniciar sesión. Intenta de nuevo.'
                    );
                  });
              }}
            />
          )
        }
      />

      <Route
        path="/signup"
        element={
          isAuthenticated ? (
            <Navigate to="/" replace />
          ) : (
            <SignUp
              onLoginClick={() => navigate('/login')}
              onSubmit={(data) => {
                // crea la cuenta en el backend y deja la sesión iniciada
                void register({
                  documentNumber: data.documentoIdentidad,
                  phone: data.telefono,
                  firstName: data.primerNombre,
                  middleName: data.segundoNombre || null,
                  firstSurname: data.primerApellido,
                  secondSurname: data.segundoApellido || null,
                  email: data.correo,
                  username: data.nombreUsuario,
                  city: data.ciudad,
                  addressLine: data.direccion,
                  password: data.contrasena,
                  confirmPassword: data.confirmarContrasena,
                })
                  .then(() => navigate('/'))
                  .catch((error: unknown) => {
                    console.error('No se pudo registrar la cuenta:', error);
                    notifications.show({
                      color: 'red',
                      title: 'No se pudo crear la cuenta',
                      message:
                        error instanceof Error
                          ? error.message
                          : 'Revisa los datos e inténtalo de nuevo.',
                    });
                  });
              }}
            />
          )
        }
      />

      {/* Rutas que UTILIZAN el LAYOUT PÚBLICO y que NO NECESITAN una SESIÓN ACTIVA */}
      <Route element={<PublicLayout />}>
        {/* Home */}
        <Route path="/" element={<Home />} />

        {/* Shop */}
        <Route path="/shop/catalog" element={<Catalog />} />
        <Route path="/shop/catalog/product-detail/:id" element={<ProductDetail />} />

        {/* Legal */}
        <Route path="/legal" element={<Legal />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        {/* Rutas que UTILIZAN el LAYOUT PÚBLICO y que NECESITAN una SESIÓN ACTIVA */}
        <Route element={<PublicLayout />}>
          {/* Shop */}
          <Route path="/shop/cart" element={<Cart />} />
          <Route path="/shop/cart/checkout" element={<CheckOut />} />
          <Route path="/shop/my-orders" element={<MyOrders />} />

          {/* eCloset */}
          <Route element={<ProtectedRoute requiredPermission="closet.read" />}>
            <Route path="/ecloset/model-poses" element={<ModelPoses />} />
            <Route path="/ecloset/outfit-planner" element={<OutfitPlanner />} />
            <Route path="/ecloset/try-on" element={<TryOn />} />
          </Route>

          {/* User */}
          <Route path="/user/profile" element={<Profile />} />
        </Route>

        {/* Rutas que UTILIZAN el LAYOUT de DASHBOARD y que NECESITAN una SESIÓN ACTIVA */}
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<Navigate to={dashboardTarget} replace />} />

          {/* Admin: cada pantalla exige el permiso y el alcance que usa su API */}
          <Route
            element={
              <ProtectedRoute requiredPermission="finance.read" requiredRoles={ADMIN_ROLES} />
            }
          >
            <Route path="/admin/summary" element={<SummaryAdmin />} />
          </Route>
          <Route
            element={
              <ProtectedRoute
                requiredPermission="catalog.read"
                requiredRoles={ADMIN_ONLY_ROLES}
              />
            }
          >
            <Route path="/admin/products" element={<ProductsAdmin />} />
          </Route>
          <Route
            element={
              <ProtectedRoute
                requiredPermission="security.read"
                requiredRoles={ADMIN_ONLY_ROLES}
              />
            }
          >
            <Route path="/admin/tables" element={<TablesManager />} />
            <Route path="/admin/roles" element={<RolesAdmin />} />
          </Route>
          <Route
            element={
              <ProtectedRoute
                requiredPermission="store.read"
                requiredRoles={GLOBAL_ADMIN_ROLES}
              />
            }
          >
            <Route path="/admin/nations" element={<NationsAdmin />} />
          </Route>
          <Route
            element={
              <ProtectedRoute requiredPermission="store.read" requiredRoles={ADMIN_ROLES} />
            }
          >
            <Route path="/admin/areas" element={<AreasAdmin />} />
            <Route path="/admin/stores" element={<StoresAdmin />} />
          </Route>

          {/* Dashboards: el permiso dice "puede", el rol dice "a qué alcance" */}
          <Route
            element={
              <ProtectedRoute
                requiredPermission="sales.read"
                requiredRoles={STORE_DASHBOARD_ROLES}
              />
            }
          >
            <Route path="/dashboards/store" element={<StoreDashboard />} />
          </Route>
          <Route
            element={
              <ProtectedRoute
                requiredPermission="sales.read"
                requiredRoles={AREA_DASHBOARD_ROLES}
              />
            }
          >
            <Route path="/dashboards/area" element={<AreaDashboard />} />
          </Route>
          <Route
            element={
              <ProtectedRoute
                requiredPermission="finance.read"
                requiredRoles={NATIONAL_DASHBOARD_ROLES}
              />
            }
          >
            <Route path="/dashboards/national" element={<NationalDashboard />} />
          </Route>

          {/* HR */}
          <Route element={<ProtectedRoute requiredPermission="hr.read" />}>
            <Route path="/hr/attendance" element={<Attendance />} />
            <Route path="/hr/assignments" element={<Assignments />} />
            <Route path="/hr/employees" element={<Employees />} />
            <Route path="/hr/pay-roll" element={<PayRoll />} />
          </Route>

          {/* Inventory */}
          <Route element={<ProtectedRoute requiredPermission="inventory.read" />}>
            <Route path="/inventory/racks" element={<Racks />} />
            <Route path="/inventory/stock" element={<Stock />} />
            <Route path="/inventory/stock-movement" element={<StockMovements />} />
            <Route path="/inventory/transfers" element={<Transfers />} />
          </Route>

          {/* Promotions */}
          <Route element={<ProtectedRoute requiredPermission="promotion.read" />}>
            <Route path="/promotions/coupons" element={<Coupons />} />
            <Route path="/promotions/discounts" element={<Discounts />} />
          </Route>

          {/* Purchases */}
          <Route element={<ProtectedRoute requiredPermission="purchase.read" />}>
            <Route path="/purchases/purchase-orders" element={<PurchaseOrders />} />
            <Route path="/purchases/suppliers" element={<Suppliers />} />
          </Route>
        </Route>

        {/* Rutas que NO UTILIZAN NINGUN LAYOUT y que NECESITAN una SESIÓN ACTIVA */}
        <Route
          element={
            <ProtectedRoute requiredPermission="sales.create" requiredRoles={POS_ROLES} />
          }
        >
          <Route path="/pos" element={<POS />} />
        </Route>
      </Route>

      {/* RUTA COMODÍN: Redirección por defecto ante rutas inexistentes */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default AppRoutes;