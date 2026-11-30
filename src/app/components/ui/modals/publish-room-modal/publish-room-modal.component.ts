import { Component, Inject, forwardRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { coordinatesOf, zoneCenter } from '../../../../core/abancay-location';
import { LocationPickerComponent } from '../../leaflet-map/location-picker.component';
import { App } from '../../../../app';

@Component({
  selector: 'app-publish-room-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LocationPickerComponent],
  templateUrl: './publish-room-modal.component.html',
  styleUrls: ['./publish-room-modal.component.css']
})
export class PublishRoomModalComponent {
  readonly coordinatesOf = coordinatesOf;
  readonly zoneCenter = zoneCenter;

  propertyCenter(property: { district?: string; address: string }) {
    return zoneCenter(property.district || property.address?.match(/\(([^()]+)\)$/)?.[1]);
  }

  constructor(@Inject(forwardRef(() => App)) public app: App) {}
}
