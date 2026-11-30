import { Component, Inject, forwardRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { coordinatesOf } from '../../../../core/abancay-location';
import { LocationPickerComponent } from '../../leaflet-map/location-picker.component';
import { App } from '../../../../app';
import { EditRoomPhotosComponent } from './edit-room-photos.component';

@Component({
  selector: 'app-owner-edit-room-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LocationPickerComponent, EditRoomPhotosComponent],
  templateUrl: './owner-edit-room-modal.component.html',
  styleUrls: []
})
export class OwnerEditRoomModalComponent {
  readonly coordinatesOf = coordinatesOf;

  constructor(@Inject(forwardRef(() => App)) public app: App) {}
}
