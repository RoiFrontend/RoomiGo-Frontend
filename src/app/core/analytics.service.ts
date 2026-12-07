import { Injectable, computed, signal } from '@angular/core';
import type { Metric } from 'web-vitals';
import { GA_MEASUREMENT_ID } from './analytics.config';

type Consent = 'granted' | 'denied';
const CONSENT_KEY = 'roomix_consent_analytics';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** Datos de una publicación para los eventos de comercio de GA4 (view_item, add_to_wishlist…). */
export interface AnalyticsItem {
  id: number;
  name: string;
  price?: number | null;
  category?: string | null;
  district?: string | null;
}

/**
 * Google Analytics 4 con consentimiento previo.
 * - No se descarga nada de Google hasta que la persona acepta (aviso en pantalla o Configuración).
 * - Páginas vistas manuales en cada cambio de vista (la app es una SPA).
 * - Eventos recomendados de GA4 y Core Web Vitals reales (LCP, INP, CLS, FCP, TTFB) con web-vitals.
 */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  /** true si hay ID configurado: sin él no se muestra el aviso ni la opción en Configuración. */
  readonly available = !!GA_MEASUREMENT_ID;
  readonly consent = signal<Consent | null>(this.readConsent());
  readonly showBanner = computed(() => this.available && this.consent() === null);

  private started = false;
  private lastPage = '';

  constructor() {
    if (this.consent() === 'granted') this.start();
  }

  setConsent(value: Consent): void {
    this.consent.set(value);
    try { localStorage.setItem(CONSENT_KEY, value); } catch { /* sin almacenamiento: vale solo esta visita */ }
    if (value === 'granted') {
      this.start();
      if (this.lastPage) this.sendPageView(this.lastPage, document.title);
    } else if (this.started) {
      // Ya cargado en esta visita: se detiene el envío y se borran sus cookies (_ga, _ga_*).
      (window as unknown as Record<string, boolean>)[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
      this.clearCookies();
    }
  }

  /** Página vista (se llama en cada cambio de vista). Se guarda la última por si aceptan después. */
  pageView(path: string, title: string): void {
    if (path === this.lastPage) return;
    this.lastPage = path;
    if (this.enabled()) this.sendPageView(path, title);
  }

  /** Evento de GA4 (nombres recomendados: login, sign_up, search, view_item, generate_lead…). */
  event(name: string, params: Record<string, unknown> = {}): void {
    if (this.enabled()) window.gtag?.('event', name, params);
  }

  /** Evento de comercio con una publicación como «item» (moneda PEN). */
  itemEvent(name: string, item: AnalyticsItem, extra: Record<string, unknown> = {}): void {
    this.event(name, {
      currency: 'PEN',
      value: item.price ?? undefined,
      items: [{ item_id: String(item.id), item_name: item.name, price: item.price ?? undefined,
        item_category: item.category ?? undefined, item_variant: item.district ?? undefined }],
      ...extra
    });
  }

  private enabled(): boolean {
    return this.available && this.started && this.consent() === 'granted';
  }

  private start(): void {
    if (!this.available || this.started || typeof window === 'undefined') return;
    this.started = true;
    window.dataLayer = window.dataLayer || [];
    // gtag debe empujar el objeto `arguments`, no un arreglo (así lo define el fragmento oficial de Google).
    window.gtag = function gtag() { window.dataLayer!.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_MEASUREMENT_ID, { send_page_view: false });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
    document.head.appendChild(script);

    this.trackWebVitals();
  }

  private sendPageView(path: string, title: string): void {
    window.gtag?.('event', 'page_view', {
      page_path: path,
      page_location: location.origin + path,
      page_title: title
    });
  }

  /** Core Web Vitals de visitantes reales (Google recomienda enviarlos así a GA4). */
  private async trackWebVitals(): Promise<void> {
    const { onCLS, onINP, onLCP, onFCP, onTTFB } = await import('web-vitals');
    const send = (m: Metric) => this.event(m.name, {
      value: Math.round(m.name === 'CLS' ? m.delta * 1000 : m.delta),
      metric_id: m.id,
      metric_value: m.value,
      metric_delta: m.delta,
      metric_rating: m.rating,
      non_interaction: true
    });
    onCLS(send); onINP(send); onLCP(send); onFCP(send); onTTFB(send);
  }

  private readConsent(): Consent | null {
    try {
      const v = localStorage.getItem(CONSENT_KEY);
      return v === 'granted' || v === 'denied' ? v : null;
    } catch {
      return null;
    }
  }

  private clearCookies(): void {
    const host = location.hostname;
    for (const c of document.cookie.split(';')) {
      const name = c.split('=')[0].trim();
      if (name === '_ga' || name.startsWith('_ga_')) {
        for (const domain of ['', `; domain=${host}`, `; domain=.${host}`]) {
          document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
        }
      }
    }
  }
}
