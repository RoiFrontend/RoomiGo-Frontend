import { Component, Inject, forwardRef, input } from '@angular/core';
import { ADMIN_SECTIONS, OWNER_SECTIONS, PANELS, TENANT_SECTIONS } from '../../../core/panel-navigation';
import { App } from '../../../app';
import { PanelMobileNavigationComponent } from './panel-mobile-navigation.component';

type PanelRole = 'tenant' | 'owner' | 'admin';

@Component({
  selector: 'app-dashboard-sidebar',
  standalone: true,
  imports: [PanelMobileNavigationComponent],
  templateUrl: './dashboard-sidebar.component.html',
  styleUrl: './dashboard-sidebar.component.css',
  host: { style: 'display: contents' }
})
export class DashboardSidebarComponent {
  readonly role = input.required<PanelRole>();
  readonly panels = PANELS;
  readonly tenantSections = TENANT_SECTIONS;
  readonly ownerSections = OWNER_SECTIONS;
  readonly adminSections = ADMIN_SECTIONS;
  readonly bookingFilters = ['CONFIRMED', 'PENDING', 'REJECTED'] as const;

  constructor(@Inject(forwardRef(() => App)) public app: App) {}

  overview(): void {
    if (this.role() === 'tenant') this.app.tenantFilter.set('ALL');
    if (this.role() === 'owner') this.app.ownerTab.set('properties');
    if (this.role() === 'admin') {
      this.app.adminFilterStatus = 'ALL';
      this.app.adminTab.set('crud');
    }
  }
}
