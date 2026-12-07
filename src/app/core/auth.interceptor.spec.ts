import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { authInterceptor, jwtExpired } from './auth.interceptor';

/** JWT sin firma válida: a `jwtExpired` solo le importa el `exp` del payload. */
function token(payload: object): string {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${encode({ alg: 'HS256' })}.${encode(payload)}.firma`;
}

describe('jwtExpired', () => {
  const now = Date.UTC(2026, 10, 28, 12, 0, 0);

  it('mantiene la sesión si el token aún no vence', () => {
    expect(jwtExpired(token({ exp: now / 1000 + 3600 }), now)).toBe(false);
  });

  it('cierra la sesión si el token ya venció', () => {
    expect(jwtExpired(token({ exp: now / 1000 - 1 }), now)).toBe(true);
  });

  it('trata como vencido un token ilegible o sin exp', () => {
    expect(jwtExpired('no-es-un-jwt', now)).toBe(true);
    expect(jwtExpired(token({ sub: 'ana@roomix.test' }), now)).toBe(true);
  });
});

describe('authInterceptor con la cookie de sesión', () => {
  let http: HttpClient;
  let requests: HttpTestingController;
  let auth: { currentUser: () => object | null; sessionExpired: () => boolean; logout: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    auth = { currentUser: () => ({ id: 1 }), sessionExpired: () => false, logout: vi.fn() };
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      { provide: AuthService, useValue: auth },
    ] });
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
  });
  afterEach(() => requests.verify());

  for (const url of ['/api/v1/users/me', '/api/v1/auth/login']) {
    it(`envía la cookie y el encabezado anti-CSRF a ${url}, sin token en el encabezado`, () => {
      http.post(url, {}).subscribe();
      const request = requests.expectOne(url);
      expect(request.request.withCredentials).toBe(true);
      expect(request.request.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush({});
    });
  }

  it('no envía la cookie a otros servicios', () => {
    http.get('https://oauth2.googleapis.com/tokeninfo').subscribe();
    const request = requests.expectOne('https://oauth2.googleapis.com/tokeninfo');
    expect(request.request.withCredentials).toBe(false);
    expect(request.request.headers.has('X-Requested-With')).toBe(false);
    request.flush({});
  });

  it('cierra la sesión si /users/me responde 401', () => {
    http.get('/api/v1/users/me').subscribe({ error: () => {} });
    requests.expectOne('/api/v1/users/me').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).toHaveBeenCalled();
  });

  it('mantiene la sesión vigente ante un 401 de permisos en otro recurso', () => {
    http.get('/api/v1/owner/rooms').subscribe({ error: () => {} });
    requests.expectOne('/api/v1/owner/rooms').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).not.toHaveBeenCalled();
  });
});
