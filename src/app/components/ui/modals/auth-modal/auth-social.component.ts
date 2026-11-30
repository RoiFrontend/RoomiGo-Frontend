import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GoogleAuthService } from '../../../../core/google-auth.service';
import { UserRole } from '../../../../core/models';

interface GoogleFieldErrors {
  firstName?: string;
  lastName?: string;
  role?: string;
  phone?: string;
}

/**
 * Primera vez con Google: la persona ya se identificó con Google y solo falta
 * que elija cómo usará RoomiGo. Recién al confirmar se crea la cuenta.
 */
@Component({
  selector: 'app-auth-social',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './auth-social.component.html',
  host: { style: 'display: contents' }
})
export class AuthSocialComponent {
  readonly google = inject(GoogleAuthService);
  /** Inquilino por defecto (lo más común); se cambia en un clic aquí o después en Configuración. */
  readonly role = signal<UserRole | ''>('');
  phone = '';
  firstName = '';
  lastName = '';
  fieldErrors: GoogleFieldErrors = {};

  constructor() {
    effect(() => {
      const person = this.google.pending();
      if (person) {
        this.phone = person.phone;
        this.firstName = person.firstName;
        this.lastName = person.lastName;
        this.fieldErrors = {};
      }
    });
  }

  choose(role: UserRole): void {
    this.role.set(role);
    this.clearFieldError('role');
  }

  clearFieldError(field: keyof GoogleFieldErrors): void {
    if (this.fieldErrors[field]) {
      const { [field]: _removed, ...remaining } = this.fieldErrors;
      this.fieldErrors = remaining;
    }
  }

  confirm(): void {
    if (this.google.loading()) return;
    const errors: GoogleFieldErrors = {};
    this.firstName = this.firstName.trim();
    this.lastName = this.lastName.trim();
    if (this.firstName.length < 2 || this.firstName.length > 50) errors.firstName = 'Ingresa tus nombres completos (entre 2 y 50 caracteres).';
    if (this.lastName.length < 2 || this.lastName.length > 50) errors.lastName = 'Ingresa tus apellidos completos (entre 2 y 50 caracteres).';
    if (!this.role()) errors.role = 'Selecciona si buscas cuarto o tienes cuartos.';
    if (!/^\d{9}$/.test(this.phone)) errors.phone = 'Ingresa tu número de celular de 9 dígitos.';
    if (errors.phone) errors.phone = 'Ingresa tu n\u00famero de celular de 9 d\u00edgitos.';
    this.fieldErrors = errors;
    if (Object.keys(errors).length) {
      const first = Object.keys(errors)[0];
      window.setTimeout(() => {
        const target = document.getElementById(`google-${first}`);
        (target?.querySelector<HTMLElement>('input') ?? target)?.focus();
        target?.scrollIntoView({ block: 'center' });
      });
      return;
    }
    void this.google.completeProfile(this.role() as UserRole, this.firstName, this.lastName, this.phone);
  }

  cancel(): void {
    this.role.set('');
    this.phone = '';
    this.firstName = '';
    this.lastName = '';
    this.fieldErrors = {};
    this.google.cancelSignup();
  }
}
