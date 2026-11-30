import { Component, ElementRef, Inject, afterRenderEffect, computed, forwardRef, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { App } from '../../../app';
import { PanelMobileNavigationComponent, PanelRole } from '../../views/dashboard/panel-mobile-navigation.component';

@Component({
  selector: 'app-mobile-nav-drawer',
  standalone: true,
  imports: [CommonModule, PanelMobileNavigationComponent],
  templateUrl: './mobile-nav-drawer.component.html',
  styleUrls: ['./mobile-nav-drawer.component.css']
})
export class MobileNavDrawerComponent {
  readonly drawer = viewChild<ElementRef<HTMLElement>>('drawer');
  readonly panelRole = computed<PanelRole>(() => this.app.auth.isAdmin() ? 'admin' : this.app.auth.isOwner() ? 'owner' : 'tenant');
  constructor(@Inject(forwardRef(() => App)) public app: App) {
    afterRenderEffect(() => this.drawer()?.nativeElement.querySelector<HTMLButtonElement>('.mobile-drawer-close')?.focus({ preventScroll: true }));
  }
  close(): void {
    this.app.closeMobileMenu();
    document.querySelector<HTMLButtonElement>('button[aria-label="Menú de navegación"]')?.focus({ preventScroll: true });
  }
  trapFocus(event: Event): void {
    if (!(event instanceof KeyboardEvent)) return;
    const buttons = this.drawer()?.nativeElement.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
    if (!buttons?.length) return;
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
}
