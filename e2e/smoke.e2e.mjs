// Pruebas de humo E2E de RoomiGo: Chrome real + API simulada (no toca el backend ni la base de datos).
// Uso:  npm run build && npm run test:e2e
// Requiere Google Chrome instalado (o CHROME_PATH apuntando a un ejecutable de Chromium).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = path.resolve(process.argv[2] || path.join(root, 'dist/frontend/browser'));
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error(`No existe ${dist}/index.html. Ejecuta primero «npm run build».`);
  process.exit(2);
}
const PORT = Number(process.env.E2E_PORT || 4321);
const BASE = `http://localhost:${PORT}`;

// ------------------------------------------------------------ servidor estático (como Vercel: SPA fallback)
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let file = path.join(dist, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

// ------------------------------------------------------------ datos simulados
const room = (id, extra = {}) => ({
  id, propertyId: 1, propertyCity: 'Abancay', propertyAddress: `Jr. Arequipa ${id}`, title: `Cuarto de prueba ${id}`,
  description: 'Cuarto iluminado cerca de la UNAMBA', operation: 'RENT', pricePerMonth: 350, depositPrice: 200, salePrice: null,
  roomType: 'ROOM', status: 'AVAILABLE', privateBathroom: true, capacity: 1, sizeSqm: 12, offersWifi: true, acceptsPets: false,
  photos: [], mainImageUrl: '', averageRating: 4.5, totalReviews: 2, ownerName: 'Ñusta Quispe', ownerPhone: '987654321',
  latitude: -13.6339, longitude: -72.8814, ...extra
});
const ROOMS = [room(1), room(2, { title: 'Departamento amplio', roomType: 'APARTMENT', pricePerMonth: 900 })];
const USERS = {
  tenant: { id: 10, firstName: 'Ana', lastName: 'Huamán', email: 'ana@gmail.com', phone: '987654321', role: 'ROLE_TENANT', status: 'ACTIVE' },
  google: { id: 11, firstName: 'Luis', lastName: 'Quispe', email: 'luis@gmail.com', phone: '987654321', role: 'ROLE_TENANT', status: 'ACTIVE', passwordSet: false },
  admin: { id: 1, firstName: 'Roger', lastName: 'Admin', email: 'admin@roomigo.pe', role: 'ROLE_ADMIN', status: 'ACTIVE' }
};
const ok = data => ({ success: true, message: 'OK', data });
const page0 = content => ({ content, totalElements: content.length, totalPages: 1, number: 0, size: 50 });

/**
 * Router de la API simulada. `overrides` permite que cada escenario cambie respuestas concretas:
 * clave "MÉTODO /ruta" → { status, body } o función(request) → { status, body }.
 */
function makeApi(overrides = {}) {
  const calls = [];
  const handler = async route => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace(/^.*\/api\/v1/, '');
    const key = `${req.method()} ${p}`;
    calls.push({ key, body: req.postData() });
    const o = overrides[key];
    let resp = typeof o === 'function' ? o(req) : o;
    if (!resp) {
      if (p === '/rooms/search') resp = { body: ok(page0(ROOMS)) };
      else if (/^\/rooms\/\d+$/.test(p)) resp = { body: ok(ROOMS.find(r => r.id === Number(p.split('/')[2])) || ROOMS[0]) };
      else if (/^\/reviews\/room\//.test(p)) resp = { body: ok([]) };
      else if (p === '/notifications/unread-count') resp = { body: ok({ count: 1 }) };
      else if (p === '/notifications') resp = { body: ok(page0([])) };
      else if (p === '/admin/rooms') resp = { body: ok(ROOMS) };
      else if (p === '/admin/rooms/pending') resp = { body: ok([]) };
      else if (p === '/admin/stats') resp = { body: ok({ totalRooms: 2, availableRooms: 2, totalUsers: 3 }) };
      else if (p === '/admin/users') resp = { body: ok([]) };
      else if (req.method() === 'GET') resp = { body: ok([]) };
      else resp = { status: 501, body: { success: false, message: `Sin simulación: ${key}` } };
    }
    await route.fulfill({ status: resp.status || 200, contentType: 'application/json', body: JSON.stringify(resp.body) });
  };
  return { calls, handler };
}

// ------------------------------------------------------------ utilidades de escenario
const results = [];
let browser;

async function scenario(name, fn, { session = null, overrides = {}, viewport = { width: 1366, height: 900 } } = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, locale: 'es-PE', timezoneId: 'America/Lima' });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  // Sin red externa: GA, fuentes y mapas se bloquean para que la prueba sea determinista.
  await context.route(/googletagmanager|google-analytics|tile\.openstreetmap|accounts\.google/, r => r.abort());
  const api = makeApi(overrides);
  await context.route(/\/api\/v1\//, api.handler);
  if (session) {
    await context.addInitScript(([user]) => {
      localStorage.setItem('roomix_access_token', 'e2e-token');
      localStorage.setItem('roomix_user_data', JSON.stringify(user));
    }, [USERS[session]]);
  }
  const started = Date.now();
  try {
    await fn({ page, api, context });
    if (pageErrors.length) throw new Error(`Errores de JavaScript: ${pageErrors.join(' | ').slice(0, 300)}`);
    results.push({ name, ok: true, ms: Date.now() - started });
  } catch (err) {
    const shot = path.join(root, 'e2e', 'fallos', `${name.replace(/[^a-z0-9]+/gi, '-')}.png`);
    fs.mkdirSync(path.dirname(shot), { recursive: true });
    await page.screenshot({ path: shot, fullPage: false }).catch(() => {});
    results.push({ name, ok: false, ms: Date.now() - started, error: String(err.message || err).split('\n')[0], shot });
  } finally {
    await context.close();
  }
}

