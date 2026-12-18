/**
 * Reglas de validación de formularios, sin dependencias de Angular para poder probarlas solas.
 * Deben coincidir con las del backend (RegisterRequestDto / PasswordRules.java):
 *   contraseña  ^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).+$ y 8+ caracteres
 *   teléfono    ^(?:\+?51)?9\d{8}$
 */

export interface PasswordChecks {
  minLength: boolean;
  uppercase: boolean;
  number: boolean;
  symbol: boolean;
}

/**
 * Mismos criterios que el backend. Ojo: «Ñ» o «Á» NO cuentan como mayúscula para el backend
 * ([A-Z] es solo ASCII), y cualquier carácter fuera de [A-Za-z0-9] (incluida la «ñ») cuenta como símbolo.
 */
export function passwordChecks(password: string): PasswordChecks {
  const value = password || '';
  return {
    minLength: value.length >= 8,
    uppercase: /[A-Z]/.test(value),
    number: /\d/.test(value),
    symbol: /[^A-Za-z\d]/.test(value)
  };
}

export function isStrongPassword(password: string): boolean {
  const checks = passwordChecks(password);
  return checks.minLength && checks.uppercase && checks.number && checks.symbol;
}

/** Formato básico de correo (lo que valida @Email en el backend, en la práctica). */
export function isValidEmailFormat(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((value || '').trim());
}

/**
 * Dominios aceptados al CREAR una cuenta: Gmail, Hotmail, Outlook o institucional .edu.pe.
 * No se aplica al iniciar sesión: cuentas creadas antes de esta regla, por Google o por el
 * administrador pueden tener otros dominios y deben poder entrar.
 */
export function isAllowedRegistrationEmail(value: string): boolean {
  const email = (value || '').trim().toLowerCase();
  return /^[^\s@]+@(gmail|hotmail|outlook)\.com$/.test(email)
    || /^[^\s@]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.edu\.pe$/.test(email);
}

/** Celular peruano de 9 dígitos que empieza en 9 (el backend también acepta el prefijo 51). */
export function isValidPeruMobile(value: string): boolean {
  return /^(?:\+?51)?9\d{8}$/.test((value || '').replace(/\s/g, ''));
}

export interface RoomPriceInput {
  forSale: boolean;
  pricePerMonth: number | null | undefined;
  depositPrice: number | null | undefined;
  salePrice: number | null | undefined;
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Valida los montos de una publicación (alta o edición). Devuelve el mensaje de error o null. */
export function roomPriceError(input: RoomPriceInput): string | null {
  if (input.forSale) {
    return isNumber(input.salePrice) && input.salePrice > 0 ? null : 'Indica un precio de venta mayor a 0.';
  }
  if (!(isNumber(input.pricePerMonth) && input.pricePerMonth > 0)) return 'Indica una renta mensual mayor a 0.';
  if (!(isNumber(input.depositPrice) && input.depositPrice >= 0)) return 'Indica el depósito de garantía (0 si no cobras).';
  return null;
}

/** Entero >= mínimo (capacidad, dormitorios, baños). null/undefined cuentan como vacío. */
export function isWholeNumberAtLeast(value: number | null | undefined, min: number): boolean {
  return isNumber(value) && Number.isInteger(value) && value >= min;
}
