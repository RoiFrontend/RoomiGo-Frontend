import { Component, ElementRef, HostListener, Inject, computed, forwardRef, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ADMIN_SECTIONS, OWNER_SECTIONS, PANELS, TENANT_SECTIONS } from '../../../core/panel-navigation';
import { DEFAULT_SECTIONS } from '../../../core/view-url';
import { App } from '../../../app';
import { NotificationBellComponent } from '../notification-bell/notification-bell.component';
import { SEASONAL_THEME } from '../../../seasonal-theme';
import { ChristmasFlightComponent } from './christmas-flight.component';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, NotificationBellComponent, ChristmasFlightComponent],
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.css', './navbar-styles-1.css']
})
export class NavbarComponent {
  readonly christmas = SEASONAL_THEME.christmas;
  private readonly profileMenu = viewChild<ElementRef<HTMLElement>>('profileMenu');
  private readonly profileTrigger = viewChild<ElementRef<HTMLButtonElement>>('profileTrigger');
  readonly currentPanel = computed(() => Object.values(PANELS).find(panel => panel.tab === this.app.activeTab()));
  readonly accountPanel = computed(() => {
    if (this.app.auth.isTenant()) return PANELS.tenant;
    if (this.app.auth.isOwner()) return PANELS.owner;
    if (this.app.auth.isAdmin()) return PANELS.admin;
    return undefined;
  });

  readonly sectionTitle = computed(() => {
    switch (this.app.activeTab()) {
      case 'my-bookings': return TENANT_SECTIONS[this.app.tenantFilter()];
      case 'owner-panel': return OWNER_SECTIONS[this.app.ownerTab()];
      case 'admin-panel': return ADMIN_SECTIONS[this.app.adminTab()];
      default: return '';
    }
  });

  readonly profileMenuOpen = signal(false);

  constructor(@Inject(forwardRef(() => App)) public app: App) {}

  goHome(event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    this.app.switchTab('explore');
  }

  toggleProfileMenu(): void {
    this.profileMenuOpen.update(open => !open);
  }

  closeProfileMenu(): void {
    this.profileMenuOpen.set(false);
  }

  openPanel(): void {
    const panel = this.accountPanel();
    if (!panel) return;
    if (this.profileMenuOpen()) this.profileTrigger()?.nativeElement.focus();
    this.closeProfileMenu();
    switch (panel.tab) {
      case 'my-bookings':
        this.app.openTenantSection(DEFAULT_SECTIONS.tenant);
        break;
      case 'owner-panel':
        this.app.ownerTab.set(DEFAULT_SECTIONS.owner);
        this.app.switchTab(panel.tab);
        break;
      case 'admin-panel':
        this.app.adminTab.set(DEFAULT_SECTIONS.admin);
        this.app.switchTab(panel.tab);
        break;
    }
  }

  openProfile(): void {
    this.closeProfileMenu();
    this.app.openAccountPage();
  }

  openSettings(): void {
    this.closeProfileMenu();
    this.app.openSettingsModal();
  }

  logout(): void {
    this.closeProfileMenu();
    this.app.logout();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.profileMenuOpen() && !this.profileMenu()?.nativeElement.contains(event.target as Node)) {
      this.closeProfileMenu();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (!this.profileMenuOpen()) return;
    this.closeProfileMenu();
    this.profileTrigger()?.nativeElement.focus();
  }
}
