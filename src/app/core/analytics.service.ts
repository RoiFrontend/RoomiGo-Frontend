import { Injectable } from '@angular/core';

const MEASUREMENT_ID = 'G-3ZMX381MFC';

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private initialized = false;
  private lastTrackedPath: string | null = null;

  constructor() {
    if (typeof window === 'undefined') return;

    window.dataLayer = window.dataLayer || [];
    // gtag.js solo procesa el objeto `arguments` (no un arreglo): así lo define el fragmento oficial de Google.
    // Con `(...args) => dataLayer.push(args)` los comandos quedan en la cola pero GA nunca envía nada.
    if (!window.gtag) {
      window.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer.push(arguments);
      };
    }
    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID, { send_page_view: false });

    const scriptId = 'google-analytics-gtag';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
      document.head.appendChild(script);
    }

    this.initialized = true;
  }

  trackPageView(path: string): void {
    if (!this.initialized || !window.gtag) return;
    path = path.split(/[?#]/, 1)[0];
    if (path === this.lastTrackedPath) return;
    this.lastTrackedPath = path;
    window.gtag('event', 'page_view', {
      page_path: path,
      page_location: window.location.origin + path,
      page_title: document.title
    });
  }

  trackEvent(name: string, params: Record<string, unknown> = {}): void {
    if (!this.initialized || !window.gtag) return;
    window.gtag('event', name, params);
  }
}
