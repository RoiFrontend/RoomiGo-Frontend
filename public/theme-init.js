// Aplica el tema guardado antes de que cargue Angular, para que la página no
// parpadee en claro al recargar en modo oscuro. Archivo aparte (no inline)
// porque la CSP solo permite scripts propios (script-src 'self').
// La lógica completa vive en src/app/core/theme.service.ts.
(function () {
  try {
    var pref = localStorage.getItem('roomix_theme');
    var dark = pref === 'dark' ||
      (pref === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) scheme.content = pref === 'system' ? 'light dark' : dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    if (dark) {
      document.documentElement.classList.add('dark-theme');
    }
    var themeColor = document.createElement('meta');
    themeColor.name = 'theme-color';
    themeColor.content = dark ? '#131c2f' : '#ffffff';
    document.head.appendChild(themeColor);
  } catch (e) { /* sin localStorage: se queda en claro */ }
})();
