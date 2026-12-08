// Subida de imágenes a Cloudinary a través del API (POST /api/media/images).
import { getStoredAuthToken } from './authService';

export interface UploadedImage {
  fileId: string;
  url: string;
}

export async function uploadImage(file: File): Promise<UploadedImage> {
  const token = getStoredAuthToken();
  const body = new FormData();
  body.append('file', file);

  const response = await fetch('/api/media/images', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body,
  });

  if (!response.ok) {
    let message = `No se pudo subir la imagen (HTTP ${response.status}).`;
    try {
      const problem = (await response.json()) as {
        title?: string;
        detail?: string;
      };
      message = problem.detail ?? problem.title ?? message;
    } catch {
      // respuesta sin JSON: se conserva el mensaje genérico
    }
    throw new Error(message);
  }

  return (await response.json()) as UploadedImage;
}
