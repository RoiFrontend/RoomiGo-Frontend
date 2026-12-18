import { describe, expect, it } from 'vitest';
import {
  isAllowedRegistrationEmail,
  isStrongPassword,
  isValidEmailFormat,
  isValidPeruMobile,
  isWholeNumberAtLeast,
  passwordChecks,
  roomPriceError
} from './form-rules';
import { passwordWeakness } from './password-rules';

/** Regla exacta del backend (RegisterRequestDto / PasswordRules.java). */
const BACKEND_PASSWORD = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).+$/;
const backendAccepts = (pw: string) => pw.length >= 8 && BACKEND_PASSWORD.test(pw);

describe('passwordChecks / isStrongPassword', () => {
  it('acepta una contraseña que cumple las 4 reglas', () => {
    expect(passwordChecks('Abancay2026!')).toEqual({ minLength: true, uppercase: true, number: true, symbol: true });
    expect(isStrongPassword('Abancay2026!')).toBe(true);
  });

  it('señala cada requisito que falta', () => {
    expect(passwordChecks('Ab1!').minLength).toBe(false);
    expect(passwordChecks('abancay2026!').uppercase).toBe(false);
    expect(passwordChecks('Abancay!!!').number).toBe(false);
    expect(passwordChecks('Abancay2026').symbol).toBe(false);
    expect(passwordChecks('').minLength).toBe(false);
  });

  it('coincide con el backend en casos con tildes y ñ (antes divergía)', () => {
    const cases = ['Ñandú2026!', 'ÁRBOL12345', 'contraseñA1', 'Abancay 2026', 'ÑÑÑÑÑÑ1!', 'Abancay2026!', 'abc'];
    for (const pw of cases) {
      expect(isStrongPassword(pw), pw).toBe(backendAccepts(pw));
    }
  });

  it('password-rules.ts (recuperar contraseña) aplica el mismo criterio', () => {
    for (const pw of ['Ñandú2026!', 'Abancay2026!', 'abancay2026!', 'Abancay2026', 'Ab1!']) {
      expect(passwordWeakness(pw) === null, pw).toBe(backendAccepts(pw));
    }
  });
});

describe('correo', () => {
  it('valida el formato', () => {
    expect(isValidEmailFormat('ana@gmail.com')).toBe(true);
    expect(isValidEmailFormat('  ana@empresa.pe  ')).toBe(true);
    expect(isValidEmailFormat('ana@')).toBe(false);
    expect(isValidEmailFormat('ana gmail.com')).toBe(false);
    expect(isValidEmailFormat('')).toBe(false);
  });

  it('solo restringe dominios para registrarse', () => {
    expect(isAllowedRegistrationEmail('Ana@Gmail.com')).toBe(true);
    expect(isAllowedRegistrationEmail('ana@outlook.com')).toBe(true);
    expect(isAllowedRegistrationEmail('192200@unamba.edu.pe')).toBe(true);
    expect(isAllowedRegistrationEmail('ana@yahoo.com')).toBe(false);
    expect(isAllowedRegistrationEmail('ana@gmail.com.pe')).toBe(false);
    expect(isAllowedRegistrationEmail('ana@-bad.edu.pe')).toBe(false);
  });
});

describe('isValidPeruMobile', () => {
  it('acepta 9 dígitos que empiezan en 9, con o sin prefijo 51', () => {
    expect(isValidPeruMobile('987654321')).toBe(true);
    expect(isValidPeruMobile('+51 987 654 321')).toBe(true);
    expect(isValidPeruMobile('51987654321')).toBe(true);
  });
  it('rechaza fijos, longitudes incorrectas y letras', () => {
    expect(isValidPeruMobile('083321456')).toBe(false);
    expect(isValidPeruMobile('98765432')).toBe(false);
    expect(isValidPeruMobile('9876543210')).toBe(false);
    expect(isValidPeruMobile('98765432a')).toBe(false);
  });
});

describe('roomPriceError', () => {
  const rent = { forSale: false, salePrice: null };

  it('alquiler válido (depósito 0 permitido)', () => {
    expect(roomPriceError({ ...rent, pricePerMonth: 350, depositPrice: 0 })).toBeNull();
  });

  it('alquiler: renta vacía, 0, negativa o NaN', () => {
    for (const price of [null, undefined, 0, -10, Number.NaN]) {
      expect(roomPriceError({ ...rent, pricePerMonth: price, depositPrice: 100 })).toMatch(/renta mensual/);
    }
  });

  it('alquiler: depósito vacío o negativo', () => {
    expect(roomPriceError({ ...rent, pricePerMonth: 350, depositPrice: null })).toMatch(/depósito/);
    expect(roomPriceError({ ...rent, pricePerMonth: 350, depositPrice: -1 })).toMatch(/depósito/);
  });

  it('venta: exige precio de venta > 0 e ignora la renta', () => {
    expect(roomPriceError({ forSale: true, pricePerMonth: null, depositPrice: null, salePrice: 280000 })).toBeNull();
    expect(roomPriceError({ forSale: true, pricePerMonth: 500, depositPrice: 0, salePrice: 0 })).toMatch(/venta/);
    expect(roomPriceError({ forSale: true, pricePerMonth: 500, depositPrice: 0, salePrice: null })).toMatch(/venta/);
  });
});

describe('isWholeNumberAtLeast', () => {
  it('exige enteros mayores o iguales al mínimo', () => {
    expect(isWholeNumberAtLeast(1, 1)).toBe(true);
    expect(isWholeNumberAtLeast(0, 0)).toBe(true);
    expect(isWholeNumberAtLeast(1.5, 1)).toBe(false);
    expect(isWholeNumberAtLeast(0, 1)).toBe(false);
    expect(isWholeNumberAtLeast(-1, 0)).toBe(false);
    expect(isWholeNumberAtLeast(null, 0)).toBe(false);
  });
});
