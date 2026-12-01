import { Component, inject, signal } from '@angular/core';
import { GoogleAuthService } from '../../../../core/google-auth.service';
import { UserRole } from '../../../../core/models';

/**
 * Primera vez con Google: la persona ya se identificó con Google y solo falta
 * que elija cómo usará RoomiGo. Recién al confirmar se crea la cuenta.
 */
@Component({
  selector: 'app-auth-social',
  standalone: true,
  templateUrl: './auth-social.component.html',
  host: { style: 'display: contents' }
})
export class AuthSocialComponent {
  readonly google = inject(GoogleAuthService);
  /** Inquilino por defecto (lo más común); se cambia en un clic aquí o después en Configuración. */
  readonly role = signal<UserRole>('ROLE_TENANT');

  choose(role: UserRole): void {
    this.role.set(role);
  }

  confirm(): void {
    this.google.chooseRole(this.role());
  }

  cancel(): void {
    this.role.set('ROLE_TENANT');
    this.google.cancelSignup();
  }
}
