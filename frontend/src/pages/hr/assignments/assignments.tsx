/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE ASIGNACIONES
   ========================================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  NumberInput,
  Paper,
  Select,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconAlertCircle, IconSearch, IconUserPlus } from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { listStores, type StoreListItem } from '../../../services/adminService';
import {
  changeEmployeePosition,
  listEmployees,
  listPositions,
  type EmployeeListItem,
  type PositionItem,
} from '../../../services/hrService';
import './assignments.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES
   ========================================================================== */

// Datos del movimiento pendiente de confirmar.
interface MoveDraft {
  employee: EmployeeListItem;
  store: StoreListItem;
  positionId: string | null;
  salary: number;
}

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Assignments() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [stores, setStores] = useState<StoreListItem[]>([]);
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [hoveredStoreId, setHoveredStoreId] = useState<number | null>(null);
  const [move, setMove] = useState<MoveDraft | null>(null);

  // Carga el personal, las tiendas del alcance y los cargos disponibles.
  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [employeePage, storePage, positionList] = await Promise.all([
        listEmployees({ page: 1, pageSize: 500 }),
        listStores({ page: 1, pageSize: 100 }).catch(() => ({ items: [] as StoreListItem[] })),
        listPositions().catch(() => [] as PositionItem[]),
      ]);

      setEmployees(employeePage.items.filter((row) => row.active));
      setStores(storePage.items);
      setPositions(positionList);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el personal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Personal que cumple la búsqueda.
  const filteredEmployees = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (term.length === 0) return employees;
    return employees.filter(
      (row) =>
        row.fullName.toLowerCase().includes(term) ||
        (row.positionName ?? '').toLowerCase().includes(term) ||
        (row.storeName ?? '').toLowerCase().includes(term)
    );
  }, [employees, search]);

  // Personal agrupado por tienda para pintar cada columna.
  const employeesByStore = useMemo(() => {
    const map = new Map<number, EmployeeListItem[]>();
    for (const employee of employees) {
      if (employee.storeId === null) continue;
      const list = map.get(employee.storeId) ?? [];
      list.push(employee);
      map.set(employee.storeId, list);
    }
    return map;
  }, [employees]);

  // Abre la confirmación del movimiento al soltar un empleado en una tienda.
  const handleDrop = (store: StoreListItem) => {
    setHoveredStoreId(null);
    if (draggingId === null) return;

    const employee = employees.find((row) => row.id === draggingId);
    setDraggingId(null);
    if (!employee || employee.storeId === store.id) return;

    // Cargo actual precargado: el usuario puede cambiarlo antes de confirmar.
    const currentPosition = positions.find((position) => position.name === employee.positionName);

    setMove({
      employee,
      store,
      positionId: currentPosition ? String(currentPosition.id) : null,
      salary: employee.salary,
    });
  };

  // Confirma el movimiento: cambia tienda, área y cargo en una sola llamada.
  const handleConfirmMove = async () => {
    if (!move || move.positionId === null || saving) return;

    setSaving(true);
    setError(null);
    try {
      await changeEmployeePosition(move.employee.id, {
        positionId: Number(move.positionId),
        storeId: move.store.id,
        workAreaId: move.store.workAreaId,
        salary: move.salary,
        effectiveDate: null,
      });

      setMove(null);
      await loadData();
    } catch (moveError) {
      setError(moveError instanceof Error ? moveError.message : 'No se pudo mover al empleado.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="assignmentsPage">
      {/* Encabezado de la página */}
      <header className="assignmentsPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Recursos Humanos
          </Text>
          <Title order={3}>Asignación de personal</Title>
          <Text size="sm" c="dimmed">
            Arrastra un empleado hasta la tienda de destino y confirma el movimiento.
          </Text>
        </div>
        <Badge variant="light" size="lg">
          {employees.length} empleado(s) · {stores.length} tienda(s)
        </Badge>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      <TextInput
        className="assignmentsSearch"
        placeholder="Buscar empleado, cargo o tienda"
        leftSection={<IconSearch size={16} />}
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
      />

      <div className="assignmentsBoard">
        {/* Personal disponible para mover */}
        <Paper className="assignmentsPool" p="sm" radius="md" withBorder>
          <Text fw={600} mb="xs">
            Personal
          </Text>
          <div className="assignmentsPoolList">
            {filteredEmployees.map((row) => (
              <div
                key={row.id}
                className={`assignmentsEmployeeCard${draggingId === row.id ? ' isDragging' : ''}`}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/plain', String(row.id));
                  event.dataTransfer.effectAllowed = 'move';
                  setDraggingId(row.id);
                }}
                onDragEnd={() => setDraggingId(null)}
              >
                <Text size="sm" fw={500}>
                  {row.fullName}
                </Text>
                <Text size="xs" c="dimmed">
                  {row.positionName ?? 'Sin cargo'} · {row.storeName ?? 'Sin tienda'}
                </Text>
              </div>
            ))}
            {filteredEmployees.length === 0 && (
              <Text size="sm" c="dimmed" py="md" ta="center">
                No hay empleados con esa búsqueda.
              </Text>
            )}
          </div>
        </Paper>

        {/* Tiendas como destinos del movimiento */}
        <div className="assignmentsStores">
          {stores.map((store) => {
            const assigned = employeesByStore.get(store.id) ?? [];
            return (
              <Paper
                key={store.id}
                className={`assignmentsStore${hoveredStoreId === store.id ? ' isTarget' : ''}`}
                p="sm"
                radius="md"
                withBorder
                onDragOver={(event) => {
                  event.preventDefault();
                  setHoveredStoreId(store.id);
                }}
                onDragLeave={() => setHoveredStoreId((current) => (current === store.id ? null : current))}
                onDrop={(event) => {
                  event.preventDefault();
                  handleDrop(store);
                }}
              >
                <Group justify="space-between" mb={6}>
                  <Text fw={600} size="sm">
                    {store.name}
                  </Text>
                  <Badge variant="light" color="gray">
                    {assigned.length}
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed" mb={6}>
                  {store.workAreaName}
                </Text>
                <div className="assignmentsStoreList">
                  {assigned.map((employee) => (
                    <div
                      key={employee.id}
                      className="assignmentsEmployeeChip"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/plain', String(employee.id));
                        event.dataTransfer.effectAllowed = 'move';
                        setDraggingId(employee.id);
                      }}
                      onDragEnd={() => setDraggingId(null)}
                    >
                      {employee.fullName}
                    </div>
                  ))}
                  {assigned.length === 0 && (
                    <Text size="xs" c="dimmed">
                      Sin personal asignado. Suelta aquí un empleado.
                    </Text>
                  )}
                </div>
              </Paper>
            );
          })}
          {stores.length === 0 && (
            <Paper p="sm" radius="md" withBorder>
              <Text size="sm" c="dimmed">
                Tu sesión no tiene tiendas a la vista.
              </Text>
            </Paper>
          )}
        </div>
      </div>

      {/* Confirmación del movimiento */}
      <Modal
        opened={move !== null}
        onClose={() => setMove(null)}
        title="Confirmar movimiento"
        centered
      >
        <div className="assignmentsConfirm">
          <Text size="sm">
            ¿Mover a <strong>{move?.employee.fullName}</strong> a{' '}
            <strong>{move?.store.name}</strong>?
          </Text>
          <Text size="xs" c="dimmed">
            Se cierra la asignación vigente y se crea una nueva con el cargo elegido. Si cancelás,
            no se modifica nada.
          </Text>
          <Select
            label="Cargo"
            placeholder="Selecciona el cargo"
            data={positions.map((position) => ({
              value: String(position.id),
              label: `${position.name} (${position.roleName})`,
            }))}
            value={move?.positionId ?? null}
            onChange={(value) =>
              setMove((current) => (current ? { ...current, positionId: value } : current))
            }
            searchable
          />
          <NumberInput
            label="Salario"
            min={0}
            decimalScale={2}
            value={move?.salary ?? 0}
            onChange={(value) =>
              setMove((current) =>
                current
                  ? {
                      ...current,
                      salary: typeof value === 'number' ? value : Number(value) || 0,
                    }
                  : current
              )
            }
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={() => setMove(null)}>
              Cancelar
            </Button>
            <Button
              leftSection={<IconUserPlus size={16} />}
              onClick={() => void handleConfirmMove()}
              loading={saving}
              disabled={move?.positionId === null || move?.positionId === undefined}
            >
              Mover empleado
            </Button>
          </Group>
        </div>
      </Modal>
    </section>
  );
}

export default Assignments;
