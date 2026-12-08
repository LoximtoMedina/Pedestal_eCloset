// Servicio del cliente autenticado (alcance SELF). Los tipos reflejan los DTO
// del backend (backend/Features/User/UserDtos.cs). Todos exigen token.
import { apiDelete, apiGet, apiPost, apiPut, buildQuery, type PagedResult } from './apiClient';

/* ----------------------------- Perfil ----------------------------------- */

// Perfil del cliente (ProfileDto): siempre la persona de la sesión.
export interface ProfileItem {
  accountId: number;
  userId: number | null;
  username: string;
  documentId: string | null;
  firstName: string;
  middleName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  email: string | null;
  phone: string | null;
  registrationDate: string;
}

// Solo se actualizan nombres, correo y teléfono (UpdateProfileDto).
export interface ProfilePayload {
  firstName: string;
  middleName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  email: string | null;
  phone: string | null;
}

export function getProfile() {
  return apiGet<ProfileItem>('/api/user/profile');
}

export function updateProfile(payload: ProfilePayload) {
  return apiPut<ProfileItem>('/api/user/profile', payload);
}

/* --------------------------- Direcciones -------------------------------- */

// Dirección del cliente (AddressDto).
export interface AddressItem {
  id: number;
  direction: string;
  city: string | null;
  directionType: string;
  isDefault: boolean;
}

// Datos para crear una dirección (AddressUpsertDto).
export interface AddressPayload {
  direction: string;
  city: string | null;
  // HOME, WORK, SHIPPING u OTHER (CHECK de la tabla Directions)
  directionType: string;
  isDefault: boolean;
}

export function listAddresses() {
  return apiGet<AddressItem[]>('/api/user/addresses');
}

export function createAddress(payload: AddressPayload) {
  return apiPost<AddressItem>('/api/user/addresses', payload);
}

export function updateAddress(id: number, payload: AddressPayload) {
  return apiPut<AddressItem>(`/api/user/addresses/${id}`, payload);
}

// Borrado lógico de una dirección del cliente.
export function deleteAddress(id: number) {
  return apiDelete(`/api/user/addresses/${id}`);
}

/* ----------------------------- Tarjetas --------------------------------- */

// Tarjeta guardada (CardDto): solo los últimos 4 dígitos.
export interface CardItem {
  id: number;
  holderName: string;
  brand: string;
  cardType: string;
  last4: string;
  expirationDate: string;
  isDefault: boolean;
  maskedNumber: string;
}

// Datos para guardar una tarjeta (CardCreateDto).
export interface CardPayload {
  holderName: string;
  brand: string;
  // DEBIT o CREDIT (CHECK de la tabla PaymentCard)
  cardType: string;
  last4: string;
  expirationDate: string;
  isDefault: boolean;
}

export function listCards() {
  return apiGet<CardItem[]>('/api/user/cards');
}

export function createCard(payload: CardPayload) {
  return apiPost<CardItem>('/api/user/cards', payload);
}

// Actualiza titular, vencimiento y predeterminada; marca y últimos 4 no cambian.
export interface CardUpdatePayload {
  holderName: string;
  expirationDate: string;
  isDefault: boolean;
}

export function updateCard(id: number, payload: CardUpdatePayload) {
  return apiPut<CardItem>(`/api/user/cards/${id}`, payload);
}

export function deleteCard(id: number) {
  return apiDelete(`/api/user/cards/${id}`);
}

/* ------------------------------ Pedidos --------------------------------- */

// Pedido del listado (OrderListItemDto): factura resumida.
export interface OrderListItem {
  billId: number;
  billCode: string;
  channel: string;
  status: string;
  registrationDate: string;
  total: number;
  itemCount: number;
  shipmentStatus: string | null;
}

// Línea del pedido (OrderLineDto): no trae foto, sí SKU y nombre.
export interface OrderLine {
  clotheVariantId: number;
  sku: string;
  clotheName: string;
  quantity: number;
  unitPrice: number;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
}

// Pago aplicado a la factura (OrderPaymentDto).
export interface OrderPayment {
  paymentMethodId: number;
  paymentMethodName: string;
  paidAmount: number;
  paymentReference: string;
}

// Envío del pedido (ShipmentDto); puede no existir.
export interface OrderShipment {
  status: string;
  carrier: string | null;
  trackingNumber: string | null;
  shippingCost: number;
  shippedDate: string | null;
  deliveredDate: string | null;
  direction: string;
  city: string | null;
}

// Pedido completo (OrderDetailDto).
export interface OrderDetail {
  billId: number;
  billCode: string;
  channel: string;
  status: string;
  registrationDate: string;
  subTotal: number;
  discountTotal: number;
  couponTotal: number;
  taxTotal: number;
  shippingTotal: number;
  total: number;
  lines: OrderLine[];
  payments: OrderPayment[];
  shipment: OrderShipment | null;
}

// Facturas de la persona de la sesión, de la más nueva a la más vieja.
export function listOrders(query: { page?: number; pageSize?: number } = {}) {
  return apiGet<PagedResult<OrderListItem>>(
    `/api/user/orders${buildQuery({ page: query.page, pageSize: query.pageSize })}`
  );
}

// Detalle de un pedido; si no es del usuario el backend responde 404.
export function getOrder(billId: number) {
  return apiGet<OrderDetail>(`/api/user/orders/${billId}`);
}

// Cancela un pedido PENDING/PAID que todavía no salió; repone el stock.
export function cancelOrder(billId: number) {
  return apiPost<OrderDetail>(`/api/user/orders/${billId}/cancel`);
}
