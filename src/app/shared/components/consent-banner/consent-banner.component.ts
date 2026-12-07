import { Component, inject } from '@angular/core';
import { AnalyticsService } from '../../../core/analytics.service';

/** Aviso de medición: Google Analytics solo se carga si la persona acepta. Se cambia luego en Configuración. */
@Component({
  selector: 'app-consent-banner',
  standalone: true,
  template: `
    @if (analytics.showBanner()) {
      <section class="consent" role="region" aria-label="Aviso de medición de visitas">
        <p class="consent__text">
          <i class="fa-solid fa-chart-simple" aria-hidden="true"></i>
          <span>Usamos <strong>Google Analytics</strong> para saber, de forma agregada, cuántas personas visitan
          RoomiGo y qué tan rápido carga. No vendemos tus datos. Puedes cambiarlo en Configuración.</span>
        </p>
        <div class="consent__actions">
          <button type="button" class="consent__btn consent__btn--ghost" (click)="analytics.setConsent('denied')">Rechazar</button>
          <button type="button" class="consent__btn consent__btn--primary" (click)="analytics.setConsent('granted')">Aceptar</button>
        </div>
      </section>
    }
  `,
  styles: [`
    .consent {
      position: fixed;
      left: 16px;
      right: 16px;
      bottom: 16px;
      z-index: 1200;
      display: flex;
      align-items: center;
      gap: 16px;
      max-width: 760px;
      margin: 0 auto;
      padding: 16px;
      border-radius: 16px;
      border: 1px solid var(--ui-border, rgba(0, 0, 0, 0.07));
      background: var(--ui-surface, #ffffff);
      color: var(--ui-text-body, #334155);
      box-shadow: 0 1px 0 rgba(255, 255, 255, 0.6) inset, 0 12px 32px -12px rgba(15, 23, 42, 0.28), 0 2px 6px rgba(15, 23, 42, 0.06);
      animation: consent-in 280ms cubic-bezier(0.32, 0.72, 0, 1);
    }
    .consent__text { display: flex; gap: 12px; margin: 0; font-size: 13px; line-height: 1.5; }
    .consent__text i { margin-top: 3px; color: var(--ui-accent-text, #1264e8); }
    .consent__text strong { color: var(--ui-text-strong, #0f172a); }
    .consent__actions { display: flex; flex: 0 0 auto; gap: 8px; }
    .consent__btn {
      min-height: 40px;
      padding: 0 16px;
      border-radius: 10px;
      font: inherit;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 160ms cubic-bezier(0.16, 1, 0.3, 1), background 160ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .consent__btn:active { transform: scale(0.97); }
    .consent__btn:focus-visible { outline: 2px solid #1264e8; outline-offset: 2px; }
    .consent__btn--ghost {
      border: 1px solid var(--ui-border-strong, #cbd5e1);
      background: transparent;
      color: var(--ui-text-body, #334155);
    }
    .consent__btn--primary { border: 1px solid #1264e8; background: #1264e8; color: #ffffff; }
    .consent__btn--primary:hover { background: #0c55c9; }
    @media (max-width: 560px) {
      .consent { flex-direction: column; align-items: stretch; }
      .consent__actions > * { flex: 1; }
    }
    @keyframes consent-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .consent { animation: none; } }
  `]
})
export class ConsentBannerComponent {
  readonly analytics = inject(AnalyticsService);
}
