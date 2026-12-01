/**
 * Traducción entre el estado de navegación de la app y la dirección del navegador.
 *
 * Las vistas siguen eligiéndose con señales (`activeTab`, `tenantFilter`, `ownerTab`, `adminTab`), pero
 * cada combinación tiene una dirección propia. Así funcionan Atrás / Adelante, recargar la página y
 * compartir el enlace de una publicación (`/inmueble/:id`).
 */

export type AppTab =
  | 'explore' | 'catalog' | 'favorites' | 'room-detail' | 'sign-in'
  | 'my-bookings' | 'owner-panel' | 'admin-panel' | 'account';

/** `ALL` = resumen; `BOOKINGS` = todas las reservas; el resto filtra por estado o muestra visitas. */
export type TenantSection = 'ALL' | 'BOOKINGS' | 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'EXPLORE' | 'VISITS' | 'FAVORITES';
export type OwnerSection = 'requests' | 'properties' | 'stats' | 'explore' | 'visits';
export type AdminSection = 'crud' | 'pending' | 'reports' | 'explore' | 'wallets' | 'users';

export interface ViewState {
  tab: AppTab;
  tenant: TenantSection;
  owner: OwnerSection;
  admin: AdminSection;
  /** Publicación abierta en `/inmueble/:id`. */
  roomId: number | null;
}

/** Secciones por defecto de cada panel (las de su «Resumen»). */
export const DEFAULT_SECTIONS = { tenant: 'ALL', owner: 'properties', admin: 'crud' } as const;

const TENANT_PATHS: Record<TenantSection, string> = {
  ALL: '',
  BOOKINGS: 'reservas',
  CONFIRMED: 'reservas/confirmadas',
  PENDING: 'reservas/en-espera',
  REJECTED: 'reservas/rechazadas',
  VISITS: 'visitas',
  FAVORITES: 'favoritos',
  EXPLORE: 'explorar'
};

const OWNER_PATHS: Record<OwnerSection, string> = {
  properties: '',
  requests: 'solicitudes',
  stats: 'ingresos',
  visits: 'visitas',
  explore: 'explorar'
};

const ADMIN_PATHS: Record<AdminSection, string> = {
  crud: '',
  pending: 'moderacion',
  reports: 'reportes',
  wallets: 'billeteras',
  users: 'usuarios',
  explore: 'explorar'
};

const SIMPLE_TABS: Partial<Record<AppTab, string>> = {
  explore: '/',
  catalog: '/buscar',
  favorites: '/favoritos',
  'sign-in': '/ingresar',
  account: '/cuenta'
};

function join(base: string, section: string): string {
  return section ? `${base}/${section}` : base;
}

/** Dirección canónica de un estado de navegación. */
export function viewToUrl(state: ViewState): string {
  switch (state.tab) {
    case 'room-detail':
      return state.roomId ? `/inmueble/${state.roomId}` : '/buscar';
    case 'my-bookings':
      return join('/inquilino', TENANT_PATHS[state.tenant]);
    case 'owner-panel':
      return join('/propietario', OWNER_PATHS[state.owner]);
    case 'admin-panel':
      return join('/admin', ADMIN_PATHS[state.admin]);
    default:
      return SIMPLE_TABS[state.tab] ?? '/';
  }
}

function findSection<T extends string>(paths: Record<T, string>, section: string): T | null {
  const match = (Object.keys(paths) as T[]).find(key => paths[key] === section);
  return match ?? null;
}

/** Parte de una dirección que identifica la vista (sin consulta, fragmento ni barras sobrantes). */
function cleanPath(url: string): string {
  const path = url.split(/[?#]/)[0].replace(/\/+$/, '');
  return path.startsWith('/') ? path : `/${path}`;
}

/**
 * Estado que corresponde a una dirección, o `null` si la dirección no existe.
 * Solo devuelve la parte que la dirección determina; las secciones de los demás paneles no se tocan.
 */
export function urlToView(url: string): Partial<ViewState> & { tab: AppTab } | null {
  const path = cleanPath(url);
  if (path === '' || path === '/') return { tab: 'explore' };

  const simple = (Object.keys(SIMPLE_TABS) as AppTab[]).find(tab => SIMPLE_TABS[tab] === path);
  if (simple) return { tab: simple };

  const room = /^\/inmueble\/(\d+)$/.exec(path);
  if (room) return { tab: 'room-detail', roomId: Number(room[1]) };

  const [, root, ...rest] = path.split('/');
  const section = rest.join('/');
  if (root === 'inquilino') {
    const tenant = findSection(TENANT_PATHS, section);
    return tenant ? { tab: 'my-bookings', tenant } : null;
  }
  if (root === 'propietario') {
    const owner = findSection(OWNER_PATHS, section);
    return owner ? { tab: 'owner-panel', owner } : null;
  }
  if (root === 'admin') {
    const admin = findSection(ADMIN_PATHS, section);
    return admin ? { tab: 'admin-panel', admin } : null;
  }
  return null;
}
