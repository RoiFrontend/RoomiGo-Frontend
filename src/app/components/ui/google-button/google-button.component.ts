import { Component, ElementRef, effect, inject, input, signal, viewChild } from '@angular/core';
import { GoogleAuthService } from '../../../core/google-auth.service';
import { ThemeService } from '../../../core/theme.service';

/**
 * Botón oficial «Acceder con Google» (lo dibuja Google Identity Services en un iframe).
 * No se muestra nada si el backend no tiene GOOGLE_CLIENT_ID.
 */
@Component({
  selector: 'app-google-button',
  standalone: true,
  template: `
    @if (google.enabled()) {
      <div class="google-btn-slot" [class.is-busy]="google.loading()" [attr.aria-busy]="google.loading()">
        <div #slot class="google-btn-host"></div>
        @if (loadFailed()) {
          <p class="google-btn-fallback" role="status">
            No se pudo cargar el botón de Google. Revisa tu conexión o usa tu correo.
          </p>
        }
      </div>
    }
  `,
  styles: [`
    :host { display: block; }
    .google-btn-slot {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      min-height: 44px; /* reserva el alto del botón para que el formulario no salte al cargar */
      transition: opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .google-btn-slot.is-busy { opacity: 0.55; pointer-events: none; }
    .google-btn-host { width: 100%; display: flex; justify-content: center; }
    /* El iframe de Google es claro: sin esto, con la página en color-scheme oscuro,
       el navegador le pinta un fondo blanco opaco alrededor del botón. */
    .google-btn-host ::ng-deep iframe { color-scheme: light; }
    .google-btn-fallback { margin: 0; font-size: 0.8rem; color: #64748b; text-align: center; }
  `]
})
export class GoogleButtonComponent {
  readonly google = inject(GoogleAuthService);
  private readonly theme = inject(ThemeService);
  readonly text = input<'signin_with' | 'signup_with' | 'continue_with'>('continue_with');
  readonly loadFailed = signal(false);

  private readonly slot = viewChild<ElementRef<HTMLDivElement>>('slot');

  constructor() {
    effect(() => {
      const host = this.slot()?.nativeElement;
      if (!host || !this.google.enabled()) return;
      const dark = this.theme.isDark(); // se vuelve a dibujar si cambia el tema
      this.google.renderButton(host, { text: this.text(), dark })
        .then(() => this.loadFailed.set(false))
        .catch(() => this.loadFailed.set(true));
    });
  }
}
