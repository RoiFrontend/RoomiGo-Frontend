/** Mismas reglas que el backend (PasswordRules.java): 8+ caracteres, una mayúscula, un número y un símbolo. */
export const PASSWORD_HINT = 'Mínimo 8 caracteres, con una mayúscula, un número y un símbolo';

/** Qué le falta a la contraseña, o null si cumple las reglas. */
export function passwordWeakness(password: string): string | null {
  if (!password || password.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (!/[A-Z]/.test(password)) return 'Agrega al menos una letra mayúscula.';
  if (!/\d/.test(password)) return 'Agrega al menos un número.';
  if (!/[^A-Za-z\d]/.test(password)) return 'Agrega al menos un símbolo (por ejemplo ! # $ %).';
  return null;
}
