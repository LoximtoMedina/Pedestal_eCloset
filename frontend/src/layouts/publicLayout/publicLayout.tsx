/* ==========================================================================
1. DEPENDENCIAS DE LAYOUT, CONTEXTO DE SESIÓN Y COMPONENTES
   ========================================================================== */
import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { useAuth } from '../../hooks/authHook';
import { ROLE, STORE_DASHBOARD_ROLES, hasAnyRole } from '../../navigation/access';
import Header, { type HeaderNavItem, type HeaderSubItem } from '../../components/header/header';
import Footer from '../../components/footer/footer';
import { type LayoutNavOutletContext } from '../../hooks/useLayoutNavItems';

/* ==========================================================================
2. LAYOUT PÚBLICO (HEADER + CONTENIDO DE PÁGINA + FOOTER)
   ========================================================================== */
function PublicLayout() {
  const { isAuthenticated, user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [headerItems, setHeaderItems] = useState<HeaderNavItem[]>([]);

  const roles = user?.roles;
  const isCashier = hasAnyRole(roles, [ROLE.cashier]);
  const canOpenDashboard = hasAnyRole(roles, STORE_DASHBOARD_ROLES);

  const profileMenuItems: HeaderSubItem[] = [
    ...(isAuthenticated
      ? [{ key: 'user', label: 'Mi Usuario', to: '/user/profile' }]
      : []),
    ...(isAuthenticated
      ? [{ key: 'orders', label: 'Mis pedidos', to: '/shop/my-orders' }]
      : []),
    ...(hasPermission('closet.read')
      ? [{ key: 'ecloset', label: 'Mi eCloset', to: '/ecloset/try-on' }]
      : []),
    // El cajero entra directo al POS; los jefes ven el panel de control.
    ...(isCashier
      ? [{ key: 'pos', label: 'POS', to: '/pos' }]
      : canOpenDashboard
        ? [{ key: 'dashboard', label: 'Panel de control', to: '/dashboard' }]
        : []),
    {
      key: 'logout',
      label: 'Cerrar sesión',
      onClick: () => {
        logout();
        navigate('/');
      },
    },
  ];

  return (
    <>
      <Header
        items={headerItems}
        showAuthButtons={!isAuthenticated}
        showSessionMenu={isAuthenticated}
        user={
          user
            ? {
                name: `${user.firstName} ${user.firstSurname}`,
                avatarSrc: user.avatarSrc,
              }
            : null
        }
        profileMenuItems={profileMenuItems}
      />

      <Outlet context={{ setNavItems: setHeaderItems } satisfies LayoutNavOutletContext<HeaderNavItem>} />

      <Footer />
    </>
  );
}

export default PublicLayout;