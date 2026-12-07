import { InjectionToken } from '@angular/core';
import type { App } from '../app';

/**
 * Da acceso a `App` sin importar `app.ts` en tiempo de ejecución (`import type` se borra al compilar).
 *
 * Hace falta en los componentes que usa `App` directamente en su plantilla y que, además, importan
 * vistas diferidas con `@defer` (p. ej. el catálogo, que también usan los paneles). Si un componente así
 * importa `App` como valor, se forma el ciclo `App` ↔ componente y, al dividir el paquete, el
 * empaquetador puede definir el componente después de `App`: la app arranca en blanco con NG0919.
 * `App` lo registra en sus `providers`.
 */
export const APP_REF = new InjectionToken<App>('App');
