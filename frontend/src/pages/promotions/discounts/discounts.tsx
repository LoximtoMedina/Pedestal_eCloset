/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE DESCUENTOS
   ========================================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  MultiSelect,
  NumberInput,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAlertCircle,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import { useAuth } from '../../../hooks/authHook';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { formatPrice } from '../../../utils/formatoPrecio';
import { getCatalog, getCatalogFilters } from '../../../services/shopService';
import {
  createDiscount,
  deactivateDiscount,
  getDiscountImpact,
  listDiscounts,
  updateDiscount,
  type DiscountImpact,
  type DiscountItem,
} from '../../../services/promotionsService';
import './discounts.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LOS DESCUENTOS
   ========================================================================== */

// Situación de la campaña: se deduce comparando sus fechas con hoy.
type DiscountStatus = 'Activo' | 'Programado' | 'Finalizado';

// El backend solo permite descontar una prenda o un tipo de prenda.
type TargetKind = 'CLOTHE' | 'TYPE';

// Borrador del formulario de alta y edición.
interface DiscountDraft {
  id: number | null;
  name: string;
  percentage: number;
  startsAt: string;
  endsAt: string;
  targetKind: TargetKind;
  // ids elegidos en el MultiSelect (siempre texto en Mantine)
  targetIds: string[];
}

// Color de la píldora según la situación del descuento.
const STATUS_COLORS: Record<DiscountStatus, string> = {
  Activo: 'teal',
  Programado: 'blue',
  Finalizado: 'gray',
};

// Opciones de los filtros (la primera es siempre "Todos").
const STATUS_FILTER_OPTIONS = ['Todos', 'Activo', 'Programado', 'Finalizado'];
const TARGET_KIND_OPTIONS: { value: TargetKind; label: string }[] = [
  { value: 'CLOTHE', label: 'Prenda' },
  { value: 'TYPE', label: 'Tipo de prenda' },
];

// Día de hoy en formato ISO corto, para comparar con las fechas.
const today = () => new Date().toISOString().slice(0, 10);

// Deduce la situación de la campaña comparando sus fechas con hoy.
function getDiscountStatus(row: DiscountItem): DiscountStatus {
  if (row.startDate > today()) return 'Programado';
  if (row.endDate < today()) return 'Finalizado';
  return 'Activo';
}

// El backend devuelve las fechas en ISO; la tabla solo muestra el día.
const formatDate = (value: string) => (value ? value.slice(0, 10) : '—');

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

