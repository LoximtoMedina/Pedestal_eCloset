/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE PROVEEDORES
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
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAlertCircle,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import { useAuth } from '../../../hooks/authHook';
import { useStoreScope } from '../../../hooks/useStoreScope';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import {
  assignSupplierToStore,
  createSupplier,
  deactivateSupplier,
  getSupplier,
  listStoreSuppliers,
  listSuppliers,
  removeSupplierFromStore,
  updateSupplier,
  type StoreSupplierItem,
  type SupplierListItem,
  type SupplierTypeCode,
} from '../../../services/purchasesService';
import './suppliers.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES DE LOS PROVEEDORES
   ========================================================================== */

// Borrador del formulario de alta y edición.
interface SupplierDraft {
  id: number | null;
  supplierType: SupplierTypeCode;
  documentId: string;
  firstName: string;
  middleName: string;
  firstSurname: string;
  secondSurname: string;
  businessName: string;
  tradeName: string;
  taxId: string;
  email: string;
  phone: string;
  direction: string;
  city: string;
}

// Etiquetas del tipo de proveedor (el código es el que espera el backend).
const TYPE_OPTIONS: { value: SupplierTypeCode; label: string }[] = [
  { value: 'N', label: 'Persona natural' },
  { value: 'J', label: 'Persona jurídica' },
];

// Proveedor vacío que precarga el formulario de alta.
const emptySupplier: SupplierDraft = {
  id: null,
  supplierType: 'N',
  documentId: '',
  firstName: '',
  middleName: '',
  firstSurname: '',
  secondSurname: '',
  businessName: '',
  tradeName: '',
  taxId: '',
  email: '',
  phone: '',
  direction: '',
  city: '',
};

