/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE PERFIL
   ========================================================================== */
import { useEffect, useState, type ChangeEvent } from 'react';
import {
  ActionIcon,
  Avatar,
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconDeviceFloppy, IconLock, IconPlus, IconTrash } from '@tabler/icons-react';
import type { HeaderNavItem } from '../../../components/header/header';
import { useAuth } from '../../../hooks/authHook';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { changePassword } from '../../../services/authService';
import {
  createAddress,
  deleteAddress,
  getProfile,
  listAddresses,
  updateAddress,
  updateProfile,
  type AddressItem,
} from '../../../services/userService';
import './profile.css';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { usePageLoading } from '../../../hooks/usePageLoading';

/* ==========================================================================
   2. TIPOS DE DATOS DEL PERFIL
   ========================================================================== */

// Datos personales editables desde el formulario.
interface ProfileForm {
  firstName: string;
  middleName: string;
  firstSurname: string;
  secondSurname: string;
  email: string;
  phone: string;
}

// Borrador de una dirección en la ventana de alta o edición.
interface AddressDraft {
  id: number | null;
  direction: string;
  city: string;
  isDefault: boolean;
}

// Convierte el texto vacío en null, como espera el backend.
const orNull = (value: string) => (value.trim() ? value.trim() : null);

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

  // Datos personales: se cargan del perfil real (GET /api/user/profile).
  const [form, setForm] = useState<ProfileForm>({
    firstName: user?.firstName ?? '',
    middleName: '',
    firstSurname: user?.firstSurname ?? '',
    secondSurname: '',
    email: user?.email ?? '',
    phone: '',
  });
  // todas las direcciones del cliente (el modelo soporta más de una)
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  // dirección en alta o edición (null = ventana cerrada)
  const [addressDraft, setAddressDraft] = useState<AddressDraft | null>(null);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [passwordForm, setPasswordForm] = useState<PasswordForm>(emptyPasswordForm);
  const [savedMessage, setSavedMessage] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // Captura el valor antes de actualizar el estado: React ejecuta el updater
  // después de que el evento terminó y para entonces currentTarget ya es null.
  const changeProfileField =
    (key: keyof ProfileForm) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = event.currentTarget.value;
      setForm((current) => ({ ...current, [key]: value }));
    };

  const changePasswordField =
    (key: keyof PasswordForm) => (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.currentTarget.value;
      setPasswordForm((current) => ({ ...current, [key]: value }));
    };

  // Nombre completo que se muestra en el encabezado.
  const fullName = [form.firstName, form.firstSurname].filter(Boolean).join(' ') || 'Usuario Pedestal';
  const initials = `${form.firstName.charAt(0)}${form.firstSurname.charAt(0)}`.toUpperCase() || 'P';

  // Perfil del cliente y su dirección predeterminada
  useEffect(() => {
    let cancelled = false;

    Promise.all([getProfile(), listAddresses().catch(() => [])])
      .then(([profile, addresses]) => {
        if (cancelled) return;

        setForm((current) => ({
          ...current,
          firstName: profile.firstName ?? '',
          middleName: profile.middleName ?? '',
          firstSurname: profile.firstSurname ?? '',
          secondSurname: profile.secondSurname ?? '',
          email: profile.email ?? '',
          phone: profile.phone ?? '',
        }));
        setAddresses(addresses);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setProfileError(
            caught instanceof Error ? caught.message : 'No se pudo cargar tu perfil.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Abre la ventana para agregar una dirección nueva.
  const handleNewAddress = () => {
    setAddressDraft({ id: null, direction: '', city: '', isDefault: addresses.length === 0 });
  };

  // Abre la ventana con los datos de la dirección elegida.
  const handleSelectAddress = (address: AddressItem) => {
    setAddressDraft({
      id: address.id,
      direction: address.direction,
      city: address.city ?? '',
      isDefault: address.isDefault,
    });
  };

  // Guarda la dirección nueva o la editada y refresca la lista.
  const handleSaveAddress = async () => {
    if (!addressDraft || isSavingAddress) return;

    setIsSavingAddress(true);
    setProfileError('');
    try {
      const payload = {
        direction: addressDraft.direction.trim(),
        city: orNull(addressDraft.city),
        directionType: 'SHIPPING',
        isDefault: addressDraft.isDefault,
      };

      if (addressDraft.id === null) {
        await createAddress(payload);
      } else {
        await updateAddress(addressDraft.id, payload);
      }

      setAddressDraft(null);
      setAddresses(await listAddresses());
    } catch (error) {
      setProfileError(
        error instanceof Error ? error.message : 'No se pudo guardar la dirección.'
      );
    } finally {
      setIsSavingAddress(false);
    }
  };

  // Borra la dirección elegida y refresca la lista.
  const handleDeleteAddress = async (address: AddressItem) => {
    setProfileError('');
    try {
      await deleteAddress(address.id);
      setAddresses(await listAddresses());
    } catch (error) {
      setProfileError(
        error instanceof Error ? error.message : 'No se pudo eliminar la dirección.'
      );
    }
  };

  // Guarda el perfil y, si escribió dirección, su dirección predeterminada.
  const handleSaveProfile = async () => {
    if (isSavingProfile) return;

    setIsSavingProfile(true);
    setProfileError('');
    setSavedMessage('');

    try {
      await updateProfile({
        firstName: form.firstName.trim(),
        middleName: orNull(form.middleName),
        firstSurname: form.firstSurname.trim(),
        secondSurname: orNull(form.secondSurname),
        email: orNull(form.email),
        phone: orNull(form.phone),
      });

      setSavedMessage('Datos guardados.');
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'No se pudieron guardar los datos.');
    } finally {
      setIsSavingProfile(false);
    }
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
                onChange={changeProfileField('firstName')}
              />
              <TextInput
                label="Segundo nombre"
                value={form.middleName}
                onChange={changeProfileField('middleName')}
              />
            </Group>
            <Group grow>
              <TextInput
                label="Apellido"
                value={form.firstSurname}
                onChange={changeProfileField('firstSurname')}
              />
              <TextInput
                label="Segundo apellido"
                value={form.secondSurname}
                onChange={changeProfileField('secondSurname')}
              />
            </Group>
            <TextInput
              label="Correo"
              type="email"
              value={form.email}
              onChange={changeProfileField('email')}
            />
            <TextInput
              label="Teléfono"
              placeholder="555 123 4567"
              value={form.phone}
              onChange={changeProfileField('phone')}
            />

            {/* Direcciones guardadas: se pueden agregar, editar y borrar */}
            <Stack gap="xs">
              <Group justify="space-between" align="center">
                <Text size="sm" fw={600}>
                  Mis direcciones
                </Text>
                <Button
                  size="compact-sm"
                  variant="light"
                  leftSection={<IconPlus size={14} />}
                  onClick={handleNewAddress}
                >
                  Nueva
                </Button>
              </Group>

              {addresses.length === 0 && (
                <Text size="xs" c="dimmed">
                  Todavía no tienes direcciones guardadas.
                </Text>
              )}

              {addresses.map((address) => (
                <Group key={address.id} justify="space-between" align="center" wrap="nowrap">
                  <div>
                    <Text size="sm">
                      {address.direction}
                      {address.city ? `, ${address.city}` : ''}
                    </Text>
                    {address.isDefault && (
                      <Badge size="xs" variant="light" color="teal">
                        Predeterminada
                      </Badge>
                    )}
                  </div>
                  <Group gap={4} wrap="nowrap">
                    <Button
                      size="compact-xs"
                      variant="subtle"
                      onClick={() => handleSelectAddress(address)}
                    >
                      Editar
                    </Button>
                    <ActionIcon
                      size="sm"
                      variant="subtle"
                      color="red"
                      aria-label={`Eliminar dirección ${address.direction}`}
                      onClick={() => void handleDeleteAddress(address)}
                    >
                      <IconTrash size={14} />
                    </ActionIcon>
                  </Group>
                </Group>
              ))}
            </Stack>
            <Group justify="space-between" align="center">
              {profileError ? (
                <Text size="xs" c="red">
                  {profileError}
                </Text>
              ) : savedMessage ? (
                <Text size="xs" c="teal">
                  {savedMessage}
                </Text>
              ) : (
                <span />
              )}
              <Button
                leftSection={<IconDeviceFloppy size={16} />}
                onClick={() => void handleSaveProfile()}
                loading={isSavingProfile}
                disabled={!form.firstName.trim() || !form.firstSurname.trim()}
              >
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
                onChange={changePasswordField('current')}
              />
              <PasswordInput
                label="Nueva contraseña"
                value={passwordForm.next}
                onChange={changePasswordField('next')}
              />
              <PasswordInput
                label="Confirmar nueva contraseña"
                value={passwordForm.confirm}
                onChange={changePasswordField('confirm')}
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

        </Stack>
      </div>
      {/* Ventana de alta y edición de direcciones */}
      <Modal
        opened={addressDraft !== null}
        onClose={() => setAddressDraft(null)}
        title={addressDraft?.id === null ? 'Nueva dirección' : 'Editar dirección'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Dirección"
            placeholder="Calle, número, colonia"
            value={addressDraft?.direction ?? ''}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setAddressDraft((current) =>
                current ? { ...current, direction: value } : current
              );
            }}
          />
          <TextInput
            label="Ciudad"
            placeholder="Ej. Tegucigalpa"
            value={addressDraft?.city ?? ''}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setAddressDraft((current) => (current ? { ...current, city: value } : current));
            }}
          />
          <Checkbox
            label="Usar como dirección predeterminada"
            checked={addressDraft?.isDefault ?? false}
            onChange={(event) => {
              const checked = event.currentTarget.checked;
              setAddressDraft((current) =>
                current ? { ...current, isDefault: checked } : current
              );
            }}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setAddressDraft(null)}>
              Cancelar
            </Button>
            <Button
              loading={isSavingAddress}
              disabled={!addressDraft?.direction.trim()}
              onClick={() => void handleSaveAddress()}
            >
              Guardar dirección
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Profile;
