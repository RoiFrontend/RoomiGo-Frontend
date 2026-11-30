import { ChangeDetectorRef, Component, Inject, OnInit, computed, forwardRef, input, signal } from '@angular/core';
import { App } from '../../../../app';
import { RoomixApiService } from '../../../../core/roomix-api.service';
import { MAX_PHOTOS, PHOTO_CATEGORY_OPTIONS, REQUIRED_PHOTO_CATEGORIES, compressImage, photoCategoryLabel } from '../../../../core/listings';
import { PhotoCategory, Room, RoomPhoto } from '../../../../core/models';

/**
 * Fotos de una publicación al editarla: cambiar la categoría, elegir la portada, quitar y agregar.
 * Mientras no se toque nada, `app.ownerEditPhotos` queda en null y el backend conserva las fotos actuales
 * (las publicaciones antiguas sin fotos categorizadas no se bloquean).
 */
@Component({
  selector: 'app-edit-room-photos',
  standalone: true,
  templateUrl: './edit-room-photos.component.html',
  styleUrl: './edit-room-photos.component.css'
})
export class EditRoomPhotosComponent implements OnInit {
  readonly room = input.required<Room>();
  readonly options = PHOTO_CATEGORY_OPTIONS;
  readonly maxPhotos = MAX_PHOTOS;

  readonly photos = signal<RoomPhoto[]>([]);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly processing = signal(0);
  private original = '[]';

  /** Espacios obligatorios que todavía no tienen foto. */
  readonly missing = computed(() => REQUIRED_PHOTO_CATEGORIES
    .filter(category => !this.photos().some(photo => photo.category === category))
    .map(category => photoCategoryLabel(category).toLowerCase()));

  readonly changed = computed(() => JSON.stringify(this.photos()) !== this.original);

  constructor(
    @Inject(forwardRef(() => App)) public app: App,
    private api: RoomixApiService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const room = this.room();
    this.app.ownerEditPhotos = null;
    this.app.ownerEditPhotosProcessing = 0;
    // Los listados no traen la galería: se pide el detalle de la publicación.
    this.api.getRoomById(room.id).subscribe({
      next: res => {
        // getRoomById devuelve datos simulados si falla: solo vale la misma publicación.
        if (res.success && res.data?.id === room.id) {
          const detail = res.data;
          const list: RoomPhoto[] = detail.photos?.length
            ? detail.photos.map(p => ({ url: p.url, category: p.category ?? 'OTHER' }))
            : detail.mainImageUrl ? [{ url: detail.mainImageUrl, category: 'OTHER' }] : [];
          this.photos.set(list);
          this.original = JSON.stringify(list);
        } else {
          this.loadFailed.set(true);
        }
        this.loading.set(false);
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
        this.cdr.markForCheck();
      }
    });
  }

  categoryLabel(category: PhotoCategory): string {
    return photoCategoryLabel(category);
  }

  setCategory(index: number, category: PhotoCategory): void {
    this.update(list => list.map((photo, i) => (i === index ? { ...photo, category } : photo)));
  }

  makeCover(index: number): void {
    this.update(list => [list[index], ...list.filter((_, i) => i !== index)]);
  }

  remove(index: number): void {
    this.update(list => list.filter((_, i) => i !== index));
  }

  onAdd(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    input.value = '';
    const slots = MAX_PHOTOS - this.photos().length - this.processing();
    if (slots <= 0) {
      this.app.showToast(`Ya tienes el máximo de ${MAX_PHOTOS} fotos`, 'info');
      return;
    }
    if (files.length > slots) {
      this.app.showToast(`Solo se agregarán ${slots} ${slots === 1 ? 'foto' : 'fotos'} más (máximo ${MAX_PHOTOS})`, 'info');
    }
    for (const file of files.slice(0, slots)) {
      this.setProcessing(1);
      compressImage(file)
        .then(url => this.update(list => [...list, { url, category: this.suggestCategory(list) }]))
        .catch(() => this.app.showToast(`No se pudo leer «${file.name}». Prueba con otra foto (JPG o PNG).`, 'error'))
        .finally(() => { this.setProcessing(-1); this.cdr.markForCheck(); });
    }
  }

  /** La foto nueva ocupa el primer espacio obligatorio que falte; si no falta ninguno, «Sala o cocina». */
  private suggestCategory(list: RoomPhoto[]): PhotoCategory {
    return REQUIRED_PHOTO_CATEGORIES.find(category => !list.some(photo => photo.category === category)) ?? 'LIVING_KITCHEN';
  }

  private update(change: (list: RoomPhoto[]) => RoomPhoto[]): void {
    this.photos.set(change(this.photos()));
    this.app.ownerEditPhotos = this.changed() ? this.photos() : null;
  }

  private setProcessing(delta: number): void {
    this.processing.update(n => n + delta);
    this.app.ownerEditPhotosProcessing = this.processing();
  }
}
