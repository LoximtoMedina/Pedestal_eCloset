/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE ASISTENCIA
   ========================================================================== */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  Select,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconAlertCircle, IconLogin2, IconLogout } from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { listStores } from '../../../services/adminService';
import {
  listAttendance,
  registerAttendance,
  type AttendanceDayItem,
} from '../../../services/hrService';
import './attendance.css';

/* ==========================================================================
   2. AYUDANTES DE FECHAS Y HORAS
   ========================================================================== */

// Hoy en formato YYYY-MM-DD, que es el que espera el backend.
const today = () => new Date().toISOString().slice(0, 10);

// El backend guarda las horas en UTC; la tabla las muestra en hora local.
const formatTime = (value: string | null) =>
  value
    ? new Date(value).toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' })
    : '—';

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Attendance() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const [rows, setRows] = useState<AttendanceDayItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingEmployeeId, setSavingEmployeeId] = useState<number | null>(null);
  const [date, setDate] = useState(today());
  const [storeId, setStoreId] = useState<string | null>(null);
  const [stores, setStores] = useState<{ value: string; label: string }[]>([]);

  // Tiendas visibles para la sesión: sirven de filtro cuando hay más de una.
  useEffect(() => {
    void listStores({ page: 1, pageSize: 100 })
      .then((page) =>
        setStores(page.items.map((store) => ({ value: String(store.id), label: store.name })))
      )
      .catch(() => setStores([]));
  }, []);

  // Trae la asistencia del día y la tienda seleccionada.
  const loadAttendance = useCallback(async () => {
    try {
      setError(null);
      const items = await listAttendance({
        storeId: storeId === null ? undefined : Number(storeId),
        date: date || undefined,
      });
      setRows(items);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudo cargar la asistencia.'
      );
    } finally {
      setLoading(false);
    }
  }, [storeId, date]);

  useEffect(() => {
    void loadAttendance();
  }, [loadAttendance]);

  // Indicadores de la parte superior.
  const withCheckIn = useMemo(() => rows.filter((row) => row.checkIn !== null).length, [rows]);
  const withCheckOut = useMemo(() => rows.filter((row) => row.checkOut !== null).length, [rows]);
  const isToday = date === today();

  // Marca la llegada o la salida del empleado y refresca la tabla.
  const handleRegister = async (row: AttendanceDayItem, kind: 'IN' | 'OUT') => {
    if (savingEmployeeId !== null || !isToday) return;

    setSavingEmployeeId(row.employeeId);
    setError(null);
    try {
      await registerAttendance({ employeeId: row.employeeId, storeId: row.storeId, kind });
      await loadAttendance();
    } catch (registerError) {
      setError(
        registerError instanceof Error ? registerError.message : 'No se pudo marcar la asistencia.'
      );
    } finally {
      setSavingEmployeeId(null);
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="attendancePage">
      {/* Encabezado de la página */}
      <header className="attendancePageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Recursos Humanos
          </Text>
          <Title order={3}>Asistencia</Title>
          <Text size="sm" c="dimmed">
            Llegada y salida del personal de la tienda; el supervisor marca por cada empleado.
          </Text>
        </div>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Indicadores rápidos */}
      <div className="attendanceStats">
        <Paper className="attendanceStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Personal en tienda
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="attendanceStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Con llegada
          </Text>
          <Text fw={700} size="lg" c="teal">
            {withCheckIn}
          </Text>
        </Paper>
        <Paper className="attendanceStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Con salida
          </Text>
          <Text fw={700} size="lg" c="blue">
            {withCheckOut}
          </Text>
        </Paper>
        <Paper className="attendanceStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Sin marcar
          </Text>
          <Text fw={700} size="lg" c="orange">
            {rows.length - withCheckIn}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="attendanceFilters" gap="sm">
          <TextInput
            label="Día"
            type="date"
            value={date}
            onChange={(event) => setDate(event.currentTarget.value)}
            w={170}
          />
          {stores.length > 1 && (
            <Select
              label="Tienda"
              placeholder="Todas las tiendas"
              data={stores}
              value={storeId}
              onChange={setStoreId}
              clearable
              w={240}
            />
          )}
          <Button variant="default" onClick={() => void loadAttendance()} mt="auto">
            Actualizar
          </Button>
        </Group>

        {!isToday && (
          <Text size="xs" c="orange" mb="sm">
            Solo se puede marcar llegada o salida del día de hoy. Estás viendo el {date}.
          </Text>
        )}

        <div className="attendanceTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Empleado</Table.Th>
                <Table.Th>Cargo</Table.Th>
                <Table.Th>Tienda</Table.Th>
                <Table.Th>Llegada</Table.Th>
                <Table.Th>Salida</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((row) => (
                <Table.Tr key={row.employeeId}>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {row.fullName}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.positionName || '—'}</Table.Td>
                  <Table.Td>{row.storeName}</Table.Td>
                  <Table.Td>{formatTime(row.checkIn)}</Table.Td>
                  <Table.Td>{formatTime(row.checkOut)}</Table.Td>
                  <Table.Td>
                    <Badge
                      variant="light"
                      color={row.checkOut ? 'blue' : row.checkIn ? 'teal' : 'gray'}
                    >
                      {row.checkOut ? 'Jornada cerrada' : row.checkIn ? 'En tienda' : 'Sin marcar'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      <Button
                        size="compact-sm"
                        variant="light"
                        leftSection={<IconLogin2 size={14} />}
                        disabled={!isToday || row.checkIn !== null}
                        loading={savingEmployeeId === row.employeeId}
                        onClick={() => void handleRegister(row, 'IN')}
                      >
                        Llegada
                      </Button>
                      <Button
                        size="compact-sm"
                        variant="light"
                        color="blue"
                        leftSection={<IconLogout size={14} />}
                        disabled={!isToday || row.checkIn === null || row.checkOut !== null}
                        loading={savingEmployeeId === row.employeeId}
                        onClick={() => void handleRegister(row, 'OUT')}
                      >
                        Salida
                      </Button>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {rows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={7}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay personal con asignación vigente para ese día y tienda.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>
    </section>
  );
}

export default Attendance;
