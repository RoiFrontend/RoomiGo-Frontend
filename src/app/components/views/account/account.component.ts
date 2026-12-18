import { ChangeDetectorRef, Component, Inject, OnInit, forwardRef, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { App } from '../../../app';
import { AuthService } from '../../../core/auth.service';
import { apiErrorMessage } from '../../../core/api-errors';
import { compressImage } from '../../../core/listings';
import { PASSWORD_HINT, passwordWeakness } from '../../../core/password-rules';

interface ProfileChange {
  label: string;
  before: string;
  after: string;
}

const ROLE_LABELS: Record<string, string> = {
  ROLE_TENANT: 'Cuenta de inquilino',
  ROLE_OWNER: 'Cuenta de propietario',
  ROLE_ADMIN: 'Administración'
};

/** Móvil peruano normalizado (9 dígitos), '' si está vacío o null si no es válido. */
function normalizePhone(value: string | undefined | null): string | null {
  const digits = (value || '').replace(/\D/g, '');
  if (!digits) return '';
  const local = digits.length === 11 && digits.startsWith('51') ? digits.slice(2) : digits;
  return /^9\d{8}$/.test(local) ? local : null;
}

/**
 * Página «Mi cuenta» (/cuenta). Los cambios se revisan antes de guardarlos en el servidor y
 * cambiar el teléfono pide la contraseña actual (es el dato con el que te contactan).
 */
@Component({
  selector: 'app-account',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './account.component.html',
  styleUrls: ['./account.component.css', './account-controls.css']
})
export class AccountComponent implements OnInit {
  readonly passwordHint = PASSWORD_HINT;

  firstName = '';
  lastName = '';
  phone = '';
  image: string | null = null;
  readonly confirming = signal(false);
  confirmPassword = '';
  profileSaving = false;
  profileError = '';
  imageLoading = false;

  pwCurrent = '';
  pwNew = '';
  pwRepeat = '';
  pwSaving = false;
  pwError = '';

  constructor(
    @Inject(forwardRef(() => App)) public app: App,
    public auth: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  /** La app no usa zone.js: tras una respuesta asíncrona hay que pedir que se redibuje la vista. */
  private refresh(): void {
    this.cdr.markForCheck();
  }

  ngOnInit(): void {
    this.discard();
    // Datos frescos del servidor (otro dispositivo pudo cambiarlos): reemplazan a los guardados en
    // el navegador mientras la persona no haya empezado a editar.
    const untouched = this.snapshot();
    this.auth.getProfile().subscribe({
      next: () => { if (this.snapshot() === untouched) this.discard(); this.refresh(); },
      error: () => {}
    });
  }

  private snapshot(): string {
    return JSON.stringify([this.firstName, this.lastName, this.phone, this.image]);
  }

  get roleLabel(): string {
    return ROLE_LABELS[this.auth.currentUser()?.role || ''] || 'Tu cuenta';
  }

  get initials(): string {
    return ((this.firstName[0] || '') + (this.lastName[0] || '')).toUpperCase() || '?';
  }

  /** Lo que cambiaría al guardar, para mostrarlo antes de confirmar. */
  changes(): ProfileChange[] {
    const user = this.auth.currentUser();
    if (!user) return [];
    const list: ProfileChange[] = [];
    const add = (label: string, before: string, after: string) => {
      if (before !== after) list.push({ label, before: before || 'Sin dato', after: after || 'Sin dato' });
    };
    add('Nombre', user.firstName || '', this.firstName.trim());
    add('Apellido', user.lastName || '', this.lastName.trim());
    if (this.phoneChanged) add('Teléfono', user.phone || '', this.phone.trim());
    if ((user.profileImage || null) !== this.image) {
      list.push({ label: 'Foto de perfil', before: user.profileImage ? 'Foto actual' : 'Sin foto', after: this.image ? 'Foto nueva' : 'Sin foto' });
    }
    return list;
  }

  /** false solo si la cuenta nació con Google y aún no creó una contraseña propia. */
  get hasPassword(): boolean {
    return this.auth.currentUser()?.passwordSet !== false;
  }

  get phoneChanged(): boolean {
    return normalizePhone(this.auth.currentUser()?.phone) !== normalizePhone(this.phone);
  }

  discard(): void {
    const user = this.auth.currentUser();
    this.firstName = user?.firstName || '';
    this.lastName = user?.lastName || '';
    this.phone = user?.phone || '';
    this.image = user?.profileImage || null;
    this.profileError = '';
    this.confirmPassword = '';
    this.confirming.set(false);
  }

  review(): void {
    this.profileError = '';
    if (this.firstName.trim().length < 2 || this.lastName.trim().length < 2) {
      this.profileError = 'El nombre y el apellido deben tener al menos 2 letras.';
      return;
    }
    if (normalizePhone(this.phone) === null) {
      this.profileError = 'Escribe un celular peruano de 9 dígitos (por ejemplo 985 660 123).';
      return;
    }
    if (!this.changes().length) return;
    this.confirming.set(true);
  }

  saveProfile(): void {
    if (this.profileSaving) return;
    if (this.phoneChanged && this.hasPassword && !this.confirmPassword) {
      this.profileError = 'Escribe tu contraseña actual para cambiar el teléfono.';
      return;
    }
    this.profileSaving = true;
    this.profileError = '';
    this.auth.updateProfile({
      firstName: this.firstName.trim(),
      lastName: this.lastName.trim(),
      phone: this.phone.trim(),
      profileImage: this.image,
      currentPassword: this.phoneChanged && this.hasPassword ? this.confirmPassword : undefined
    }).subscribe({
      next: () => {
        this.profileSaving = false;
        this.discard();
        this.app.showToast('Guardamos los cambios de tu perfil.', 'success');
        this.refresh();
      },
      error: err => {
        this.profileSaving = false;
        this.profileError = apiErrorMessage(err, 'No se pudieron guardar los cambios.');
        this.refresh();
      }
    });
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      this.profileError = 'Elige una foto JPG, PNG o WebP.';
      return;
    }
    this.imageLoading = true;
    compressImage(file, 320, 0.85)
      .then(dataUrl => { this.image = dataUrl; this.profileError = ''; })
      .catch(() => { this.profileError = 'No se pudo leer esa imagen. Prueba con otra.'; })
      .finally(() => { this.imageLoading = false; this.refresh(); });
  }

  removeImage(): void {
    this.image = null;
  }

  changePassword(): void {
    if (this.pwSaving) return;
    this.pwError = '';
    if (this.hasPassword && !this.pwCurrent) {
      this.pwError = 'Escribe tu contraseña actual.';
      return;
    }
    const weakness = passwordWeakness(this.pwNew);
    if (weakness) {
      this.pwError = weakness;
      return;
    }
    if (this.pwNew !== this.pwRepeat) {
      this.pwError = 'Las contraseñas nuevas no coinciden.';
      return;
    }
    this.pwSaving = true;
    const creating = !this.hasPassword; // tras guardar, el usuario ya figura con contraseña
    this.auth.changePassword(this.pwCurrent, this.pwNew).subscribe({
      next: () => {
        this.pwSaving = false;
        this.pwCurrent = this.pwNew = this.pwRepeat = '';
        this.app.showToast(creating
          ? 'Creamos tu contraseña. Ya puedes entrar también con tu correo.'
          : 'Contraseña actualizada. Cerramos las sesiones abiertas en otros dispositivos.', 'success');
        this.refresh();
      },
      error: err => {
        this.pwSaving = false;
        this.pwError = apiErrorMessage(err, 'No se pudo cambiar la contraseña.');
        this.refresh();
      }
    });
  }
}
