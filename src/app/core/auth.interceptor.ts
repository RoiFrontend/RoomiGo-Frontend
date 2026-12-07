import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { getApiBaseUrl } from './api-config';
import { AuthService } from './auth.service';

export { jwtExpired } from './jwt';

/** ¿La petición va a nuestro backend? (y no a Google, Mercado Pago u otro servicio). */
function isApiRequest(url: string): boolean {
  return url.startsWith(getApiBaseUrl()) || url.startsWith('/api/');
}

/**
 * La sesión viaja en la cookie HttpOnly `roomigo_session`. Este interceptor:
 * - Pide al navegador enviarla (`withCredentials`), solo al backend. En local el API está en otro puerto
 *   (otro origen), y sin eso tampoco se guardaría la cookie que llega al ingresar.
 * - Agrega `X-Requested-With`: el backend lo exige en las escrituras hechas con la cookie (defensa contra CSRF).
 * - Si el backend responde 401 porque la sesión venció o ya no existe, la cierra y lleva a «Iniciar sesión». El
 *   backend también usa 401 para «no tienes permiso sobre este recurso»: en ese caso la sesión sigue abierta y el
 *   error llega a la vista. `/users/me` solo responde 401 si no hay sesión válida.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!isApiRequest(request.url)) {
    return next(request);
  }
  const auth = inject(AuthService);
  const isAuthRequest = /\/api\/(?:v1\/)?auth\//.test(request.url);
  const outgoing = request.clone({ withCredentials: true, setHeaders: { 'X-Requested-With': 'XMLHttpRequest' } });

  return next(outgoing).pipe(
    catchError(error => {
      const sessionGone = auth.sessionExpired() || /\/api\/v1\/users\/me$/.test(request.url);
      if (error.status === 401 && !isAuthRequest && auth.currentUser() && sessionGone) {
        auth.logout();
        if (typeof window !== 'undefined' && window.location.pathname !== '/ingresar') {
          window.location.assign('/ingresar');
        }
      }
      return throwError(() => error);
    })
  );
};
