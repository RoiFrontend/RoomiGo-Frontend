import { Component, Inject, forwardRef, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { App } from '../../../app';
import { FavoritesService } from '../../../core/favorites.service';

@Component({
  selector: 'app-favorites',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './favorites.component.html',
  styleUrl: './favorites.component.css',
  host: { '[class.panel-embedded]': 'embedded()' }
})
export class FavoritesComponent {
  readonly embedded = input(false);
  constructor(
    @Inject(forwardRef(() => App)) public app: App,
    public favorites: FavoritesService
  ) {}
}
