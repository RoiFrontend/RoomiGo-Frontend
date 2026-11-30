import { Component, inject, input, signal } from '@angular/core';
import { GoogleAuthIntent, GoogleAuthService } from '../../../core/google-auth.service';

@Component({
  selector: 'app-google-button',
  standalone: true,
  template: `
    @if (google.enabled()) {
      <div class="google-btn-slot" [class.is-busy]="google.loading()" [class.google-btn-slot--auth]="appearance() === 'auth'">
        <button type="button" class="google-oauth-button" [disabled]="google.loading()" (click)="start()">
          <span class="google-mark" aria-hidden="true">G</span>
          {{ google.loading() ? 'Conectando con Google…' : (text() === 'signup_with' ? 'Registrarse con Google' : text() === 'continue_with' ? 'Continuar con Google' : 'Acceder con Google') }}
        </button>
        @if (loadFailed()) { <p class="google-btn-fallback" role="status">No se pudo abrir Google. Intenta nuevamente.</p> }
      </div>
    }
  `,
  styles: [`
    :host { display: block; }
    .google-btn-slot { display: flex; flex-direction: column; align-items: center; gap: 8px; min-height: 44px; transition: opacity .2s cubic-bezier(.16,1,.3,1); }
    .google-btn-slot.is-busy { opacity: .55; }
    .google-oauth-button { width: 100%; min-height: 44px; border: 1px solid rgba(0,0,0,.12); border-radius: 999px; background: var(--ui-surface, #fff); color: var(--ui-text-strong, #172033); display: flex; align-items: center; justify-content: center; gap: 10px; font: 600 .95rem 'Plus Jakarta Sans', sans-serif; cursor: pointer; transition: transform .18s cubic-bezier(.16,1,.3,1), box-shadow .18s cubic-bezier(.16,1,.3,1); }
    .google-btn-slot--auth .google-oauth-button {
      border-color: var(--ui-border, #e5e7eb);
      border-radius: var(--control-radius, 12px);
      font-size: 13px;
      transition: background-color 160ms var(--control-ease), transform 160ms var(--control-ease);
    }
    @media (hover: hover) and (pointer: fine) {
      .google-oauth-button:hover:not(:disabled) { box-shadow: 0 8px 20px rgba(15,23,42,.1); }
      .google-btn-slot--auth .google-oauth-button:hover:not(:disabled) {
        background: var(--ui-hover, #f3f4f6);
        box-shadow: none;
      }
    }
    .google-oauth-button:active { transform: scale(.97); }
    .google-oauth-button:disabled { cursor: wait; }
    .google-mark { color: #4285f4; font: 800 1.1rem Arial, sans-serif; }
    .google-btn-fallback { margin: 0; font-size: .8rem; color: var(--ui-text-muted, #64748b); text-align: center; }
  `]
})
export class GoogleButtonComponent {
  readonly google = inject(GoogleAuthService);
  readonly text = input<'signin_with' | 'signup_with' | 'continue_with'>('continue_with');
  readonly appearance = input<'default' | 'auth'>('default');
  readonly intent = input<GoogleAuthIntent>('login');
  readonly loadFailed = signal(false);

  async start(): Promise<void> {
    try { await this.google.signInWithGoogle(this.intent()); this.loadFailed.set(false); }
    catch { this.loadFailed.set(true); }
  }
}
