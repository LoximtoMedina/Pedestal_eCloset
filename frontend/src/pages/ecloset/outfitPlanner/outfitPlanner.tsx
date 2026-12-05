/* ==========================================================================
   1. DEPENDENCIAS DEL PLANIFICADOR DE OUTFITS
   ========================================================================== */
import { useState } from 'react';
import { Link } from 'react-router';
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconCheck, IconPlus, IconTrash, IconX } from '@tabler/icons-react';
import type { HeaderNavItem } from '../../../components/header/header';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './outfitPlanner.css';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { usePageLoading } from '../../../hooks/usePageLoading';

/* ==========================================================================
   2. TIPOS DE DATOS DEL PLANIFICADOR
   ========================================================================== */

// Parte del cuerpo donde se coloca cada prenda.
type GarmentSlot = 'Cabeza' | 'Torso' | 'Piernas' | 'Calzado' | 'Accesorio';

// Prenda disponible en el clóset del usuario.
interface ClosetGarment {
  id: string;
  name: string;
  slot: GarmentSlot;
  color: string;
}

// Outfit guardado con las prendas que lo componen.
interface SavedOutfit {
  id: string;
  name: string;
  garments: string[];
  createdAt: string;
}

/* ==========================================================================
   3. CATÁLOGOS Y DATOS DE EJEMPLO
   ========================================================================== */

// Orden de los espacios del lienzo.
const SLOT_ORDER: GarmentSlot[] = ['Cabeza', 'Torso', 'Piernas', 'Calzado', 'Accesorio'];

// Prendas de ejemplo del clóset del usuario.
const closetGarments: ClosetGarment[] = [
  { id: 'cg-1', name: 'Sombrero Fedora', slot: 'Cabeza', color: 'yellow' },
  { id: 'cg-2', name: 'Blazer Olivia', slot: 'Torso', color: 'indigo' },
  { id: 'cg-3', name: 'Camisa Lino', slot: 'Torso', color: 'gray' },
  { id: 'cg-4', name: 'Vestido Lumen', slot: 'Torso', color: 'pink' },
  { id: 'cg-5', name: 'Jeans Atlas', slot: 'Piernas', color: 'blue' },
  { id: 'cg-6', name: 'Falda Brisa', slot: 'Piernas', color: 'teal' },
  { id: 'cg-7', name: 'Botín Roca', slot: 'Calzado', color: 'dark' },
  { id: 'cg-8', name: 'Tenis Lona', slot: 'Calzado', color: 'lime' },
  { id: 'cg-9', name: 'Bolso Marea', slot: 'Accesorio', color: 'orange' },
  { id: 'cg-10', name: 'Cinto Cuero', slot: 'Accesorio', color: 'gray' },
];

// Outfits que el usuario ya tenía guardados.
const initialOutfits: SavedOutfit[] = [
  { id: 'of-1', name: 'Reunión de lunes', garments: ['Blazer Olivia', 'Jeans Atlas', 'Botín Roca'], createdAt: '2026-11-18' },
  { id: 'of-2', name: 'Cena casual', garments: ['Vestido Lumen', 'Tenis Lona', 'Bolso Marea'], createdAt: '2026-11-15' },
];

