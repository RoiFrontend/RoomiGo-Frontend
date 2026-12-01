import { Component, DestroyRef, Inject, forwardRef, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { App } from '../../../../app';
import { NotificationService } from '../../../../core/notification.service';
import { ThemePreference, ThemeService } from '../../../../core/theme.service';
import { apiErrorMessage } from '../../../../core/api-errors';
import { AnalyticsService } from '../../../../core/analytics.service';

type SwitchableRole = 'ROLE_TENANT' | 'ROLE_OWNER';

interface RoleOption {
  value: SwitchableRole;
  label: string;
  title: string;
  icon: string;
}

interface ThemeOption {
  value: ThemePreference;
  label: string;
  title: string;
  icon: string;
}

@Component({
  selector: 'app-settings-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './settings-modal.component.html'
})
export class SettingsModalComponent {
  readonly notifications = inject(NotificationService);
  readonly theme = inject(ThemeService);
  readonly analytics = inject(AnalyticsService);

  readonly themeOptions: readonly ThemeOption[] = [
    { value: 'light', label: 'Claro', title: 'Usar siempre el modo claro', icon: 'fa-solid fa-sun' },
    { value: 'dark', label: 'Oscuro', title: 'Usar siempre el modo oscuro', icon: 'fa-solid fa-moon' },
    { value: 'system', label: 'Sistema', title: 'Seguir el tema de tu dispositivo', icon: 'fa-solid fa-circle-half-stroke' }
  ];

  readonly roleOptions: readonly RoleOption[] = [
    { value: 'ROLE_TENANT', label: 'Inquilino', title: 'Buscar y reservar dónde vivir', icon: 'fa-solid fa-person-shelter' },
    { value: 'ROLE_OWNER', label: 'Propietario', title: 'Publicar y gestionar inmuebles', icon: 'fa-solid fa-key' }
  ];
  readonly roleSaving = signal(false);

  /** Aviso breve «Guardado» tras cada cambio. */
  readonly savedFlash = signal(false);
  private flashTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(@Inject(forwardRef(() => App)) public app: App) {
    inject(DestroyRef).onDestroy(() => this.clearFlash());
  }

  chooseTheme(pref: ThemePreference): void {
    if (this.theme.preference() === pref) return;
    if (!this.theme.setPreference(pref)) {
      this.app.showToast('El tema se aplicó, pero tu navegador no permite recordarlo.', 'info');
      return;
    }
    this.flashSaved();
  }

  private flashSaved(): void {
    this.clearFlash();
    this.savedFlash.set(true);
    this.flashTimer = setTimeout(() => this.savedFlash.set(false), 1800);
  }

  chooseRole(role: SwitchableRole): void {
    if (this.roleSaving() || this.app.auth.currentUser()?.role === role) return;
    this.roleSaving.set(true);
    this.app.auth.changeRole(role).subscribe({
      next: () => {
        this.roleSaving.set(false);
        this.flashSaved();
        this.app.openPanelForCurrentRole();
        this.app.showToast(role === 'ROLE_OWNER' ? 'Ahora estás en modo propietario' : 'Ahora estás en modo inquilino', 'success');
      },
      error: err => {
        this.roleSaving.set(false);
        this.app.showToast(apiErrorMessage(err, 'No se pudo cambiar el modo de uso.'), 'error');
      }
    });
  }

  chooseConsent(value: 'granted' | 'denied'): void {
    if (this.analytics.consent() === value) return;
    this.analytics.setConsent(value);
    this.flashSaved();
  }

  openNotifications(event: Event): void {
    event.stopPropagation(); // evita que el clic cierre el panel recién abierto
    this.app.closeSettingsModal();
    this.notifications.openPanel();
  }

  private clearFlash(): void {
    if (this.flashTimer) clearTimeout(this.flashTimer);
    this.flashTimer = null;
  }
}
