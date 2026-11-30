import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type { LatLng, LayerGroup, Map as LeafletMap, Marker } from 'leaflet';
import { ABANCAY_CENTER, Coordinates } from '../../../core/abancay-location';

export interface MapListing {
  id: number;
  title: string;
  price: string;
  point: Coordinates;
}

const position = ({ latitude, longitude }: Coordinates): [number, number] => [latitude, longitude];
const coordinates = ({ lat, lng }: LatLng): Coordinates => ({ latitude: lat, longitude: lng });

@Component({
  selector: 'app-leaflet-map',
  template: `
    <div #canvas class="leaflet-canvas" [class.is-picker]="editable()" role="region" [attr.aria-label]="label()"></div>
    @if (failed()) { <p class="map-message" role="status">No pudimos cargar el mapa.</p> }
    @else if (!ready()) { <p class="map-message" aria-hidden="true">Cargando mapa…</p> }
    @else if (tilesUnavailable()) { <p class="map-message map-message--tiles" role="status">El fondo del mapa no está disponible.</p> }
  `,
  styleUrl: './leaflet-map.component.css'
})
export class LeafletMapComponent {
  readonly center = input(ABANCAY_CENTER);
  readonly point = input<Coordinates | null>(null);
  readonly listings = input<readonly MapListing[]>([]);
  readonly editable = input(false);
  readonly label = input('Mapa de inmuebles en Abancay');
  readonly pointChange = output<Coordinates>();
  readonly listingSelected = output<number>();
  readonly ready = signal(false);
  readonly failed = signal(false);
  readonly tilesUnavailable = signal(false);
  private readonly canvas = viewChild.required<ElementRef<HTMLDivElement>>('canvas');
  private readonly destroyRef = inject(DestroyRef);
  private map?: LeafletMap;
  private centerKey = '';
  private marker?: Marker;
  private markers?: LayerGroup;
  private leaflet?: typeof import('leaflet');

  constructor() {
    afterNextRender(() => void this.initialize());

    effect(() => {
      if (!this.ready() || !this.editable()) return;
      const { latitude, longitude } = this.center();
      const key = position({ latitude, longitude }).join(',');
      if (key === this.centerKey) return;
      this.centerKey = key;
      this.map?.setView([latitude, longitude], 16, { animate: false });
    });

    effect(() => {
      if (!this.ready() || !this.editable()) return;
      this.renderPoint(this.point());
    });

    effect(() => {
      if (!this.ready() || this.editable()) return;
      this.renderListings(this.listings());
    });
  }

  focusPoint(point: Coordinates): void {
    this.map?.setView(position(point), 17, { animate: false });
  }

  chooseCenter(): void {
    if (this.map) this.pointChange.emit(coordinates(this.map.getCenter().wrap()));
  }

  private async initialize(): Promise<void> {
    try {
      this.leaflet = await import('leaflet/dist/leaflet-src.esm.js');
    } catch {
      if (!this.destroyRef.destroyed) this.failed.set(true);
      return;
    }
    if (this.destroyRef.destroyed) return;

    const leaflet = this.leaflet;
    const canvas = this.canvas().nativeElement;
    const touch = matchMedia('(pointer: coarse)').matches;
    this.centerKey = position(this.center()).join(',');
    const initialPoint = this.point();
    const map = leaflet.map(canvas, {
      dragging: !touch,
      scrollWheelZoom: false,
      touchZoom: false,
      doubleClickZoom: !this.editable(),
      tapHold: false,
      zoomControl: false
    }).setView(position(initialPoint ?? this.center()), initialPoint ? 17 : this.editable() ? 16 : 14);
    this.map = map;
    map.attributionControl.setPrefix(false);
    leaflet.control.zoom({ zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
    leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).on('tileerror', () => this.tilesUnavailable.set(true))
      .on('tileload', () => this.tilesUnavailable.set(false))
      .addTo(map);
    if (this.editable()) {
      map.on('click', ({ latlng }) => this.pointChange.emit(coordinates(latlng.wrap())));
    } else {
      this.markers = leaflet.layerGroup().addTo(map);
    }
    const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resize.observe(canvas);
    const frame = requestAnimationFrame(() => map.invalidateSize({ pan: false }));
    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      map.remove();
    });
    this.ready.set(true);
  }

  private renderPoint(point: Coordinates | null): void {
    if (!this.map || !this.leaflet) return;
    if (!point) {
      this.marker?.remove();
      this.marker = undefined;
      return;
    }
    if (this.marker) {
      this.marker.setLatLng(position(point));
      return;
    }
    this.marker = this.leaflet.marker(position(point), {
      draggable: true,
      title: 'Ubicación del inmueble',
      icon: this.leaflet.divIcon({ className: 'roomigo-map-dot', iconSize: [32, 32], iconAnchor: [16, 16] })
    }).addTo(this.map);
    this.marker.on('dragend', () => {
      if (this.marker) this.pointChange.emit(coordinates(this.marker.getLatLng().wrap()));
    });
  }

  private renderListings(listings: readonly MapListing[]): void {
    if (!this.leaflet || !this.map || !this.markers) return;
    this.markers.clearLayers();
    const groups = new Map<string, MapListing[]>();
    for (const listing of listings) {
      const key = position(listing.point).join(',');
      const group = groups.get(key);
      if (group) group.push(listing);
      else groups.set(key, [listing]);
    }
    for (const group of groups.values()) {
      const first = group[0];
      const label = group.length > 1 ? first.price + ' · +' + (group.length - 1) : first.price;
      const icon = document.createElement('span');
      icon.textContent = label;
      const marker = this.leaflet.marker(position(first.point), {
        title: group.length > 1 ? group.length + ' inmuebles en este punto' : first.title + ' · ' + first.price,
        icon: this.leaflet.divIcon({ className: 'roomigo-map-price', html: icon, iconSize: [0, 0] })
      }).addTo(this.markers);
      const links = document.createElement('div');
      links.className = 'roomigo-map-links';
      for (const listing of group) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = listing.title + ' · ' + listing.price;
        button.addEventListener('click', () => this.listingSelected.emit(listing.id));
        links.append(button);
      }
      marker.bindPopup(links);
    }
    if (listings.length) {
      this.map.fitBounds(listings.map(listing => position(listing.point)), { maxZoom: 16, padding: [36, 36], animate: false });
    }
  }
}
