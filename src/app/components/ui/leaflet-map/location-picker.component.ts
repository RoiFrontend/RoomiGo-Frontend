import { Component, DestroyRef, inject, input, output, signal, viewChild } from '@angular/core';
import { ABANCAY_CENTER, coordinatesOf, Coordinates } from '../../../core/abancay-location';
import { LeafletMapComponent } from './leaflet-map.component';

@Component({
  selector: 'app-location-picker',
  imports: [LeafletMapComponent],
  template: `
    <section class="location-picker" [attr.aria-labelledby]="labelId()">
      <div class="location-header">
        <h3 [id]="labelId()">Ubicación exacta en el mapa</h3>
        <button type="button" class="location-action" [disabled]="locating()" [attr.aria-busy]="locating()" (click)="locate()">
          <i class="fa-solid" [class.fa-spinner]="locating()" [class.fa-spin]="locating()" [class.fa-location-crosshairs]="!locating()" aria-hidden="true"></i>
          {{ locating() ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual (GPS)' }}
        </button>
      </div>
      <app-leaflet-map [editable]="true" [center]="center()" [point]="point()" label="Mapa para marcar el inmueble"
        (pointChange)="select($event)"></app-leaflet-map>
      <div class="location-footer">
        <p role="status" [class.is-set]="point()">
          @if (point()) {
            <i class="fa-solid fa-check" aria-hidden="true"></i> Ubicación exacta fijada
          } @else {
            Toca el mapa o usa el GPS para marcar tu inmueble.
          }
        </p>
        @if (map()?.ready()) {
          <button type="button" class="location-center location-action" (click)="map()?.chooseCenter()">Fijar el centro del mapa</button>
        }
      </div>
      @if (locationError()) { <p class="location-error" role="status">{{ locationError() }}</p> }
      @if (shared()) { <p class="location-note">El punto se aplica a las publicaciones de este inmueble.</p> }
    </section>
  `,
  styleUrl: './location-picker.component.css'
})
export class LocationPickerComponent {
  readonly labelId = input.required<string>();
  readonly center = input(ABANCAY_CENTER);
  readonly point = input<Coordinates | null>(null);
  readonly shared = input(false);
  readonly pointChange = output<Coordinates>();
  readonly locating = signal(false);
  readonly locationError = signal('');
  readonly map = viewChild(LeafletMapComponent);
  private readonly destroyRef = inject(DestroyRef);
  private requestId = 0;

  select(point: Coordinates): void {
    this.cancelLocation();
    this.pointChange.emit(point);
  }

  cancelLocation(): void {
    this.requestId++;
    this.locating.set(false);
    this.locationError.set('');
  }

  locate(): void {
    if (!navigator.geolocation) {
      this.locationError.set('El GPS no está disponible. Toca el mapa para marcar la ubicación.');
      return;
    }
    this.cancelLocation();
    const id = this.requestId;
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (this.destroyRef.destroyed || id !== this.requestId) return;
      const point = coordinatesOf(coords);
      if (point) {
        this.select(point);
        this.map()?.focusPoint(point);
      } else {
        this.locating.set(false);
        this.locationError.set('No se pudo obtener una ubicación válida. Toca el mapa para marcarla.');
      }
    }, error => {
      if (this.destroyRef.destroyed || id !== this.requestId) return;
      this.locating.set(false);
      const reason = error.code === 1 ? 'El permiso de ubicación está desactivado.'
        : error.code === 3 ? 'El GPS tardó demasiado.'
        : 'El dispositivo no pudo detectar la ubicación.';
      this.locationError.set(reason + ' Toca el mapa o mueve el pin manualmente.');
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  }
}
