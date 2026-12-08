// Servicio de la tienda en línea. Los tipos reflejan los DTO del backend
// (backend/Features/Shop/ShopDtos.cs). El catálogo es público: no exige token.
import { apiGet, apiPost, apiPut, apiRequest, buildQuery, type PagedResult } from './apiClient';

/* ---------------------------- Catálogo ---------------------------------- */

// Filtros que acepta GET /api/shop/catalog (CatalogFilterDto).
export interface CatalogQuery {
  clotheTypeId?: number;
  brand?: string;
  sizeId?: number;
  colorId?: number;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
  page?: number;
  pageSize?: number;
}

// Prenda del listado (ClotheListItemDto).
export interface ClotheListItem {
  id: number;
  name: string;
  brand: string | null;
  clotheType: string;
  // precio efectivo más bajo entre las variantes activas
  priceFrom: number;
  // valor de Clothe.ImageFileId: puede ser una URL o el publicId de Cloudinary
  imageUrl: string | null;
  hasStock: boolean;
}

// Variante de una prenda con su talla, color y existencias (VariantDto).
export interface Variant {
  id: number;
  sku: string;
  sizeId: number;
  sizeName: string;
  colorId: number;
  colorName: string;
  hexCode: string | null;
  price: number;
  available: number;
}

// Detalle de una prenda con todas sus variantes (ClotheDetailDto).
export interface ClotheDetail {
  id: number;
  name: string;
  brand: string | null;
  description: string | null;
  clotheTypeId: number;
  clotheType: string;
  imageUrl: string | null;
  priceFrom: number;
  variants: Variant[];
}

// Opción simple de los filtros (CatalogOptionDto): tipo, talla.
export interface CatalogOption {
  id: number;
  name: string;
}

// Color disponible en el catálogo (CatalogColorDto).
export interface CatalogColor extends CatalogOption {
  hexCode: string | null;
}

// Valores para armar los filtros (CatalogFiltersDto).
export interface CatalogFilters {
  types: CatalogOption[];
  brands: string[];
  sizes: CatalogOption[];
  colors: CatalogColor[];
  minPrice: number;
  maxPrice: number;
}

// Prendas del catálogo con los filtros aplicados y paginadas.
export function getCatalog(query: CatalogQuery = {}) {
  return apiGet<PagedResult<ClotheListItem>>(
    `/api/shop/catalog${buildQuery({
      clotheTypeId: query.clotheTypeId,
      brand: query.brand,
      sizeId: query.sizeId,
      colorId: query.colorId,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      search: query.search,
      page: query.page,
      pageSize: query.pageSize,
    })}`
  );
}

// Tipos, marcas, tallas, colores y rango de precio reales del catálogo.
export function getCatalogFilters() {
  return apiGet<CatalogFilters>('/api/shop/catalog/filters');
}

// Detalle de una prenda con sus variantes (tallas y colores con existencia).
export function getClothe(id: number) {
  return apiGet<ClotheDetail>(`/api/shop/catalog/${id}`);
}

/* ----------------------------- Carrito ---------------------------------- */

// Línea del carrito del cliente autenticado (CartItemDto).
export interface CartItemDto {
  id: number;
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  sizeName: string;
  colorName: string;
  hexCode: string | null;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  availableStock: number;
}

// Carrito con sus líneas y totales (CartDto).
export interface CartDto {
  cartId: number | null;
  items: CartItemDto[];
  itemCount: number;
  subTotal: number;
}

// Carrito ACTIVE de la cuenta; exige token con perfil de comprador.
export function getCart() {
  return apiGet<CartDto>('/api/shop/cart');
}

// Agrega una variante real (clotheVariantId) al carrito y devuelve el carrito.
export function addCartItem(clotheVariantId: number, quantity = 1) {
  return apiPost<CartDto>('/api/shop/cart/items', { clotheVariantId, quantity });
}

// Cambia la cantidad de una línea del carrito.
export function updateCartItem(itemId: number, quantity: number) {
  return apiPut<CartDto>(`/api/shop/cart/items/${itemId}`, { quantity });
}

// Quita una línea del carrito y devuelve el carrito actualizado.
export function removeCartItem(itemId: number) {
  return apiRequest<CartDto>(`/api/shop/cart/items/${itemId}`, { method: 'DELETE' });
}