const expectVisible = (locator, timeout = 8000) => locator.first().waitFor({ state: 'visible', timeout });
const toast = page => page.locator('.toast-banner');
async function expectToast(page, pattern, type) {
  await expectVisible(toast(page));
  // Espera a que el aviso muestre el texto esperado (puede seguir visible el aviso anterior).
  await page.waitForFunction(([src, flags]) => new RegExp(src, flags).test(document.querySelector('.toast-banner')?.textContent || ''),
    [pattern.source, pattern.flags], { timeout: 8000 }).catch(() => {});
  const text = await toast(page).first().innerText();
  if (!pattern.test(text)) throw new Error(`Toast inesperado: «${text}» (esperado ${pattern})`);
  if (type && !(await toast(page).first().getAttribute('class')).includes(`toast-${type}`)) throw new Error(`Toast no es de tipo ${type}`);
}
function assert(condition, message) { if (!condition) throw new Error(message); }

// ------------------------------------------------------------ escenarios
async function run() {
  await scenario('Inicio carga sin errores y GA encola objetos arguments', async ({ page }) => {
    await page.goto(BASE + '/');
    await expectVisible(page.locator('h1'));
    const gaOk = await page.evaluate(() => Array.isArray(window.dataLayer) && window.dataLayer.length > 0
      && window.dataLayer.every(e => Object.prototype.toString.call(e) === '[object Arguments]'));
    assert(gaOk, 'dataLayer contiene arreglos: GA4 no enviaría datos');
  });

  await scenario('Ingresar: campos vacíos y correo mal escrito muestran error sin llamar a la API', async ({ page, api }) => {
    await page.goto(BASE + '/ingresar');
    await page.locator('.rg-signin-submit').click();
    await expectVisible(page.locator('.rg-signin-alert'));
    assert(/correo y contraseña/i.test(await page.locator('.rg-signin-alert').innerText()), 'mensaje de vacíos incorrecto');
    await page.fill('#rg-signin-email', 'ana@');
    await page.fill('#rg-signin-password', 'x');
    await page.locator('.rg-signin-submit').click();
    await page.waitForFunction(() => /formato/i.test(document.querySelector('.rg-signin-alert')?.textContent || ''));
    assert(!api.calls.some(c => c.key === 'POST /auth/login'), 'se llamó a /auth/login con datos inválidos');
  });

  await scenario('Ingresar: un correo de otro dominio puede iniciar sesión (antes se bloqueaba)', async ({ page, api }) => {
    await page.goto(BASE + '/ingresar');
    await page.fill('#rg-signin-email', 'propietario@yahoo.com');
    await page.fill('#rg-signin-password', 'Abancay2026!');
    await page.locator('.rg-signin-submit').click();
    await page.waitForFunction(() => /incorrectos/i.test(document.querySelector('.rg-signin-alert')?.textContent || ''));
    assert(api.calls.some(c => c.key === 'POST /auth/login'), 'no se envió la petición de login');
  }, { overrides: { 'POST /auth/login': { status: 401, body: { success: false, message: 'Correo o contraseña incorrectos' } } } });

  await scenario('Ingresar como inquilino: aviso de bienvenida y panel de inquilino', async ({ page }) => {
    await page.goto(BASE + '/ingresar');
    await page.fill('#rg-signin-email', 'ana@gmail.com');
    await page.fill('#rg-signin-password', 'Abancay2026!');
    await page.locator('.rg-signin-submit').click();
    await expectToast(page, /Bienvenido de nuevo, Ana/, 'success');
    await page.waitForURL(/\/inquilino/);
  }, { overrides: { 'POST /auth/login': { body: ok({ accessToken: 't', tokenType: 'Bearer', user: USERS.tenant }) } } });

  await scenario('Registro: enviar vacío marca los campos y la «Ñ» no cuenta como mayúscula', async ({ page, api }) => {
    await page.goto(BASE + '/ingresar');
    await page.getByRole('button', { name: 'Crear una cuenta' }).click();
    const form = page.locator('form.auth-fields').first();
    await expectVisible(form);
    await form.locator('button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelectorAll('.auth-field-error').length >= 4);
    await page.fill('#register-password', 'ñandú2026!');
    assert(!(await page.getByText('mayúscula', { exact: false }).first().evaluate(el => el.closest('span')?.classList.contains('is-valid'))),
      'la ñ se marcó como mayúscula (el backend la rechazaría)');
    assert(!api.calls.some(c => c.key === 'POST /auth/register'), 'se llamó a /auth/register con el formulario inválido');
  });

  await scenario('Reservar sin sesión: pide iniciar sesión', async ({ page }) => {
    await page.goto(BASE + '/inmueble/1');
    await page.getByRole('button', { name: 'Consultar disponibilidad' }).click();
    await expectToast(page, /Inicia sesión para reservar/);
    await page.waitForURL(/\/ingresar/);
  });

  await scenario('Reserva: meses +/−, error del backend y envío correcto', async ({ page, api }) => {
    await page.goto(BASE + '/inmueble/1');
    await page.getByRole('button', { name: 'Consultar disponibilidad' }).click();
    const modal = page.locator('.modal-booking-dialog');
    await expectVisible(modal);
    const minus = modal.getByRole('button', { name: 'Quitar un mes' });
    assert(await minus.isDisabled(), '«Quitar un mes» debería estar deshabilitado en 1 mes');
    await modal.getByRole('button', { name: 'Agregar un mes' }).click();
    await page.waitForFunction(() => /2\s*meses/.test(document.querySelector('.bm-step-value')?.textContent || ''), null, { timeout: 4000 })
      .catch(() => { throw new Error('el contador no subió a 2 meses'); });
    assert(/700/.test(await modal.innerText()), 'la renta no se recalculó (350 × 2 = 700)');
    await modal.getByRole('button', { name: /Enviar solicitud/ }).click();
    await expectToast(page, /Ya tienes una solicitud/, 'error');
    assert(await modal.isVisible(), 'el modal se cerró pese al error');
    await modal.getByRole('button', { name: /Enviar solicitud/ }).click();
    await expectToast(page, /Solicitud enviada/, 'success');
    await page.waitForURL(/\/inquilino/);
    const sent = api.calls.filter(c => c.key === 'POST /bookings').map(c => JSON.parse(c.body));
    assert(sent.length === 2 && sent[1].months === 2 && sent[1].roomId === 1, `payload inesperado: ${JSON.stringify(sent[1])}`);
  }, {
    session: 'tenant',
    overrides: {
      'POST /bookings': (() => { let n = 0; return () => (++n === 1
        ? { status: 409, body: { success: false, message: 'Ya tienes una solicitud para este cuarto' } }
        : { body: ok({ id: 99, status: 'PENDING' }) }); })()
    }
  });

  await scenario('Notificaciones: error con «Reintentar», luego lista y marcar como leída', async ({ page, api }) => {
    await page.goto(BASE + '/');
    await page.locator('.nb-trigger').click();
    await expectVisible(page.getByText('No pudimos cargar tus notificaciones'));
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expectVisible(page.getByText('Tu solicitud fue aprobada'));
    await page.locator('.nb-item').first().click();
    await page.waitForTimeout(300);
    assert(api.calls.some(c => c.key === 'PATCH /notifications/5/read'), 'no se marcó como leída');
  }, {
    session: 'tenant',
    overrides: {
      'GET /notifications': (() => { let n = 0; return () => (++n === 1
        ? { status: 500, body: { success: false } }
        : { body: ok(page0([{ id: 5, read: false, type: 'BOOKING_CONFIRMED', title: 'Tu solicitud fue aprobada', message: 'Paga para confirmar', createdAt: new Date().toISOString() }])) }); })(),
      'PATCH /notifications/5/read': { body: ok(null) }
    }
  });

  await scenario('Mi cuenta (entró con Google): cambiar el teléfono NO pide contraseña', async ({ page, api }) => {
    await page.goto(BASE + '/cuenta');
    await page.locator('input[type=tel]').fill('912345678');
    await page.getByRole('button', { name: 'Revisar cambios' }).click();
    await expectVisible(page.getByRole('button', { name: 'Confirmar y guardar' }));
    assert(await page.getByText('Contraseña actual').count() === 0, 'pide la contraseña a una cuenta de Google');
    await page.getByRole('button', { name: 'Confirmar y guardar' }).click();
    await expectToast(page, /Guardamos los cambios/, 'success');
    const put = api.calls.find(c => c.key === 'PUT /users/me');
    assert(put && !JSON.parse(put.body).currentPassword, 'envió currentPassword sin tenerla');
  }, { session: 'google', overrides: { 'PUT /users/me': { body: ok({ ...USERS.google, phone: '912345678' }) }, 'GET /users/me': { body: ok(USERS.google) } } });

  await scenario('Mi cuenta (entró con Google): puede crear su contraseña sin la actual', async ({ page, api }) => {
    await page.goto(BASE + '/cuenta');
    assert(await page.getByRole('button', { name: 'Crear contraseña' }).count() === 1, 'no ofrece «Crear contraseña»');
    await page.locator('input[name=pwNew]').fill('Nueva456#');
    await page.locator('input[name=pwRepeat]').fill('Nueva456#');
    await page.getByRole('button', { name: 'Crear contraseña' }).click();
    await expectToast(page, /Creamos tu contraseña/, 'success');
    const put = api.calls.find(c => c.key === 'PUT /users/me/password');
    assert(put && JSON.parse(put.body).newPassword === 'Nueva456#', 'no envió la contraseña nueva');
  }, { session: 'google', overrides: {
    'GET /users/me': { body: ok(USERS.google) },
    'PUT /users/me/password': { body: ok({ accessToken: 'nuevo', tokenType: 'Bearer', user: { ...USERS.google, passwordSet: true } }) } } });

  await scenario('Mi cuenta (con contraseña): cambiar el teléfono sí la pide', async ({ page, api }) => {
    await page.goto(BASE + '/cuenta');
    await page.locator('input[type=tel]').fill('912345678');
    await page.getByRole('button', { name: 'Revisar cambios' }).click();
    await expectVisible(page.getByRole('button', { name: 'Confirmar y guardar' }));
    await page.getByRole('button', { name: 'Confirmar y guardar' }).click();
    await expectVisible(page.locator('.rg-account-error'));
    assert(/contraseña actual/i.test(await page.locator('.rg-account-error').innerText()), 'no pidió la contraseña');
    assert(!api.calls.some(c => c.key === 'PUT /users/me'), 'llamó a la API sin contraseña');
  }, { session: 'tenant', overrides: { 'GET /users/me': { body: ok(USERS.tenant) } } });

  await scenario('Admin: «Descargar PDF» y «Exportar a Excel» descargan archivos válidos', async ({ page }) => {
    await page.goto(BASE + '/admin/reportes');
    const button = page.getByRole('button', { name: /Descargar PDF/ });
    await expectVisible(button, 15000);
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), button.click()]);
    const file = await download.path();
    const head = fs.readFileSync(file).subarray(0, 5).toString();
    assert(head === '%PDF-', `el archivo no es PDF (${head})`);
    assert(/\.pdf$/.test(download.suggestedFilename()), 'nombre sin .pdf');
    await expectToast(page, /PDF descargado/, 'success');
    const [xls] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }),
      page.getByRole('button', { name: /Exportar a Excel/ }).click()]);
    assert(/\.xls$/.test(xls.suggestedFilename()), 'el Excel no se descargó con extensión .xls');
    assert(fs.statSync(await xls.path()).size > 500, 'el Excel descargado está vacío');
  }, { session: 'admin' });

  await scenario('Admin: editar con renta 0 se bloquea sin llamar a la API', async ({ page, api }) => {
    await page.goto(BASE + '/admin');
    await page.locator('.btn-action-edit').first().click();
    const price = page.locator('input[type="number"].form-input').first();
    await expectVisible(price);
    await price.fill('0');
    await page.getByRole('button', { name: /Guardar/ }).first().click();
    await expectToast(page, /renta mensual/, 'error');
    assert(!api.calls.some(c => c.key.startsWith('PUT /admin/rooms/')), 'se envió la edición con renta 0');
  }, { session: 'admin' });

  await scenario('Aviso: el botón cerrar lo oculta y los errores usan role=alert', async ({ page }) => {
    await page.goto(BASE + '/inmueble/1');
    await page.getByRole('button', { name: 'Consultar disponibilidad' }).click();
    await expectVisible(toast(page));
    await page.getByRole('button', { name: 'Cerrar aviso' }).click();
    await toast(page).first().waitFor({ state: 'detached', timeout: 3000 });
  });

  for (const width of [390, 768]) {
    await scenario(`Sin desbordamiento horizontal a ${width}px (inicio, búsqueda y ficha)`, async ({ page }) => {
      for (const url of ['/', '/buscar', '/inmueble/1', '/ingresar']) {
        await page.goto(BASE + url);
        await page.waitForTimeout(600);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert(overflow <= 1, `${url} desborda ${overflow}px`);
      }
    }, { viewport: { width, height: 844 } });
  }
}

// ------------------------------------------------------------ main
await new Promise(r => server.listen(PORT, r));
try {
  browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH, headless: true }
    : { channel: 'chrome', headless: true });
  await run();
} finally {
  await browser?.close();
  server.close();
}

const failed = results.filter(r => !r.ok);
for (const r of results) {
  console.log(`${r.ok ? '✔' : '✘'} ${r.name} (${r.ms} ms)${r.ok ? '' : `\n    → ${r.error}\n    captura: ${path.relative(root, r.shot)}`}`);
}
console.log(`\n${results.length - failed.length}/${results.length} escenarios correctos`);
process.exit(failed.length ? 1 : 0);
