import type { Product } from '../components/ProductCard/ProductCard';
import type { ClotheListItem, Variant } from '../services/shopService';

/**
 * URL real de la foto de una prenda. Hoy Clothe.ImageFileId guarda el publicId
 * de Cloudinary, así que solo se usa cuando ya es una URL http(s).
 */
export const shopImageUrl = (imageUrl: string | null): string | undefined =>
  imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl : undefined;

/** Primera variante con existencia: la que se agrega desde una tarjeta. */
export const firstAvailableVariant = (variants: Variant[]): Variant | undefined =>
  variants.find((variant) => variant.available > 0);

/** Prenda del listado → producto que pinta ProductCard. */
export const toCardProduct = (item: ClotheListItem): Product => ({
  id: item.id,
  name: item.name,
  price: item.priceFrom,
  category: item.clotheType,
  // el listado no trae variantes: colores y tallas se ven en el detalle
  colors: [],
  image: shopImageUrl(item.imageUrl),
});
