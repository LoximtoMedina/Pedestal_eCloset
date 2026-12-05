// Servicio del cliente autenticado (alcance SELF). Los tipos reflejan los DTO
// del backend (backend/Features/User/UserDtos.cs). Todos exigen token.
import { apiGet, apiPost } from './apiClient';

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