/* ---------------------------- Checkout ---------------------------------- */

// Datos que exige el checkout (CheckoutRequestDto). La tarjeta solo hace falta
// cuando el método es "card"; PayPal no usa tarjeta.
export interface CheckoutRequest {
  cardId?: number | null;
  directionId: number;
  couponCode?: string;
  method?: 'card' | 'paypal';
}

// Línea calculada por el backend (CheckoutLineDto).
export interface CheckoutLine {
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  couponAmount: number;
  taxAmount: number;
  total: number;
}

// Totales calculados por el backend (CheckoutPreviewDto).
export interface CheckoutPreview {
  lines: CheckoutLine[];
  subTotal: number;
  discountTotal: number;
  couponTotal: number;
  taxTotal: number;
  shippingTotal: number;
  total: number;
  couponCode: string | null;
}

// Factura generada por el checkout (BillSummaryDto).
export interface BillSummary {
  billId: number;
  billCode: string;
  status: string;
  registrationDate: string;
  subTotal: number;
  discountTotal: number;
  couponTotal: number;
  taxTotal: number;
  shippingTotal: number;
  total: number;
  paymentReference: string;
  shipmentStatus: string;
}

// Calcula totales sin crear la factura (no descuenta stock ni consume el cupón).
export function previewCheckout(payload: CheckoutRequest) {
  return apiPost<CheckoutPreview>('/api/shop/checkout/preview', payload);
}

// Crea la factura: revalida stock y cupón, descuenta inventario y cierra el carrito.
export function checkout(payload: CheckoutRequest) {
  return apiPost<BillSummary>('/api/shop/checkout', payload);
}

/* ---------------------------- Cupones ----------------------------------- */

// Cupón vigente del cliente para el selector del checkout (AvailableCouponDto).
export interface AvailableCoupon {
  id: number;
  name: string;
  code: string;
  discountKind: string;
  percentage: number | null;
  amount: number | null;
  startDate: string;
  finishDate: string;
  minPurchaseAmount: number;
  usesLeft: number | null;
}

// Cupones que el cliente puede usar en este momento (usp_UserCoupons).
export function listAvailableCoupons() {
  return apiGet<AvailableCoupon[]>('/api/shop/coupons');
}

/* ---------------------------- Ofertas ----------------------------------- */

// Prenda con descuento vigente para el carrusel de la portada (ShopOfferDto).
export interface ShopOffer {
  id: number;
  name: string;
  brand: string | null;
  clotheType: string;
  imageUrl: string | null;
  price: number;
  percentage: number;
  finalPrice: number;
  hasStock: boolean;
}

// Prendas en oferta de la tienda virtual, de mayor a menor descuento.
export function getOffers(take = 6) {
  return apiGet<ShopOffer[]>(`/api/shop/offers${buildQuery({ take })}`);
}

/* ---------------------------- PayPal ------------------------------------ */

// Configuración pública de PayPal (PayPalConfigDto): el Secret nunca sale del backend.
export interface PayPalConfig {
  enabled: boolean;
  clientId: string;
  currency: string;
  exchangeRate: number;
  sandbox: boolean;
}

// Orden creada en PayPal (PayPalOrderDto); el monto lo calculó el servidor.
export interface PayPalOrder {
  orderId: string;
}

// Datos para crear la orden; el monto lo calcula el servidor.
export interface PayPalOrderRequest {
  directionId: number;
  couponCode?: string;
}

// Captura de la orden aprobada en PayPal.
export interface PayPalCaptureRequest extends PayPalOrderRequest {
  orderId: string;
}

// Client ID público y moneda con la que se carga el SDK de PayPal.
export function getPayPalConfig() {
  return apiGet<PayPalConfig>('/api/shop/checkout/paypal/config');
}

// Crea la orden en PayPal por el total del carrito convertido a dólares.
export function createPayPalOrder(payload: PayPalOrderRequest) {
  return apiPost<PayPalOrder>('/api/shop/checkout/paypal/order', payload);
}

// Captura el pago aprobado y devuelve la factura ya creada.
export function capturePayPalOrder(payload: PayPalCaptureRequest) {
  return apiPost<BillSummary>('/api/shop/checkout/paypal/capture', payload);
}
