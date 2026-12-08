/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA DE PRODUCTOS
   ========================================================================== */
import { useCallback, useEffect, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  FileButton,
  Group,
  Modal,
  NumberInput,
  Paper,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAlertCircle,
  IconList,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { useLayoutNavItems } from '../../../hooks/useLayoutNavItems';
import { useDashboardNavSections } from '../../../navigation/dashboardNavigation';
import PageSkeleton from '../../../components/pageSkeleton/pageSkeleton';
import { uploadImage } from '../../../services/mediaService';
import {
  createProduct,
  createVariant,
  deactivateProduct,
  deactivateVariant,
  getProduct,
  getProductCatalogs,
  listProducts,
  updateProduct,
  updateVariant,
  type CatalogOption,
  type ProductCatalogs,
  type ProductDetail,
  type ProductListItem,
  type ProductUpsertPayload,
  type VariantUpsertPayload,
} from '../../../services/productsService';
import { formatPrice } from '../../../utils/formatoPrecio';
import './products.css';

/* ==========================================================================
   2. TIPOS Y AYUDANTES
   ========================================================================== */

// Borrador del formulario de la prenda.
interface ProductDraft {
  id: number | null;
  name: string;
  brand: string;
  description: string;
  clotheTypeId: string | null;
  basePrice: number;
  imageFileId: string;
}

// Borrador del formulario de una variante.
interface VariantDraft {
  id: number | null;
  sizeId: string | null;
  colorId: string | null;
  sku: string;
  priceOverride: number;
  minStock: number;
}

const emptyProduct: ProductDraft = {
  id: null,
  name: '',
  brand: '',
  description: '',
  clotheTypeId: null,
  basePrice: 0,
  imageFileId: '',
};

const emptyVariant: VariantDraft = {
  id: null,
  sizeId: null,
  colorId: null,
  sku: '',
  priceOverride: 0,
  minStock: 0,
};

// Convierte un catálogo del backend en opciones del Select de Mantine.
const toOptions = (options: CatalogOption[]) =>
  options.map((option) => ({ value: String(option.id), label: option.name }));

// Un precio propio de 0 significa "usa el precio base de la prenda".
const toPriceOverride = (value: number) => (value > 0 ? value : null);

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Products() {
  // menú lateral filtrado con los permisos de la sesión
  const navSections = useDashboardNavSections();
  useLayoutNavItems(navSections);

  const [rows, setRows] = useState<ProductListItem[]>([]);
  const [catalogs, setCatalogs] = useState<ProductCatalogs>({ types: [], sizes: [], colors: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [search, setSearch] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [draft, setDraft] = useState<ProductDraft>(emptyProduct);
  const [variantDraft, setVariantDraft] = useState<VariantDraft>(emptyVariant);
  const [selected, setSelected] = useState<ProductDetail | null>(null);
  const [formOpened, { open: openForm, close: closeForm }] = useDisclosure(false);
  const [variantsOpened, { open: openVariants, close: closeVariants }] = useDisclosure(false);

  // Trae las prendas y los catálogos que usan ambos formularios.
  const loadProducts = useCallback(async () => {
    try {
      setError(null);
      const page = await listProducts({ page: 1, pageSize: 100, includeInactive });
      setRows(page.items);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los productos.');
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    void getProductCatalogs()
      .then(setCatalogs)
      .catch(() => setCatalogs({ types: [], sizes: [], colors: [] }));
  }, []);

  // Abre el formulario vacío para registrar una prenda.
  const handleCreate = () => {
    setDraft(emptyProduct);
    openForm();
  };

  // Abre el formulario con los datos de la prenda seleccionada.
  const handleEdit = async (row: ProductListItem) => {
    setError(null);
    try {
      const detail = await getProduct(row.id);
      setDraft({
        id: detail.id,
        name: detail.name,
        brand: detail.brand ?? '',
        description: detail.description ?? '',
        clotheTypeId: String(detail.clotheTypeId),
        basePrice: detail.basePrice,
        imageFileId: detail.imageFileId ?? '',
      });
      openForm();
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el producto.');
    }
  };

  // Sube la foto elegida a Cloudinary y guarda su URL en la prenda.
  const handleImageFile = async (file: File | null) => {
    if (!file || uploadingImage) return;

    setUploadingImage(true);
    setError(null);
    try {
      const uploaded = await uploadImage(file);
      setDraft((current) => ({ ...current, imageFileId: uploaded.url }));
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : 'No se pudo subir la imagen.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  // Guarda el borrador: crea la prenda o actualiza la existente.
  const handleSave = async () => {
    if (!draft.name.trim() || draft.clotheTypeId === null || saving) return;

    setSaving(true);
    setError(null);
    try {
      const payload: ProductUpsertPayload = {
        name: draft.name.trim(),
        brand: draft.brand.trim() || null,
        description: draft.description.trim() || null,
        clotheTypeId: Number(draft.clotheTypeId),
        basePrice: draft.basePrice,
        imageFileId: draft.imageFileId.trim() || null,
      };

      if (draft.id === null) {
        await createProduct(payload);
      } else {
        await updateProduct(draft.id, payload);
      }

      closeForm();
      await loadProducts();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el producto.');
    } finally {
      setSaving(false);
    }
  };

  // Borrado lógico de la prenda y de sus variantes.
  const handleDelete = async (row: ProductListItem) => {
    setError(null);
    try {
      await deactivateProduct(row.id);
      await loadProducts();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'No se pudo desactivar el producto.'
      );
    }
  };

  // Abre el panel de variantes de la prenda y limpia el formulario.
  const handleOpenVariants = async (row: ProductListItem) => {
    setError(null);
    setVariantDraft(emptyVariant);
    try {
      const detail = await getProduct(row.id);
      setSelected(detail);
      openVariants();
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el producto.');
    }
  };

  // Recarga el detalle después de tocar una variante.
  const refreshSelected = async (productId: number) => {
    const detail = await getProduct(productId);
    setSelected(detail);
    await loadProducts();
  };

  // Agrega la variante o guarda los cambios de la que se está editando.
  const handleSaveVariant = async () => {
    if (!selected || variantDraft.sizeId === null || variantDraft.colorId === null || saving) return;

    setSaving(true);
    setError(null);
    try {
      const payload: VariantUpsertPayload = {
        sizeId: Number(variantDraft.sizeId),
        colorId: Number(variantDraft.colorId),
        sku: variantDraft.sku.trim() || null,
        priceOverride: toPriceOverride(variantDraft.priceOverride),
        minStock: variantDraft.minStock,
      };

      if (variantDraft.id === null) {
        await createVariant(selected.id, payload);
      } else {
        await updateVariant(selected.id, variantDraft.id, payload);
      }

      setVariantDraft(emptyVariant);
      await refreshSelected(selected.id);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar la variante.');
    } finally {
      setSaving(false);
    }
  };

  // Borrado lógico de la variante.
  const handleDeleteVariant = async (variantId: number) => {
    if (!selected) return;

    setError(null);
    try {
      await deactivateVariant(selected.id, variantId);
      await refreshSelected(selected.id);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'No se pudo desactivar la variante.'
      );
    }
  };

  // Búsqueda local sobre lo ya cargado.
  const filteredRows = rows.filter((row) => {
    const term = search.trim().toLowerCase();
    if (term.length === 0) return true;
    return (
      row.name.toLowerCase().includes(term) ||
      (row.brand ?? '').toLowerCase().includes(term) ||
      row.clotheTypeName.toLowerCase().includes(term)
    );
  });

  if (loading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <section className="productsPage">
      {/* Encabezado de la página */}
      <header className="productsPageHeader">
        <div>
          <Text size="xs" c="dimmed" fw={600} tt="uppercase">
            Administración
          </Text>
          <Title order={3}>Productos</Title>
          <Text size="sm" c="dimmed">
            Prendas del catálogo con sus tipos, precios y variantes de talla y color.
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={handleCreate}>
          Nuevo producto
        </Button>
      </header>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={16} />} mb="sm">
          {error}
        </Alert>
      )}

      {/* Tabla con su barra de filtros */}
      <Paper p="md" radius="md" withBorder>
        <Group className="productsFilters" gap="sm">
          <TextInput
            className="productsSearch"
            placeholder="Buscar por prenda, marca o tipo"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Switch
            label="Incluir inactivos"
            checked={includeInactive}
            onChange={(event) => setIncludeInactive(event.currentTarget.checked)}
          />
          <Text size="xs" c="dimmed">
            {filteredRows.length} de {rows.length}
          </Text>
        </Group>

        <div className="productsTableWrap">
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Producto</Table.Th>
                <Table.Th>Tipo</Table.Th>
                <Table.Th>Precio base</Table.Th>
                <Table.Th>Variantes</Table.Th>
                <Table.Th>Estado</Table.Th>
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
                      {row.brand || 'Sin marca'}
                    </Text>
                  </Table.Td>
                  <Table.Td>{row.clotheTypeName}</Table.Td>
                  <Table.Td>{formatPrice(row.basePrice)}</Table.Td>
                  <Table.Td>{row.variantCount}</Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={row.active ? 'teal' : 'gray'}>
                      {row.active ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} justify="flex-end" wrap="nowrap">
                      <ActionIcon
                        variant="subtle"
                        aria-label={`Variantes de ${row.name}`}
                        onClick={() => void handleOpenVariants(row)}
                      >
                        <IconList size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        aria-label={`Editar ${row.name}`}
                        onClick={() => void handleEdit(row)}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Desactivar ${row.name}`}
                        disabled={!row.active}
                        onClick={() => void handleDelete(row)}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
              {filteredRows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={6}>
                    <Text size="sm" c="dimmed" ta="center" py="md">
                      No hay productos con esos filtros.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </div>
      </Paper>

      {/* Formulario de alta y edición de la prenda */}
      <Modal
        opened={formOpened}
        onClose={closeForm}
        title={draft.id === null ? 'Nuevo producto' : 'Editar producto'}
        centered
      >
        <Stack gap="sm">
          <TextInput
            label="Nombre"
            placeholder="Ej. Camisa de lino"
            value={draft.name}
            onChange={(event) =>
              setDraft((current) => ({ ...current, name: event.currentTarget.value }))
            }
          />
          <Group grow>
            <Select
              label="Tipo"
              placeholder="Selecciona el tipo"
              data={toOptions(catalogs.types)}
              value={draft.clotheTypeId}
              onChange={(value) => setDraft((current) => ({ ...current, clotheTypeId: value }))}
              searchable
            />
            <TextInput
              label="Marca"
              placeholder="Ej. Pedestal"
              value={draft.brand}
              onChange={(event) =>
                setDraft((current) => ({ ...current, brand: event.currentTarget.value }))
              }
            />
          </Group>
          <Group grow>
            <NumberInput
              label="Precio base"
              min={0}
              decimalScale={2}
              value={draft.basePrice}
              onChange={(value) =>
                setDraft((current) => ({
                  ...current,
                  basePrice: typeof value === 'number' ? value : Number(value) || 0,
                }))
              }
            />
            <FileButton onChange={(file) => void handleImageFile(file)} accept="image/*">
              {(props) => (
                <Button {...props} variant="light" loading={uploadingImage}>
                  Subir imagen
                </Button>
              )}
            </FileButton>
          </Group>

          {draft.imageFileId && (
            <Group gap="sm" align="center">
              <img
                src={draft.imageFileId}
                alt="Vista previa de la prenda"
                style={{ width: 72, height: 90, objectFit: 'cover', borderRadius: 8 }}
              />
              <Button
                size="compact-xs"
                variant="subtle"
                color="red"
                onClick={() => setDraft((current) => ({ ...current, imageFileId: '' }))}
              >
                Quitar imagen
              </Button>
            </Group>
          )}
          <TextInput
            label="Descripción"
            placeholder="Detalle de la prenda"
            value={draft.description}
            onChange={(event) =>
              setDraft((current) => ({ ...current, description: event.currentTarget.value }))
            }
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={closeForm}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handleSave()}
              loading={saving}
              disabled={!draft.name.trim() || draft.clotheTypeId === null}
            >
              Guardar
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Variantes de la prenda seleccionada */}
      <Modal
        opened={variantsOpened}
        onClose={closeVariants}
        title={`Variantes de ${selected?.name ?? ''}`}
        size="xl"
        centered
      >
        <Stack gap="sm">
          <div className="productsTableWrap">
            <Table striped verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Talla</Table.Th>
                  <Table.Th>Color</Table.Th>
                  <Table.Th>SKU</Table.Th>
                  <Table.Th>Precio propio</Table.Th>
                  <Table.Th>Stock mínimo</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {selected?.variants.map((variant) => (
                  <Table.Tr key={variant.id}>
                    <Table.Td>{variant.sizeName}</Table.Td>
                    <Table.Td>{variant.colorName}</Table.Td>
                    <Table.Td>{variant.sku}</Table.Td>
                    <Table.Td>
                      {variant.priceOverride === null ? 'Precio base' : formatPrice(variant.priceOverride)}
                    </Table.Td>
                    <Table.Td>{variant.minStock}</Table.Td>
                    <Table.Td>
                      <Group gap={4} justify="flex-end" wrap="nowrap">
                        <ActionIcon
                          variant="subtle"
                          aria-label={`Editar variante ${variant.sku}`}
                          onClick={() =>
                            setVariantDraft({
                              id: variant.id,
                              sizeId: String(variant.sizeId),
                              colorId: String(variant.colorId),
                              sku: variant.sku,
                              priceOverride: variant.priceOverride ?? 0,
                              minStock: variant.minStock,
                            })
                          }
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`Desactivar variante ${variant.sku}`}
                          onClick={() => void handleDeleteVariant(variant.id)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
                {(selected?.variants.length ?? 0) === 0 && (
                  <Table.Tr>
                    <Table.Td colSpan={6}>
                      <Text size="sm" c="dimmed" ta="center" py="md">
                        La prenda todavía no tiene variantes.
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                )}
              </Table.Tbody>
            </Table>
          </div>

          <Group grow align="flex-end">
            <Select
              label="Talla"
              data={toOptions(catalogs.sizes)}
              value={variantDraft.sizeId}
              onChange={(value) => setVariantDraft((current) => ({ ...current, sizeId: value }))}
              searchable
            />
            <Select
              label="Color"
              data={toOptions(catalogs.colors)}
              value={variantDraft.colorId}
              onChange={(value) => setVariantDraft((current) => ({ ...current, colorId: value }))}
              searchable
            />
            <TextInput
              label="SKU"
              placeholder="Se genera si queda vacío"
              value={variantDraft.sku}
              onChange={(event) =>
                setVariantDraft((current) => ({ ...current, sku: event.currentTarget.value }))
              }
            />
          </Group>
          <Group grow align="flex-end">
            <NumberInput
              label="Precio propio"
              min={0}
              decimalScale={2}
              value={variantDraft.priceOverride}
              onChange={(value) =>
                setVariantDraft((current) => ({
                  ...current,
                  priceOverride: typeof value === 'number' ? value : Number(value) || 0,
                }))
              }
            />
            <NumberInput
              label="Stock mínimo"
              min={0}
              value={variantDraft.minStock}
              onChange={(value) =>
                setVariantDraft((current) => ({
                  ...current,
                  minStock: typeof value === 'number' ? value : Number(value) || 0,
                }))
              }
            />
            <Button
              onClick={() => void handleSaveVariant()}
              loading={saving}
              disabled={variantDraft.sizeId === null || variantDraft.colorId === null}
            >
              {variantDraft.id === null ? 'Agregar' : 'Guardar'}
            </Button>
          </Group>

          <Group justify="flex-end">
            <Button variant="default" onClick={closeVariants}>
              Cerrar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </section>
  );
}

export default Products;
