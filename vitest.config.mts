import path from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';

/**
 * El builder de Angular pasa a Vitest cada archivo de prueba como patrón glob con su ruta absoluta. Si la
 * carpeta del proyecto tiene caracteres de glob (como «api (2)»), el patrón no coincide con la ruta real y
 * Vitest responde «No test files found». Aquí esas rutas se vuelven relativas a la raíz, que no los tienen.
 */
function rutasDePruebaRelativas(): Plugin {
  return {
    name: 'roomigo:rutas-de-prueba-relativas',
    enforce: 'post',
    config(config) {
      const raiz = config.root ?? process.cwd();
      const include = config.test?.include;
      if (!include) return;
      config.test!.include = include.map(patron =>
        path.isAbsolute(patron) ? path.relative(raiz, patron).split(path.sep).join('/') : patron
      );
    }
  };
}

export default defineConfig({
  plugins: [rutasDePruebaRelativas()]
});
