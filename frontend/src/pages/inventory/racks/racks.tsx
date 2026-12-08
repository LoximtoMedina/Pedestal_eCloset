/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE ESTANTERÍAS
   ========================================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAlertCircle,
  IconBox,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import { useStoreScope } from '../../../hooks/useStoreScope';
import { useAuth } from '../../../hooks/authHook';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import {
  createCubicle,
  createRack,
  deactivateCubicle,
  deactivateRack,
  listRacks,
  updateRack,
  type RackItem,
} from '../../../services/inventoryService';
import './racks.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LAS ESTANTERÍAS
   ========================================================================== */

// Borrador del formulario de alta y edición.
interface RackDraft {
  id: number | null;
  rackNumber: string;
  zone: string;
  name: string;
  description: string;
  storeId: string;
}

// Opciones del filtro de estado.
const STATUS_OPTIONS = ['Todas', 'Activas', 'Inactivas'];

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Racks() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const { hasPermission } = useAuth();
  const canCreate = hasPermission('inventory.create');
  const canUpdate = hasPermission('inventory.update');
  const canDelete = hasPermission('inventory.delete');

  // Tienda del alcance: la del token o la que elija un jefe de área o superior.
  const {
    options: storeOptions,
    storeId,
    setStoreId,
    storeIdNumber,
    loading: storeLoading,
  } = useStoreScope();

  const [racks, setRacks] = useState<RackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState('Todas');
  const [statusFilter, setStatusFilter] = useState('Todas');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [cubiclesOpened, { open: openCubicles, close: closeCubicles }] = useDisclosure(false);
  const [draft, setDraft] = useState<RackDraft>({
    id: null,
    rackNumber: '',
    zone: '',
    name: '',
    description: '',
    storeId: '',
  });
  const [selectedRack, setSelectedRack] = useState<RackItem | null>(null);
  const [cubicleNumber, setCubicleNumber] = useState('');
  const [cubicleName, setCubicleName] = useState('');

  // Trae el árbol de estanterías de la tienda (o de todo el alcance del token).
  const loadRacks = useCallback(async () => {
    if (storeIdNumber === undefined) {
      return;
    }
    try {
      setError(null);
      setRacks(await listRacks(storeIdNumber));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudieron cargar las estanterías.'
      );
    } finally {
      setLoading(false);
    }
  }, [storeIdNumber]);

  useEffect(() => {
    void loadRacks();
  }, [loadRacks]);

  // Zonas presentes en los datos, para el filtro.
  const zoneOptions = useMemo(
    () => ['Todas', ...new Set(racks.map((rack) => rack.zone).filter(Boolean))],
    [racks]
  );

  // Estanterías que cumplen la búsqueda y los filtros activos.
  const filteredRacks = useMemo(() => {
    const term = search.trim().toLowerCase();
    return racks.filter((rack) => {
      const matchesTerm =
        term.length === 0 ||
        rack.rackNumber.toLowerCase().includes(term) ||
        (rack.name ?? '').toLowerCase().includes(term) ||
        rack.zone.toLowerCase().includes(term);
      const matchesZone = zoneFilter === 'Todas' || rack.zone === zoneFilter;
      const matchesStatus =
        statusFilter === 'Todas' ||
        (statusFilter === 'Activas' ? rack.active : !rack.active);
      return matchesTerm && matchesZone && matchesStatus;
    });
  }, [racks, search, zoneFilter, statusFilter]);

  // Totales del encabezado.
  const totalCubicles = racks.reduce((sum, rack) => sum + rack.cubicles.length, 0);
  const totalQuantity = racks.reduce(
    (sum, rack) => sum + rack.cubicles.reduce((inner, cubicle) => inner + cubicle.totalQuantity, 0),
    0
  );
  const inactiveCount = racks.filter((rack) => !rack.active).length;

  // Abre el formulario en blanco para crear una estantería.
  const handleOpenCreate = () => {
    setDraft({
      id: null,
      rackNumber: '',
      zone: '',
      name: '',
      description: '',
      storeId: storeOptions[0]?.value ?? '',
    });
    openForm();
  };

  // Abre el formulario con los datos de la estantería que se va a editar.
  const handleOpenEdit = (rack: RackItem) => {
    setDraft({
      id: rack.id,
      rackNumber: rack.rackNumber,
      zone: rack.zone,
      name: rack.name ?? '',
      description: rack.description ?? '',
      storeId: String(rack.storeId),
    });
    openForm();
  };

  // Crea o actualiza la estantería contra la API.
  const handleSave = async () => {
    if (!draft.rackNumber.trim() || !draft.zone.trim() || !draft.storeId || saving) return;

    setSaving(true);
    setError(null);
    try {
      const payload = {
        storeId: Number(draft.storeId),
        rackNumber: draft.rackNumber.trim().toUpperCase(),
        zone: draft.zone.trim(),
        name: draft.name.trim() || null,
        description: draft.description.trim() || null,
      };

      if (draft.id === null) {
        await createRack(payload);
      } else {
        await updateRack(draft.id, payload);
      }

      closeForm();
      await loadRacks();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'No se pudo guardar la estantería.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Borrado lógico: se rechaza si la estantería todavía guarda stock.
  const handleRemove = async (rack: RackItem) => {
    setError(null);
    try {
      await deactivateRack(rack.id);
      await loadRacks();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'No se pudo desactivar la estantería.'
      );
    }
  };

  // Abre la gestión de cubículos de una estantería.
  const handleOpenCubicles = (rack: RackItem) => {
    setSelectedRack(rack);
    setCubicleNumber('');
    setCubicleName('');
    openCubicles();
  };

  // Agrega un cubículo a la estantería seleccionada.
  const handleAddCubicle = async () => {
    if (!selectedRack || !cubicleNumber.trim() || saving) return;

    setSaving(true);
    setError(null);
    try {
      await createCubicle(selectedRack.id, {
        cubicleNumber: cubicleNumber.trim().toUpperCase(),
        name: cubicleName.trim() || null,
        description: null,
      });
      setCubicleNumber('');
      setCubicleName('');
      await loadRacks();
      const refreshed = await listRacks();
      setSelectedRack(
        refreshed.find((rack) => rack.id === selectedRack.id) ?? selectedRack
      );
    } catch (cubicleError) {
      setError(
        cubicleError instanceof Error ? cubicleError.message : 'No se pudo crear el cubículo.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Borrado lógico del cubículo.
  const handleRemoveCubicle = async (cubicleId: number) => {
    setError(null);
    try {
      await deactivateCubicle(cubicleId);
      await loadRacks();
      const refreshed = await listRacks();
      if (selectedRack) {
        setSelectedRack(
          refreshed.find((rack) => rack.id === selectedRack.id) ?? selectedRack
        );
      }
    } catch (cubicleError) {
      setError(
        cubicleError instanceof Error
          ? cubicleError.message
          : 'No se pudo desactivar el cubículo.'
      );
    }
  };

  if (loading || storeLoading) {
    return <PageSkeleton variant="list" />;
  }

  if (!storeId) {
    return (
      <section className="racksPage">
        <Alert color="orange" icon={<IconAlertCircle size={16} />}>
          Tu cuenta no tiene una tienda disponible para consultar el inventario.
        </Alert>
      </section>
    );
  }

  const canSave = draft.rackNumber.trim().length > 0 && draft.zone.trim().length > 0 && Boolean(draft.storeId);

  return (
    <section className="racksPage">
      {/* Encabezado con título, totales y acción principal */}
      <header className="racksPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Inventario
          </Text>
          <Title order={3}>Estanterías</Title>
          <Text size="sm" c="dimmed">
            {racks.length} estanterías · {totalCubicles} cubículos · {totalQuantity} prendas
            almacenadas · {inactiveCount} inactivas
          </Text>
        </div>
        {canCreate && (
          <Button leftSection={<IconPlus size={16} />} onClick={handleOpenCreate}>
            Nueva estantería
          </Button>
        )}
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="racksFilters" gap="sm">
          <TextInput
            className="racksSearch"
            placeholder="Buscar por código, nombre o zona"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          {storeOptions.length > 1 && (
            <Select
              data={storeOptions}
              value={storeId}
              onChange={(value) => setStoreId(value ?? '')}
              allowDeselect={false}
              w={230}
              searchable
              aria-label="Tienda"
            />
          )}
          <Select
            data={zoneOptions}
            value={zoneFilter}
            onChange={(value) => setZoneFilter(value ?? 'Todas')}
            allowDeselect={false}
            w={190}
            aria-label="Filtrar por zona"
          />
          <Select
            data={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todas')}
            allowDeselect={false}
            w={160}
            aria-label="Filtrar por estado"
          />
          <Text size="xs" c="dimmed">
            {filteredRacks.length} de {racks.length}
          </Text>
        </Group>

        <div className="racksTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Estantería</Table.Th>
                <Table.Th>Zona</Table.Th>
                <Table.Th>Cubículos</Table.Th>
                <Table.Th>Prendas</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRacks.map((rack) => {
                const stored = rack.cubicles.reduce(
                  (sum, cubicle) => sum + cubicle.totalQuantity,
                  0
                );

                return (
                  <Table.Tr key={rack.id}>
                    <Table.Td>
                      <Text className="rackCode" size="sm">
                        {rack.rackNumber}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {rack.name || 'Sin nombre'}
                      </Text>
                    </Table.Td>
                    <Table.Td>{rack.zone}</Table.Td>
                    <Table.Td>{rack.cubicles.length}</Table.Td>
                    <Table.Td>{stored}</Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={rack.active ? 'teal' : 'gray'}>
                        {rack.active ? 'Activa' : 'Inactiva'}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4} justify="flex-end" wrap="nowrap">
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          aria-label={`Cubículos de ${rack.rackNumber}`}
                          onClick={() => handleOpenCubicles(rack)}
                        >
                          <IconBox size={16} />
                        </ActionIcon>
                        {canUpdate && (
                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            aria-label={`Editar ${rack.rackNumber}`}
                            onClick={() => handleOpenEdit(rack)}
                          >
                            <IconPencil size={16} />
                          </ActionIcon>
                        )}
                        {canDelete && (
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            aria-label={`Desactivar ${rack.rackNumber}`}
                            onClick={() => void handleRemove(rack)}
                          >
                            <IconTrash size={16} />
                          </ActionIcon>
                        )}
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
              {filteredRacks.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={6}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay estanterías con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id === null ? 'Nueva estantería' : `Editar ${draft.rackNumber}`}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Código"
            placeholder="RK-08"
            value={draft.rackNumber}
            onChange={(event) =>
              setDraft((current) => ({ ...current, rackNumber: event.currentTarget.value }))
            }
            required
          />
          {storeOptions.length > 1 && (
            <Select
              label="Tienda"
              data={storeOptions}
              value={draft.storeId}
              onChange={(value) =>
                setDraft((current) => ({ ...current, storeId: value ?? '' }))
              }
              allowDeselect={false}
              searchable
              required
            />
          )}
          <TextInput
            label="Zona"
            placeholder="Piso de venta"
            value={draft.zone}
            onChange={(event) =>
              setDraft((current) => ({ ...current, zone: event.currentTarget.value }))
            }
            required
          />
          <TextInput
            label="Nombre"
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.currentTarget.value }))
            }
          />
          <Textarea
            label="Descripción"
            autosize
            minRows={2}
            value={draft.description}
            onChange={(event) =>
              setDraft((current) => ({ ...current, description: event.currentTarget.value }))
            }
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSave()} loading={saving} disabled={!canSave}>
              {draft.id === null ? 'Crear estantería' : 'Guardar cambios'}
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Cubículos de la estantería seleccionada */}
      <Modal
        opened={cubiclesOpened}
        onClose={closeCubicles}
        title={selectedRack ? `Cubículos de ${selectedRack.rackNumber}` : 'Cubículos'}
        centered
        size="lg"
      >
        <Stack gap="sm">
          <Table striped verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Número</Table.Th>
                <Table.Th>Nombre</Table.Th>
                <Table.Th>Prendas</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {selectedRack?.cubicles.map((cubicle) => (
                <Table.Tr key={cubicle.id}>
                  <Table.Td>{cubicle.cubicleNumber}</Table.Td>
                  <Table.Td>{cubicle.name || '—'}</Table.Td>
                  <Table.Td>{cubicle.totalQuantity}</Table.Td>
                  <Table.Td>
                    {canDelete && (
                      <Group gap={4} justify="flex-end">
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`Desactivar cubículo ${cubicle.cubicleNumber}`}
                          onClick={() => void handleRemoveCubicle(cubicle.id)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Group>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
              {selectedRack?.cubicles.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={4}>
                    <Text size="sm" c="dimmed" ta="center" py="sm">
                      Esta estantería todavía no tiene cubículos.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>

          {canCreate && (
            <Group grow align="end">
              <TextInput
                label="Nuevo cubículo"
                placeholder="C-01"
                value={cubicleNumber}
                onChange={(event) => setCubicleNumber(event.currentTarget.value)}
              />
              <TextInput
                label="Nombre"
                value={cubicleName}
                onChange={(event) => setCubicleName(event.currentTarget.value)}
              />
              <Button
                leftSection={<IconPlus size={16} />}
                onClick={() => void handleAddCubicle()}
                loading={saving}
                disabled={!cubicleNumber.trim()}
              >
                Agregar
              </Button>
            </Group>
          )}
        </Stack>
      </Modal>
    </section>
  );
}

export default Racks;
