import { Component, HostListener, Inject, forwardRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { App } from '../../../../app';
import { PhotoCategory, Room } from '../../../../core/models';

interface GalleryPhoto {
  url: string;
  category: PhotoCategory | null;
}

@Component({
  selector: 'app-room-detail-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './room-detail-modal.component.html',
  styleUrls: ['./room-detail-modal.component.css']
})
export class RoomDetailModalComponent {
  private activeRoomId: number | null = null;
  private activeIndex = 0;

  constructor(@Inject(forwardRef(() => App)) public app: App) {}

  gallery(room: Room): GalleryPhoto[] {
    if (room.photos?.length) return room.photos;
    return room.mainImageUrl ? [{ url: room.mainImageUrl, category: null }] : [];
  }

  currentIndex(room: Room): number {
    if (this.activeRoomId !== room.id) {
      this.activeRoomId = room.id;
      this.activeIndex = 0;
    }
    return Math.min(this.activeIndex, Math.max(this.gallery(room).length - 1, 0));
  }

  selectPhoto(room: Room, index: number, galleryElement?: HTMLElement): void {
    this.activeRoomId = room.id;
    this.activeIndex = index;
    this.scrollToPhoto(index, galleryElement);
  }

  step(room: Room, delta: number, galleryElement?: HTMLElement): void {
    const total = this.gallery(room).length;
    if (total < 2) return;
    this.selectPhoto(room, (this.currentIndex(room) + delta + total) % total, galleryElement);
  }

  onGalleryScroll(event: Event): void {
    const element = event.currentTarget as HTMLElement;
    if (!element.clientWidth) return;
    this.activeIndex = Math.max(0, Math.min(Math.round(element.scrollLeft / element.clientWidth), element.children.length - 1));
  }

  photoLabel(photo: GalleryPhoto): string {
    return photo.category ? this.app.photoCategoryLabel(photo.category) : 'Vista del inmueble';
  }

  statusClass(status: string): string {
    return `detail-status--${status.toLowerCase().replaceAll('_', '-')}`;
  }

  private scrollToPhoto(index: number, galleryElement?: HTMLElement): void {
    galleryElement?.scrollTo({ left: index * galleryElement.clientWidth, behavior: 'smooth' });
  }

  onDialogKeydown(event: KeyboardEvent, room: Room, galleryElement: HTMLElement): void {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      this.step(room, event.key === 'ArrowRight' ? 1 : -1, galleryElement);
    }
  }

  @HostListener('document:keydown.escape')
  closeOnEscape(): void {
    if (this.app.showDetailModal()) this.app.closeRoomDetails();
  }
}
