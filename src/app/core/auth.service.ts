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

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private get baseUrl(): string {
    return `${getApiBaseUrl()}/auth`;
  }
  private readonly TOKEN_KEY = 'roomix_access_token';
  private readonly USER_KEY = 'roomix_user_data';

  // Angular 19+ Signal State
  readonly currentUser = signal<User | null>(this.getStoredUser());
  readonly token = signal<string | null>(this.getStoredToken());

  readonly isLoggedIn = computed(() => !!this.token() && !!this.currentUser());
  readonly isAdmin = computed(() => {
    return this.currentUser()?.role === 'ROLE_ADMIN';
  });
  readonly isOwner = computed(() => {
    return this.currentUser()?.role === 'ROLE_OWNER';
  });
  readonly isTenant = computed(() => {
    return this.currentUser()?.role === 'ROLE_TENANT';
  });

  constructor(private http: HttpClient) {}

  register(data: { firstName: string; lastName: string; email: string; password: string; phone: string; role: UserRole }): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(this.baseUrl + '/register', data);
  }

  verifyOtp(email: string, code: string): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(this.baseUrl + '/verify-otp', { email, code });
  }

  resendOtp(email: string): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(this.baseUrl + '/resend-otp', { email });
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
  googleLogin(credential: string, role: UserRole | null, profile?: {
    firstName: string; lastName: string; phone: string;
  }): Observable<ApiResponse<GoogleLoginResponse>> {
    const body = { credential, ...(role ? { role } : {}), ...(profile ?? {}) };
    return this.http.post<ApiResponse<GoogleLoginResponse>>(`${this.baseUrl}/google`, body).pipe(
      tap(res => {
        if (res.success && res.data?.session) {
          this.setSession(res.data.session);
        }
      })
    );
  }

  /** Intercambia el JWT verificado de Supabase por el JWT propio de RoomiGo. */
  supabaseLogin(credential: string, role: UserRole | null, profile?: {
    firstName: string; lastName: string; phone: string;
  }): Observable<ApiResponse<GoogleLoginResponse>> {
    const body = { credential, ...(role ? { role } : {}), ...(profile ?? {}) };
    return this.http.post<ApiResponse<GoogleLoginResponse>>(`${this.baseUrl}/supabase`, body).pipe(
      tap(res => {
        if (res.success && res.data?.session) this.setSession(res.data.session);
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

  /** Cambia la contraseña; el backend devuelve un token nuevo y cierra las demás sesiones. */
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

  /** Adapta una sesión externa (por ejemplo Supabase) al estado de RoomiGo. */
  setExternalSession(user: User, accessToken: string): void {
    this.setSession({ accessToken, tokenType: 'Bearer', user });
  }

  logout(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.token.set(null);
    this.currentUser.set(null);
  }

  getAuthHeaders(): HttpHeaders {
    const t = this.token();
    let headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    if (t) {
      headers = headers.set('Authorization', `Bearer ${t}`);
    }
    return headers;
  }

  private setSession(authData: AuthResponse): void {
    localStorage.setItem(this.TOKEN_KEY, authData.accessToken);
    localStorage.setItem(this.USER_KEY, JSON.stringify(authData.user));
    this.token.set(authData.accessToken);
    this.currentUser.set(authData.user);
  }

  private getStoredToken(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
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
