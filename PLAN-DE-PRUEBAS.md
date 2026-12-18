# Plan de pruebas de RoomiGo (frontend)

| Capa | Comando | Qué valida | Tiempo |
|---|---|---|---|
| Tipos | `npx tsc -p tsconfig.app.json --noEmit` | Que el código compila sin errores de tipos | ~20 s |
| Unitarias (Vitest) | `npm test -- --watch=false` | Reglas puras y servicios, sin navegador ni backend | ~5 s |
| Compilación | `npm run build` | Build de producción y presupuesto de tamaño (error si el bundle inicial pasa de 2 MB) | ~15 s |
| E2E de humo | `npm run build && npm run test:e2e` | La app real en Chrome con la API simulada: botones, modales, avisos y descargas | ~35 s |

Las cuatro capas deben pasar antes de cada push a `main`, porque `main` se despliega a producción en Vercel.

## Pruebas unitarias (`src/app/core/*.spec.ts`)

- `form-rules.spec.ts`: contraseña (mismas reglas que el backend, incluidos los casos con tildes y «ñ»), formato y dominios de correo, celular peruano, montos de publicación y enteros.
- `domain-utils.spec.ts`: fechas de reserva (fecha local, fin de mes, años bisiestos), mensajes de error de la API, tipos y precios de publicaciones, direcciones ↔ vistas.
- `services.spec.ts`: Google Analytics (los comandos deben ser objetos `arguments`, sin `page_view` duplicados) y notificaciones (estado de error y reversión al marcar como leída).
- `api-config`, `auth.interceptor`, `google-auth.service`: URL de la API, token en las peticiones y acceso con Google.

## E2E de humo (`e2e/smoke.e2e.mjs`)

Sirve `dist/frontend/browser` como lo hace Vercel (las rutas desconocidas devuelven `index.html`) y simula cada endpoint de `/api/v1`. No toca el backend real. Requiere Google Chrome instalado (o la variable `CHROME_PATH`). Si un escenario falla, guarda una captura en `e2e/fallos/`.

| Escenario | Botón o acción | Resultado esperado |
|---|---|---|
| Inicio | Abrir `/` | Carga sin errores de JavaScript; GA encola sus comandos |
| Ingresar vacío o con correo inválido | «Ingresar» | Alerta en el formulario; no llama a `/auth/login` |
| Ingresar con otro dominio | «Ingresar» | Envía el login (el límite de dominios aplica solo al registro) |
| Ingresar como inquilino | «Ingresar» | Aviso «Bienvenido de nuevo» y redirección a `/inquilino` |
| Registro vacío | «Crear cuenta» | Errores en cada campo; la «Ñ» no cuenta como mayúscula |
| Reservar sin sesión | «Consultar disponibilidad» | Aviso «Inicia sesión» y redirección a `/ingresar` |
| Reserva | «−», «+», «Enviar solicitud» | El total se recalcula; con un error 409 el botón se reactiva; al reintentar, aviso de éxito |
| Notificaciones | Campana, «Reintentar», notificación | Mensaje de error con reintento; luego la lista; marca la notificación como leída |
| Admin: reportes | «Descargar PDF» | Descarga un `.pdf` válido y muestra un aviso de éxito |
| Admin: editar | «Guardar» con renta 0 | Aviso de error; no llama a la API |
| Aviso | «Cerrar aviso» | El aviso desaparece |
| Responsivo | 390 px y 768 px | Sin desbordamiento horizontal en inicio, búsqueda, ficha e ingresar |

## Revisión manual antes de publicar

En el sitio publicado, con el backend despierto (`/health` responde `UP`):

1. GA4 → Informes → Tiempo real: aparece tu visita en menos de 1 minuto.
2. Pagar una reserva o una publicación en el sandbox de Mercado Pago: al volver se muestra el comprobante.
3. Recuperar la contraseña con un correo real: llega el código.
4. Revisar cada panel (inquilino, propietario, admin) en un celular real.
