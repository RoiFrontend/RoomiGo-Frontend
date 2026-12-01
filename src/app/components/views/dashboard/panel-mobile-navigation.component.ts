import { Component, Inject, Injectable, forwardRef, input, signal } from '@angular/core';
import { App } from '../../../app';

export type PanelRole = 'tenant' | 'owner' | 'admin';
type Destination = 'summary' | 'properties' | 'bookings' | 'visits' | 'favorites' | 'requests' | 'stats' | 'users' | 'pending' | 'reports' | 'wallets';
interface PanelLink { id: Destination; label: string; icon: string; count?: number; }

/** Presentation-only anchors: summary and inventory use the same existing route. */
@Injectable({ providedIn: 'root' })
export class PanelMobilePosition {
  readonly owner = signal<'summary' | 'properties'>('summary');
  readonly admin = signal<'summary' | 'properties'>('summary');
}

@Component({
  selector: 'app-panel-mobile-navigation',
  standalone: true,
  templateUrl: './panel-mobile-navigation.component.html',
  styleUrl: './panel-mobile-navigation.component.css'
})
export class PanelMobileNavigationComponent {
  readonly role = input.required<PanelRole>();
  readonly variant = input<'tabs' | 'drawer'>('tabs');
  constructor(@Inject(forwardRef(() => App)) public app: App, public position: PanelMobilePosition) {}

  get links(): PanelLink[] {
    const summary: PanelLink = { id: 'summary', label: 'Resumen', icon: 'fa-table-cells-large' };
    if (this.role() === 'tenant') return [summary,
      { id: 'bookings', label: 'Mi vivienda y reservas', icon: 'fa-house', count: this.app.tenantBookings().length },
      { id: 'visits', label: 'Mis visitas', icon: 'fa-calendar', count: this.app.tenantVisits().length },
      { id: 'favorites', label: 'Favoritos', icon: 'fa-heart', count: this.app.favorites.count() }];
    if (this.role() === 'owner') return [summary,
      { id: 'properties', label: 'Mis inmuebles', icon: 'fa-house', count: this.app.myProperties().length },
      { id: 'requests', label: 'Solicitudes', icon: 'fa-clipboard', count: this.app.getOwnerStatusCount('PENDING') },
      { id: 'visits', label: 'Visitas', icon: 'fa-calendar', count: this.app.pendingVisitCount() },
      { id: 'stats', label: 'Ingresos', icon: 'fa-chart-line' }];
    return [summary,
      { id: 'users', label: 'Usuarios', icon: 'fa-users', count: this.app.adminUsers().length },
      { id: 'properties', label: 'Inmuebles', icon: 'fa-building', count: this.app.adminAllRooms().length },
      { id: 'pending', label: 'Verificaciones', icon: 'fa-shield-halved', count: this.app.pendingRooms().length },
      { id: 'reports', label: 'Reportes', icon: 'fa-chart-line' },
      { id: 'wallets', label: 'Billeteras QR', icon: 'fa-qrcode' }];
  }

  active(id: Destination): boolean {
    if (this.role() === 'tenant') {
      if (this.app.activeTab() !== 'my-bookings') return false;
      if (id === 'favorites') return this.app.tenantFilter() === 'FAVORITES';
      if (id === 'summary') return this.app.tenantFilter() === 'ALL';
      if (id === 'visits') return this.app.tenantFilter() === 'VISITS';
      return id === 'bookings' && ['BOOKINGS', 'CONFIRMED', 'PENDING', 'REJECTED'].includes(this.app.tenantFilter());
    }
    if (this.role() === 'owner') {
      if (this.app.activeTab() !== 'owner-panel') return false;
      if (id === 'summary' || id === 'properties') return this.app.ownerTab() === 'properties' && this.position.owner() === id;
      return this.app.ownerTab() === id;
    }
    if (this.app.activeTab() !== 'admin-panel') return false;
    if (id === 'summary' || id === 'properties') return this.app.adminTab() === 'crud' && this.position.admin() === id;
    return this.app.adminTab() === id;
  }

  navigate(id: Destination, event: MouseEvent): void {
    const keyboard = event.detail === 0;
    const trigger = event.currentTarget as HTMLElement | null;
    let anchor = '.rg-dashboard-overview__header';
    if (id === 'favorites' && this.role() === 'tenant') {
      anchor = '.rg-favorites';
      this.app.openTenantSection('FAVORITES');
    }
    else if (this.role() === 'tenant') {
      this.app.openTenantSection(id === 'summary' ? 'ALL' : id === 'visits' ? 'VISITS' : 'BOOKINGS');
    } else if (this.role() === 'owner') {
      if (id === 'summary' || id === 'properties') {
        this.position.owner.set(id);
        this.app.ownerTab.set('properties');
        if (id === 'properties') anchor = '#inventory-title';
      } else if (id === 'requests' || id === 'stats' || id === 'visits') this.app.ownerTab.set(id);
      this.app.switchTab('owner-panel');
      if (id === 'visits') this.app.loadVisits();
    } else {
      if (id === 'summary' || id === 'properties') {
        this.position.admin.set(id);
        this.app.adminTab.set('crud');
        if (id === 'summary') this.app.adminFilterStatus = 'ALL';
        else anchor = '.admin-crud-block';
      } else if (id === 'users' || id === 'pending' || id === 'reports' || id === 'wallets') this.app.adminTab.set(id);
      this.app.switchTab('admin-panel');
      if (id === 'users') this.app.loadAdminUsers();
    }
    this.app.closeMobileMenu();
    // Wait for Angular's conditional view; never animate keyboard navigation.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (this.variant() === 'tabs') trigger?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      document.querySelector(anchor)?.scrollIntoView({ block: 'start', behavior: keyboard || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }));
  }
}
