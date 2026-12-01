import { Injectable, signal, computed } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { ApiResponse, AuthResponse, GoogleConfig, GoogleLoginResponse, User, UserRole } from './models';

export interface ProfileUpdate {
  firstName: string;
  lastName: string;
  phone: string;
  profileImage: string | null;
  currentPassword?: string;
}
import { getApiBaseUrl } from './api-config';
import { jwtExpiresAt } from './jwt';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private get baseUrl(): string {
    return `${getApiBaseUrl()}/auth`;
  }
  /**
   * La sesión vive en la cookie HttpOnly `roomigo_session`, que el JavaScript no puede leer (ni un script inyectado).
   * En el navegador solo se guardan los datos del usuario y cuándo vence la sesión, para pintar la interfaz.
   */
  private readonly USER_KEY = 'roomix_user_data';
  private readonly EXPIRES_KEY = 'roomix_session_expires';
  /** Hasta el 30/11/2026 el token se guardaba aquí; esas sesiones se cierran una vez (no tienen cookie). */
  private readonly LEGACY_TOKEN_KEY = 'roomix_access_token';

  // Angular 19+ Signal State
  readonly currentUser = signal<User | null>(null);
  /** Vencimiento de la sesión (ms desde 1970), o null sin sesión. */
  readonly sessionExpiresAt = signal<number | null>(null);

  readonly isLoggedIn = computed(() => !!this.currentUser() && (this.sessionExpiresAt() ?? 0) > Date.now());
  readonly isAdmin = computed(() => {
    return this.currentUser()?.role === 'ROLE_ADMIN';
  });
  readonly isOwner = computed(() => {
    return this.currentUser()?.role === 'ROLE_OWNER';
  });
  readonly isTenant = computed(() => {
    return this.currentUser()?.role === 'ROLE_TENANT';
  });

  constructor(private http: HttpClient) {
    if (localStorage.getItem(this.LEGACY_TOKEN_KEY)) {
      this.clearLocalSession();
      return;
    }
    this.currentUser.set(this.getStoredUser());
    const expiresAt = Number(localStorage.getItem(this.EXPIRES_KEY));
    this.sessionExpiresAt.set(Number.isFinite(expiresAt) && expiresAt > 0 ? expiresAt : null);
  }

  /** ¿La sesión ya venció (o no hay)? */
  sessionExpired(nowMs = Date.now()): boolean {
    const expiresAt = this.sessionExpiresAt();
    return expiresAt === null || expiresAt <= nowMs;
  }

  register(data: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    phone?: string;
    role: UserRole;
  }, autoLogin: boolean = false): Observable<ApiResponse<AuthResponse>> {
    return this.http.post<ApiResponse<AuthResponse>>(`${this.baseUrl}/register`, data).pipe(
      tap(res => {
        if (autoLogin && res.success && res.data) {
          this.setSession(res.data);
        }
      })
    );
  }

  login(credentials: { email: string; password: string }): Observable<ApiResponse<AuthResponse>> {
    return this.http.post<ApiResponse<AuthResponse>>(`${this.baseUrl}/login`, credentials).pipe(
      tap(res => {
        if (res.success && res.data) {
          this.setSession(res.data);
        }
      })
    );
  }

  // ==========================================
  // ACCESO CON GOOGLE (el flujo y el botón viven en GoogleAuthService)
  // ==========================================
  googleConfig(): Observable<ApiResponse<GoogleConfig>> {
    return this.http.get<ApiResponse<GoogleConfig>>(`${this.baseUrl}/google/config`);
  }

  /** Envía el ID token de Google; el rol solo hace falta la primera vez. */
  googleLogin(credential: string, role: UserRole | null): Observable<ApiResponse<GoogleLoginResponse>> {
    const body = role ? { credential, role } : { credential };
    return this.http.post<ApiResponse<GoogleLoginResponse>>(`${this.baseUrl}/google`, body).pipe(
      tap(res => {
        if (res.success && res.data?.session) {
          this.setSession(res.data.session);
        }
      })
    );
  }

  // ==========================================
  // RECUPERACIÓN DE CONTRASEÑA (código de 6 dígitos enviado por correo desde el backend)
  // ==========================================
  /** Siempre responde lo mismo, exista o no la cuenta (el backend no revela qué correos están registrados). */
  requestPasswordReset(email: string): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${this.baseUrl}/password/forgot`, { email: email.toLowerCase().trim() });
  }

  resetPassword(email: string, code: string, newPassword: string): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${this.baseUrl}/password/reset`, {
      email: email.toLowerCase().trim(), code: code.trim(), newPassword
    });
  }

  // ==========================================
  // MI CUENTA (perfil guardado en el servidor)
  // ==========================================
  private get accountUrl(): string {
    return `${getApiBaseUrl()}/users/me`;
  }

  getProfile(): Observable<ApiResponse<User>> {
    return this.http.get<ApiResponse<User>>(this.accountUrl, { headers: this.getAuthHeaders() }).pipe(
      tap(res => { if (res.success && res.data) this.setCurrentUser(res.data); })
    );
  }

  /** `currentPassword` solo hace falta si cambia el teléfono. */
  updateProfile(data: ProfileUpdate): Observable<ApiResponse<User>> {
    return this.http.put<ApiResponse<User>>(this.accountUrl, data, { headers: this.getAuthHeaders() }).pipe(
      tap(res => { if (res.success && res.data) this.setCurrentUser(res.data); })
    );
  }

  /** Inquilino ⇄ propietario. El token sigue valiendo: el backend lee el rol en cada petición. */
  changeRole(role: Extract<UserRole, 'ROLE_TENANT' | 'ROLE_OWNER'>): Observable<ApiResponse<User>> {
    return this.http.put<ApiResponse<User>>(`${this.accountUrl}/role`, { role }, { headers: this.getAuthHeaders() }).pipe(
      tap(res => { if (res.success && res.data) this.setCurrentUser(res.data); })
    );
  }

  /** Cambia la contraseña; el backend renueva la cookie de sesión y cierra las demás sesiones. */
  changePassword(currentPassword: string, newPassword: string): Observable<ApiResponse<AuthResponse>> {
    return this.http.put<ApiResponse<AuthResponse>>(`${this.accountUrl}/password`, { currentPassword, newPassword },
      { headers: this.getAuthHeaders() }).pipe(
      tap(res => { if (res.success && res.data) this.setSession(res.data); })
    );
  }

  private setCurrentUser(user: User): void {
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    this.currentUser.set(user);
  }

  /** Cierra la sesión aquí y pide al backend borrar la cookie (el JavaScript no puede borrarla: es HttpOnly). */
  logout(): void {
    this.clearLocalSession();
    this.http.post(`${this.baseUrl}/logout`, null).subscribe({ error: () => {} });
  }

  /** La sesión viaja en la cookie (ver `authInterceptor`); aquí solo queda el tipo de contenido. */
  getAuthHeaders(): HttpHeaders {
    return new HttpHeaders({ 'Content-Type': 'application/json' });
  }

  private setSession(authData: AuthResponse): void {
    const expiresAt = jwtExpiresAt(authData.accessToken);
    localStorage.setItem(this.USER_KEY, JSON.stringify(authData.user));
    if (expiresAt) localStorage.setItem(this.EXPIRES_KEY, String(expiresAt));
    this.sessionExpiresAt.set(expiresAt);
    this.currentUser.set(authData.user);
  }

  private clearLocalSession(): void {
    localStorage.removeItem(this.LEGACY_TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    localStorage.removeItem(this.EXPIRES_KEY);
    this.sessionExpiresAt.set(null);
    this.currentUser.set(null);
  }

  private getStoredUser(): User | null {
    const data = localStorage.getItem(this.USER_KEY);
    if (!data) return null;
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  }
}
