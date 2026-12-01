import { AuthSocialComponent } from './auth-social.component';
import { AuthRegisterComponent } from './auth-register.component';
import { Component, ElementRef, Inject, ViewEncapsulation, afterRenderEffect, forwardRef, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { App } from '../../../../app';

@Component({
  selector: 'app-auth-modal',
  standalone: true,
  imports: [AuthSocialComponent, AuthRegisterComponent, CommonModule, FormsModule],
  templateUrl: './auth-modal.component.html',
  styleUrl: './auth-modal.component.css',
  encapsulation: ViewEncapsulation.None
})
export class AuthModalComponent {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('authDialog');

  constructor(@Inject(forwardRef(() => App)) public app: App) {
    afterRenderEffect(onCleanup => {
      const dialog = this.dialog().nativeElement;
      if (!this.app.showAuthModal()) {
        dialog.close();
        return;
      }

      if (!dialog.open) {
        dialog.scrollTop = 0;
        dialog.showModal();
      }
      const viewport = window.visualViewport;
      if (!viewport) return;

      const updateViewport = () => {
        const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
        dialog.style.setProperty('--auth-visible-height', `${viewport.height}px`);
        dialog.style.setProperty('--auth-viewport-bottom', `${bottom}px`);
        dialog.classList.toggle('auth-keyboard-open', viewport.scale === 1 && window.innerHeight - viewport.height > 120);
      };

      updateViewport();
      viewport.addEventListener('resize', updateViewport);
      viewport.addEventListener('scroll', updateViewport);
      onCleanup(() => {
        viewport.removeEventListener('resize', updateViewport);
        viewport.removeEventListener('scroll', updateViewport);
      });
    });

    afterRenderEffect(() => {
      this.app.authMode();
      if (!this.app.showAuthModal()) return;

      const dialog = this.dialog().nativeElement;
      dialog.scrollTop = 0;
      if (dialog.open && !dialog.contains(document.activeElement)) {
        dialog.querySelector<HTMLElement>('#roomigo-auth-title')?.focus({ preventScroll: true });
      }
    });
  }
}
