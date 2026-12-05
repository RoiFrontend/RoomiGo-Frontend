import { Component, signal } from '@angular/core';

const ID = 'G-3ZMX381MFC';
const KEY = 'roomigo_analytics_consent';
type Choice = 'granted' | 'denied';

@Component({
  selector: 'app-analytics-consent',
  standalone: true,
  template: `
    @if (open()) {
      <section class="consent" role="region" aria-label="Preferencias de medición">
        <p>Usamos Google Analytics para conocer las visitas y mejorar RoomiGo. Puedes aceptar o rechazar la medición y cambiar tu elección después.</p>
        <div class="actions">
          <button type="button" (click)="choose('denied')">Rechazar</button>
          <button type="button" (click)="choose('granted')">Aceptar</button>
        </div>
      </section>
    } @else {
      <button type="button" class="settings" (click)="open.set(true)">Preferencias de medición</button>
    }
  `,
  styles: [`
    .consent { position: fixed; z-index: 9999; bottom: 16px; left: 16px; right: 16px; max-width: 720px; margin: auto; padding: 16px; display: flex; align-items: center; gap: 16px; border: 1px solid var(--ui-border, #cbd5e1); border-radius: 16px; background: var(--ui-surface, #fff); color: var(--ui-text-body, #334155); box-shadow: 0 1px 0 rgba(255,255,255,.6) inset, 0 12px 32px -12px rgba(15,23,42,.28), 0 2px 6px rgba(15,23,42,.06); }
    p { margin: 0; font-size: 14px; line-height: 1.5; flex: 1; }
    .actions { display: flex; gap: 8px; }
    button { cursor: pointer; min-height: 40px; padding: 8px 16px; border-radius: 8px; border: 1px solid var(--ui-border, #cbd5e1); background: var(--ui-surface, #fff); color: var(--ui-text-body, #334155); font: inherit; }
    button:active { transform: scale(.97); } button:focus-visible { outline: 2px solid #1264e8; outline-offset: 2px; }
    .settings { position: fixed; z-index: 100; bottom: 8px; right: 8px; font-size: 12px; min-height: 32px; padding: 4px 8px; }
    @media (max-width: 560px) { .consent { flex-direction: column; align-items: stretch; } .actions button { flex: 1; } }
  `]
})
export class AnalyticsConsentComponent {
  readonly open = signal(this.read() === null);
  private started = false;

  constructor() { if (this.read() === 'granted') this.start(); }

  choose(value: Choice): void {
    try { localStorage.setItem(KEY, value); } catch { /* choice applies for this visit */ }
    this.open.set(false);
    if (value === 'granted') {
      (window as any)[`ga-disable-${ID}`] = false;
      if (!this.started) this.start();
    } else if (this.started) {
      (window as any)[`ga-disable-${ID}`] = true;
      for (const cookie of document.cookie.split(';')) {
        const name = cookie.split('=')[0].trim();
        if (name === '_ga' || name.startsWith('_ga_')) {
          for (const domain of ['', `; domain=${location.hostname}`, `; domain=.${location.hostname}`])
            document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
        }
      }
    }
  }

  private read(): Choice | null {
    try { const value = localStorage.getItem(KEY); return value === 'granted' || value === 'denied' ? value : null; }
    catch { return null; }
  }

  private start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    const w = window as any;
    w.dataLayer = w.dataLayer || [];
    w.gtag = function () { w.dataLayer.push(arguments); };
    w.gtag('js', new Date());
    w.gtag('config', ID, { page_location: location.origin + location.pathname, send_page_view: true });
    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('fetchpriority', 'low');
    script.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`;
    document.head.appendChild(script);
  }
}
