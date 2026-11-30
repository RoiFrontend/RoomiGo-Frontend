import { HttpErrorResponse } from '@angular/common/http';

/**
 * Mensaje legible de un error de la API. En los errores de validación el backend manda un
 * mensaje genérico y el detalle en `errors` («campo: mensaje»): se muestra el detalle.
 */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const body = (err as HttpErrorResponse)?.error;
  if ((err as HttpErrorResponse)?.status === 0) return 'No hay conexión con el servidor. Inténtalo de nuevo.';
  if ((err as HttpErrorResponse)?.status === 429) return 'Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.';
  const detail: string | undefined = Array.isArray(body?.errors) ? body.errors[0] : undefined;
  if (detail && body?.message?.startsWith('Error de validación')) {
    return detail.includes(': ') ? detail.slice(detail.indexOf(': ') + 2) : detail;
  }
  return body?.message || fallback;
}
