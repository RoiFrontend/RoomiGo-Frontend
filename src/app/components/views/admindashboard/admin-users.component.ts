import { Component, Inject, forwardRef, ViewEncapsulation } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { App } from '../../../app';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-users.component.html',
  styleUrl: './admin-users.component.css',
  encapsulation: ViewEncapsulation.None
})
export class AdminUsersComponent {
  constructor(@Inject(forwardRef(() => App)) public app: App) {}
}
