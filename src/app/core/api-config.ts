/**
 * Configuración dinámica de la URL base del Backend RoomiGo API.
 * - Entorno Local (localhost / 127.0.0.1): 'http://localhost:8081/api/v1'
 * - Producción / Vercel: '/api/v1' (enrutado transparentemente vía vercel.json rewrite hacia Render sin problemas de CORS ni HTTPS)
 * - Soporta sobreescritura manual mediante window.__ROOMIX_API_URL__ o localStorage.getItem('ROOMIX_API_URL')
 */
export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isLocal = !hostname || hostname === 'localhost' || hostname === '127.0.0.1';
    // La URL personalizada solo se acepta en desarrollo: en producción, un valor plantado en
    // localStorage desviaría las peticiones (con el token de sesión) a otro servidor.
    const custom = isLocal ? ((window as any).__ROOMIX_API_URL__ || localStorage.getItem('ROOMIX_API_URL')) : null;
    if (custom) {
      return custom.replace(/\/+$/, '');
    }

    if (!isLocal) {
      // En Vercel o dominio externo, usamos ruta relativa '/api/v1'
      // que vercel.json redirige al backend público de Render.
      return '/api/v1';
    }
  }

  return 'http://localhost:8081/api/v1';
}
