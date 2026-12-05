import { useContext } from 'react';
import {
  AuthContext,
  type AuthContextValue,
} from '../context/authContextInstance';

export function getDashboardRoute(
  role?: string,
  initialRoute?: string
): string {
  // El backend manda "/pos" a los jefes de tienda; su resumen es el dashboard
  // de su tienda, así que se ignora esa ruta de aterrizaje sólo para ese rol.
  if (initialRoute && !(initialRoute === '/pos' && role === 'StoreSupervisor')) {
    return initialRoute;
  }

  switch (role) {
    case 'Admin':
    case 'admin':
      // el resumen del dueño es el consolidado de la empresa
      return '/dashboards/national';
    case 'NationalManager':
    case 'national_manager':
    case 'jefe_nacional':
      return '/dashboards/national';
    case 'AreaManager':
    case 'area_manager':
    case 'jefe_area':
      return '/dashboards/area';
    case 'StoreSupervisor':
    case 'store_manager':
    case 'jefe_tienda':
      return '/dashboards/store';
    case 'Staff':
      return '/pos';
    case 'Customer':
    default:
      return '/shop/catalog';
  }
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return context;
}