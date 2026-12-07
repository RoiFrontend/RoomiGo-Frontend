import { AdminSection, AppTab, OwnerSection, TenantSection } from './view-url';

export const PANELS = {
  tenant: { role: 'Inquilino', title: 'Panel de inquilino', shortcut: 'Mi panel', tab: 'my-bookings' },
  owner: { role: 'Propietario', title: 'Panel de propietario', shortcut: 'Panel propietario', tab: 'owner-panel' },
  admin: { role: 'Administrador', title: 'Panel de administrador', shortcut: 'Admin', tab: 'admin-panel' }
} as const satisfies Record<string, { role: string; title: string; shortcut: string; tab: AppTab }>;

export const TENANT_SECTIONS: Record<TenantSection, string> = {
  ALL: 'Resumen', BOOKINGS: 'Mi vivienda y reservas', VISITS: 'Mis visitas', FAVORITES: 'Favoritos',
  CONFIRMED: 'Confirmadas', PENDING: 'En espera', REJECTED: 'Rechazadas', EXPLORE: 'Explorar inmuebles'
};
export const OWNER_SECTIONS: Record<OwnerSection, string> = {
  properties: 'Resumen', requests: 'Solicitudes', stats: 'Ingresos', visits: 'Visitas', explore: 'Explorar inmuebles'
};
export const ADMIN_SECTIONS: Record<AdminSection, string> = {
  crud: 'Resumen', pending: 'Verificación y moderación', reports: 'Reportes',
  wallets: 'Billeteras QR', users: 'Usuarios', explore: 'Explorar inmuebles'
};
