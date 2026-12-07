/** Vencimiento del JWT en milisegundos, o null si no se puede leer. Solo mira `exp`; la firma la valida el backend. */
export function jwtExpiresAt(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const exp = Number(JSON.parse(json).exp);
    return Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/** ¿El JWT ya venció (o no se puede leer)? */
export function jwtExpired(token: string, nowMs = Date.now()): boolean {
  const expiresAt = jwtExpiresAt(token);
  return expiresAt === null || expiresAt <= nowMs;
}
