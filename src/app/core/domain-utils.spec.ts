import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { addMonthsIso, BOOKING_MAX_MONTHS, BOOKING_MIN_MONTHS, clampBookingMonths, toLocalIsoDate, tomorrowIsoDate } from './booking-dates';
import { apiErrorMessage } from './api-errors';
import { formatPen, isForSale, mainPrice, normalizeRoomType, operationLabel, roomTypeLabel } from './listings';
import { urlToView, viewToUrl, ViewState } from './view-url';

describe('booking-dates', () => {
  afterEach(() => vi.useRealTimers());

  it('toLocalIsoDate usa la fecha local, no UTC', () => {
    // 17-dic 23:30 en Perú ya es 18-dic en UTC
    expect(toLocalIsoDate(new Date(2026, 11, 17, 23, 30))).toBe('2026-12-17');
  });

  it('tomorrowIsoDate cruza fin de mes y de año', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 20, 0));
    expect(tomorrowIsoDate()).toBe('2027-01-01');
  });

  it('addMonthsIso imita LocalDate.plusMonths (último día del mes)', () => {
    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsIso('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonthsIso('2026-11-15', 3)).toBe('2027-02-15');
    expect(addMonthsIso('2026-05-10', 12)).toBe('2027-05-10');
  });

  it('addMonthsIso devuelve vacío con fechas inválidas', () => {
    expect(addMonthsIso('', 1)).toBe('');
    expect(addMonthsIso('17/12/2026', 1)).toBe('');
  });

  it('clampBookingMonths limita a 1..12 y redondea', () => {
    expect(clampBookingMonths(0)).toBe(BOOKING_MIN_MONTHS);
    expect(clampBookingMonths(99)).toBe(BOOKING_MAX_MONTHS);
    expect(clampBookingMonths(2.6)).toBe(3);
    expect(clampBookingMonths(Number.NaN)).toBe(BOOKING_MIN_MONTHS);
  });
});

describe('apiErrorMessage', () => {
  const httpError = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

  it('sin conexión y límite de peticiones', () => {
    expect(apiErrorMessage(httpError(0, null), 'x')).toMatch(/conexión/);
    expect(apiErrorMessage(httpError(429, null), 'x')).toMatch(/Demasiados intentos/);
  });

  it('muestra el detalle de un error de validación sin el nombre del campo', () => {
    const err = httpError(400, { message: 'Error de validación en los datos', errors: ['password: Debe incluir una mayúscula'] });
    expect(apiErrorMessage(err, 'x')).toBe('Debe incluir una mayúscula');
  });

  it('usa el mensaje del backend o el texto por defecto', () => {
    expect(apiErrorMessage(httpError(409, { message: 'Correo ya registrado' }), 'x')).toBe('Correo ya registrado');
    expect(apiErrorMessage(httpError(500, null), 'Falló')).toBe('Falló');
  });
});

describe('listings', () => {
  it('normaliza tipos antiguos y desconocidos', () => {
    expect(normalizeRoomType('SINGLE')).toBe('ROOM');
    expect(normalizeRoomType('SUITE')).toBe('APARTMENT');
    expect(normalizeRoomType(null)).toBe('ROOM');
    expect(roomTypeLabel('HOUSE')).toBe('Casa entera');
  });

  it('precio principal según operación', () => {
    expect(isForSale({ operation: 'SALE' } as any)).toBe(true);
    expect(mainPrice({ operation: 'SALE', pricePerMonth: 0, salePrice: 280000 } as any)).toBe(280000);
    expect(mainPrice({ operation: 'RENT', pricePerMonth: 350, salePrice: null } as any)).toBe(350);
    expect(mainPrice({ operation: 'RENT', pricePerMonth: null, salePrice: null } as any)).toBe(0);
    expect(operationLabel('SALE')).toBe('En venta');
    expect(operationLabel(undefined)).toBe('En alquiler');
  });

  it('formatPen no muestra decimales y tolera null', () => {
    expect(formatPen(350)).toBe('S/ 350');
    expect(formatPen(null)).toBe('S/ 0');
    expect(formatPen(349.6)).toBe('S/ 350');
  });
});

describe('view-url', () => {
  const base: ViewState = { tab: 'explore', tenant: 'ALL', owner: 'properties', admin: 'crud', roomId: null };

  it('ida y vuelta para cada sección de los paneles', () => {
    const states: ViewState[] = [
      { ...base, tab: 'catalog' },
      { ...base, tab: 'room-detail', roomId: 31 },
      { ...base, tab: 'my-bookings', tenant: 'VISITS' },
      { ...base, tab: 'my-bookings', tenant: 'CONFIRMED' },
      { ...base, tab: 'owner-panel', owner: 'stats' },
      { ...base, tab: 'admin-panel', admin: 'reports' },
      { ...base, tab: 'admin-panel', admin: 'crud' }
    ];
    for (const state of states) {
      const url = viewToUrl(state);
      const back = urlToView(url)!;
      expect(back.tab, url).toBe(state.tab);
      if (state.tab === 'room-detail') expect(back.roomId).toBe(31);
    }
  });

  it('limpia consulta, fragmento y barra final; rechaza rutas desconocidas', () => {
    expect(urlToView('/admin/reportes/?pago=ok#x')).toEqual({ tab: 'admin-panel', admin: 'reports' });
    expect(urlToView('/inmueble/abc')).toBeNull();
    expect(urlToView('/admin/no-existe')).toBeNull();
    expect(urlToView('/')).toEqual({ tab: 'explore' });
  });

  it('ficha sin id vuelve a la búsqueda', () => {
    expect(viewToUrl({ ...base, tab: 'room-detail', roomId: null })).toBe('/buscar');
  });
});
