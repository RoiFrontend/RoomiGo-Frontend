import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor OAuth requests', () => {
  let http: HttpClient;
  let requests: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      { provide: AuthService, useValue: { token: () => 'previous-session', logout: vi.fn() } },
    ] });
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
  });
  afterEach(() => requests.verify());

  for (const url of ['/api/v1/auth/supabase', '/api/auth/supabase', 'https://api.example.com/api/v1/auth/login']) {
    it(`does not attach an old token to ${url}`, () => {
      http.post(url, { credential: 'google-session' }).subscribe();
      const request = requests.expectOne(url);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush({});
    });
  }

  it('continues authenticating protected dashboard requests', () => {
    http.get('/api/v1/users/me').subscribe();
    const request = requests.expectOne('/api/v1/users/me');
    expect(request.request.headers.get('Authorization')).toBe('Bearer previous-session');
    request.flush({});
  });
});
