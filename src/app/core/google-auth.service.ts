import { Injectable, NgZone, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';
import { supabase } from './supabase.client';
import { User, UserRole } from './models';

export interface PendingGoogleSignup {
  email: string;
  firstName: string;
  lastName: string;
  picture: string | null;
  phone: string;
  session: any;
}

export type GoogleAuthIntent = 'login' | 'register';
interface SupabaseProfile {
  id?: string; email?: string; role?: string; phone?: string; mobile_phone?: string;
  first_name?: string; last_name?: string; firstName?: string; lastName?: string;
  [key: string]: any;
}

/** OAuth de Google gestionado por Supabase. El navegador nunca recibe el client secret. */
@Injectable({ providedIn: 'root' })
export class GoogleAuthService {
  private readonly auth = inject(AuthService);
  private readonly zone = inject(NgZone);
  readonly enabled = signal(true);
  readonly loading = signal(false);
  readonly pending = signal<PendingGoogleSignup | null>(null);
  readonly pendingError = signal('');
  readonly signedIn = new Subject<{ user: User; isNew: boolean }>();
  readonly failures = new Subject<string>();
  readonly registrationPrefill = new Subject<PendingGoogleSignup>();
  private initialized = false;
  private handledSessionId = '';
  private handlingSessionId = '';

  constructor() { this.listenForSupabaseSession(); }

  async signInWithGoogle(_intent: GoogleAuthIntent = 'login'): Promise<void> {
    this.loading.set(true);
    this.pendingError.set('');
    // Empieza a despertar la API mientras la persona elige su cuenta en Google.
    // La apertura de OAuth no espera esta petición ni depende de su resultado.
    this.auth.googleConfig().subscribe({ error: () => {} });
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: 'select_account', access_type: 'offline' }
      }
    });
    if (error) {
      this.loading.set(false);
      this.failures.next('No se pudo abrir Google. Verifica las URLs autorizadas en Supabase y Google.');
    }
  }

  async completeProfile(role: UserRole, firstName: string, lastName: string, phone: string): Promise<void> {
    const pending = this.pending();
    if (!pending || this.loading()) return;
    this.loading.set(true);
    this.pendingError.set('');
    const profile = { id: pending.session.user.id, email: pending.email, first_name: firstName,
      last_name: lastName, role, phone };
    try {
      const result = await firstValueFrom(this.auth.supabaseLogin(
        pending.session.access_token, role, { firstName, lastName, phone }));
      if (!result.success || !result.data?.session) throw new Error(result.message || 'Sin sesión de RoomiGo');
      this.handledSessionId = pending.session.user.id;
      // El perfil obligatorio ya está guardado en RoomiGo. Esta copia auxiliar
      // en Supabase no debe retrasar el acceso al panel ni bloquear una sesión válida.
      void this.syncProfile(profile);
      this.loading.set(false);
      this.pending.set(null);
      this.signedIn.next({ user: result.data.session.user, isNew: true });
    } catch (error) {
      console.error('[GoogleAuth] No se pudo crear la sesión RoomiGo:', error);
      this.loading.set(false);
      this.pendingError.set(this.loginError(error));
    }
  }

  cancelSignup(): void { this.pending.set(null); this.pendingError.set(''); }
  forgetAutoSelect(): void {
    this.handledSessionId = '';
    void supabase.auth.signOut();
  }

  private async syncProfile(profile: Record<string, unknown>): Promise<void> {
    try {
      const { error } = await supabase.from('profiles').upsert(profile, { onConflict: 'id' });
      if (error) console.warn('[GoogleAuth] No se pudo sincronizar el perfil auxiliar.');
    } catch {
      console.warn('[GoogleAuth] No se pudo sincronizar el perfil auxiliar.');
    }
  }

  private listenForSupabaseSession(): void {
    if (this.initialized) return;
    this.initialized = true;
    supabase.auth.onAuthStateChange((event, session) => {
      if (event !== 'SIGNED_IN' || !session) return;
      setTimeout(() => this.zone.run(() => void this.handleSignedIn(session)), 0);
    });
    void supabase.auth.getSession().then(({ data }) => { if (data.session) void this.handleSignedIn(data.session); });
  }

  private async handleSignedIn(session: any): Promise<void> {
    if (this.handledSessionId === session.user.id || this.handlingSessionId === session.user.id) return;
    if (this.loading() && this.pending()) return;
    this.handlingSessionId = session.user.id;
    this.loading.set(true);
    this.pendingError.set('');
    try {
      // El backend es la fuente de la cuenta y del rol. Un usuario registrado
      // no necesita consultar profiles antes de recibir su sesión y abrir su panel.
      const result = await firstValueFrom(this.auth.supabaseLogin(session.access_token, null));
      if (!result.success || !result.data) throw new Error(result.message || 'Sin respuesta de RoomiGo');
      if (result.data.session) {
        this.handledSessionId = session.user.id;
        this.pending.set(null);
        this.signedIn.next({ user: result.data.session.user, isNew: false });
        return;
      }
      if (!result.data.roleRequired) throw new Error('Sin sesión de RoomiGo');
      await this.prepareSignup(session);
    } catch (error) {
      this.pendingError.set(this.loginError(error));
      const metadata = session.user.user_metadata ?? {};
      const names = String(metadata.full_name ?? metadata.name ?? '').trim().split(/\s+/);
      this.pending.set({ email: session.user.email ?? '',
        firstName: metadata.given_name ?? names[0] ?? '',
        lastName: metadata.family_name ?? names.slice(1).join(' '),
        picture: metadata.avatar_url ?? null, phone: '', session });
    } finally {
      this.handlingSessionId = '';
      this.loading.set(false);
    }
  }

  private async prepareSignup(session: any): Promise<void> {
    const profilesResult = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (profilesResult.error && profilesResult.error.code !== 'PGRST116') {
      console.error('[GoogleAuth] No se pudo consultar el perfil:', profilesResult.error);
    }
    const profile: SupabaseProfile | null = profilesResult.error ? null : profilesResult.data;
    const phone = String(profile?.phone ?? profile?.mobile_phone ?? '').replace(/\D/g, '');
    const metadata = session.user.user_metadata ?? {};
    const fullName = String(metadata.full_name ?? metadata.name ?? '').trim().split(/\s+/).filter(Boolean);
    const firstName = String(profile?.first_name ?? profile?.firstName ?? metadata.given_name ?? fullName[0] ?? '');
    const lastName = String(profile?.last_name ?? profile?.lastName ?? metadata.family_name ?? fullName.slice(1).join(' '));
    const email = String(profile?.email ?? session.user.email ?? '');
    this.pending.set({ email, firstName, lastName, picture: metadata.avatar_url ?? null, phone, session });
  }

  private loginError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0 || error.status >= 500) {
        return 'No pudimos conectar con el servidor de RoomiGo. Tu cuenta de Google ya está verificada. Inténtalo nuevamente en unos momentos.';
      }
      const message = error.error?.message;
      if (typeof message === 'string' && message.trim()) return message;
    }
    return 'No pudimos iniciar tu sesión en RoomiGo. Tu cuenta de Google ya está verificada; no necesitas un código por correo. Inténtalo nuevamente.';
  }

}