// Convierte el texto vacío en null, como espera el backend.
const orNull = (value: string) => (value.trim() ? value.trim() : null);

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Suppliers() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const { hasPermission } = useAuth();
  const canDelete = hasPermission('purchase.delete');

  const [rows, setRows] = useState<SupplierListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('Todos');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [draft, setDraft] = useState<SupplierDraft>(emptySupplier);

  // Tienda del alcance: los proveedores se habilitan por tienda (StoreSupplier).
  const {
    options: storeOptions,
    storeId,
    setStoreId,
    storeIdNumber,
    loading: storeLoading,
  } = useStoreScope();
  const [storeSuppliers, setStoreSuppliers] = useState<StoreSupplierItem[]>([]);
  const [savingSupplierId, setSavingSupplierId] = useState<number | null>(null);

  // Trae los proveedores desde GET /api/purchases/suppliers.
  const loadSuppliers = useCallback(async () => {
    try {
      setError(null);
      const page = await listSuppliers({ page: 1, pageSize: 100, includeInactive: true });
      setRows(page.items);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudieron cargar los proveedores.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // carga inicial de la tabla
  useEffect(() => {
    let cancelled = false;

    listSuppliers({ page: 1, pageSize: 100, includeInactive: true })
      .then((page) => {
        if (!cancelled) setRows(page.items);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error ? caught.message : 'No se pudieron cargar los proveedores.'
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

  // Proveedores habilitados en la tienda elegida.
  const loadAssigned = useCallback(async () => {
    if (storeIdNumber === undefined) {
      setStoreSuppliers([]);
      return;
    }

    try {
      setStoreSuppliers(await listStoreSuppliers(storeIdNumber));
    } catch {
      setStoreSuppliers([]);
    }
  }, [storeIdNumber]);

  useEffect(() => {
    void loadAssigned();
  }, [loadAssigned]);

  // Proveedores que cumplen la búsqueda y los filtros activos.
  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesTerm =
        term.length === 0 ||
        row.name.toLowerCase().includes(term) ||
        (row.email ?? '').toLowerCase().includes(term);
      const matchesType = typeFilter === 'Todos' || row.supplierType === typeFilter;
      const matchesStatus =
        statusFilter === 'Todos' || (statusFilter === 'Activos' ? row.active : !row.active);
      return matchesTerm && matchesType && matchesStatus;
    });
  }, [rows, search, typeFilter, statusFilter]);

  // Indicadores de la parte superior.
  const activeCount = rows.filter((row) => row.active).length;
  const personCount = rows.filter((row) => row.supplierType === 'N').length;
  const companyCount = rows.filter((row) => row.supplierType === 'J').length;

  // Ids de los proveedores ya habilitados en la tienda elegida.
  const assignedIds = useMemo(
    () => new Set(storeSuppliers.map((item) => item.supplierId)),
    [storeSuppliers]
  );

  // Abre el formulario vacío para crear un proveedor.
  const handleCreate = () => {
    setDraft(emptySupplier);
    openForm();
  };

  // Abre el formulario con los datos del proveedor (solo empresas: el detalle
  // no devuelve los nombres de una persona y enviarlos vacíos los borraría).
  const handleEdit = async (row: SupplierListItem) => {
    setError(null);

    try {
      const detail = await getSupplier(row.id);
      setDraft({
        ...emptySupplier,
        id: detail.id,
        supplierType: detail.supplierType,
        documentId: detail.documentId ?? '',
        businessName: detail.name,
        tradeName: detail.tradeName ?? '',
        taxId: detail.taxId ?? '',
        email: detail.email ?? '',
        phone: detail.phone ?? '',
        direction: detail.direction ?? '',
        city: detail.city ?? '',
      });
      openForm();
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'No se pudo cargar el proveedor.'
      );
    }
  };

  // Guarda el borrador: crea el proveedor o actualiza el existente.
  const handleSave = async () => {
    const isPerson = draft.supplierType === 'N';
    const isComplete = isPerson
      ? draft.firstName.trim() && draft.firstSurname.trim()
      : draft.businessName.trim();

    if (!isComplete || saving) return;

    setSaving(true);
    setError(null);

    try {
      const payload = isPerson
        ? {
            supplierType: 'N' as const,
            documentId: orNull(draft.documentId),
            firstName: draft.firstName.trim(),
            middleName: orNull(draft.middleName),
            firstSurname: draft.firstSurname.trim(),
            secondSurname: orNull(draft.secondSurname),
            email: orNull(draft.email),
            phone: orNull(draft.phone),
            direction: orNull(draft.direction),
            city: orNull(draft.city),
          }
        : {
            supplierType: 'J' as const,
            documentId: orNull(draft.documentId),
            businessName: draft.businessName.trim(),
            tradeName: orNull(draft.tradeName),
            taxId: orNull(draft.taxId),
            email: orNull(draft.email),
            phone: orNull(draft.phone),
            direction: orNull(draft.direction),
            city: orNull(draft.city),
          };

      if (draft.id === null) {
        await createSupplier(payload);
      } else {
        await updateSupplier(draft.id, payload);
      }

      closeForm();
      await loadSuppliers();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'No se pudo guardar el proveedor.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Borrado lógico: falla si el proveedor tiene órdenes abiertas.
  const handleDelete = async (row: SupplierListItem) => {
    setError(null);
    try {
      await deactivateSupplier(row.id);
      await loadSuppliers();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'No se pudo desactivar el proveedor.'
      );
    }
  };

  // Habilita el proveedor en la tienda elegida.
  const handleAssign = async (row: SupplierListItem) => {
    if (!storeIdNumber || savingSupplierId !== null) return;

    setSavingSupplierId(row.id);
    setError(null);
    try {
      await assignSupplierToStore(row.id, storeIdNumber);
      await loadAssigned();
    } catch (assignError) {
      setError(
        assignError instanceof Error
          ? assignError.message
          : 'No se pudo asignar el proveedor a la tienda.'
      );
    } finally {
      setSavingSupplierId(null);
    }
  };

  // Quita el proveedor de la tienda elegida.
  const handleUnassign = async (row: SupplierListItem) => {
    if (!storeIdNumber || savingSupplierId !== null) return;

    setSavingSupplierId(row.id);
    setError(null);
    try {
      await removeSupplierFromStore(row.id, storeIdNumber);
      await loadAssigned();
    } catch (unassignError) {
      setError(
        unassignError instanceof Error
          ? unassignError.message
          : 'No se pudo quitar el proveedor de la tienda.'
      );
    } finally {
      setSavingSupplierId(null);
    }
  };

  if (loading || storeLoading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="suppliersPage">
      {/* Encabezado de la página */}
      <header className="suppliersPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Compras
          </Text>
          <Title order={3}>Proveedores</Title>
          <Text size="sm" c="dimmed">
            Personas y empresas a las que se les levantan órdenes de compra.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nuevo proveedor
        </Button>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Indicadores rápidos */}
      <div className="suppliersStats">
        <Paper className="suppliersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Proveedores
          </Text>
          <Text fw={700} size="lg">
            {rows.length}
          </Text>
        </Paper>
        <Paper className="suppliersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Activos
          </Text>
          <Text fw={700} size="lg" c="teal">
            {activeCount}
          </Text>
        </Paper>
        <Paper className="suppliersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Personas
          </Text>
          <Text fw={700} size="lg">
            {personCount}
          </Text>
        </Paper>
        <Paper className="suppliersStatCard" p="sm" radius="md" withBorder>
          <Text size="xs" c="dimmed">
            Empresas
          </Text>
          <Text fw={700} size="lg">
            {companyCount}
          </Text>
        </Paper>
      </div>

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="suppliersFilters" gap="sm">
          <TextInput
            className="suppliersSearch"
            placeholder="Buscar por proveedor o correo"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Select
            data={[{ value: 'Todos', label: 'Todos' }, ...TYPE_OPTIONS]}
            value={typeFilter}
            onChange={(value) => setTypeFilter(value ?? 'Todos')}
            allowDeselect={false}
            w={180}
            aria-label="Filtrar por tipo"
          />
          {storeOptions.length > 1 && (
            <Select
              data={storeOptions}
              value={storeId}
              onChange={(value) => setStoreId(value ?? '')}
              allowDeselect={false}
              w={220}
              searchable
              aria-label="Tienda"
            />
          )}
          <Select
            data={['Todos', 'Activos', 'Inactivos']}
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

        <div className="suppliersTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Proveedor</Table.Th>
                <Table.Th>Tipo</Table.Th>
                <Table.Th>Documento</Table.Th>
                <Table.Th>Teléfono</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th>Mi tienda</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filteredRows.map((row) => (
                <Table.Tr key={row.id}>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {row.name}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {row.email ?? 'Sin correo'}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="outline" color="gray">
                      {row.supplierType === 'N' ? 'Persona natural' : 'Persona jurídica'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>{row.documentId ?? '—'}</Table.Td>
                  <Table.Td>{row.phone ?? '—'}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={row.active ? 'teal' : 'gray'}>
                      {row.active ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    {assignedIds.has(row.id) ? (
                      <Badge variant="light" color="teal">
                        Habilitado
                      </Badge>
                    ) : (
                      <Text size="xs" c="dimmed">
                        —
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      {storeIdNumber !== undefined && row.active && (
                        assignedIds.has(row.id) ? (
                          <Tooltip label="Quitar de la tienda">
                            <ActionIcon
                              variant="subtle"
                              color="orange"
                              aria-label={`Quitar ${row.name} de la tienda`}
                              loading={savingSupplierId === row.id}
                              onClick={() => void handleUnassign(row)}
                            >
                              <IconX size={16} />
                            </ActionIcon>
                          </Tooltip>
                        ) : (
                          <Tooltip label="Habilitar en la tienda">
                            <ActionIcon
                              variant="subtle"
                              color="teal"
                              aria-label={`Habilitar ${row.name} en la tienda`}
                              loading={savingSupplierId === row.id}
                              onClick={() => void handleAssign(row)}
                            >
                              <IconPlus size={16} />
                            </ActionIcon>
                          </Tooltip>
                        )
                      )}
                      {/* una persona no se edita: el detalle no devuelve su segundo nombre
                          ni su segundo apellido y el PUT los borraría */}
                      {row.supplierType === 'J' ? (
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          aria-label={`Editar proveedor ${row.name}`}
                          onClick={() => void handleEdit(row)}
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                      ) : (
                        <Tooltip label="Editar personas requiere que el backend devuelva y respete el segundo nombre y apellido.">
                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            aria-label={`Editar no disponible para ${row.name}`}
                            disabled
                          >
                            <IconPencil size={16} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                      {canDelete && (
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`Desactivar proveedor ${row.name}`}
                          onClick={() => void handleDelete(row)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      )}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={7}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay proveedores con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición del proveedor */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id ? `Editar proveedor` : 'Nuevo proveedor'}
        centered
      >
        <Stack gap="sm">
          <Select
            label="Tipo"
            description={draft.id ? 'El tipo no se cambia al editar' : undefined}
            data={TYPE_OPTIONS}
            value={draft.supplierType}
            onChange={(value) =>
              setDraft((current) => ({
                ...current,
                supplierType: (value as SupplierTypeCode) ?? 'N',
              }))
            }
            allowDeselect={false}
            disabled={draft.id !== null}
          />

          {draft.supplierType === 'N' ? (
            <>
              <TextInput
                label="Documento de identidad"
                value={draft.documentId}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, documentId: event.currentTarget.value }))
                }
              />
              <Group grow>
                <TextInput
                  label="Primer nombre"
                  value={draft.firstName}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, firstName: event.currentTarget.value }))
                  }
                />
                <TextInput
                  label="Segundo nombre"
                  value={draft.middleName}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, middleName: event.currentTarget.value }))
                  }
                />
              </Group>
              <Group grow>
                <TextInput
                  label="Primer apellido"
                  value={draft.firstSurname}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, firstSurname: event.currentTarget.value }))
                  }
                />
                <TextInput
                  label="Segundo apellido"
                  value={draft.secondSurname}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      secondSurname: event.currentTarget.value,
                    }))
                  }
                />
              </Group>
            </>
          ) : (
            <>
              <TextInput
                label="Razón social"
                placeholder="Nombre legal de la empresa"
                value={draft.businessName}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, businessName: event.currentTarget.value }))
                }
              />
              <Group grow>
                <TextInput
                  label="Nombre comercial"
                  value={draft.tradeName}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, tradeName: event.currentTarget.value }))
                  }
                />
                <TextInput
                  label="RTN"
                  value={draft.taxId}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, taxId: event.currentTarget.value }))
                  }
                />
              </Group>
            </>
          )}

          <Group grow>
            <TextInput
              label="Correo"
              type="email"
              value={draft.email}
              onChange={(event) =>
                setDraft((current) => ({ ...current, email: event.currentTarget.value }))
              }
            />
            <TextInput
              label="Teléfono"
              value={draft.phone}
              onChange={(event) =>
                setDraft((current) => ({ ...current, phone: event.currentTarget.value }))
              }
            />
          </Group>
          <Group grow>
            <TextInput
              label="Dirección"
              value={draft.direction}
              onChange={(event) =>
                setDraft((current) => ({ ...current, direction: event.currentTarget.value }))
              }
            />
            <TextInput
              label="Ciudad"
              value={draft.city}
              onChange={(event) =>
                setDraft((current) => ({ ...current, city: event.currentTarget.value }))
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
                draft.supplierType === 'N'
                  ? !draft.firstName.trim() || !draft.firstSurname.trim()
                  : !draft.businessName.trim()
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

export default Suppliers;