// Enlaces que esta página inyecta en el header del layout público.
const eclosetHeaderItems: HeaderNavItem[] = [
  { key: 'catalog', label: 'Catálogo', to: '/shop/catalog' },
  {
    key: 'ecloset',
    label: 'Mi eCloset',
    children: [
      { key: 'poses', label: 'Modelos y poses', to: '/ecloset/model-poses' },
      { key: 'outfits', label: 'Planificador de outfits', to: '/ecloset/outfit-planner' },
      { key: 'tryon', label: 'Probador virtual', to: '/ecloset/try-on' },
    ],
  },
  { key: 'orders', label: 'Mis pedidos', to: '/shop/my-orders' },
];

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function OutfitPlanner() {
  // estado de carga inicial mientras llegan los datos
  const isLoading = usePageLoading();

  useLayoutNavItems<HeaderNavItem>(eclosetHeaderItems);

  const [selection, setSelection] = useState<Partial<Record<GarmentSlot, ClosetGarment>>>({});
  const [outfitName, setOutfitName] = useState('');
  const [savedOutfits, setSavedOutfits] = useState<SavedOutfit[]>(initialOutfits);

  // Prendas elegidas para el outfit actual, en orden de espacio.
  const selectedCount = Object.keys(selection).length;

  // Coloca la prenda en el espacio que le corresponde dentro del lienzo.
  const handlePick = (garment: ClosetGarment) => {
    setSelection((current) => ({ ...current, [garment.slot]: garment }));
  };

  // Quita la prenda del espacio indicado.
  const handleClear = (slot: GarmentSlot) => {
    setSelection((current) => {
      const next = { ...current };
      delete next[slot];
      return next;
    });
  };

  // Guarda el outfit armado si tiene nombre y al menos una prenda.
  const handleSave = () => {
    if (!outfitName.trim() || selectedCount === 0) return;
    const garmentNames = SLOT_ORDER.map((slot) => selection[slot]?.name).filter(
      (name): name is string => Boolean(name)
    );
    const newOutfit: SavedOutfit = {
      id: `of-${Date.now()}`,
      name: outfitName.trim(),
      garments: garmentNames,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setSavedOutfits((current) => [newOutfit, ...current]);
    setOutfitName('');
    setSelection({});
  };

  // Quita un outfit de la lista guardada.
  const handleDeleteOutfit = (id: string) => {
    setSavedOutfits((current) => current.filter((outfit) => outfit.id !== id));
  };

  // mientras carga se muestra el esqueleto
  if (isLoading) {
    return <PageSkeleton variant="form" />;
  }

  return (
    <section className="outfitPlannerPage">
      {/* Encabezado de la página */}
      <header className="outfitPlannerHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Mi eCloset
          </Text>
          <Title order={2}>Planificador de outfits</Title>
          <Text size="sm" c="dimmed">
            Combina prendas de tu clóset y guarda los looks que más te gusten.
          </Text>
        </div>
        <Group gap="sm">
          <Badge variant="light" color="teal">
            {selectedCount} de {SLOT_ORDER.length} espacios
          </Badge>
          <Button
            variant="default"
            component={Link}
            to="/ecloset/try-on"
            leftSection={<IconCheck size={16} />}
          >
            Probar este look
          </Button>
        </Group>
      </header>

      <div className="outfitPlannerGrid">
        {/* Clóset: prendas disponibles */}
        <Paper className="outfitPlannerColumn" p="md" radius="md" withBorder>
          <Title order={5} mb={4}>
            Mi clóset
          </Title>
          <Text size="xs" c="dimmed" mb="sm">
            Toca una prenda para colocarla en el outfit.
          </Text>
          <Stack gap={6}>
            {closetGarments.map((garment) => {
              const isSelected = selection[garment.slot]?.id === garment.id;
              return (
                <button
                  key={garment.id}
                  type="button"
                  className={`outfitGarment${isSelected ? ' outfitGarment--selected' : ''}`}
                  onClick={() => handlePick(garment)}
                >
                  <span>
                    <Text size="sm" fw={500} ta="left">
                      {garment.name}
                    </Text>
                    <Text size="xs" c="dimmed" ta="left">
                      {garment.slot}
                    </Text>
                  </span>
                  <Badge size="xs" variant="light" color={garment.color}>
                    {isSelected ? 'En uso' : 'Agregar'}
                  </Badge>
                </button>
              );
            })}
          </Stack>
        </Paper>

        {/* Lienzo del outfit */}
        <Paper className="outfitPlannerColumn outfitPlannerCanvas" p="md" radius="md" withBorder>
          <Title order={5} mb={4}>
            Lienzo del outfit
          </Title>
          <Text size="xs" c="dimmed" mb="sm">
            Cada prenda ocupa su espacio; usa la cruz para quitarla.
          </Text>
          <Stack gap={8}>
            {SLOT_ORDER.map((slot) => {
              const garment = selection[slot];
              return (
                <div key={slot} className={`outfitSlot${garment ? ' outfitSlot--filled' : ''}`}>
                  <div>
                    <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
                      {slot}
                    </Text>
                    <Text size="sm" fw={garment ? 600 : 400} c={garment ? undefined : 'dimmed'}>
                      {garment ? garment.name : 'Sin prenda'}
                    </Text>
                  </div>
                  {garment ? (
                    <ActionIcon
                      variant="subtle"
                      color="gray"
                      aria-label={`Quitar ${garment.name}`}
                      onClick={() => handleClear(slot)}
                    >
                      <IconX size={16} />
                    </ActionIcon>
                  ) : (
                    <IconPlus size={16} className="outfitSlotPlaceholder" />
                  )}
                </div>
              );
            })}
          </Stack>
          <Group gap="sm" mt="md" align="flex-end">
            <TextInput
              className="outfitNameInput"
              label="Nombre del outfit"
              placeholder="Ej. Look de viernes"
              value={outfitName}
              onChange={(event) => setOutfitName(event.currentTarget.value)}
            />
            <Button onClick={handleSave} disabled={!outfitName.trim() || selectedCount === 0}>
              Guardar outfit
            </Button>
          </Group>
        </Paper>

        {/* Outfits guardados */}
        <Paper className="outfitPlannerColumn" p="md" radius="md" withBorder>
          <Title order={5} mb={4}>
            Outfits guardados
          </Title>
          <Text size="xs" c="dimmed" mb="sm">
            {savedOutfits.length} looks en tu clóset.
          </Text>
          <Stack gap={8}>
            {savedOutfits.map((outfit) => (
              <div key={outfit.id} className="outfitSavedCard">
                <Group justify="space-between" wrap="nowrap" align="flex-start">
                  <div>
                    <Text size="sm" fw={600}>
                      {outfit.name}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {outfit.garments.join(' · ')}
                    </Text>
                    <Text size="xs" c="dimmed" mt={4}>
                      {outfit.createdAt}
                    </Text>
                  </div>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    aria-label={`Eliminar outfit ${outfit.name}`}
                    onClick={() => handleDeleteOutfit(outfit.id)}
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </div>
            ))}
            {savedOutfits.length === 0 && (
              <Text size="sm" c="dimmed">
                Todavía no has guardado outfits.
              </Text>
            )}
          </Stack>
        </Paper>
      </div>
    </section>
  );
}

export default OutfitPlanner;
