import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AnalyticsService } from './analytics.service';
import { NotificationService } from './notification.service';

describe('AnalyticsService', () => {
  beforeEach(() => {
    (window as any).dataLayer = [];
    delete (window as any).gtag;
    document.getElementById('google-analytics-gtag')?.remove();
  });

  it('gtag empuja objetos `arguments` (gtag.js ignora arreglos) y carga el script una sola vez', () => {
    const analytics = new AnalyticsService();
    new AnalyticsService();
    const queue = (window as any).dataLayer as unknown[];
    expect(queue.length).toBeGreaterThan(0);
    for (const entry of queue) {
      expect(Array.isArray(entry)).toBe(false);
      expect(Object.prototype.toString.call(entry)).toBe('[object Arguments]');
    }
    expect(document.querySelectorAll('#google-analytics-gtag').length).toBe(1);
    expect(analytics).toBeTruthy();
  });

  it('no duplica page_view para la misma ruta consecutiva', () => {
    const analytics = new AnalyticsService();
    const pageViews = () => ((window as any).dataLayer as IArguments[])
      .filter(a => a[0] === 'event' && a[1] === 'page_view').length;
    analytics.trackPageView('/');
    analytics.trackPageView('/');
    analytics.trackPageView('/buscar');
    analytics.trackPageView('/buscar?token=privado#detalle');
    analytics.trackPageView('/');
    expect(pageViews()).toBe(3);
  });
});

describe('NotificationService', () => {
  let service: NotificationService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(NotificationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => TestBed.resetTestingModule());

  const notification = (id: number, read = false) =>
    ({ id, read, title: 't', message: 'm', type: 'BOOKING_REQUESTED', createdAt: new Date().toISOString() }) as any;

  it('si falla la carga, marca loadError en vez de mostrar «no tienes notificaciones»', () => {
    service.loadList();
    expect(service.loading()).toBe(true);
    http.expectOne(r => r.url.endsWith('/notifications')).flush(null, { status: 500, statusText: 'Error' });
    expect(service.loading()).toBe(false);
    expect(service.loadError()).toBe(true);
  });

  it('carga la lista y limpia el error', () => {
    service.loadList();
    http.expectOne(r => r.url.endsWith('/notifications'))
      .flush({ success: true, data: { content: [notification(1), notification(2, true)] } });
    expect(service.items().length).toBe(2);
    expect(service.loadError()).toBe(false);
  });

  it('marcar como leída es optimista y se revierte si el servidor falla', () => {
    service.items.set([notification(1)]);
    service.unreadCount.set(1);
    service.markAsRead(service.items()[0]);
    expect(service.items()[0].read).toBe(true);
    expect(service.unreadCount()).toBe(0);
    http.expectOne(r => r.url.endsWith('/notifications/1/read')).flush(null, { status: 500, statusText: 'Error' });
    expect(service.items()[0].read).toBe(false);
  });

  it('marcar todas se revierte si el servidor falla', () => {
    service.items.set([notification(1), notification(2)]);
    service.markAllAsRead();
    expect(service.items().every(n => n.read)).toBe(true);
    http.expectOne(r => r.url.endsWith('/notifications/read-all')).flush(null, { status: 500, statusText: 'Error' });
    expect(service.items().every(n => !n.read)).toBe(true);
  });
});
