/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE PERFIL
   ========================================================================== */
import { useState } from 'react';
import { Link } from 'react-router';
import {
  Avatar,
  Badge,
  Button,
  Group,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { IconDeviceFloppy, IconLock } from '@tabler/icons-react';
import type { HeaderNavItem } from '../../../components/header/header';
import { useAuth } from '../../../hooks/authHook';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { changePassword } from '../../../services/authService';
import './profile.css';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { usePageLoading } from '../../../hooks/usePageLoading';

/* ==========================================================================
   2. TIPOS DE DATOS DEL PERFIL
   ========================================================================== */

// Datos personales editables desde el formulario.
interface ProfileForm {
  firstName: string;
  firstSurname: string;
  email: string;
  phone: string;
  city: string;
  addressLine: string;
}

// Campos del formulario de cambio de contraseña.
interface PasswordForm {
  current: string;
  next: string;
  confirm: string;
}

/* ==========================================================================
   3. NAVEGACIÓN Y VALORES INICIALES
   ========================================================================== */

// Enlaces que esta página inyecta en el header del layout público.
const profileHeaderItems: HeaderNavItem[] = [
  { key: 'catalog', label: 'Catálogo', to: '/shop/catalog' },
  { key: 'orders', label: 'Mis pedidos', to: '/shop/my-orders' },
  { key: 'ecloset', label: 'Mi eCloset', to: '/ecloset/try-on' },
];

// Formulario de contraseña vacío.
const emptyPasswordForm: PasswordForm = { current: '', next: '', confirm: '' };

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function Profile() {
  // estado de carga inicial mientras llegan los datos
  const isLoading = usePageLoading();

  useLayoutNavItems<HeaderNavItem>(profileHeaderItems);

  const { user } = useAuth();

  // Datos personales precargados con la sesión activa.
  const [form, setForm] = useState<ProfileForm>({
    firstName: user?.firstName ?? '',
    firstSurname: user?.firstSurname ?? '',
    email: user?.email ?? '',
    phone: '',
    city: '',
    addressLine: '',
  });
  const [passwordForm, setPasswordForm] = useState<PasswordForm>(emptyPasswordForm);
  const [savedMessage, setSavedMessage] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // Nombre completo que se muestra en el encabezado.
  const fullName = [form.firstName, form.firstSurname].filter(Boolean).join(' ') || 'Usuario Pedestal';
  const initials = `${form.firstName.charAt(0)}${form.firstSurname.charAt(0)}`.toUpperCase() || 'P';

  // Guarda los datos personales en el estado local de la página.
  const handleSaveProfile = () => {
    setSavedMessage('Datos actualizados en esta sesión. Se sincronizarán al conectar la API.');
  };

  // Valida los datos y cambia la contraseña contra el backend.
  const handleChangePassword = async () => {
    if (!passwordForm.current || !passwordForm.next) {
      setPasswordFeedback({ text: 'Completa la contraseña actual y la nueva.', isError: true });
      return;
    }
    if (passwordForm.next.length < 8) {
      setPasswordFeedback({
        text: 'La nueva contraseña debe tener al menos 8 caracteres.',
        isError: true,
      });
      return;
    }
    if (passwordForm.next !== passwordForm.confirm) {
      setPasswordFeedback({
        text: 'La confirmación no coincide con la nueva contraseña.',
        isError: true,
      });
      return;
    }

    setIsSavingPassword(true);
    setPasswordFeedback(null);

    try {
      await changePassword({
        currentPassword: passwordForm.current,
        newPassword: passwordForm.next,
        confirmPassword: passwordForm.confirm,
      });
      setPasswordFeedback({ text: 'Contraseña actualizada correctamente.', isError: false });
      setPasswordForm(emptyPasswordForm);
    } catch (error) {
      setPasswordFeedback({
        text: error instanceof Error ? error.message : 'No se pudo cambiar la contraseña.',
        isError: true,
      });
    } finally {
      setIsSavingPassword(false);
    }
  };

  // mientras carga se muestra el esqueleto
  if (isLoading) {
    return <PageSkeleton variant="form" />;
  }

  return (
    <section className="profilePage">
      {/* Encabezado con la identidad del usuario */}
      <header className="profileHeader">
        <Group gap="md" wrap="nowrap">
          <Avatar size={64} radius="xl" color="dark">
            {initials}
          </Avatar>
          <div>
            <Title order={2}>{fullName}</Title>
            <Text size="sm" c="dimmed">
              {form.email || 'Sin correo registrado'} · @{user?.username ?? 'usuario'}
            </Text>
            <Group gap={6} mt={6}>
              {(user?.roles ?? ['Customer']).map((role) => (
                <Badge key={role} variant="light" color="teal">
                  {role}
                </Badge>
              ))}
            </Group>
          </div>
        </Group>
        <Button variant="default" component={Link} to="/shop/my-orders">
          Ver mis pedidos
        </Button>
      </header>

      <div className="profileGrid">
        {/* Datos personales */}
        <Paper p="md" radius="md" withBorder>
          <Title order={5} mb={4}>
            Datos personales
          </Title>
          <Text size="xs" c="dimmed" mb="md">
            Información que aparece en tus pedidos y en tu eCloset.
          </Text>
          <Stack gap="sm">
            <Group grow>
              <TextInput
                label="Nombre"
                value={form.firstName}
                onChange={(event) =>
                  setForm((current) => ({ ...current, firstName: event.currentTarget.value }))
                }
              />
              <TextInput
                label="Apellido"
                value={form.firstSurname}
                onChange={(event) =>
                  setForm((current) => ({ ...current, firstSurname: event.currentTarget.value }))
                }
              />
            </Group>
            <TextInput
              label="Correo"
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm((current) => ({ ...current, email: event.currentTarget.value }))
              }
            />
            <Group grow>
              <TextInput
                label="Teléfono"
                placeholder="555 123 4567"
                value={form.phone}
                onChange={(event) =>
                  setForm((current) => ({ ...current, phone: event.currentTarget.value }))
                }
              />
              <TextInput
                label="Ciudad"
                placeholder="Ej. Ciudad de México"
                value={form.city}
                onChange={(event) =>
                  setForm((current) => ({ ...current, city: event.currentTarget.value }))
                }
              />
            </Group>
            <Textarea
              label="Dirección"
              placeholder="Calle, número, colonia"
              autosize
              minRows={2}
              value={form.addressLine}
              onChange={(event) =>
                setForm((current) => ({ ...current, addressLine: event.currentTarget.value }))
              }
            />
            <Group justify="space-between" align="center">
              {savedMessage ? (
                <Text size="xs" c="teal">
                  {savedMessage}
                </Text>
              ) : (
                <span />
              )}
              <Button leftSection={<IconDeviceFloppy size={16} />} onClick={handleSaveProfile}>
                Guardar cambios
              </Button>
            </Group>
          </Stack>
        </Paper>

        {/* Seguridad */}
        <Stack gap="md">
          <Paper p="md" radius="md" withBorder>
            <Title order={5} mb={4}>
              Seguridad
            </Title>
            <Text size="xs" c="dimmed" mb="md">
              Cambia tu contraseña de acceso a la tienda.
            </Text>
            <Stack gap="sm">
              <PasswordInput
                label="Contraseña actual"
                value={passwordForm.current}
                onChange={(event) =>
                  setPasswordForm((current) => ({ ...current, current: event.currentTarget.value }))
                }
              />
              <PasswordInput
                label="Nueva contraseña"
                value={passwordForm.next}
                onChange={(event) =>
                  setPasswordForm((current) => ({ ...current, next: event.currentTarget.value }))
                }
              />
              <PasswordInput
                label="Confirmar nueva contraseña"
                value={passwordForm.confirm}
                onChange={(event) =>
                  setPasswordForm((current) => ({ ...current, confirm: event.currentTarget.value }))
                }
              />
              {passwordFeedback && (
                <Text size="xs" c={passwordFeedback.isError ? 'red' : 'teal'}>
                  {passwordFeedback.text}
                </Text>
              )}
              <Button
                variant="default"
                leftSection={<IconLock size={16} />}
                loading={isSavingPassword}
                onClick={() => void handleChangePassword()}
              >
                Actualizar contraseña
              </Button>
            </Stack>
          </Paper>

          {/* Resumen de la cuenta */}
          <Paper p="md" radius="md" withBorder>
            <Title order={5} mb="sm">
              Resumen de la cuenta
            </Title>
            <Stack gap={6}>
              <Group justify="space-between">
                <Text size="sm" c="dimmed">
                  Cuenta
                </Text>
                <Text size="sm" fw={600}>
                  #{user?.accountId ?? '—'}
                </Text>
              </Group>
              <Group justify="space-between">
                <Text size="sm" c="dimmed">
                  Usuario
                </Text>
                <Text size="sm" fw={600}>
                  {user?.username ?? '—'}
                </Text>
              </Group>
              <Group justify="space-between">
                <Text size="sm" c="dimmed">
                  Permisos
                </Text>
                <Text size="sm" fw={600}>
                  {user?.permissions.length ?? 0}
                </Text>
              </Group>
            </Stack>
          </Paper>
        </Stack>
      </div>
    </section>
  );
}

export default Profile;
