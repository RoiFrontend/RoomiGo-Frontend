import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { supabase } from './supabase.client';

const sdk = {
  listener: null as null | ((event: string, session: any) => void),
  from: vi.fn(),
  getSession: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
};

describe('GoogleAuthService login latency', () => {
  const session = { access_token: 'verified-test-token', user: {
    id: 'google-user', email: 'ana@example.com',
    user_metadata: { given_name: 'Ana', family_name: 'Quispe' },
  } };
  const user = { id: 1, email: 'ana@example.com', firstName: 'Ana', lastName: 'Quispe', role: 'ROLE_OWNER' };
  const success = { success: true, data: { roleRequired: false, session: { accessToken: 'roomigo-token', user } } };
  let auth: { supabaseLogin: ReturnType<typeof vi.fn>; googleConfig: ReturnType<typeof vi.fn> };
  let service: GoogleAuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(supabase, 'from').mockImplementation(sdk.from);
    vi.spyOn(supabase.auth, 'onAuthStateChange').mockImplementation((listener) => {
      sdk.listener = listener as typeof sdk.listener;
      return { data: { subscription: { unsubscribe() {} } } } as any;
    });
    vi.spyOn(supabase.auth, 'getSession').mockImplementation(sdk.getSession);
    vi.spyOn(supabase.auth, 'signInWithOAuth').mockImplementation(sdk.signInWithOAuth);
    vi.spyOn(supabase.auth, 'signOut').mockImplementation(sdk.signOut);
    sdk.getSession.mockResolvedValue({ data: { session: null } });
    sdk.signInWithOAuth.mockResolvedValue({ error: null });
    sdk.signOut.mockResolvedValue({ error: null });
    auth = { supabaseLogin: vi.fn().mockReturnValue(of(success)), googleConfig: vi.fn().mockReturnValue(of({})) };
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: auth }] });
    service = TestBed.inject(GoogleAuthService);
  });

  afterEach(() => vi.restoreAllMocks());

  it('opens a returning user session without waiting for the Supabase profile', async () => {
    const signedIn = vi.fn();
    service.signedIn.subscribe(signedIn);
    sdk.listener!('SIGNED_IN', session);
    await vi.waitFor(() => expect(signedIn).toHaveBeenCalledWith({ user, isNew: false }));
    expect(auth.supabaseLogin).toHaveBeenCalledExactlyOnceWith(session.access_token, null);
    expect(sdk.from).not.toHaveBeenCalled();
    expect(service.loading()).toBe(false);
  });

  it('deduplicates simultaneous SDK events while the backend is responding', async () => {
    const response = new Subject<any>();
    auth.supabaseLogin.mockReturnValue(response);
    const signedIn = vi.fn();
    service.signedIn.subscribe(signedIn);
    sdk.listener!('SIGNED_IN', session);
    sdk.listener!('SIGNED_IN', session);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(auth.supabaseLogin).toHaveBeenCalledTimes(1);
    expect(service.loading()).toBe(true);
    response.next(success);
    await vi.waitFor(() => expect(signedIn).toHaveBeenCalledTimes(1));
    expect(service.loading()).toBe(false);
  });

  it('keeps new users in the mandatory profile form without creating a session', async () => {
    auth.supabaseLogin.mockReturnValue(of({ success: true, data: { roleRequired: true, session: null } }));
    const maybeSingle = vi.fn().mockResolvedValue({ data: { first_name: 'Ana María', last_name: 'Q', phone: '999999999' }, error: null });
    sdk.from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle }) }) });
    const signedIn = vi.fn();
    service.signedIn.subscribe(signedIn);
    sdk.listener!('SIGNED_IN', session);
    await vi.waitFor(() => expect(service.pending()?.firstName).toBe('Ana María'));
    expect(service.pending()?.lastName).toBe('Q');
    expect(signedIn).not.toHaveBeenCalled();
    expect(service.loading()).toBe(false);
  });

  it('does not wait for an auxiliary profile write before opening the panel', async () => {
    sdk.from.mockReturnValue({ upsert: () => new Promise(() => {}) });
    service.pending.set({ email: user.email, firstName: 'Ana', lastName: 'Quispe', picture: null, phone: '999999999', session });
    const signedIn = vi.fn();
    service.signedIn.subscribe(signedIn);
    await service.completeProfile('ROLE_OWNER', 'Ana María', 'Quispe Ramos', '999999999');
    expect(signedIn).toHaveBeenCalledWith({ user, isNew: true });
    expect(service.pending()).toBeNull();
    expect(service.loading()).toBe(false);
    expect(auth.supabaseLogin).toHaveBeenCalledWith(session.access_token, 'ROLE_OWNER', {
      firstName: 'Ana María', lastName: 'Quispe Ramos', phone: '999999999',
    });
  });

  it('allows retry after a failed exchange and clears the loading state', async () => {
    auth.supabaseLogin.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
    sdk.listener!('SIGNED_IN', session);
    await vi.waitFor(() => expect(service.pendingError()).not.toBe(''));
    expect(service.loading()).toBe(false);
    service.cancelSignup();
    const signedIn = vi.fn();
    service.signedIn.subscribe(signedIn);
    sdk.listener!('SIGNED_IN', session);
    await vi.waitFor(() => expect(signedIn).toHaveBeenCalledTimes(1));
  });

  it('starts warming the API without waiting before opening Google', async () => {
    auth.googleConfig.mockReturnValue(new Subject());
    await service.signInWithGoogle();
    expect(auth.googleConfig).toHaveBeenCalledTimes(1);
    expect(sdk.signInWithOAuth).toHaveBeenCalledTimes(1);
  });
});
