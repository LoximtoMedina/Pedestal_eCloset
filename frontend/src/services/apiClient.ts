// Cliente HTTP compartido por todos los servicios: arma la URL base, adjunta el
// Bearer token, traduce los errores del backend (ProblemDetails) a mensajes
// legibles y cierra la sesión cuando la API responde 401.
import { getStoredAuthToken, notifyUnauthorized } from './authService';

// URL base de la API configurable por entorno (.env), con respaldo local.
export const apiBaseUrl = (
  import.meta.env.VITE_API_BASE_URL ?? 'https://localhost:7139'
).replace(/\/+$/, '');

// Respuesta de todos los listados paginados del backend (PagedResult<T>).
export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// Parámetros de paginación y búsqueda que aceptan los listados (PagedQuery).
export interface PagedQuery {
  page?: number;
  pageSize?: number;
  search?: string;
}

// Error de la API con el código HTTP, para distinguir 403 de 409, etc.
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// Extrae un mensaje legible desde ProblemDetails o respuestas de error del backend.
export async function parseApiError(response: Response): Promise<string> {
  try {
    const errorBody = await response.json();
    if (typeof errorBody?.detail === 'string' && errorBody.detail.trim()) {
      return errorBody.detail;
    }
    if (typeof errorBody?.title === 'string' && errorBody.title.trim()) {
      return errorBody.title;
    }
    if (errorBody?.errors && typeof errorBody.errors === 'object') {
      const firstFieldErrors = Object.values(errorBody.errors).flat();
      if (firstFieldErrors.length > 0) {
        return String(firstFieldErrors[0]);
      }
    }
  } catch {
    // Si la respuesta no es JSON válido, se usa el texto de estado HTTP.
  }

  return response.statusText || `Error HTTP ${response.status}`;
}

// Convierte un PagedQuery en query string (?page=1&pageSize=20&search=...).
export function buildQuery(
  params: PagedQuery & Record<string, string | number | undefined>
): string {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return;
    }
    const text = String(value).trim();
    if (text.length > 0) {
      query.set(key, text);
    }
  });

  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

// Ejecuta una petición autenticada y devuelve el cuerpo ya tipado.
export async function apiRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const token = getStoredAuthToken();
  const headers = new Headers(init.headers);

  headers.set('Accept', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers });

  // Token vencido, cuenta bloqueada o desactivada: se cierra la sesión.
  if (response.status === 401) {
    notifyUnauthorized();
  }

  if (!response.ok) {
    throw new ApiError(await parseApiError(response), response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

// Atajos con el método HTTP ya fijado.
export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: 'GET' });
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: 'PUT',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function apiDelete(path: string): Promise<void> {
  return apiRequest<void>(path, { method: 'DELETE' });
}
