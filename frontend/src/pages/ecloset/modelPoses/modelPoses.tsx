/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE MODELOS Y POSES
   ========================================================================== */
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Modal,
  NumberInput,
  Paper,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconPhoto,
  IconPlus,
  IconSearch,
  IconSparkles,
  IconTrash,
} from '@tabler/icons-react';
import type { HeaderNavItem } from '../../../components/header/header';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import './modelPoses.css';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { usePageLoading } from '../../../hooks/usePageLoading';

/* ==========================================================================
   2. TIPOS DE DATOS DE LAS POSES
   ========================================================================== */

// Situación de la pose dentro de la cola de generación.
type PoseStatus = 'Generada' | 'En cola' | 'Fallida';

// Pose de modelo asociada a una prenda del catálogo.
interface PoseRow {
  id: string;
  name: string;
  model: string;
  pose: string;
  garment: string;
  createdAt: string;
  status: PoseStatus;
}

/* ==========================================================================
   3. CATÁLOGOS Y DATOS DE EJEMPLO
   ========================================================================== */

// Modelos disponibles para generar poses.
const MODEL_OPTIONS = ['Camila', 'Renata', 'Danna'];

// Poses que ofrece el generador.
const POSE_OPTIONS = ['Frontal', 'Tres cuartos', 'Caminando', 'Sentada'];

// Prendas del catálogo que se pueden vincular a una pose.
const GARMENT_OPTIONS = ['Blazer Olivia', 'Vestido Lumen', 'Jeans Atlas', 'Botín Roca'];

// Color de la píldora según la situación de la pose.
const STATUS_COLORS: Record<PoseStatus, string> = {
  Generada: 'teal',
  'En cola': 'yellow',
  Fallida: 'red',
};

