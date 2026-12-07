/* ==========================================================================
   1. DEPENDENCIAS DEL GESTOR DE TABLAS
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
  ScrollArea,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import {
  IconAlertCircle,
  IconChevronLeft,
  IconChevronRight,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import {
  deleteRow,
  getColumnOptions,
  getTableRows,
  insertRow,
  listTables,
  updateRow,
  type TableCatalogItem,
  type TableColumn,
  type TableOption,
  type TableRowsPage,
} from '../../../services/tableService';
import './tables.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES
   ========================================================================== */

// Formulario abierto: alta de una fila o edición de una existente.
interface RowDraft {
  mode: 'create' | 'edit';
  id: string | null;
  values: Record<string, string>;
}

// Filas por página del gestor.
const PAGE_SIZE = 25;

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function TablesManager() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const [tables, setTables] = useState<TableCatalogItem[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<TableRowsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // alta o edición en curso y borrado pendiente de confirmar
  const [draft, setDraft] = useState<RowDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [rowToDelete, setRowToDelete] = useState<string | null>(null);

  // opciones de las columnas que son llave foránea, por nombre de columna
  const [fkOptions, setFkOptions] = useState<Record<string, TableOption[]>>({});

  // catálogo de tablas disponibles
  useEffect(() => {
    let cancelled = false;

    listTables()
      .then((catalog) => {
        if (cancelled) return;
        setTables(catalog);
        setSelected((current) => current ?? catalog[0]?.name ?? null);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'No se pudieron cargar las tablas.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // filas de la tabla elegida; se recargan al cambiar de tabla, página o búsqueda
  const loadRows = useCallback(async () => {
    if (!selected) return;

    try {
      setError(null);
      const result = await getTableRows(selected, { page, pageSize: PAGE_SIZE, search });
      setData(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo cargar la tabla.');
    }
  }, [selected, page, search]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  // columnas editables: sin identidad ni clave primaria en el alta
  const editableColumns = useMemo<TableColumn[]>(
    () => data?.columns.filter((column) => !column.isIdentity && !column.isPrimaryKey) ?? [],
    [data]
  );

  const primaryKey = data?.columns.find((column) => column.isPrimaryKey) ?? null;

  // carga las opciones de las llaves foráneas la primera vez que se abre el formulario
  useEffect(() => {
    if (!draft || !selected) return;

    const pending = editableColumns.filter(
      (column) => column.referencesTable && !fkOptions[column.name]
    );
    if (pending.length === 0) return;

    let cancelled = false;

    Promise.all(
      pending.map((column) =>
        getColumnOptions(selected, column.name)
          .then((options) => ({ name: column.name, options }))
          .catch(() => ({ name: column.name, options: [] as TableOption[] }))
      )
    ).then((results) => {
      if (cancelled) return;
      setFkOptions((current) => {
        const next = { ...current };
        results.forEach((result) => {
          next[result.name] = result.options;
        });
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [draft, selected, editableColumns, fkOptions]);

  // cambia el valor de una columna del formulario abierto
  const setDraftValue = (name: string, value: string) => {
    setDraft((current) =>
      current ? { ...current, values: { ...current.values, [name]: value } } : current
    );
  };
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  // abre el formulario vacío de la tabla elegida
  const openCreate = () => {
    if (!data) return;

    const values: Record<string, string> = {};
    editableColumns.forEach((column) => {
      values[column.name] = '';
    });

    setDraft({ mode: 'create', id: null, values });
  };

  // abre el formulario con los valores de la fila elegida
  const openEdit = (row: Record<string, string | null>) => {
    const values: Record<string, string> = {};
    editableColumns.forEach((column) => {
      values[column.name] = row[column.name] ?? '';
    });

    setDraft({
      mode: 'edit',
      id: primaryKey ? row[primaryKey.name] ?? null : null,
      values,
    });
  };

  // guarda el alta o la edición y recarga la página 1
  const handleSave = async () => {
    if (!draft || !selected || saving) return;

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (draft.mode === 'create') {
        await insertRow(selected, { values: draft.values });
      } else if (draft.id !== null) {
        await updateRow(selected, draft.id, { values: draft.values });
      }

      setDraft(null);
      setPage(1);
      setNotice('Cambios guardados.');
      await loadRows();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudieron guardar los cambios.');
    } finally {
      setSaving(false);
    }
  };

  // borra la fila confirmada y recarga
  const handleDelete = async () => {
    if (!selected || rowToDelete === null) return;

    try {
      setError(null);
      await deleteRow(selected, rowToDelete);
      setRowToDelete(null);
      setNotice('Fila eliminada.');
      await loadRows();
    } catch (caught) {
      setRowToDelete(null);
      setError(caught instanceof Error ? caught.message : 'No se pudo borrar la fila.');
    }
  };

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="tablesPage">
      {/* Encabezado de la página */}
      <header className="tablesPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Administración
          </Text>
          <Title order={3}>Gestor de tablas</Title>
          <Text size="sm" c="dimmed">
            Altas, cambios y bajas de las tablas de catálogo y configuración.
          </Text>
        </div>
        <Badge variant="light" size="lg">
          {tables.length} tabla(s) disponibles
        </Badge>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />}>
          {error}
        </Alert>
      )}

      {notice && (
        <Alert color="teal" variant="light">
          {notice}
        </Alert>
      )}

      {/* Selección de tabla, búsqueda y acciones */}
      <Paper p="sm" radius="md" withBorder>
        <Group align="flex-end" gap="sm" wrap="wrap">
          <Select
            label="Tabla"
            data={tables.map((table) => ({ value: table.name, label: table.label }))}
            value={selected}
            onChange={(value) => {
              setSelected(value);
              setPage(1);
              setSearch('');
              setSearchInput('');
              setData(null);
              setNotice(null);
            }}
            searchable
            w={240}
          />
          <TextInput
            label="Buscar"
            placeholder="Texto a buscar"
            leftSection={<IconSearch size={16} />}
            value={searchInput}
            onChange={(event) => setSearchInput(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setPage(1);
                setSearch(searchInput);
              }
            }}
            w={240}
          />
          <Button
            variant="default"
            onClick={() => {
              setPage(1);
              setSearch(searchInput);
            }}
          >
            Buscar
          </Button>
          <Button
            variant="subtle"
            leftSection={<IconRefresh size={16} />}
            onClick={() => void loadRows()}
          >
            Recargar
          </Button>
          <Button leftSection={<IconPlus size={16} />} onClick={openCreate} disabled={!data}>
            Nueva fila
          </Button>
        </Group>
      </Paper>

      {/* Filas de la tabla elegida */}
      <Paper p="sm" radius="md" withBorder>
        <ScrollArea>
          <Table striped highlightOnHover withTableBorder miw={720}>
            <Table.Thead>
              <Table.Tr>
                {(data?.columns ?? []).map((column) => (
                  <Table.Th key={column.name}>
                    <Group gap={4} wrap="nowrap">
                      <Text size="xs" fw={600}>
                        {column.name}
                      </Text>
                      {column.isPrimaryKey && (
                        <Badge size="xs" variant="light" color="blue">
                          PK
                        </Badge>
                      )}
                    </Group>
                    <Text size="10px" c="dimmed">
                      {column.dataType}
                      {column.nullable ? '' : ' · requerido'}
                    </Text>
                  </Table.Th>
                ))}
                <Table.Th>Acciones</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {(data?.rows ?? []).map((row, index) => (
                <Table.Tr key={`${primaryKey ? row[primaryKey.name] : index}`}>
                  {(data?.columns ?? []).map((column) => (
                    <Table.Td key={column.name}>
                      <Text size="xs" lineClamp={1}>
                        {row[column.name] ?? '—'}
                      </Text>
                    </Table.Td>
                  ))}
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <ActionIcon
                        variant="subtle"
                        aria-label="Editar fila"
                        onClick={() => openEdit(row)}
                        disabled={!primaryKey}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label="Eliminar fila"
                        onClick={() => setRowToDelete(primaryKey ? row[primaryKey.name] ?? null : null)}
                        disabled={!primaryKey}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </ScrollArea>

        {(data?.rows.length ?? 0) === 0 && (
          <Text size="sm" c="dimmed" py="md" ta="center">
            La tabla no tiene filas con esa búsqueda.
          </Text>
        )}

        {/* Paginación */}
        <Group justify="space-between" mt="sm">
          <Text size="xs" c="dimmed">
            {data ? `${data.total} fila(s)` : 'Sin datos'}
          </Text>
          <Group gap="xs">
            <ActionIcon
              variant="default"
              aria-label="Página anterior"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <IconChevronLeft size={16} />
            </ActionIcon>
            <Text size="sm">
              {page} / {totalPages}
            </Text>
            <ActionIcon
              variant="default"
              aria-label="Página siguiente"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              <IconChevronRight size={16} />
            </ActionIcon>
          </Group>
        </Group>
      </Paper>

      {/* Alta y edición */}
      <Modal
        opened={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.mode === 'create' ? 'Nueva fila' : 'Editar fila'}
        centered
        size="lg"
      >
        <Stack gap="sm">
          {draft && primaryKey && draft.mode === 'edit' && (
            <Text size="sm" c="dimmed">
              {primaryKey.name}: <strong>{draft.id ?? '—'}</strong>
            </Text>
          )}

          <ScrollArea.Autosize mah={420}>
            <Stack gap="sm">
              {editableColumns.map((column) =>
                // las llaves foráneas se eligen de las filas existentes
                column.referencesTable ? (
                  <Select
                    key={column.name}
                    label={`${column.name} → ${column.referencesTable}`}
                    description={column.nullable ? 'Opcional' : 'Obligatorio'}
                    data={fkOptions[column.name] ?? []}
                    searchable
                    clearable={column.nullable}
                    value={draft?.values[column.name] || null}
                    onChange={(value) => setDraftValue(column.name, value ?? '')}
                  />
                ) : (
                  <TextInput
                    key={column.name}
                    label={`${column.name} (${column.dataType})`}
                    description={column.nullable ? 'Opcional' : 'Obligatorio'}
                    value={draft?.values[column.name] ?? ''}
                    onChange={(event) => setDraftValue(column.name, event.currentTarget.value)}
                  />
                )
              )}
            </Stack>
          </ScrollArea.Autosize>

          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={() => setDraft(null)}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSave()} loading={saving}>
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Confirmación del borrado */}
      <Modal
        opened={rowToDelete !== null}
        onClose={() => setRowToDelete(null)}
        title="Eliminar fila"
        centered
        size="sm"
      >
        <Stack gap="sm">
          <Text size="sm">
            ¿Eliminar la fila {rowToDelete} de {data?.label ?? 'la tabla'}? Esta acción no se puede
            deshacer y la base puede rechazarla si la fila tiene dependencias.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setRowToDelete(null)}>
              Cancelar
            </Button>
            <Button color="red" onClick={() => void handleDelete()}>
              Eliminar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default TablesManager;
