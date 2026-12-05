/* ==========================================================================
1. DEPENDENCIAS DE ENRUTAMIENTO Y CONTEXTO DE SESIÓN
   ========================================================================== */
import { Navigate, Outlet, useOutletContext } from 'react-router';
import { useAuth } from '../hooks/authHook';
import { hasAnyRole } from '../navigation/access';

/* ==========================================================================
2. TIPOS Y CONTRATO DE PROPS
   ========================================================================== */
interface ProtectedRoutesProps {
  redirectTo?: string;
  requiredPermission?: string;
  // roles que pueden abrir la ruta; vacío = cualquiera con el permiso
  requiredRoles?: readonly string[];
}

/* ==========================================================================
3. GUARDA DE RUTAS PRIVADAS (SESIÓN, PERMISO Y ROL OPCIONALES)
   ========================================================================== */
function ProtectedRoute({
  redirectTo = '/login',
  requiredPermission,
  requiredRoles,
}: ProtectedRoutesProps) {
  const { isAuthenticated, isLoadingSession, hasPermission, user } = useAuth();

  // la guarda vive dentro del layout: debe reenviar su contexto al hijo
  const outletContext = useOutletContext<unknown>();

  if (isLoadingSession) {
    return null;
  }

  // Bloquea el acceso si no hay sesión activa
  if (!isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  // Si la ruta exige un permiso específico y el usuario no lo tiene, redirige al inicio
  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <Navigate to="/" replace />;
  }

  // Si la ruta exige un rol concreto (alcance), se valida aquí y no solo en el menú
  if (requiredRoles && !hasAnyRole(user?.roles, requiredRoles)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet context={outletContext} />;
}

export default ProtectedRoute;