// Poses de ejemplo mientras no existe la API de imágenes.
const initialPoses: PoseRow[] = [
  { id: 'po-1', name: 'Look editorial de oficina', model: 'Camila', pose: 'Frontal', garment: 'Blazer Olivia', createdAt: '2026-11-24', status: 'Generada' },
  { id: 'po-2', name: 'Vestido de noche', model: 'Renata', pose: 'Tres cuartos', garment: 'Vestido Lumen', createdAt: '2026-11-23', status: 'Generada' },
  { id: 'po-3', name: 'Casual de fin de semana', model: 'Danna', pose: 'Caminando', garment: 'Jeans Atlas', createdAt: '2026-11-22', status: 'Generada' },
  { id: 'po-4', name: 'Calzado en detalle', model: 'Camila', pose: 'Sentada', garment: 'Botín Roca', createdAt: '2026-11-21', status: 'En cola' },
  { id: 'po-5', name: 'Prueba de iluminación', model: 'Renata', pose: 'Frontal', garment: 'Blazer Olivia', createdAt: '2026-11-20', status: 'Fallida' },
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

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

// Borrador del formulario de generación de poses.
interface PoseDraft {
  model: string;
  pose: string;
  garment: string;
  quantity: number;
}

// Valores iniciales del formulario.
const emptyDraft: PoseDraft = {
  model: MODEL_OPTIONS[0]!,
  pose: POSE_OPTIONS[0]!,
  garment: GARMENT_OPTIONS[0]!,
  quantity: 2,
};

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function ModelPoses() {
  // estado de carga inicial mientras llegan los datos
  const isLoading = usePageLoading();

  useLayoutNavItems<HeaderNavItem>(eclosetHeaderItems);

  const [rows, setRows] = useState<PoseRow[]>(initialPoses);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todas');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<PoseDraft>(emptyDraft);

  // Poses que cumplen la búsqueda y el filtro de estado.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        row.model.toLowerCase().includes(term) ||
        row.garment.toLowerCase().includes(term);
      const matchesStatus = statusFilter === 'Todas' || row.status === statusFilter;
      return matchesTerm && matchesStatus;
    });
  }, [rows, search, statusFilter]);

  // Indicadores de la parte superior.
  const readyCount = rows.filter((row) => row.status === 'Generada').length;
  const queuedCount = rows.filter((row) => row.status === 'En cola').length;

  // Abre el formulario con los valores por defecto.
  const handleOpenForm = () => {
    setDraft(emptyDraft);
    openForm();
  };

  // Encola las poses solicitadas según la cantidad elegida.
  const handleGenerate = () => {
    const createdAt = new Date().toISOString().slice(0, 10);
    const quantity = Math.max(1, Math.min(draft.quantity, 6));
    const created: PoseRow[] = Array.from({ length: quantity }, (_, index) => ({
      id: `po-${Date.now()}-${index}`,
      name: `${draft.pose} · ${draft.garment}`,
      model: draft.model,
      pose: draft.pose,
      garment: draft.garment,
      createdAt,
      status: 'En cola',
    }));
    setRows((current) => [...created, ...current]);
    closeForm();
  };

  // Quita la pose de la galería.
  const handleDelete = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  // mientras carga se muestra el esqueleto
  if (isLoading) {
    return <PageSkeleton variant="grid" />;
  }

  return (
    <section className="modelPosesPage">
      {/* Encabezado de la página */}
      <header className="modelPosesHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Mi eCloset
          </Text>
          <Title order={2}>Modelos y poses</Title>
          <Text size="sm" c="dimmed">
            Genera y organiza poses de modelo con las prendas del catálogo.
          </Text>
        </div>
        <Group gap="sm">
          <Button
            variant="default"
            component={Link}
            to="/ecloset/try-on"
            leftSection={<IconSparkles size={16} />}
          >
            Ir al probador
          </Button>
          <Button leftSection={<IconPlus size={16} />} onClick={handleOpenForm}>
            Generar poses
          </Button>
        </Group>
      </header>

      {/* Indicadores rápidos */}
      <div className="modelPosesStats">
        <Paper className="modelPosesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Poses en galería
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="modelPosesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Generadas
          </Text>
          <Text fw={700} size="lg" c="teal">
            {readyCount}
          </Text>
        </Paper>
        <Paper className="modelPosesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            En cola
          </Text>
          <Text fw={700} size="lg" c="yellow">
            {queuedCount}
          </Text>
        </Paper>
        <Paper className="modelPosesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Modelos disponibles
          </Text>
          <Text fw={700} size="lg">
            {MODEL_OPTIONS.length}
          </Text>
        </Paper>
      </div>

      {/* Barra de filtros */}
      <Group className="modelPosesFilters" gap="sm">
        <TextInput
          className="modelPosesSearch"
          placeholder="Buscar por pose, modelo o prenda"
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
        <Select
          data={['Todas', 'Generada', 'En cola', 'Fallida']}
          value={statusFilter}
          onChange={(value) => setStatusFilter(value ?? 'Todas')}
          allowDeselect={false}
          w={170}
          aria-label="Filtrar por estado"
        />
        <Text size="xs" c="dimmed">
          {filteredRows.length} de {rows.length}
        </Text>
      </Group>

      {/* Galería de poses */}
      {filteredRows.length === 0 ? (
        <Paper p="xl" radius="md" withBorder>
          <Text size="sm" c="dimmed" ta="center">
            No hay poses con esos filtros.
          </Text>
        </Paper>
      ) : (
        <div className="modelPosesGrid">
          {filteredRows.map((row) => (
            <Paper key={row.id} className="modelPosesCard" radius="md" withBorder>
              {/* Espacio de la imagen: se llenará cuando conectemos la API de imágenes */}
              <div className="modelPosesPreview">
                <IconPhoto size={28} stroke={1.4} />
                <Text size="xs" c="dimmed">
                  Vista previa pendiente
                </Text>
              </div>
              <div className="modelPosesCardBody">
                <Group justify="space-between" wrap="nowrap" align="flex-start">
                  <div>
                    <Text size="sm" fw={600} lineClamp={1}>
                      {row.name}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {row.model} · Pose {row.pose.toLowerCase()}
                    </Text>
                  </div>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    aria-label={`Eliminar pose ${row.name}`}
                    onClick={() => handleDelete(row.id)}
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
                <Group justify="space-between" mt="xs">
                  <Badge variant="outline" color="gray">
                    {row.garment}
                  </Badge>
                  <Badge variant="light" color={STATUS_COLORS[row.status]}>
                    {row.status}
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed" mt={6}>
                  {row.createdAt}
                </Text>
              </div>
            </Paper>
          ))}
        </div>
      )}

      {/* Formulario para encolar nuevas poses */}
      <Modal opened={formOpened} onClose={closeForm} title="Generar poses" centered>
        <Stack gap="sm">
          <Select
            label="Modelo"
            data={MODEL_OPTIONS}
            value={draft.model}
            onChange={(value) =>
              setDraft((current) => ({ ...current, model: value ?? MODEL_OPTIONS[0]! }))
            }
            allowDeselect={false}
          />
          <Select
            label="Pose"
            data={POSE_OPTIONS}
            value={draft.pose}
            onChange={(value) =>
              setDraft((current) => ({ ...current, pose: value ?? POSE_OPTIONS[0]! }))
            }
            allowDeselect={false}
          />
          <Select
            label="Prenda"
            data={GARMENT_OPTIONS}
            value={draft.garment}
            onChange={(value) =>
              setDraft((current) => ({ ...current, garment: value ?? GARMENT_OPTIONS[0]! }))
            }
            allowDeselect={false}
          />
          <NumberInput
            label="Cantidad de variantes"
            description="Máximo 6 variantes por solicitud"
            min={1}
            max={6}
            value={draft.quantity}
            onChange={(value) =>
              setDraft((current) => ({ ...current, quantity: toNumber(value) }))
            }
          />
          <Text size="xs" c="dimmed">
            Las poses se encolan y se mostrarán aquí cuando el servicio de imágenes responda.
          </Text>
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button onClick={handleGenerate}>Encolar poses</Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default ModelPoses;
