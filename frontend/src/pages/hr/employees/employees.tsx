/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE EMPLEADOS
   ========================================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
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
  IconArrowsExchange,
  IconLogin2,
  IconLogout,
  IconPencil,
  IconPlus,
  IconSearch,
  IconUserOff,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import { useAuth } from '../../../hooks/authHook';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { listAreas, listStores } from '../../../services/adminService';
import {
  changeEmployeePosition,
  getEmployee,
  hireEmployee,
  listEmployees,
  listPositions,
  registerAttendance,
  terminateEmployee,
  updateEmployee,
  type EmployeeListItem,
  type PositionItem,
} from '../../../services/hrService';
import './employees.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LOS EMPLEADOS
   ========================================================================== */

// Borrador de contratación.
interface HireDraft {
  documentNumber: string;
  phone: string;
  firstName: string;
  middleName: string;
  firstSurname: string;
  secondSurname: string;
  email: string;
  positionId: string;
  storeId: string;
  workAreaId: string;
  salary: number;
  hireDate: string;
  temporaryPassword: string;
}

// Borrador de corrección de datos personales.
interface EditDraft {
  id: number;
  firstName: string;
  middleName: string;
  firstSurname: string;
  secondSurname: string;
  email: string;
  phone: string;
}

// Borrador para mover, ascender o destituir a un empleado.
interface ChangeDraft {
  positionId: string;
  storeId: string;
  workAreaId: string;
  salary: number;
  effectiveDate: string;
}

// Opción simple para los selectores.
interface Option {
  value: string;
  label: string;
}

const emptyHire: HireDraft = {
  documentNumber: '',
  phone: '',
  firstName: '',
  middleName: '',
  firstSurname: '',
  secondSurname: '',
  email: '',
  positionId: '',
  storeId: '',
  workAreaId: '',
  salary: 0,
  hireDate: '',
  temporaryPassword: '',
};

const emptyEdit: EditDraft = {
  id: 0,
  firstName: '',
  middleName: '',
  firstSurname: '',
  secondSurname: '',
  email: '',
  phone: '',
};

// Opciones del filtro de estado.
const STATUS_FILTER_OPTIONS = ['Todos', 'Activos', 'Inactivos'];

// Formatea el monto con separador de miles.
const formatMoney = (value: number) =>
  `L ${value.toLocaleString('es-HN', { minimumFractionDigits: 2 })}`;

// Convierte lo que devuelve NumberInput a un número seguro.
const toNumber = (value: string | number) =>
  typeof value === 'number' ? value : Number(value) || 0;

// El backend devuelve las fechas en ISO; la tabla solo muestra el día.
const formatDate = (value: string | null) => (value ? value.slice(0, 10) : '—');

