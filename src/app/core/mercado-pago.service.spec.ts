import { describe, expect, it } from 'vitest';
import { validateCheckout } from './mercado-pago.service';
import type { CheckoutSession } from './models';

describe('Checkout Pro Perú', () => {
  const session = (checkoutUrl: string) => ({ checkoutUrl } as CheckoutSession);
  it('acepta la URL productiva y conserva la preferencia', () => {
    const payment = session('https://www.mercadopago.com.pe/checkout/v1/redirect?pref_id=abc');
    expect(validateCheckout(payment)).toBe(payment);
  });
  it.each(['https://sandbox.mercadopago.com.pe', 'http://www.mercadopago.com.pe',
    'https://www.mercadopago.com.pe.example.org', 'javascript:alert(1)'])('bloquea %s', url => {
    expect(() => validateCheckout(session(url))).toThrow();
  });
});
