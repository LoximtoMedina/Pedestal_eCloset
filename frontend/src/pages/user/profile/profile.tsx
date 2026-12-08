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
  Select,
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
  createCard,
  deleteAddress,
  deleteCard,
  getProfile,
  listAddresses,
  listCards,
  updateAddress,
  updateCard,
  updateProfile,
  type AddressItem,
  type CardItem,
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

// Borrador de una tarjeta; el vencimiento se guarda como YYYY-MM.
interface CardDraft {
  id: number | null;
  holderName: string;
  brand: string;
  cardType: string;
  last4: string;
  expirationMonth: string;
  isDefault: boolean;
}

// La fecha ISO completa (YYYY-MM-DD) se muestra como mes (YYYY-MM).
const toMonthValue = (value: string) => value.slice(0, 7);

// El backend espera DateOnly: el mes elegido se envía como el día 1.
const toExpirationDate = (value: string) => (value ? `${value}-01` : '');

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
  // tarjetas guardadas del cliente (el modelo soporta más de una)
  const [cards, setCards] = useState<CardItem[]>([]);
  // tarjeta en alta o edición (null = ventana cerrada)
  const [cardDraft, setCardDraft] = useState<CardDraft | null>(null);
  const [isSavingCard, setIsSavingCard] = useState(false);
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

    Promise.all([
      getProfile(),
      listAddresses().catch(() => []),
      listCards().catch(() => []),
    ])
      .then(([profile, addresses, cards]) => {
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
        setCards(cards);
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

  // Abre la ventana para agregar una tarjeta nueva.
  const handleNewCard = () => {
    setCardDraft({
      id: null,
      holderName: form.firstName ? `${form.firstName} ${form.firstSurname}`.trim() : '',
      brand: '',
      cardType: 'CREDIT',
      last4: '',
      expirationMonth: '',
      isDefault: cards.length === 0,
    });
  };

  // Abre la ventana con los datos editables de la tarjeta elegida.
  const handleSelectCard = (card: CardItem) => {
    setCardDraft({
      id: card.id,
      holderName: card.holderName,
      brand: card.brand,
      cardType: card.cardType,
      last4: card.last4,
      expirationMonth: toMonthValue(card.expirationDate),
      isDefault: card.isDefault,
    });
  };

  // Guarda la tarjeta nueva o la editada y refresca la lista.
  const handleSaveCard = async () => {
    if (!cardDraft || isSavingCard) return;
    if (!cardDraft.holderName.trim() || !cardDraft.expirationMonth) return;

    setIsSavingCard(true);
    setProfileError('');
    try {
      if (cardDraft.id === null) {
        await createCard({
          holderName: cardDraft.holderName.trim(),
          brand: cardDraft.brand.trim(),
          cardType: cardDraft.cardType,
          last4: cardDraft.last4.trim(),
          expirationDate: toExpirationDate(cardDraft.expirationMonth),
          isDefault: cardDraft.isDefault,
        });
      } else {
        await updateCard(cardDraft.id, {
          holderName: cardDraft.holderName.trim(),
          expirationDate: toExpirationDate(cardDraft.expirationMonth),
          isDefault: cardDraft.isDefault,
        });
      }

      setCardDraft(null);
      setCards(await listCards());
    } catch (error) {
      setProfileError(
        error instanceof Error ? error.message : 'No se pudo guardar la tarjeta.'
      );
    } finally {
      setIsSavingCard(false);
    }
  };

  // Borra la tarjeta elegida y refresca la lista.
  const handleDeleteCard = async (card: CardItem) => {
    setProfileError('');
    try {
      await deleteCard(card.id);
      setCards(await listCards());
    } catch (error) {
      setProfileError(
        error instanceof Error ? error.message : 'No se pudo eliminar la tarjeta.'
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

          {/* Tarjetas guardadas: se pueden agregar, editar y borrar */}
          <Paper p="md" radius="md" withBorder>
            <Group justify="space-between" align="center" mb={4}>
              <Title order={5}>Mis tarjetas</Title>
              <Button
                size="compact-sm"
                variant="light"
                leftSection={<IconPlus size={14} />}
                onClick={handleNewCard}
              >
                Nueva
              </Button>
            </Group>
            <Text size="xs" c="dimmed" mb="sm">
              Solo se guardan los últimos 4 dígitos; nunca el número completo ni el CVV.
            </Text>

            {cards.length === 0 && (
              <Text size="xs" c="dimmed">
                Todavía no tienes tarjetas guardadas.
              </Text>
            )}

            <Stack gap="xs">
              {cards.map((card) => (
                <Group key={card.id} justify="space-between" align="center" wrap="nowrap">
                  <div>
                    <Text size="sm" fw={500}>
                      {card.maskedNumber}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {card.brand} · {card.cardType === 'CREDIT' ? 'Crédito' : 'Débito'} ·
                      Vence {toMonthValue(card.expirationDate)}
                    </Text>
                    {card.isDefault && (
                      <Badge size="xs" variant="light" color="teal">
                        Predeterminada
                      </Badge>
                    )}
                  </div>
                  <Group gap={4} wrap="nowrap">
                    <Button
                      size="compact-xs"
                      variant="subtle"
                      onClick={() => handleSelectCard(card)}
                    >
                      Editar
                    </Button>
                    <ActionIcon
                      size="sm"
                      variant="subtle"
                      color="red"
                      aria-label={`Eliminar tarjeta ${card.last4}`}
                      onClick={() => void handleDeleteCard(card)}
                    >
                      <IconTrash size={14} />
                    </ActionIcon>
                  </Group>
                </Group>
              ))}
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

      {/* Ventana de alta y edición de tarjetas */}
      <Modal
        opened={cardDraft !== null}
        onClose={() => setCardDraft(null)}
        title={cardDraft?.id === null ? 'Nueva tarjeta' : 'Editar tarjeta'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Titular"
            placeholder="Nombre como aparece en la tarjeta"
            value={cardDraft?.holderName ?? ''}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setCardDraft((current) =>
                current ? { ...current, holderName: value } : current
              );
            }}
            required
          />
          <TextInput
            label="Marca"
            placeholder="Ej. Visa, Mastercard"
            value={cardDraft?.brand ?? ''}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setCardDraft((current) => (current ? { ...current, brand: value } : current));
            }}
            disabled={cardDraft?.id !== null}
            required
          />
          <Select
            label="Tipo"
            data={[
              { value: 'CREDIT', label: 'Crédito' },
              { value: 'DEBIT', label: 'Débito' },
            ]}
            value={cardDraft?.cardType ?? null}
            onChange={(value) => {
              if (!value) return;
              setCardDraft((current) => (current ? { ...current, cardType: value } : current));
            }}
            allowDeselect={false}
            disabled={cardDraft?.id !== null}
            required
          />
          <TextInput
            label="Últimos 4 dígitos"
            placeholder="1234"
            maxLength={4}
            value={cardDraft?.last4 ?? ''}
            onChange={(event) => {
              const value = event.currentTarget.value.replace(/\D/g, '');
              setCardDraft((current) => (current ? { ...current, last4: value } : current));
            }}
            disabled={cardDraft?.id !== null}
            required
          />
          <TextInput
            label="Vencimiento"
            type="month"
            value={cardDraft?.expirationMonth ?? ''}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setCardDraft((current) =>
                current ? { ...current, expirationMonth: value } : current
              );
            }}
            required
          />
          <Checkbox
            label="Usar como tarjeta predeterminada"
            checked={cardDraft?.isDefault ?? false}
            onChange={(event) => {
              const checked = event.currentTarget.checked;
              setCardDraft((current) => (current ? { ...current, isDefault: checked } : current));
            }}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setCardDraft(null)}>
              Cancelar
            </Button>
            <Button
              loading={isSavingCard}
              disabled={
                !cardDraft ||
                !cardDraft.holderName.trim() ||
                !cardDraft.expirationMonth ||
                (cardDraft.id === null &&
                  (!cardDraft.brand.trim() || !/^\d{4}$/.test(cardDraft.last4)))
              }
              onClick={() => void handleSaveCard()}
            >
              Guardar tarjeta
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Profile;
