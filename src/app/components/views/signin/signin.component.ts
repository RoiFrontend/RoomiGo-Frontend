import { Component, Inject, forwardRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GoogleButtonComponent } from '../../ui/google-button/google-button.component';
import { App } from '../../../app';

@Component({
  selector: 'app-signin',
  standalone: true,
  imports: [CommonModule, FormsModule, GoogleButtonComponent],
  templateUrl: './signin.component.html',
  styleUrls: ['./signin.component.css', './signin-styles-1.css']
})
export class SignInComponent {
  constructor(@Inject(forwardRef(() => App)) public app: App) {}
}
