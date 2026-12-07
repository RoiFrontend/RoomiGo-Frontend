import { Injectable, NgZone, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { AuthService } from './auth.service';
import { GoogleLoginResponse, User, UserRole } from './models';

/** Lo mínimo de Google Identity Services que usamos (https://accounts.google.com/gsi/client). */
interface GoogleAccountsId {
  initialize(config: {
    client_id: string;
    callback: (response: { credential: string }) => void;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
    itp_support?: boolean;
    use_fedcm_for_button?: boolean;
  }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
  disableAutoSelect(): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } };
  }
}

const GSI_SRC = 'https://accounts.google.com/gsi/client';

/** Paso intermedio de la primera vez: Google ya validó a la persona, falta el rol. */
export interface PendingGoogleSignup {
  credential: string;
  email: string;
  firstName: string;
  lastName: string;
  picture: string | null;
}

/**
 * Inicio de sesión con Google: el botón oficial entrega un ID token firmado por Google,
 * el backend lo verifica (POST /auth/google) y devuelve la sesión de RoomiGo.
 * Si la cuenta no existe, primero se pide elegir inquilino o propietario.
 */
@Injectable({ providedIn: 'root' })
export class GoogleAuthService {
  private readonly auth = inject(AuthService);
  private readonly zone = inject(NgZone);

  /** true cuando el backend tiene GOOGLE_CLIENT_ID; si no, el botón no se muestra. */
  readonly enabled = signal(false);
  readonly loading = signal(false);
  readonly pending = signal<PendingGoogleSignup | null>(null);
  readonly pendingError = signal('');

  /** Sesión iniciada: App cierra el modal, saluda y abre el panel que corresponde. */
  readonly signedIn = new Subject<{ user: User; isNew: boolean }>();
  /** Errores fuera del paso de rol (token rechazado, cuenta suspendida, sin conexión). */
  readonly failures = new Subject<string>();

  private clientId = '';
  private scriptPromise: Promise<GoogleAccountsId> | null = null;
  private initialized = false;
  /** Último pedido de dibujo por contenedor: si llegan dos seguidos (tema, activación), gana el último. */
  private readonly renderSeq = new WeakMap<HTMLElement, number>();

  constructor() {
    this.auth.googleConfig().subscribe({
      next: res => {
        this.clientId = res.data?.enabled ? res.data.clientId ?? '' : '';
        this.enabled.set(!!this.clientId);
      },
      error: () => this.enabled.set(false) // sin backend no se ofrece Google
    });
  }

  /** Dibuja el botón oficial de Google dentro de `parent`. */
  async renderButton(parent: HTMLElement, options: { text: 'signin_with' | 'signup_with' | 'continue_with'; dark: boolean }): Promise<void> {
    if (!this.clientId) return;
    const seq = (this.renderSeq.get(parent) ?? 0) + 1;
    this.renderSeq.set(parent, seq);
    const gis = await this.loadScript();
    if (this.renderSeq.get(parent) !== seq) return; // otro pedido más reciente ya lo dibuja
    if (!this.initialized) {
      gis.initialize({
        client_id: this.clientId,
        callback: response => this.zone.run(() => this.submit(response.credential, null)),
        ux_mode: 'popup',
        auto_select: false,
        cancel_on_tap_outside: true,
        itp_support: true,
        use_fedcm_for_button: true
      });
      this.initialized = true;
    }
    parent.replaceChildren();
    gis.renderButton(parent, {
      type: 'standard',
      theme: options.dark ? 'filled_black' : 'outline',
      size: 'large',
      shape: 'pill',
      text: options.text,
      logo_alignment: 'center',
      locale: 'es-419',
      width: Math.min(400, Math.max(220, Math.round(parent.clientWidth || 320)))
    });
  }

  /** Segundo paso de la primera vez: crea la cuenta con el rol elegido. */
  chooseRole(role: UserRole): void {
    const pending = this.pending();
    if (!pending || this.loading()) return;
    this.submit(pending.credential, role);
  }

  cancelSignup(): void {
    this.pending.set(null);
    this.pendingError.set('');
  }

  /** Al cerrar sesión, que Google no vuelva a entrar solo con la misma cuenta. */
  forgetAutoSelect(): void {
    window.google?.accounts.id.disableAutoSelect();
  }

  private submit(credential: string, role: UserRole | null): void {
    this.loading.set(true);
    this.pendingError.set('');
    this.auth.googleLogin(credential, role).subscribe({
      next: res => {
        this.loading.set(false);
        this.handleResponse(credential, res.data, role !== null);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        const message = err.error?.message
          || (err.status === 0 ? 'No hay conexión con el servidor. Inténtalo en un momento.' : 'No pudimos iniciar sesión con Google.');
        if (this.pending()) {
          this.pendingError.set(message);
        } else {
          this.failures.next(message);
        }
      }
    });
  }

  private handleResponse(credential: string, data: GoogleLoginResponse, isNew: boolean): void {
    if (data.roleRequired && data.profile) {
      this.pending.set({ credential, ...data.profile });
      return;
    }
    if (data.session) {
      this.pending.set(null);
      this.signedIn.next({ user: data.session.user, isNew });
    }
  }

  private loadScript(): Promise<GoogleAccountsId> {
    if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
    if (this.scriptPromise) return this.scriptPromise;
    this.scriptPromise = new Promise<GoogleAccountsId>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => window.google?.accounts?.id
        ? resolve(window.google.accounts.id)
        : reject(new Error('Google Identity Services no se inicializó.'));
      script.onerror = () => {
        this.scriptPromise = null;
        reject(new Error('No se pudo cargar Google Identity Services.'));
      };
      document.head.appendChild(script);
    });
    return this.scriptPromise;
  }
}
