import { Routes } from '@angular/router';

/**
 * La vista se decide en `App` según el estado de navegación (ver `core/view-url.ts`), así que el
 * router solo lleva la dirección y el historial: cualquier ruta se acepta y `App` la interpreta
 * (las inexistentes se corrigen a la página de inicio).
 */
export const routes: Routes = [
  { path: '**', children: [] }
];