// Las horas se guardan en UTC y se muestran en la hora local.
const formatTime = (value: string | null) =>
  value
    ? new Date(value).toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' })
    : '—';

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Employees() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const [rows, setRows] = useState<EmployeeListItem[]>([]);
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [storeOptions, setStoreOptions] = useState<Option[]>([]);
  const [areaOptions, setAreaOptions] = useState<Option[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [hireOpened, { open: openHire, close: closeHire }] = useDisclosure(false);
  const [editOpened, { open: openEdit, close: closeEdit }] = useDisclosure(false);
  const [terminateOpened, { open: openTerminate, close: closeTerminate }] =
    useDisclosure(false);
  const [changeOpened, { open: openChange, close: closeChange }] = useDisclosure(false);
  const [hireDraft, setHireDraft] = useState<HireDraft>(emptyHire);
  const [editDraft, setEditDraft] = useState<EditDraft>(emptyEdit);
  const [changeTarget, setChangeTarget] = useState<EmployeeListItem | null>(null);
  const [changeDraft, setChangeDraft] = useState<ChangeDraft>({
    positionId: '',
    storeId: '',
    workAreaId: '',
    salary: 0,
    effectiveDate: '',
  });
  const [terminateTarget, setTerminateTarget] = useState<EmployeeListItem | null>(null);
  const [terminateReason, setTerminateReason] = useState('');
  const [savingAttendanceId, setSavingAttendanceId] = useState<number | null>(null);

  // Permisos de la sesión: cada botón llama a un endpoint con su propio permiso.
  const { hasPermission } = useAuth();
  const canHire = hasPermission('hr.create');
  const canUpdate = hasPermission('hr.update');
  const canTerminate = hasPermission('hr.delete');

  // Trae la plantilla y los catálogos que necesita el formulario.
  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [employeePage, positionList] = await Promise.all([
        listEmployees({ page: 1, pageSize: 100 }),
        listPositions(),
      ]);
      setRows(employeePage.items);
      setPositions(positionList.filter((position) => position.active));

      // Las tiendas y áreas solo son visibles con permisos de organización.
      const [stores, areas] = await Promise.all([
        listStores({ page: 1, pageSize: 100 }).catch(() => null),
        listAreas({ page: 1, pageSize: 100 }).catch(() => null),
      ]);
      setStoreOptions(
        (stores?.items ?? [])
          .filter((store) => store.active)
          .map((store) => ({ value: String(store.id), label: store.name }))
      );
      setAreaOptions(
        (areas?.items ?? [])
          .filter((area) => area.active)
          .map((area) => ({ value: String(area.id), label: area.name }))
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudo cargar la plantilla.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Empleados que cumplen la búsqueda y el filtro de estado.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.fullName.toLowerCase().includes(term) ||
        (row.documentNumber ?? '').toLowerCase().includes(term) ||
        (row.positionName ?? '').toLowerCase().includes(term) ||
        (row.email ?? '').toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === 'Todos' ||
        (statusFilter === 'Activos' ? row.active : !row.active);
      return matchesTerm && matchesStatus;
    });
  }, [rows, search, statusFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => row.active).length;
  const inactiveCount = rows.filter((row) => !row.active).length;
  const monthlyPayroll = rows
    .filter((row) => row.active)
    .reduce((sum, row) => sum + row.salary, 0);

  // Abre el formulario vacío de contratación.
  const handleCreate = () => {
    setHireDraft({
      ...emptyHire,
      positionId: positions[0] ? String(positions[0].id) : '',
      storeId: storeOptions[0]?.value ?? '',
      workAreaId: areaOptions[0]?.value ?? '',
    });
    openHire();
  };

  // Contrata al empleado y crea su cuenta con contraseña temporal.
  const handleHire = async () => {
    const required = [
      hireDraft.documentNumber,
      hireDraft.phone,
      hireDraft.firstName,
      hireDraft.firstSurname,
      hireDraft.email,
      hireDraft.positionId,
      hireDraft.temporaryPassword,
    ];

    if (required.some((value) => !value.trim()) || saving) return;

    setSaving(true);
    setError(null);
    try {
      await hireEmployee({
        documentNumber: hireDraft.documentNumber.trim(),
        phone: hireDraft.phone.trim(),
        firstName: hireDraft.firstName.trim(),
        middleName: hireDraft.middleName.trim() || null,
        firstSurname: hireDraft.firstSurname.trim(),
        secondSurname: hireDraft.secondSurname.trim() || null,
        email: hireDraft.email.trim(),
        positionId: Number(hireDraft.positionId),
        storeId: hireDraft.storeId ? Number(hireDraft.storeId) : null,
        workAreaId: hireDraft.workAreaId ? Number(hireDraft.workAreaId) : null,
        salary: hireDraft.salary,
        hireDate: hireDraft.hireDate || null,
        temporaryPassword: hireDraft.temporaryPassword,
      });
      closeHire();
      await loadData();
    } catch (hireError) {
      setError(
        hireError instanceof Error ? hireError.message : 'No se pudo contratar al empleado.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Carga los datos personales del empleado antes de editarlos.
  const handleEdit = async (row: EmployeeListItem) => {
    setError(null);
    try {
      const detail = await getEmployee(row.id);
      setEditDraft({
        id: detail.id,
        firstName: detail.firstName,
        middleName: detail.middleName ?? '',
        firstSurname: detail.firstSurname,
        secondSurname: detail.secondSurname ?? '',
        email: detail.email ?? '',
        phone: detail.phone ?? '',
      });
      openEdit();
    } catch (detailError) {
      setError(
        detailError instanceof Error ? detailError.message : 'No se pudo abrir el empleado.'
      );
    }
  };

  // Guarda la corrección de los datos personales.
  const handleSaveEdit = async () => {
    if (!editDraft.firstName.trim() || !editDraft.firstSurname.trim() || saving) return;

    setSaving(true);
    setError(null);
    try {
      await updateEmployee(editDraft.id, {
        firstName: editDraft.firstName.trim(),
        middleName: editDraft.middleName.trim() || null,
        firstSurname: editDraft.firstSurname.trim(),
        secondSurname: editDraft.secondSurname.trim() || null,
        email: editDraft.email.trim(),
        phone: editDraft.phone.trim(),
      });
      closeEdit();
      await loadData();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'No se pudo guardar el empleado.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Abre el cambio de cargo con la asignación vigente precargada.
  const handleOpenChange = async (row: EmployeeListItem) => {
    setError(null);
    try {
      const detail = await getEmployee(row.id);
      const current = detail.currentAssignment;
      setChangeTarget(row);
      setChangeDraft({
        positionId: current ? String(current.positionId) : '',
        storeId: current?.storeId ? String(current.storeId) : '',
        workAreaId: current?.workAreaId ? String(current.workAreaId) : '',
        salary: current?.salary ?? row.salary,
        effectiveDate: '',
      });
      openChange();
    } catch (detailError) {
      setError(
        detailError instanceof Error ? detailError.message : 'No se pudo abrir el empleado.'
      );
    }
  };

  // Mueve, asciende o destituye: cierra la asignación y abre la nueva.
  const handleSaveChange = async () => {
    if (!changeTarget || !changeDraft.positionId || saving) return;

    setSaving(true);
    setError(null);
    try {
      await changeEmployeePosition(changeTarget.id, {
        positionId: Number(changeDraft.positionId),
        storeId: changeDraft.storeId ? Number(changeDraft.storeId) : null,
        workAreaId: changeDraft.workAreaId ? Number(changeDraft.workAreaId) : null,
        salary: changeDraft.salary,
        effectiveDate: changeDraft.effectiveDate || null,
      });
      closeChange();
      setChangeTarget(null);
      await loadData();
    } catch (changeError) {
      setError(
        changeError instanceof Error ? changeError.message : 'No se pudo cambiar el cargo.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Abre el despido del empleado seleccionado.
  const handleOpenTerminate = (row: EmployeeListItem) => {
    setTerminateTarget(row);
    setTerminateReason('');
    openTerminate();
  };

  // Despide al empleado y bloquea su cuenta.
  const handleTerminate = async () => {
    if (!terminateTarget || saving) return;

    setSaving(true);
    setError(null);
    try {
      await terminateEmployee(terminateTarget.id, {
        terminationDate: null,
        reason: terminateReason.trim() || null,
      });
      closeTerminate();
      setTerminateTarget(null);
      await loadData();
    } catch (terminateError) {
      setError(
        terminateError instanceof Error ? terminateError.message : 'No se pudo despedir.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Marca la llegada o la salida del día desde la misma tabla.
  const handleRegister = async (row: EmployeeListItem, kind: 'IN' | 'OUT') => {
    if (savingAttendanceId !== null) return;

    setSavingAttendanceId(row.id);
    setError(null);
    try {
      await registerAttendance({
        employeeId: row.id,
        storeId: row.storeId ?? undefined,
        kind,
      });
      await loadData();
    } catch (attendanceError) {
      setError(
        attendanceError instanceof Error
          ? attendanceError.message
          : 'No se pudo marcar la asistencia.'
      );
    } finally {
      setSavingAttendanceId(null);
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="employeesPage">
      {/* Encabezado de la página */}
      <header className="employeesPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Recursos Humanos
          </Text>
          <Title order={3}>Empleados</Title>
          <Text size="sm" c="dimmed">
            Plantilla por área y tienda con su puesto, ingreso y situación laboral.
          </Text>
        </div>
        {canHire && (
          <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
            Nuevo empleado
          </Button>
        )}
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Indicadores rápidos */}
      <div className="employeesStats">
        <Paper className="employeesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Plantilla
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="employeesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Activos
          </Text>
          <Text fw={700} size="lg" c="teal">
            {activeCount}
          </Text>
        </Paper>
        <Paper className="employeesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Inactivos
          </Text>
          <Text fw={700} size="lg" c="gray">
            {inactiveCount}
          </Text>
        </Paper>
        <Paper className="employeesStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Planilla mensual
          </Text>
          <Text fw={700} size="lg">
            {formatMoney(monthlyPayroll)}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="employeesFilters" gap="sm">
          <TextInput
            className="employeesSearch"
            placeholder="Buscar por nombre, documento, cargo o correo"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={160}
            aria-label="Filtrar por estado"
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="employeesTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Empleado</Table.Th>
                <Table.Th>Cargo</Table.Th>
                <Table.Th>Tienda / Área</Table.Th>
                <Table.Th>Llegada</Table.Th>
                <Table.Th>Salida</Table.Th>
                <Table.Th>Ingreso</Table.Th>
                <Table.Th>Salario</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => (
                <Table.Tr key={row.id}>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {row.fullName}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {row.documentNumber || row.email || 'Sin documento'}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.positionName ?? '—'}</Table.Td>
                  <Table.Td>{row.storeName ?? row.areaName ?? '—'}</Table.Td>
                  <Table.Td>{formatTime(row.checkIn)}</Table.Td>
                  <Table.Td>{formatTime(row.checkOut)}</Table.Td>
                  <Table.Td>{formatDate(row.hireDate)}</Table.Td>
                  <Table.Td>{formatMoney(row.salary)}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={row.active ? 'teal' : 'gray'}>
                      {row.active ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      <ActionIcon
                        variant="subtle"
                        color="teal"
                        aria-label={`Marcar llegada de ${row.fullName}`}
                        title="Marcar llegada"
                        disabled={!row.active || row.checkIn !== null}
                        loading={savingAttendanceId === row.id}
                        onClick={() => void handleRegister(row, 'IN')}
                      >
                        <IconLogin2 size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="blue"
                        aria-label={`Marcar salida de ${row.fullName}`}
                        title="Marcar salida"
                        disabled={!row.active || row.checkIn === null || row.checkOut !== null}
                        loading={savingAttendanceId === row.id}
                        onClick={() => void handleRegister(row, 'OUT')}
                      >
                        <IconLogout size={16} />
                      </ActionIcon>
                      {canUpdate && (
                        <ActionIcon
                          variant="subtle"
                          color="grape"
                          aria-label={`Cambiar cargo de ${row.fullName}`}
                          title="Cambiar cargo, tienda o sueldo"
                          onClick={() => void handleOpenChange(row)}
                        >
                          <IconArrowsExchange size={16} />
                        </ActionIcon>
                      )}
                      {canUpdate && (
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          aria-label={`Editar ${row.fullName}`}
                          onClick={() => void handleEdit(row)}
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                      )}
                      {canTerminate && (
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`Despedir ${row.fullName}`}
                          onClick={() => handleOpenTerminate(row)}
                          disabled={!row.active}
                        >
                          <IconUserOff size={16} />
                        </ActionIcon>
                      )}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={9}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay empleados con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de contratación */}
      <Modal opened={hireOpened} onClose={closeHire} title="Nuevo empleado" centered size="lg">
        <Stack gap="sm">
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
            <TextInput
              label="Documento"
              value={hireDraft.documentNumber}
              onChange={(event) =>
                setHireDraft((current) => ({
                  ...current,
                  documentNumber: event.currentTarget.value,
                }))
              }
              required
            />
            <TextInput
              label="Teléfono"
              value={hireDraft.phone}
              onChange={(event) =>
                setHireDraft((current) => ({ ...current, phone: event.currentTarget.value }))
              }
              required
            />
            <TextInput
              label="Primer nombre"
              value={hireDraft.firstName}
              onChange={(event) =>
                setHireDraft((current) => ({
                  ...current,
                  firstName: event.currentTarget.value,
                }))
              }
              required
            />
            <TextInput
              label="Segundo nombre"
              value={hireDraft.middleName}
              onChange={(event) =>
                setHireDraft((current) => ({
                  ...current,
                  middleName: event.currentTarget.value,
                }))
              }
            />
            <TextInput
              label="Primer apellido"
              value={hireDraft.firstSurname}
              onChange={(event) =>
                setHireDraft((current) => ({
                  ...current,
                  firstSurname: event.currentTarget.value,
                }))
              }
              required
            />
            <TextInput
              label="Segundo apellido"
              value={hireDraft.secondSurname}
              onChange={(event) =>
                setHireDraft((current) => ({
                  ...current,
                  secondSurname: event.currentTarget.value,
                }))
              }
            />
            <TextInput
              label="Correo"
              type="email"
              value={hireDraft.email}
              onChange={(event) =>
                setHireDraft((current) => ({ ...current, email: event.currentTarget.value }))
              }
              required
            />
            <Select
              label="Cargo"
              data={positions.map((position) => ({
                value: String(position.id),
                label: `${position.name} · ${position.roleName}`,
              }))}
              value={hireDraft.positionId || null}
              onChange={(value) =>
                setHireDraft((current) => ({ ...current, positionId: value ?? '' }))
              }
              searchable
              allowDeselect={false}
              required
            />
            <Select
              label="Tienda"
              data={storeOptions}
              value={hireDraft.storeId || null}
              onChange={(value) =>
                setHireDraft((current) => ({ ...current, storeId: value ?? '' }))
              }
              searchable
              clearable
            />
            <Select
              label="Área"
              data={areaOptions}
              value={hireDraft.workAreaId || null}
              onChange={(value) =>
                setHireDraft((current) => ({ ...current, workAreaId: value ?? '' }))
              }
              searchable
              clearable
            />
            <NumberInput
              label="Salario"
              min={0}
              thousandSeparator=","
              prefix="$"
              value={hireDraft.salary}
              onChange={(value) =>
                setHireDraft((current) => ({ ...current, salary: toNumber(value) }))
              }
            />
            <TextInput
              type="date"
              label="Fecha de ingreso"
              value={hireDraft.hireDate}
              onChange={(event) =>
                setHireDraft((current) => ({
                  ...current,
                  hireDate: event.currentTarget.value,
                }))
              }
            />
          </SimpleGrid>
          <TextInput
            label="Contraseña temporal"
            description="El empleado debe cambiarla al entrar al sistema"
            value={hireDraft.temporaryPassword}
            onChange={(event) =>
              setHireDraft((current) => ({
                ...current,
                temporaryPassword: event.currentTarget.value,
              }))
            }
            required
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeHire}>
              Cancelar
            </Button>
            <Button onClick={() => void handleHire()} loading={saving}>
              Contratar
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Corrección de datos personales */}
      <Modal opened={editOpened} onClose={closeEdit} title="Editar empleado" centered>
        <Stack gap="sm">
          <TextInput
            label="Primer nombre"
            value={editDraft.firstName}
            onChange={(event) =>
              setEditDraft((current) => ({ ...current, firstName: event.currentTarget.value }))
            }
            required
          />
          <TextInput
            label="Segundo nombre"
            value={editDraft.middleName}
            onChange={(event) =>
              setEditDraft((current) => ({ ...current, middleName: event.currentTarget.value }))
            }
          />
          <TextInput
            label="Primer apellido"
            value={editDraft.firstSurname}
            onChange={(event) =>
              setEditDraft((current) => ({
                ...current,
                firstSurname: event.currentTarget.value,
              }))
            }
            required
          />
          <TextInput
            label="Segundo apellido"
            value={editDraft.secondSurname}
            onChange={(event) =>
              setEditDraft((current) => ({
                ...current,
                secondSurname: event.currentTarget.value,
              }))
            }
          />
          <TextInput
            label="Correo"
            type="email"
            value={editDraft.email}
            onChange={(event) =>
              setEditDraft((current) => ({ ...current, email: event.currentTarget.value }))
            }
            required
          />
          <TextInput
            label="Teléfono"
            value={editDraft.phone}
            onChange={(event) =>
              setEditDraft((current) => ({ ...current, phone: event.currentTarget.value }))
            }
            required
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeEdit}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSaveEdit()} loading={saving}>
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Despido del empleado */}
      <Modal
        opened={terminateOpened}
        onClose={closeTerminate}
        title={terminateTarget ? `Despedir a ${terminateTarget.fullName}` : 'Despedir'}
        centered
      >
        <Stack gap="sm">
          <Text size="sm">
            Se cierra la asignación vigente y se bloquea la cuenta del empleado. Esta acción no
            se puede deshacer desde la aplicación.
          </Text>
          <Textarea
            label="Motivo"
            autosize
            minRows={2}
            value={terminateReason}
            onChange={(event) => setTerminateReason(event.currentTarget.value)}
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeTerminate}>
              Cancelar
            </Button>
            <Button color="red" onClick={() => void handleTerminate()} loading={saving}>
              Despedir
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Cambio de cargo, tienda, área o sueldo */}
      <Modal
        opened={changeOpened}
        onClose={closeChange}
        title={changeTarget ? `Cambiar cargo de ${changeTarget.fullName}` : 'Cambiar cargo'}
        centered
      >
        <Stack gap="sm">
          <Text size="xs" c="dimmed">
            Se cierra la asignación vigente y se abre una nueva con estos datos. Sirve para
            mover, ascender o destituir al empleado.
          </Text>
          <Select
            label="Cargo"
            data={positions.map((position) => ({
              value: String(position.id),
              label: `${position.name} · ${position.roleName}`,
            }))}
            value={changeDraft.positionId || null}
            onChange={(value) =>
              setChangeDraft((current) => ({ ...current, positionId: value ?? '' }))
            }
            searchable
            allowDeselect={false}
            required
          />
          <Select
            label="Tienda"
            data={storeOptions}
            value={changeDraft.storeId || null}
            onChange={(value) =>
              setChangeDraft((current) => ({ ...current, storeId: value ?? '' }))
            }
            searchable
            clearable
          />
          <Select
            label="Área"
            data={areaOptions}
            value={changeDraft.workAreaId || null}
            onChange={(value) =>
              setChangeDraft((current) => ({ ...current, workAreaId: value ?? '' }))
            }
            searchable
            clearable
          />
          <NumberInput
            label="Salario"
            min={0}
            thousandSeparator=","
            prefix="$"
            value={changeDraft.salary}
            onChange={(value) =>
              setChangeDraft((current) => ({ ...current, salary: toNumber(value) }))
            }
          />
          <TextInput
            type="date"
            label="Fecha efectiva"
            description="Si se deja vacía, el cambio rige desde hoy."
            value={changeDraft.effectiveDate}
            onChange={(event) =>
              setChangeDraft((current) => ({
                ...current,
                effectiveDate: event.currentTarget.value,
              }))
            }
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeChange}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handleSaveChange()}
              loading={saving}
              disabled={!changeDraft.positionId}
            >
              Guardar cambio
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Employees;
