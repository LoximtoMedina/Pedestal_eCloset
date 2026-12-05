/* ==========================================================================
   1. DEPENDENCIAS DEL PROBADOR VIRTUAL
   ========================================================================== */
import { useState } from 'react';
import { Link } from 'react-router';
import {
  Badge,
  Button,
  Group,
  Paper,
  Select,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { IconHanger, IconPhoto, IconSparkles } from '@tabler/icons-react';
import type { HeaderNavItem } from '../../../components/header/header';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './tryOn.css';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { usePageLoading } from '../../../hooks/usePageLoading';

/* ==========================================================================
   2. TIPOS DE DATOS DEL PROBADOR
   ========================================================================== */

// Resultado de una prueba hecha con el probador virtual.
interface TryOnResult {
  id: string;
  garment: string;
  size: string;
  pose: string;
  createdAt: string;
}

/* ==========================================================================
   3. CATÁLOGOS Y DATOS DE EJEMPLO
   ========================================================================== */

// Prendas del catálogo disponibles para probar.
const GARMENT_OPTIONS = ['Blazer Olivia', 'Vestido Lumen', 'Jeans Atlas', 'Botín Roca', 'Bolso Marea'];

// Tallas que admite el probador.
const SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL'];

// Poses del modelo para la vista previa.
const POSE_OPTIONS = ['Frontal', 'Tres cuartos', 'Caminando', 'Sentada'];

// Pruebas recientes de ejemplo.
const initialResults: TryOnResult[] = [
  { id: 'tr-1', garment: 'Blazer Olivia', size: 'M', pose: 'Frontal', createdAt: '2026-11-24 18:10' },
  { id: 'tr-2', garment: 'Vestido Lumen', size: 'S', pose: 'Tres cuartos', createdAt: '2026-11-22 12:45' },
  { id: 'tr-3', garment: 'Botín Roca', size: 'L', pose: 'Caminando', createdAt: '2026-11-20 09:30' },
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
function TryOn() {
  // estado de carga inicial mientras llegan los datos
  const isLoading = usePageLoading();

  useLayoutNavItems<HeaderNavItem>(eclosetHeaderItems);

  const [garment, setGarment] = useState(GARMENT_OPTIONS[0]!);
  const [size, setSize] = useState(SIZE_OPTIONS[2]!);
  const [pose, setPose] = useState(POSE_OPTIONS[0]!);
  const [results, setResults] = useState<TryOnResult[]>(initialResults);
  const [current, setCurrent] = useState<TryOnResult | null>(null);

  // Registra la prueba con la prenda, talla y pose elegidas.
  const handleTryOn = () => {
    const result: TryOnResult = {
      id: `tr-${Date.now()}`,
      garment,
      size,
      pose,
      createdAt: new Date().toLocaleString('es-MX', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setCurrent(result);
    setResults((existing) => [result, ...existing]);
  };

  // mientras carga se muestra el esqueleto
  if (isLoading) {
    return <PageSkeleton variant="detail" />;
  }

  return (
    <section className="tryOnPage">
      {/* Encabezado de la página */}
      <header className="tryOnHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Mi eCloset
          </Text>
          <Title order={2}>Probador virtual</Title>
          <Text size="sm" c="dimmed">
            Prueba prendas del catálogo sobre un modelo antes de comprarlas.
          </Text>
        </div>
        <Group gap="sm">
          <Button
            variant="default"
            component={Link}
            to="/ecloset/outfit-planner"
            leftSection={<IconHanger size={16} />}
          >
            Armar un outfit
          </Button>
          <Button leftSection={<IconSparkles size={16} />} onClick={handleTryOn}>
            Probar prenda
          </Button>
        </Group>
      </header>

      <div className="tryOnGrid">
        {/* Selector de prenda, talla y pose */}
        <Paper className="tryOnPanel" p="md" radius="md" withBorder>
          <Title order={5} mb="sm">
            Configura tu prueba
          </Title>
          <Stack gap="sm">
            <Select
              label="Prenda"
              data={GARMENT_OPTIONS}
              value={garment}
              onChange={(value) => setGarment(value ?? GARMENT_OPTIONS[0]!)}
              allowDeselect={false}
            />
            <Select
              label="Talla"
              data={SIZE_OPTIONS}
              value={size}
              onChange={(value) => setSize(value ?? SIZE_OPTIONS[2]!)}
              allowDeselect={false}
            />
            <Select
              label="Pose del modelo"
              data={POSE_OPTIONS}
              value={pose}
              onChange={(value) => setPose(value ?? POSE_OPTIONS[0]!)}
              allowDeselect={false}
            />
            <Button fullWidth leftSection={<IconSparkles size={16} />} onClick={handleTryOn}>
              Generar vista previa
            </Button>
            <Text size="xs" c="dimmed">
              La imagen del modelo con la prenda puesta se mostrará aquí cuando conectemos
              el servicio de imágenes.
            </Text>
          </Stack>
        </Paper>

        {/* Vista previa de la prueba */}
        <Paper className="tryOnPanel tryOnPreviewPanel" p="md" radius="md" withBorder>
          <Group justify="space-between" mb="sm">
            <Title order={5}>Vista previa</Title>
            {current && (
              <Badge variant="light" color="teal">
                Prueba generada
              </Badge>
            )}
          </Group>
          <div className="tryOnPreview">
            <IconPhoto size={34} stroke={1.2} />
            <Text size="sm" c="dimmed" ta="center">
              {current
                ? 'La imagen del modelo se mostrará al conectar la API de imágenes.'
                : 'Elige prenda, talla y pose para generar tu primera prueba.'}
            </Text>
          </div>
          <div className="tryOnDetails">
            <div>
              <Text size="xs" c="dimmed">
                Prenda
              </Text>
              <Text size="sm" fw={600}>
                {current?.garment ?? garment}
              </Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">
                Talla
              </Text>
              <Text size="sm" fw={600}>
                {current?.size ?? size}
              </Text>
            </div>
            <div>
              <Text size="xs" c="dimmed">
                Pose
              </Text>
              <Text size="sm" fw={600}>
                {current?.pose ?? pose}
              </Text>
            </div>
          </div>
        </Paper>

        {/* Historial de pruebas */}
        <Paper className="tryOnPanel" p="md" radius="md" withBorder>
          <Title order={5} mb={4}>
            Pruebas recientes
          </Title>
          <Text size="xs" c="dimmed" mb="sm">
            {results.length} pruebas guardadas en tu cuenta.
          </Text>
          <Stack gap={8}>
            {results.map((result) => (
              <div key={result.id} className="tryOnHistoryCard">
                <Text size="sm" fw={600}>
                  {result.garment}
                </Text>
                <Text size="xs" c="dimmed">
                  Talla {result.size} · Pose {result.pose.toLowerCase()}
                </Text>
                <Text size="xs" c="dimmed" mt={4}>
                  {result.createdAt}
                </Text>
              </div>
            ))}
          </Stack>
        </Paper>
      </div>
    </section>
  );
}

export default TryOn;