// Descuento vacío que precarga el formulario de alta.
const emptyDiscount: DiscountDraft = {
  id: null,
  name: '',
  percentage: 10,
  startsAt: today(),
  endsAt: '',
  targetKind: 'CLOTHE',
  targetIds: [],
};

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Discounts() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const { hasPermission } = useAuth();
  const canDelete = hasPermission('promotion.delete');

  const [rows, setRows] = useState<DiscountItem[]>([]);
  const [impact, setImpact] = useState<DiscountImpact[]>([]);
  // nombres de prendas y tipos de prenda para mostrar los objetivos
  const [clotheNames, setClotheNames] = useState<Record<number, string>>({});
  const [typeNames, setTypeNames] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [kindFilter, setKindFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<DiscountDraft>(emptyDiscount);

  // Trae los descuentos, su impacto y el catálogo con sus tipos.
  const loadDiscounts = useCallback(async () => {
    try {
      setError(null);
      const [page, impactRows] = await Promise.all([
        listDiscounts({ page: 1, pageSize: 100 }),
        getDiscountImpact().catch(() => []),
      ]);
      setRows(page.items);
      setImpact(impactRows);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudieron cargar los descuentos.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // carga inicial: descuentos y catálogo (prendas + tipos)
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      listDiscounts({ page: 1, pageSize: 100 }),
      getDiscountImpact().catch(() => [] as DiscountImpact[]),
      getCatalog({ page: 1, pageSize: 100 }),
      getCatalogFilters(),
    ])
      .then(([page, impactRows, catalog, filters]) => {
        if (cancelled) return;
        setRows(page.items);
        setImpact(impactRows);
        setClotheNames(
          Object.fromEntries(catalog.items.map((item) => [item.id, item.name]))
        );
        setTypeNames(
          Object.fromEntries(filters.types.map((type) => [type.id, type.name]))
        );
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error
              ? caught.message
              : 'No se pudieron cargar los descuentos.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Nombre legible de cada objetivo del descuento.
  const targetLabels = useCallback(
    (row: DiscountItem) =>
      row.targets.map((target) =>
        target.clotheId !== null
          ? (clotheNames[target.clotheId] ?? `Prenda #${target.clotheId}`)
          : (typeNames[target.clotheTypeId ?? 0] ?? `Tipo #${target.clotheTypeId}`)
      ),
    [clotheNames, typeNames]
  );

  // Líneas y monto ya descontados por campaña.
  const impactOf = (row: DiscountItem) =>
    impact.find((item) => item.discountId === row.id) ?? null;

  // Descuentos que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const labels = targetLabels(row);
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        labels.some((label) => label.toLowerCase().includes(term));
      const matchesStatus =
        statusFilter === 'Todos' || getDiscountStatus(row) === statusFilter;
      const matchesKind =
        kindFilter === 'Todos' ||
        row.targets.some((target) =>
          kindFilter === 'Prenda' ? target.clotheId !== null : target.clotheTypeId !== null
        );
      return matchesTerm && matchesStatus && matchesKind;
    });
  }, [rows, search, statusFilter, kindFilter, targetLabels]);

  // Indicadores de la parte superior.
  const activeRows = rows.filter((row) => getDiscountStatus(row) === 'Activo');
  const activeCount = activeRows.length;
  const affectedTotal = activeRows.reduce(
    (sum, row) => sum + (impactOf(row)?.linesAffected ?? 0),
    0
  );
  const averagePercentage =
    activeCount === 0
      ? 0
      : Math.round(activeRows.reduce((sum, row) => sum + row.percentage, 0) / activeCount);

  // Opciones del formulario: prendas o tipos según lo elegido.
  const draftOptions = Object.entries(
    draft.targetKind === 'CLOTHE' ? clotheNames : typeNames
  ).map(([id, name]) => ({ value: id, label: name }));

  // Abre el formulario vacío para crear un descuento.
  const handleCreate = () => {
    setDraft(emptyDiscount);
    openForm();
  };

  // Abre el formulario con los datos del descuento seleccionado.
  const handleEdit = (row: DiscountItem) => {
    const first = row.targets[0];
    setDraft({
      id: row.id,
      name: row.name,
      percentage: row.percentage,
      startsAt: row.startDate,
      endsAt: row.endDate,
      targetKind: first?.clotheId != null ? 'CLOTHE' : 'TYPE',
      targetIds: row.targets
        .map((target) =>
          target.clotheId !== null ? String(target.clotheId) : String(target.clotheTypeId)
        )
        .filter((id) => id !== 'null'),
    });
    openForm();
  };

  // Guarda el borrador: crea el descuento o actualiza el existente.
  const handleSave = async () => {
    if (
      !draft.name.trim() ||
      !draft.startsAt ||
      !draft.endsAt ||
      draft.targetIds.length === 0 ||
      saving
    ) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const payload = {
        name: draft.name.trim(),
        startDate: draft.startsAt,
        endDate: draft.endsAt,
        percentage: draft.percentage,
        active: true,
        // el DTO acepta ambos campos; solo viaja el que corresponde
        targets: draft.targetIds.map((id) =>
          draft.targetKind === 'CLOTHE'
            ? { clotheId: Number(id), clotheTypeId: null }
            : { clotheId: null, clotheTypeId: Number(id) }
        ),
      };

      if (draft.id === null) {
        await createDiscount(payload);
      } else {
        await updateDiscount(draft.id, payload);
      }

      closeForm();
      await loadDiscounts();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el descuento.');
    } finally {
      setSaving(false);
    }
  };

  // Borrado lógico del descuento (Active = 0).
  const handleDelete = async (row: DiscountItem) => {
    setError(null);
    try {
      await deactivateDiscount(row.id);
      await loadDiscounts();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'No se pudo desactivar el descuento.'
      );
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="discountsPage">
      {/* Encabezado de la página */}
      <header className="discountsPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Promociones
          </Text>
          <Title order={3}>Descuentos</Title>
          <Text size="sm" c="dimmed">
            Campañas por prenda o tipo de prenda con su vigencia y su impacto.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nuevo descuento
        </Button>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Indicadores rápidos */}
      <div className="discountsStats">
        <Paper className="discountsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Campañas
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="discountsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Activas
          </Text>
          <Text fw={700} size="lg" c="teal">
            {activeCount}
          </Text>
        </Paper>
        <Paper className="discountsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Líneas afectadas
          </Text>
          <Text fw={700} size="lg">
            {affectedTotal}
          </Text>
        </Paper>
        <Paper className="discountsStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Descuento promedio
          </Text>
          <Text fw={700} size="lg" c="violet">
            {averagePercentage}%
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="discountsFilters" gap="sm">
          <TextInput
            className="discountsSearch"
            placeholder="Buscar por campaña o prenda"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={170}
            aria-label="Filtrar por estado"
          />
          <Select
            data={['Todos', ...TARGET_KIND_OPTIONS.map((kind) => kind.label)]}
            value={kindFilter}
            onChange={(value) => setKindFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={190}
            aria-label="Filtrar por objetivo"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="discountsTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Campaña</Table.Th>
                <Table.Th>Objetivo</Table.Th>
                <Table.Th>Aplica a</Table.Th>
                <Table.Th>Descuento</Table.Th>
                <Table.Th>Impacto</Table.Th>
                <Table.Th>Vigencia</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => {
                const status = getDiscountStatus(row);
                const rowImpact = impactOf(row);
                const labels = targetLabels(row);

                return (
                  <Table.Tr key={row.id}>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {row.name}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="outline" color="gray">
                        {row.targets.every((target) => target.clotheId !== null)
                          ? 'Prenda'
                          : 'Tipo de prenda'}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" maw={220} truncate title={labels.join(', ')}>
                        {labels.join(', ')}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" color="violet">
                        {row.percentage}%
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      {rowImpact ? (
                        <Text size="xs" c="dimmed">
                          {rowImpact.linesAffected} líneas ·{' '}
                          {formatPrice(rowImpact.totalDiscounted)}
                        </Text>
                      ) : (
                        <Text size="xs" c="dimmed">
                          Sin uso
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" c="dimmed">
                        {formatDate(row.startDate)} → {formatDate(row.endDate)}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={STATUS_COLORS[status]}>
                        {status}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4} justify="flex-end" wrap="nowrap">
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          aria-label={`Editar descuento ${row.name}`}
                          onClick={() => handleEdit(row)}
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                        {canDelete && (
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            aria-label={`Desactivar descuento ${row.name}`}
                            onClick={() => void handleDelete(row)}
                          >
                            <IconTrash size={16} />
                          </ActionIcon>
                        )}
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={8}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay descuentos con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición del descuento */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? 'Editar descuento' : 'Nuevo descuento'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Nombre de la campaña"
            placeholder="Ej. Abrigos de temporada"
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.currentTarget.value }))
            }
          />
          <Group grow>
            <Select
              label="Objetivo"
              data={TARGET_KIND_OPTIONS}
              value={draft.targetKind}
              onChange={(value) =>
                setDraft((current) => ({
                  ...current,
                  targetKind: (value as TargetKind) ?? 'CLOTHE',
                  // al cambiar de objetivo se limpian los ids elegidos
                  targetIds: [],
                }))
              }
              allowDeselect={false}
            />
            <NumberInput
              label="Porcentaje"
              min={1}
              max={100}
              decimalScale={2}
              value={draft.percentage}
              onChange={(value) =>
                setDraft((current) => ({ ...current, percentage: toNumber(value) }))
              }
            />
          </Group>
          <MultiSelect
            label={draft.targetKind === 'CLOTHE' ? 'Prendas' : 'Tipos de prenda'}
            placeholder="Elige al menos uno"
            data={draftOptions}
            value={draft.targetIds}
            onChange={(value) => setDraft((current) => ({ ...current, targetIds: value }))}
            searchable
            hidePickedOptions
          />
          <Group grow>
            <TextInput
              type="date"
              label="Inicia"
              value={draft.startsAt}
              onChange={(event) =>
                setDraft((current) => ({ ...current, startsAt: event.currentTarget.value }))
              }
            />
            <TextInput
              type="date"
              label="Termina"
              value={draft.endsAt}
              onChange={(event) =>
                setDraft((current) => ({ ...current, endsAt: event.currentTarget.value }))
              }
            />
          </Group>
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handleSave()}
              loading={saving}
              disabled={
                !draft.name.trim() ||
                !draft.startsAt ||
                !draft.endsAt ||
                draft.targetIds.length === 0
              }
            >
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Discounts;
