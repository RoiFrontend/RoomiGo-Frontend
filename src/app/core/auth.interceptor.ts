import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Adjunta el JWT a peticiones protegidas y limpia sesiones expiradas. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const token = auth.token();
  const isAuthRequest = /\/api\/(?:v1\/)?auth\//.test(request.url);
  // El intercambio OAuth lleva su propia credencial. Adjuntar la sesión previa
  // obliga al servidor a autenticar también ese token y consultar otra vez al usuario.
  const outgoing = token && !isAuthRequest && !request.headers.has('Authorization')
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : request;

  return next(outgoing).pipe(
    catchError(error => {
      if (error.status === 401 && token && !isAuthRequest) {
        auth.logout();
        if (typeof window !== 'undefined' && window.location.pathname !== '/ingresar') {
          window.location.assign('/ingresar');
        }
      }
      return throwError(() => error);
    })
  );
};
