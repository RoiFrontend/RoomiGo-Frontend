import { Coordinates } from './core/abancay-location';
import { AuthModalComponent } from './components/ui/modals/auth-modal/auth-modal.component';
import { LandingPageComponent } from './components/views/landingpage/landingpage.component';
import { TenantDashboardComponent } from './components/views/tenantdashboard/tenantdashboard.component';
import { OwnerDashboardComponent } from './components/views/ownerdashboard/ownerdashboard.component';
import { AdminDashboardComponent } from './components/views/admindashboard/admindashboard.component';
import { RoomCatalogComponent } from './components/views/roomcatalog/roomcatalog.component';
import { PropertyDetailComponent } from './components/views/property-detail/property-detail.component';
import { SignInComponent } from './components/views/signin/signin.component';
import { ToastComponent } from './shared/components/toast/toast.component';
import { NavbarComponent } from './components/layout/navbar/navbar.component';
import { MobileNavDrawerComponent } from './components/layout/mobile-nav-drawer/mobile-nav-drawer.component';
import { FooterComponent } from './components/layout/footer/footer.component';
import { RoomDetailModalComponent } from './components/ui/modals/room-detail-modal/room-detail-modal.component';
import { BookingModalComponent } from './components/ui/modals/booking-modal/booking-modal.component';
import { PublishRoomModalComponent } from './components/ui/modals/publish-room-modal/publish-room-modal.component';
import { ReviewModalComponent } from './components/ui/modals/review-modal/review-modal.component';
import { EditLocationModalComponent } from './components/ui/modals/edit-location-modal/edit-location-modal.component';
import { AdminEditRoomModalComponent } from './components/ui/modals/admin-edit-room-modal/admin-edit-room-modal.component';
import { AdminDeleteRoomModalComponent } from './components/ui/modals/admin-delete-room-modal/admin-delete-room-modal.component';
import { OwnerEditRoomModalComponent } from './components/ui/modals/owner-edit-room-modal/owner-edit-room-modal.component';
import { OwnerDeleteRoomModalComponent } from './components/ui/modals/owner-delete-room-modal/owner-delete-room-modal.component';
import { MpReceiptModalComponent } from './components/ui/modals/mp-receipt-modal/mp-receipt-modal.component';
import { AccountComponent } from './components/views/account/account.component';
import { SettingsModalComponent } from './components/ui/modals/settings-modal/settings-modal.component';
import { FavoritesComponent } from './components/views/favorites/favorites.component';
import { VisitModalComponent } from './components/ui/modals/visit-modal/visit-modal.component';
import { Component, OnInit, signal, computed, effect, untracked, ChangeDetectorRef, NgZone, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { apiErrorMessage } from './core/api-errors';
import { GoogleAuthService } from './core/google-auth.service';
import { passwordWeakness } from './core/password-rules';
import { AppTab, TenantSection, OwnerSection, AdminSection, ViewState, urlToView, viewToUrl } from './core/view-url';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RoomixApiService } from './core/roomix-api.service';
import { BOOKING_MAX_MONTHS, BOOKING_MIN_MONTHS, addMonthsIso, clampBookingMonths, tomorrowIsoDate } from './core/booking-dates';
import { AuthService } from './core/auth.service';
import { ThemeService } from './core/theme.service';
import { MercadoPagoService } from './core/mercado-pago.service';
import { FavoritesService } from './core/favorites.service';
import { AnalyticsService } from './core/analytics.service';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MapSectionComponent } from './components/ui/map-section/map-section.component';
import {
  MAX_PHOTOS,
  PHOTO_CATEGORY_OPTIONS,
  REQUIRED_PHOTO_CATEGORIES,
  ROOM_TYPE_OPTIONS,
  audienceLabel,
  compressImage,
  formatPen,
  isForSale,
  mainPrice,
  normalizeRoomType,
  operationLabel,
  photoCategoryLabel,
  roomTypeLabel,
  roomTypeOption
} from './core/listings';
import {
  Room,
  RoomFilter,
  RoomType,
  ListingOperation,
  PhotoCategory,
  RoomPhoto,
  VisitRequest,
  VisitRequestStatus,
  Property,
  Booking,
  Review,
  User,
  UserRole,
  AdminStats,
  PaymentStatusResult
} from './core/models';

interface AuthFieldErrors {
  firstName?: string;
  lastName?: string;
  role?: string;
  phone?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

import { ViewEncapsulation } from '@angular/core';
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ToastComponent,
    NavbarComponent,
    MobileNavDrawerComponent,
    LandingPageComponent,
    RoomCatalogComponent,
    PropertyDetailComponent,
    SignInComponent,
    TenantDashboardComponent,
    OwnerDashboardComponent,
    AdminDashboardComponent,
    RoomDetailModalComponent,
    BookingModalComponent,
    VisitModalComponent,
    PublishRoomModalComponent,
    ReviewModalComponent,
    EditLocationModalComponent,
    AdminEditRoomModalComponent,
    AdminDeleteRoomModalComponent,
    OwnerEditRoomModalComponent,
    OwnerDeleteRoomModalComponent,
    MpReceiptModalComponent,
    AccountComponent,
    SettingsModalComponent,
    FavoritesComponent,
    AuthModalComponent,
    FooterComponent
  ],
  templateUrl: './app.html',
  styleUrls: ['./app.css', './mobile-layout.css', './interface-system.css', './mobile-panel-layout.css'], encapsulation: ViewEncapsulation.None
})
export class App implements OnInit {
  // Navigation & View
  /** Acceso con Google: el botón aparece solo si el backend tiene GOOGLE_CLIENT_ID. */
  readonly googleAuth = inject(GoogleAuthService);
  readonly activeTab = signal<AppTab>('explore');
  /** Publicación abierta como página (`/inmueble/:id`); independiente de los modales que usan `selectedRoom`. */
  readonly detailRoomId = signal<number | null>(null);

  // Rooms State
  readonly rooms = signal<Room[]>([]);
  readonly loadingRooms = signal<boolean>(false);
  readonly selectedRoom = signal<Room | null>(null);
  readonly roomReviews = signal<Review[]>([]);

  // Search & Filter State (Orientado a la Provincia de Abancay, Región Apurímac)
  searchKeyword = '';
  selectedCity = '';
  selectedDistrict = '';
  selectedRoomType: RoomType | '' = '';
  /** Alquiler, venta o ambas (''). */
  selectedOperation: ListingOperation | '' = '';
  /** Máximo mensual (solo alquiler). */
  maxPrice: number = 1200;
  /** Precio máximo de venta (null = sin límite). */
  maxSalePrice: number | null = null;
  /** Mínimo de dormitorios (0 = cualquiera). */
  minBedrooms = 0;
  filterBathroom = false;
  filterWifi = false;
  filterPets = false;
  activeChip = 'all';

  // Modals Visibility
  readonly showAuthModal = signal<boolean>(false);
  authOtpCode = '';
  readonly authMode = signal<'register' | 'forgot' | 'verify'>('register');
  readonly showDetailModal = signal<boolean>(false);
  readonly showBookingModal = signal<boolean>(false);
  readonly showNewRoomModal = signal<boolean>(false);
  readonly showReviewModal = signal<boolean>(false);

  // Auth Form State
  authEmail = '';
  authEmailVerifiedByGoogle = false;
  authPassword = '';
  authConfirmPassword = '';
  readonly showAuthPassword = signal<boolean>(false);
  readonly showAuthConfirmPassword = signal<boolean>(false);
  authFirstName = '';
  authLastName = '';
  authPhone = '';
  authRole: UserRole | '' = '';
  authFieldErrors: AuthFieldErrors = {};
  authError = '';
  authSuccessMessage = '';
  authLoading = false;
  authRememberMe = false;

  // Password Recovery State
  authResetEmail = '';
  authResetCode = '';
  authNewPassword = '';
  authResetStep: 'REQUEST_CODE' | 'ENTER_NEW_PASSWORD' = 'REQUEST_CODE';
  authResetLoading = false;
  authResetSuccessMessage = '';

  // Booking Form State con Pasarela Integral de Mercado Pago (Perú)
  // Reserva por meses: el inquilino elige fecha de inicio + duración; la fecha de fin se calcula.
  bookingStartDate = '';
  bookingMonths = 1;
  readonly bookingMonthPresets = [1, 3, 6, 12];
  readonly bookingMinMonths = BOOKING_MIN_MONTHS;
  readonly bookingMaxMonths = BOOKING_MAX_MONTHS;
  bookingNotes = '';
  bookingSubmitting = false;

  // Billeteras Digitales Oficiales (Yape & Plin) configurables por Administrador
  readonly yapeQrImage = signal<string>(
    localStorage.getItem('roomix_yape_qr') || 'https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=YAPE_BCP_983456789_ROOMIX_ABANCAY'
  );
  readonly plinQrImage = signal<string>(
    localStorage.getItem('roomix_plin_qr') || 'https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=PLIN_INTERBANK_983456789_ROOMIX_ABANCAY'
  );
  readonly walletPhone = signal<string>(
    localStorage.getItem('roomix_wallet_phone') || '983 456 789'
  );
  readonly walletBeneficiary = signal<string>(
    localStorage.getItem('roomix_wallet_beneficiary') || 'RoomiGo Oficial'
  );

  // Pagos con Mercado Pago Checkout Pro: comprobante al volver de la pasarela
  readonly showMpSuccessReceipt = signal<boolean>(false);
  mpReceiptData: PaymentStatusResult | null = null;
  /** Checkout que se está creando ('booking-12' / 'room-5'); evita dobles clics. */
  payingTargetId: string | null = null;
  confirmingPayment = false;

  // Review Form State
  reviewRating = 5;
  reviewComment = '';
  reviewBookingId: number | null = null;
  reviewSubmitting = false;

  // Owner Panel State
  readonly myProperties = signal<Property[]>([]);
  readonly ownerRooms = signal<Room[]>([]);
  readonly ownerBookings = signal<Booking[]>([]);
  readonly tenantBookings = signal<Booking[]>([]);
  /** Pedidos de visita recibidos (propietario) y enviados (inquilino). */
  readonly ownerVisits = signal<VisitRequest[]>([]);
  readonly tenantVisits = signal<VisitRequest[]>([]);
  private updatingVisitId: number | null = null;

  // Visit Modal State (publicaciones en venta)
  readonly showVisitModal = signal<boolean>(false);
  visitRoom: Room | null = null;
  visitDate = '';
  visitTime = '';
  visitPhone = '';
  visitMessage = '';
  visitSubmitting = false;

  // Mobile Hamburger Menu State
  readonly mobileMenuOpen = signal<boolean>(false);

  // Tenant Panel Filter
  readonly tenantFilter = signal<TenantSection>('ALL');

  // Owner Panel Functional Tabs & Filters
  readonly ownerTab = signal<OwnerSection>('properties');
  readonly ownerBookingFilter = signal<'ALL' | 'PENDING' | 'CONFIRMED' | 'REJECTED'>('ALL');

  /** Reservas que se muestran en el resumen del inquilino; el resto está en «Mi vivienda y reservas». */
  static readonly TENANT_SUMMARY_BOOKINGS = 3;

  get filteredTenantBookings(): Booking[] {
    const filter = this.tenantFilter();
    const list = this.tenantBookings();
    if (filter === 'ALL' || filter === 'BOOKINGS') return list;
    return list.filter(b => b.status === filter);
  }

  /** Lista visible en la sección actual: el resumen solo muestra las más recientes. */
  get visibleTenantBookings(): Booking[] {
    const list = this.filteredTenantBookings;
    return this.tenantFilter() === 'ALL' ? list.slice(0, App.TENANT_SUMMARY_BOOKINGS) : list;
  }

  /** Título de la sección del panel del inquilino que lista reservas. */
  tenantSectionTitle(): string {
    switch (this.tenantFilter()) {
      case 'CONFIRMED': return 'Reservas confirmadas';
      case 'PENDING': return 'Reservas en espera';
      case 'REJECTED': return 'Reservas rechazadas';
      default: return 'Mi vivienda y reservas';
    }
  }

  /** Abre una sección del panel del inquilino (la dirección cambia con ella). */
  openTenantSection(section: TenantSection): void {
    this.tenantFilter.set(section);
    this.switchTab('my-bookings');
    if (section === 'VISITS') this.loadVisits();
  }

  getTenantConfirmedBookingTotal(): number {
    return this.tenantBookings()
      .filter(booking => booking.status === 'CONFIRMED')
      .reduce((total, booking) => total + booking.totalPrice, 0);
  }

  get filteredOwnerBookings(): Booking[] {
    const filter = this.ownerBookingFilter();
    const list = this.ownerBookings();
    if (filter === 'ALL') return list;
    return list.filter(b => b.status === filter);
  }

  getOwnerConfirmedBookingTotal(): number {
    return this.ownerBookings()
      .filter(booking => booking.status === 'CONFIRMED')
      .reduce((total, booking) => total + booking.totalPrice, 0);
  }

  getOwnerStatusCount(status: 'CONFIRMED' | 'PENDING' | 'REJECTED'): number {
    return this.ownerBookings().filter(b => b.status === status).length;
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update(v => !v);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  // Dashboard Offcanvas Drawer State (Menú de Hamburguesa para Paneles)
  readonly dashboardDrawerOpen = signal<boolean>(false);

  toggleDashboardDrawer(): void {
    this.dashboardDrawerOpen.update(v => !v);
  }

  closeDashboardDrawer(): void {
    this.dashboardDrawerOpen.set(false);
  }

  contactOwnerWhatsApp(phone?: string, roomTitle?: string): void {
    const raw = phone ? phone.replace(/[^0-9]/g, '') : '';
    if (!raw) {
      this.showToast('El propietario no ha registrado un teléfono de contacto.', 'error');
      return;
    }
    const num = raw.startsWith('51') ? raw : '51' + raw;
    const msg = encodeURIComponent(`Hola, te contacto desde RoomiGo respecto a mi reserva confirmada de la habitación: ${roomTitle || 'en Abancay'}.`);
    window.open(`https://wa.me/${num}?text=${msg}`, '_blank');
  }

  contactTenantWhatsApp(phone?: string, tenantName?: string, roomTitle?: string): void {
    const raw = phone ? phone.replace(/[^0-9]/g, '') : '';
    if (!raw) {
      this.showToast('El inquilino no ha registrado un teléfono de contacto.', 'error');
      return;
    }
    const num = raw.startsWith('51') ? raw : '51' + raw;
    const msg = encodeURIComponent(`Hola ${tenantName || ''}, te escribo desde RoomiGo respecto a tu solicitud de alquiler para ${roomTitle || 'la habitación'}.`);
    window.open(`https://wa.me/${num}?text=${msg}`, '_blank');
  }

  // ==========================================
  // GESTIÓN DE CÓDIGOS QR Y BILLETERAS DIGITALES
  // ==========================================
  uploadYapeQr(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      const reader = new FileReader();
      reader.onload = (e) => {
        const base64 = e.target?.result as string;
        this.yapeQrImage.set(base64);
        localStorage.setItem('roomix_yape_qr', base64);
        this.showToast('¡Código QR de Yape cargado con éxito!', 'success');
      };
      reader.readAsDataURL(file);
    }
  }

  uploadPlinQr(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      const reader = new FileReader();
      reader.onload = (e) => {
        const base64 = e.target?.result as string;
        this.plinQrImage.set(base64);
        localStorage.setItem('roomix_plin_qr', base64);
        this.showToast('¡Código QR de Plin cargado con éxito!', 'success');
      };
      reader.readAsDataURL(file);
    }
  }

  updateWalletInfo(phone: string, beneficiary: string): void {
    if (phone.trim()) {
      this.walletPhone.set(phone.trim());
      localStorage.setItem('roomix_wallet_phone', phone.trim());
    }
    if (beneficiary.trim()) {
      this.walletBeneficiary.set(beneficiary.trim());
      localStorage.setItem('roomix_wallet_beneficiary', beneficiary.trim());
    }
    this.showToast('Datos de Billeteras actualizados correctamente', 'success');
  }

  getRoomsForProperty(propertyId: number): Room[] {
    return this.ownerRooms().filter(r => r.propertyId === propertyId);
  }

  // New Room Form State con Pasarela de Pago Obligatoria (Yape / Plin)
  newRoomPropertyId: number | null = null;
  newRoomPropertyMode: 'select' | 'manual' = 'select';
  newRoomPropertyPoint: Coordinates | null = null;
  manualPropertyPoint: Coordinates | null = null;
  manualPropertyTitle = '';
  manualPropertyAddress = '';
  manualPropertyDistrict = 'Centro';

  // Fotos de la publicación: 3 obligatorias (fachada, habitación, baño) + adicionales.
  newRoomRequiredPhotos: Record<'FACADE' | 'ROOM' | 'BATHROOM', string | null> = { FACADE: null, ROOM: null, BATHROOM: null };
  newRoomExtraPhotos: RoomPhoto[] = [];
  /** Fotos que se están comprimiendo: bloquea el envío hasta que terminen. */
  newRoomPhotosProcessing = 0;
  readonly requiredPhotoCategories = REQUIRED_PHOTO_CATEGORIES as ('FACADE' | 'ROOM' | 'BATHROOM')[];

  newRoomOperation: ListingOperation = 'RENT';
  newRoomTitle = '';
  newRoomDescription = '';
  newRoomPrice: number | null = null;
  newRoomDeposit: number | null = null;
  newRoomSalePrice: number | null = null;
  newRoomBedrooms: number | null = null;
  newRoomBathrooms: number | null = null;
  newRoomLandArea: number | null = null;
  newRoomType: RoomType = 'ROOM';
  newRoomBathroom = true;
  newRoomCapacity: number | null = null;
  newRoomSize: number | null = null;
  newRoomWifi = true;
  newRoomPets = false;
  /** Tarifa de publicación por defecto; el backend la cobra por Mercado Pago (Room.publicationFeeAmount). */
  readonly publicationFee: number = 15.00;
  newRoomSubmitting = false;

  // Billeteras Digitales Publicación Fields (Yape / Plin / Tarjetas)

  // General Administrator Mode State (Abancay)
  readonly pendingRooms = signal<Room[]>([]);
  readonly adminStats = signal<AdminStats | null>(null);
  readonly adminAllRooms = signal<Room[]>([]);
  readonly adminUsers = signal<User[]>([]);
  readonly loadingAdminUsers = signal<boolean>(false);
  readonly loadingAdmin = signal<boolean>(false);
  readonly adminTab = signal<AdminSection>('crud');
  adminSearchKeyword = '';
  adminFilterStatus = 'ALL';
  adminUserSearchKeyword = '';
  adminUserFilterRole = 'ALL';

  // Admin Edit Room Modal State
  readonly showAdminEditModal = signal<boolean>(false);
  adminEditingRoom: Room | null = null;
  adminEditTitle = '';
  adminEditPrice = 0;
  adminEditDeposit = 0;
  adminEditType: RoomType = 'ROOM';
  adminEditSalePrice: number | null = null;
  adminEditStatus = 'AVAILABLE';
  adminEditBathroom = false;
  adminEditWifi = false;
  adminEditPets = false;
  adminEditSaving = false;

  // Admin Delete Room Modal State
  readonly showAdminDeleteModal = signal<boolean>(false);
  adminDeletingRoom: Room | null = null;
  adminDeletingLoading = false;

  // Owner Edit Room Modal State
  readonly showOwnerEditModal = signal<boolean>(false);
  ownerEditingRoom: Room | null = null;
  ownerEditTitle = '';
  ownerEditDescription = '';
  ownerEditPrice = 0;
  ownerEditDeposit = 0;
  ownerEditType: RoomType = 'ROOM';
  ownerEditSalePrice: number | null = null;
  ownerEditBathroom = false;
  ownerEditWifi = false;
  ownerEditPets = false;
  ownerEditMainImageUrl = '';
  /** Fotos editadas en el modal (null = sin cambios: el backend conserva las actuales). */
  ownerEditPhotos: RoomPhoto[] | null = null;
  ownerEditPhotosProcessing = 0;
  ownerEditSaving = false;
  ownerEditPoint: Coordinates | null = null;

  // Owner Delete Room Modal State
  readonly showOwnerDeleteModal = signal<boolean>(false);
  ownerDeletingRoom: Room | null = null;
  ownerDeletingLoading = false;

  // Google Maps State (Abancay, Apurímac)
  readonly activeMapZone = signal<string>('all');
  readonly currentMapUrl = signal<string>(
    'https://maps.google.com/maps?q=Abancay,+Apurimac,+Peru&t=&z=14&ie=UTF8&iwloc=&output=embed'
  );

  get safeMapUrl(): SafeResourceUrl {
    return this.sanitizer.bypassSecurityTrustResourceUrl(this.currentMapUrl());
  }

  // Star Rating Interactive State
  readonly hoverRating = signal<number>(0);

  // Admin Manual Location State
  readonly showEditLocationModal = signal<boolean>(false);
  editLocationRoom: Room | null = null;
  editAddress = '';
  editDistrict = 'Abancay Centro';
  editReference = '';
  editLatitude = '-13.6339';
  editLongitude = '-72.8814';
  editLocationSaving = false;

  // Toast Notification State
  readonly toast = signal<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  private toastTimeout: any;

  constructor(
    public auth: AuthService,
    private api: RoomixApiService,
    public mpService: MercadoPagoService,
    public favorites: FavoritesService,
    private sanitizer: DomSanitizer,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
    private analytics: AnalyticsService
  ) {
    this.setupUrlSync();
    this.setupGoogleSignIn();
  }

  // ==========================================
  // DIRECCIONES E HISTORIAL DEL NAVEGADOR
  // ==========================================
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  // Se crea al arrancar para aplicar el tema guardado y seguir al sistema
  private readonly theme = inject(ThemeService);
  /** Última dirección escrita o aplicada; `null` hasta que termina la navegación inicial. */
  private lastSyncedUrl: string | null = null;

  /** Estado de navegación actual (lo que decide qué vista se ve). */
  private currentView(): ViewState {
    return {
      tab: this.activeTab(),
      tenant: this.tenantFilter(),
      owner: this.ownerTab(),
      admin: this.adminTab(),
      roomId: this.detailRoomId()
    };
  }

  /**
   * Mantiene la dirección y el estado sincronizados en los dos sentidos:
   * - Cambia la vista → se agrega una entrada al historial con su dirección.
   * - Atrás / Adelante, recarga o enlace directo → la dirección vuelve a aplicar la vista.
   */
  private setupUrlSync(): void {
    effect(() => {
      const url = viewToUrl(this.currentView());
      if (this.lastSyncedUrl === null || url === this.lastSyncedUrl) return;
      this.lastSyncedUrl = url;
      untracked(() => this.router.navigateByUrl(url));
    });

    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(event => {
      // Las navegaciones propias ya dejaron `lastSyncedUrl` en su destino.
      if (event.urlAfterRedirects === this.lastSyncedUrl) return;
      this.applyUrl(event.urlAfterRedirects);
    });
  }

  private applyUrl(url: string): void {
    const view = urlToView(url);
    const previousTab = this.activeTab();
    this.mobileMenuOpen.set(false);
    this.dashboardDrawerOpen.set(false);
    this.showDetailModal.set(false);

    if (view) {
      if (view.tenant) this.tenantFilter.set(view.tenant);
      if (view.owner) this.ownerTab.set(view.owner);
      if (view.admin) this.adminTab.set(view.admin);

      if (view.tab === 'room-detail' && view.roomId) {
        this.openRoomPageById(view.roomId);
      } else if (view.tab !== previousTab) {
        this.switchTab(view.tab);
      }
      if (view.tenant === 'VISITS' || view.owner === 'visits') this.loadVisits();
    }
    if (this.activeTab() !== previousTab && typeof window !== 'undefined') {
      window.scrollTo({ top: 0 });
    }

    // Dirección inexistente o sin permiso (p. ej. un panel sin sesión): se corrige sin agregar historial.
    const canonical = viewToUrl(this.currentView());
    this.lastSyncedUrl = canonical;
    if (canonical !== url.split(/[?#]/)[0]) {
      this.router.navigateByUrl(canonical, { replaceUrl: true });
    }
  }

  /** Abre `/inmueble/:id` aunque la publicación no esté en el listado cargado (enlace compartido). */
  private openRoomPageById(id: number): void {
    const known = this.selectedRoom()?.id === id ? this.selectedRoom() : this.rooms().find(r => r.id === id);
    if (known) {
      this.openRoomPage(known);
      return;
    }
    this.detailRoomId.set(id);
    this.selectedRoom.set(null);
    this.activeTab.set('room-detail');
    this.api.getRoomById(id).subscribe({
      next: res => {
        if (this.detailRoomId() !== id || this.activeTab() !== 'room-detail') return;
        // getRoomById devuelve datos simulados si falla: solo vale la publicación pedida.
        if (res.success && res.data?.id === id) {
          this.openRoomPage(res.data);
        } else {
          this.showRoomNotFound();
        }
      },
      error: () => this.showRoomNotFound()
    });
  }

  private showRoomNotFound(): void {
    this.showToast('Esa publicación no existe o ya no está disponible.', 'info');
    this.activeTab.set('catalog');
    this.detailRoomId.set(null);
    this.lastSyncedUrl = viewToUrl(this.currentView());
    this.router.navigateByUrl(this.lastSyncedUrl, { replaceUrl: true });
  }

  ngOnInit(): void {
    // Reserva por defecto: desde mañana, por 1 mes
    this.bookingStartDate = tomorrowIsoDate();
    this.bookingMonths = BOOKING_MIN_MONTHS;

    // Load initial rooms for Abancay
    this.loadRooms();

    this.analytics.trackPageView(this.router.url);
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(event => this.analytics.trackPageView(event.urlAfterRedirects));

    // ¿Volvemos de Mercado Pago? Confirmar el pago con el backend
    this.handlePaymentReturn();
  }

  // ==========================================
  // ROOM SEARCH & FILTERS (ABANCAY, APURÍMAC)
  // ==========================================
  loadRooms(): void {
    this.loadingRooms.set(true);

    const filter: RoomFilter = { city: this.selectedCity.trim() || 'Abancay' };
    if (this.selectedRoomType) filter.roomType = this.selectedRoomType as RoomType;
    if (this.selectedOperation) filter.operation = this.selectedOperation;
    // El precio máximo depende de la operación: mensual en alquiler, de venta en venta.
    // Con «Todo» no se filtra por precio (mezclaría rentas con precios de venta).
    if (this.selectedOperation === 'RENT' && this.maxPrice < 1500) filter.maxPrice = this.maxPrice;
    if (this.selectedOperation === 'SALE' && this.maxSalePrice) filter.maxPrice = this.maxSalePrice;
    if (this.minBedrooms > 0) filter.minBedrooms = this.minBedrooms;
    if (this.filterBathroom) filter.privateBathroom = true;
    if (this.filterWifi) filter.offersWifi = true;
    if (this.filterPets) filter.acceptsPets = true;

    this.api.searchRooms(filter).subscribe({
      next: res => {
        if (res.success && res.data) {
          let list = (res.data.content || []).filter(r => r.status === 'AVAILABLE');
          if (this.searchKeyword.trim()) {
            const terms = this.normalizeSearchText(this.searchKeyword).split(' ').filter(Boolean);
            list = list.filter(room => {
              const searchableText = this.normalizeSearchText([
                room.title,
                room.description,
                room.propertyAddress,
                room.propertyCity,
                room.propertyDistrict,
                'Abancay Apurimac'
              ].filter(Boolean).join(' '));
              return terms.every(term => searchableText.includes(term));
            });
          }
          if (this.selectedDistrict) {
            const dist = this.normalizeSearchText(this.selectedDistrict);
            list = list.filter(r => 
              this.normalizeSearchText([
                r.title,
                r.description,
                r.propertyAddress,
                r.propertyCity,
                r.propertyDistrict
              ].filter(Boolean).join(' ')).includes(dist)
            );
          }
          this.rooms.set(list);
        }
        this.loadingRooms.set(false);
      },
      error: () => {
        this.loadingRooms.set(false);
        // El catálogo vacío es un estado válido mientras aún no existan publicaciones.
        // No interrumpir la navegación con un toast global si la API está fría o temporalmente
        // indisponible: la vista ya muestra el estado vacío de forma contextual.
        this.rooms.set([]);
      }
    });
  }

  private normalizeSearchText(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  applyChipFilter(chip: string): void {
    this.activeChip = chip;
    this.searchKeyword = '';
    this.selectedCity = '';
    this.selectedDistrict = '';
    this.selectedRoomType = '';
    this.filterBathroom = false;
    this.filterWifi = false;
    this.filterPets = false;
    this.maxPrice = 1200;
    this.selectedOperation = '';
    this.maxSalePrice = null;
    this.minBedrooms = 0;

    if (chip === 'unamba') {
      this.searchKeyword = 'UNAMBA';
      this.selectedDistrict = 'Tamburco';
    } else if (chip === 'centro') {
      this.searchKeyword = 'Centro';
      this.selectedDistrict = 'Centro';
    } else if (chip === 'utea') {
      this.searchKeyword = 'UTEA';
    } else if (chip === 'tamburco') {
      this.selectedDistrict = 'Tamburco';
    } else if (chip === 'patibamba') {
      this.searchKeyword = 'Patibamba';
      this.selectedDistrict = 'Patibamba';
    } else if (chip === 'americas' || chip === 'fonavi') {
      this.searchKeyword = 'Américas';
      this.selectedDistrict = 'Americas/Fonavi';
    } else if (chip === 'bathroom') {
      this.filterBathroom = true;
    } else if (chip === 'wifi') {
      this.filterWifi = true;
    } else if (chip === 'cheap') {
      this.selectedOperation = 'RENT';
      this.maxPrice = 300;
    } else if (chip === 'sale') {
      this.selectedOperation = 'SALE';
    } else if (chip === 'all') {
      this.searchKeyword = '';
      this.selectedDistrict = '';
    }

    this.loadRooms();
  }

  resetFilters(): void {
    this.searchKeyword = '';
    this.selectedCity = '';
    this.selectedDistrict = '';
    this.selectedRoomType = '';
    this.selectedOperation = '';
    this.maxPrice = 1200;
    this.maxSalePrice = null;
    this.minBedrooms = 0;
    this.filterBathroom = false;
    this.filterWifi = false;
    this.filterPets = false;
    this.activeChip = 'all';
    this.loadRooms();
  }

  // Etiquetas y precios de publicaciones (core/listings.ts) expuestos a las plantillas.
  readonly roomTypeOptions = ROOM_TYPE_OPTIONS;
  readonly photoCategoryOptions = PHOTO_CATEGORY_OPTIONS;
  readonly maxPhotos = MAX_PHOTOS;

  getRoomTypeName(type?: string): string {
    return roomTypeLabel(type);
  }

  roomTypeIcon(type?: string): string {
    return roomTypeOption(type).icon;
  }

  audienceLabel(type?: string): string {
    return audienceLabel(type);
  }

  operationLabel(operation?: ListingOperation | null): string {
    return operationLabel(operation);
  }

  isForSale(room?: Room | null): boolean {
    return isForSale(room);
  }

  photoCategoryLabel(category?: PhotoCategory | null): string {
    return photoCategoryLabel(category);
  }

  /** Precio principal formateado: renta mensual o precio de venta. */
  priceText(room: Room): string {
    return formatPen(mainPrice(room));
  }

  /** «/ mes» en alquiler; vacío en venta. */
  priceSuffix(room: Room): string {
    return isForSale(room) ? '' : ' / mes';
  }

  formatPen(amount?: number | null): string {
    return formatPen(amount);
  }

  isFavorite(roomId: number): boolean {
    return this.favorites.isFavorite(roomId);
  }

  toggleFavorite(room: Room): void {
    const wasFavorite = this.favorites.isFavorite(room.id);
    if (!this.favorites.toggle(room)) {
      this.showToast('No se pudo guardar el favorito en este dispositivo', 'error');
      return;
    }
    this.showToast(wasFavorite ? 'Habitación eliminada de favoritos' : 'Habitación guardada en favoritos', 'success');
  }

  getRoomStatusName(status?: string): string {
    switch (status) {
      case 'AVAILABLE': return 'Disponible';
      case 'OCCUPIED': return 'Ocupado';
      case 'RENTED': return 'Alquilado';
      case 'PENDING_APPROVAL': return 'Pendiente de Aprobación';
      case 'MAINTENANCE': return 'En Mantenimiento';
      case 'REJECTED': return 'Rechazado';
      case 'SOLD': return 'Vendido';
      default: return status || 'Disponible';
    }
  }

  getRoomStatusBadgeClass(status?: string): string {
    switch (status) {
      case 'AVAILABLE': return 'hero-badge-available';
      case 'OCCUPIED': return 'hero-badge-occupied';
      case 'RENTED': return 'hero-badge-rented';
      case 'PENDING_APPROVAL': return 'hero-badge-pending';
      case 'MAINTENANCE': return 'hero-badge-maintenance';
      case 'REJECTED': return 'hero-badge-rejected';
      case 'SOLD': return 'hero-badge-rented';
      default: return 'hero-badge-available';
    }
  }

  // ==========================================
  // ROOM DETAILS & REVIEWS
  // ==========================================
  openRoomDetails(room: Room): void {
    this.selectedRoom.set(room);
    this.showDetailModal.set(true);
    this.loadRoomReviews(room);
    this.loadRoomGallery(room);
  }

  openRoomPage(room: Room): void {
    this.detailRoomId.set(room.id);
    this.selectedRoom.set(room);
    this.showDetailModal.set(false);
    this.activeTab.set('room-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.loadRoomReviews(room);
    this.loadRoomGallery(room);
  }

  /**
   * Los listados no traen las fotos (pesan demasiado); el detalle sí. Se muestra la
   * publicación de inmediato y se completa con la galería cuando llega.
   */
  private loadRoomGallery(room: Room): void {
    if (room.photos?.length) return;
    this.api.getRoomById(room.id).subscribe({
      next: res => {
        const current = this.selectedRoom();
        // getRoomById tiene datos simulados de respaldo: solo se acepta la misma publicación.
        if (res.success && res.data?.id === room.id && current?.id === room.id) {
          this.selectedRoom.set({ ...current, ...res.data });
        }
      }
    });
  }

  private loadRoomReviews(room: Room): void {
    this.api.getReviewsByRoom(room.id).subscribe({
      next: res => {
        if (res.success) {
          this.roomReviews.set(res.data || []);
        }
      }
    });
  }

  closeRoomDetails(): void {
    this.showDetailModal.set(false);
  }

  // ==========================================
  // BOOKING MODAL & ACTIONS CON BILLETERA DIGITAL (YAPE / PLIN)
  // ==========================================
  openBookingModal(room: Room): void {
    if (isForSale(room)) {
      this.openVisitModal(room);
      return;
    }
    if (!this.auth.isLoggedIn()) {
      this.showToast('Inicia sesión para reservar esta habitación en Abancay', 'info');
      this.openSignInPage();
      return;
    }
    if (this.auth.isAdmin()) {
      this.showToast('Los administradores no pueden realizar reservas', 'info');
      return;
    }
    if (this.auth.isOwner()) {
      this.showToast('Las reservas son exclusivas para cuentas de inquilinos', 'info');
      return;
    }
    this.selectedRoom.set(room);
    this.showDetailModal.set(false);
    this.showBookingModal.set(true);
  }

  closeBookingModal(): void {
    this.showBookingModal.set(false);
    this.resetBookingForm();
  }

  resetBookingForm(): void {
    this.bookingStartDate = tomorrowIsoDate();
    this.bookingMonths = BOOKING_MIN_MONTHS;
    this.bookingNotes = '';
    // En la página de la publicación, la ficha sigue mostrando ese inmueble al cerrar el modal.
    if (this.activeTab() !== 'room-detail') this.selectedRoom.set(null);
  }

  /** Fecha mínima seleccionable como inicio (el backend exige una fecha futura). */
  get bookingMinStartDate(): string {
    return tomorrowIsoDate();
  }

  /** Fecha de fin calculada: inicio + N meses (mismo criterio que el backend). */
  get bookingEndDate(): string {
    return addMonthsIso(this.bookingStartDate, this.bookingMonths);
  }

  setBookingMonths(months: number): void {
    this.bookingMonths = clampBookingMonths(months);
  }

  calculateBookingRent(): number {
    const room = this.selectedRoom();
    return room ? room.pricePerMonth * this.bookingMonths : 0;
  }

  calculateBookingTotal(): number {
    const room = this.selectedRoom();
    if (!room) return 0;
    return Math.round((this.calculateBookingRent() + room.depositPrice) * 100) / 100;
  }

  /** Lo que se cobra por Mercado Pago cuando el propietario aprueba: primer mes + depósito. */
  calculateBookingInitialPayment(): number {
    const room = this.selectedRoom();
    if (!room) return 0;
    return Math.round((room.pricePerMonth + room.depositPrice) * 100) / 100;
  }

  private validateBookingSelection(): boolean {
    if (!this.bookingStartDate || this.bookingStartDate < this.bookingMinStartDate) {
      this.showToast('Elige una fecha de inicio a partir de mañana.', 'error');
      return false;
    }
    if (this.bookingMonths < BOOKING_MIN_MONTHS || this.bookingMonths > BOOKING_MAX_MONTHS) {
      this.showToast(`El alquiler debe ser de ${BOOKING_MIN_MONTHS} a ${BOOKING_MAX_MONTHS} meses.`, 'error');
      return false;
    }
    return true;
  }

  submitBookingRequest(): void {
    const room = this.selectedRoom();
    if (!room || this.bookingSubmitting) return;
    if (!this.validateBookingSelection()) return;
    this.bookingSubmitting = true;
    this.api.createBooking({ roomId: room.id, startDate: this.bookingStartDate,
      months: this.bookingMonths, notes: this.bookingNotes }).subscribe({
      next: res => {
        this.bookingSubmitting = false;
        if (!res.success) {
          this.showToast(res.message || 'No se pudo enviar la solicitud.', 'error');
          return;
        }
        this.closeBookingModal();
        this.showToast('Solicitud enviada. Espera la respuesta del propietario.', 'success');
        this.activeTab.set('my-bookings');
        this.loadTenantBookings();
      },
      error: err => {
        this.bookingSubmitting = false;
        this.showToast(err.error?.message || 'No se pudo enviar la solicitud. Verifica la conexión.', 'error');
      }
    });
  }

  // ==========================================
  // TENANT DASHBOARD
  // ==========================================
  loadTenantBookings(): void {
    if (!this.auth.isLoggedIn()) return;
    this.api.getTenantBookings().subscribe({
      next: res => {
        if (res.success) {
          this.tenantBookings.set(res.data || []);
        }
      }
    });
    this.loadVisits();
  }

  // ==========================================
  // VISITAS A PUBLICACIONES EN VENTA
  // ==========================================
  /** Carga los pedidos de visita según el rol: recibidos (propietario) o enviados (inquilino). */
  loadVisits(): void {
    if (!this.auth.isLoggedIn()) return;
    if (this.auth.isOwner()) {
      this.api.getOwnerVisitRequests().subscribe({
        next: res => { if (res.success) this.ownerVisits.set(res.data || []); },
        error: () => this.ownerVisits.set([])
      });
    } else if (!this.auth.isAdmin()) {
      this.api.getMyVisitRequests().subscribe({
        next: res => { if (res.success) this.tenantVisits.set(res.data || []); },
        error: () => this.tenantVisits.set([])
      });
    }
  }

  pendingVisitCount(): number {
    return this.ownerVisits().filter(v => v.status === 'PENDING').length;
  }

  openVisitModal(room: Room): void {
    if (!this.auth.isLoggedIn()) {
      this.showToast('Inicia sesión para agendar una visita', 'info');
      this.openSignInPage();
      return;
    }
    if (this.auth.isAdmin()) {
      this.showToast('Los administradores no agendan visitas', 'info');
      return;
    }
    if (this.auth.isOwner()) {
      this.showToast('Las visitas se agendan desde una cuenta de inquilino', 'info');
      return;
    }
    this.visitRoom = room;
    this.visitDate = tomorrowIsoDate();
    this.visitTime = '';
    this.visitPhone = this.auth.currentUser()?.phone || '';
    this.visitMessage = '';
    this.showDetailModal.set(false);
    this.showVisitModal.set(true);
  }

  closeVisitModal(): void {
    this.showVisitModal.set(false);
    this.visitRoom = null;
  }

  /** Hoy en formato yyyy-MM-dd (hora local): la visita puede ser desde hoy. */
  get visitMinDate(): string {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  submitVisitRequest(): void {
    const room = this.visitRoom;
    if (!room || this.visitSubmitting) return;
    if (!this.visitDate || this.visitDate < this.visitMinDate) {
      this.showToast('Elige una fecha desde hoy en adelante.', 'error');
      return;
    }
    const phone = this.visitPhone.trim();
    if (phone && !/^\+?[0-9 ]{6,20}$/.test(phone)) {
      this.showToast('El teléfono solo puede tener números y espacios.', 'error');
      return;
    }
    this.visitSubmitting = true;
    this.api.createVisitRequest({
      roomId: room.id,
      preferredDate: this.visitDate,
      preferredTime: this.visitTime || null,
      contactPhone: phone,
      message: this.visitMessage.trim()
    }).subscribe({
      next: res => {
        this.visitSubmitting = false;
        if (!res.success) {
          this.showToast(res.message || 'No se pudo enviar el pedido.', 'error');
          return;
        }
        this.closeVisitModal();
        this.showToast('Pedido enviado. El propietario confirmará la visita.', 'success');
        this.activeTab.set('my-bookings');
        this.tenantFilter.set('VISITS');
        this.loadVisits();
      },
      error: err => {
        this.visitSubmitting = false;
        this.showToast(err.error?.message || 'No se pudo enviar el pedido de visita.', 'error');
      }
    });
  }

  isUpdatingVisit(id: number): boolean {
    return this.updatingVisitId === id;
  }

  updateVisitStatus(visit: VisitRequest, status: VisitRequestStatus, note?: string): void {
    if (this.updatingVisitId) return;
    this.updatingVisitId = visit.id;
    this.api.updateVisitRequestStatus(visit.id, status, note).subscribe({
      next: res => {
        this.updatingVisitId = null;
        if (res.success) {
          const text = { CONFIRMED: 'Visita confirmada. Avisamos a la persona interesada.',
            DECLINED: 'Avisamos que no puedes en esa fecha.', CANCELLED: 'Visita cancelada.', PENDING: '' }[status];
          this.showToast(text, 'success');
          this.loadVisits();
        }
      },
      error: err => {
        this.updatingVisitId = null;
        this.showToast(err.error?.message || 'No se pudo actualizar la visita.', 'error');
      }
    });
  }

  /** Lleva al catálogo filtrado por publicaciones en venta. */
  browseSales(): void {
    this.applyChipFilter('sale');
    this.switchTab('catalog');
  }

  getTenantStatusCount(status: 'CONFIRMED' | 'PENDING' | 'REJECTED'): number {
    return this.tenantBookings().filter(b => b.status === status).length;
  }

  openReviewModal(bookingId: number): void {
    this.reviewBookingId = bookingId;
    this.reviewRating = 5;
    this.reviewComment = '';
    this.showReviewModal.set(true);
  }

  closeReviewModal(): void {
    this.showReviewModal.set(false);
    this.resetReviewForm();
  }

  resetReviewForm(): void {
    this.reviewRating = 5;
    this.reviewComment = '';
    this.reviewBookingId = null;
  }

  submitReview(): void {
    if (!this.reviewBookingId) return;
    if (!this.reviewComment.trim()) {
      this.showToast('Escribe una opinión sobre tu estadía en el cuarto', 'error');
      return;
    }

    this.reviewSubmitting = true;
    this.api.createReview({
      bookingId: this.reviewBookingId,
      rating: this.reviewRating,
      comment: this.reviewComment.trim()
    }).subscribe({
      next: res => {
        this.reviewSubmitting = false;
        if (res.success) {
          this.closeReviewModal();
          this.showToast('¡Reseña publicada exitosamente!', 'success');
          this.loadRooms();
        }
      },
      error: err => {
        this.reviewSubmitting = false;
        const msg = err.error?.message || 'Error al publicar la reseña';
        this.showToast(msg, 'error');
      }
    });
  }

  // ==========================================
  // OWNER DASHBOARD & PUBLICACIÓN CON PAGO POR BILLETERAS DIGITALES
  // ==========================================
  loadOwnerData(): void {
    if (!this.auth.isOwner()) return;

    this.api.getMyRooms().subscribe({
      next: res => { if (res.success) this.ownerRooms.set(res.data || []); },
      error: () => {
        this.ownerRooms.set([]);
        this.showToast('No se pudieron cargar tus habitaciones. Intenta actualizar el panel.', 'error');
      }
    });

    this.api.getMyProperties().subscribe({
      next: res => {
        if (res.success) {
          const props = res.data || [];
          this.myProperties.set(props);
          if (props.length > 0 && !this.newRoomPropertyId) {
            this.newRoomPropertyId = props[0].id;
          }
        }
      }
    });

    this.api.getOwnerBookings().subscribe({
      next: res => {
        if (res.success) {
          this.ownerBookings.set(res.data || []);
        }
      }
    });

    this.loadVisits();
  }

  updateBookingStatus(bookingId: number, status: 'CONFIRMED' | 'REJECTED'): void {
    this.api.updateBookingStatus(bookingId, status).subscribe({
      next: res => {
        if (res.success) {
          const actionText = status === 'CONFIRMED' ? 'confirmada' : 'rechazada';
          this.showToast(`Reserva ${actionText} exitosamente`, 'success');
          this.loadOwnerData();
          this.loadRooms();
        }
      },
      error: err => {
        const msg = err.error?.message || 'Error al actualizar reserva';
        this.showToast(msg, 'error');
      }
    });
  }

  openNewRoomModal(): void {
    if (!this.auth.isOwner()) {
      this.showToast('Debes ser propietario para publicar habitaciones', 'error');
      return;
    }
    this.resetNewRoomPhotos();
    this.manualPropertyTitle = '';
    this.manualPropertyAddress = '';
    this.manualPropertyDistrict = 'Centro';
    this.manualPropertyPoint = null;
    this.newRoomPropertyPoint = null;

    if (this.myProperties().length === 0) {
      this.newRoomPropertyId = null;
      this.newRoomPropertyMode = 'manual';
    } else {
      this.newRoomPropertyMode = 'select';
      this.newRoomPropertyId = this.myProperties()[0].id;
    }
    this.showNewRoomModal.set(true);
  }

  closeNewRoomModal(): void {
    this.showNewRoomModal.set(false);
    this.resetNewRoomForm();
  }

  resetNewRoomForm(): void {
    this.newRoomOperation = 'RENT';
    this.newRoomTitle = '';
    this.newRoomDescription = '';
    this.newRoomPrice = null;
    this.newRoomDeposit = null;
    this.newRoomSalePrice = null;
    this.newRoomBedrooms = null;
    this.newRoomBathrooms = null;
    this.newRoomLandArea = null;
    this.newRoomType = 'ROOM';
    this.newRoomBathroom = true;
    this.newRoomCapacity = null;
    this.newRoomSize = null;
    this.newRoomWifi = true;
    this.newRoomPets = false;
    this.resetNewRoomPhotos();
    this.manualPropertyTitle = '';
    this.manualPropertyAddress = '';
    this.manualPropertyDistrict = 'Centro';
    this.manualPropertyPoint = null;
    this.newRoomPropertyPoint = null;
    this.newRoomPropertyMode = 'select';
  }

  private resetNewRoomPhotos(): void {
    this.newRoomRequiredPhotos = { FACADE: null, ROOM: null, BATHROOM: null };
    this.newRoomExtraPhotos = [];
    this.newRoomPhotosProcessing = 0;
  }

  /** Alquiler o venta. Un cuarto solo se alquila: al pasar a venta se sugiere una casa. */
  setNewRoomOperation(operation: ListingOperation): void {
    this.newRoomOperation = operation;
    if (operation === 'SALE' && this.newRoomType === 'ROOM') this.setNewRoomType('HOUSE');
  }

  setNewRoomType(type: RoomType): void {
    if (this.newRoomOperation === 'SALE' && !roomTypeOption(type).allowsSale) return;
    this.newRoomType = type;
    // 18 m² es el valor por defecto de un cuarto: en otros tipos se deja vacío para que lo escriban.
    if (type !== 'ROOM' && this.newRoomSize === 18) this.newRoomSize = null;
    if (type === 'ROOM') {
      this.newRoomBedrooms = null;
      this.newRoomLandArea = null;
    }
  }

  get newRoomPhotoCount(): number {
    return this.requiredPhotoCategories.filter(c => this.newRoomRequiredPhotos[c]).length + this.newRoomExtraPhotos.length;
  }

  get newRoomMissingRequired(): string[] {
    return this.requiredPhotoCategories.filter(c => !this.newRoomRequiredPhotos[c]).map(c => photoCategoryLabel(c).toLowerCase());
  }

  /** Foto de un espacio obligatorio (fachada, habitación o baño). */
  onSelectRequiredPhoto(category: 'FACADE' | 'ROOM' | 'BATHROOM', event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.processPhoto(file, url => { this.newRoomRequiredPhotos = { ...this.newRoomRequiredPhotos, [category]: url }; });
  }

  removeRequiredPhoto(category: 'FACADE' | 'ROOM' | 'BATHROOM'): void {
    this.newRoomRequiredPhotos = { ...this.newRoomRequiredPhotos, [category]: null };
  }

  /** Fotos adicionales: hasta completar el máximo; por defecto «Sala o cocina». */
  onSelectExtraPhotos(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    input.value = '';
    const slots = MAX_PHOTOS - REQUIRED_PHOTO_CATEGORIES.length - this.newRoomExtraPhotos.length - this.newRoomPhotosProcessing;
    if (slots <= 0) {
      this.showToast(`Ya tienes el máximo de ${MAX_PHOTOS} fotos`, 'info');
      return;
    }
    if (files.length > slots) {
      this.showToast(`Solo se agregarán ${slots} ${slots === 1 ? 'foto' : 'fotos'} más (máximo ${MAX_PHOTOS})`, 'info');
    }
    for (const file of files.slice(0, slots)) {
      this.processPhoto(file, url => {
        this.newRoomExtraPhotos = [...this.newRoomExtraPhotos, { url, category: 'LIVING_KITCHEN' }];
      });
    }
  }

  removeExtraPhoto(index: number): void {
    this.newRoomExtraPhotos = this.newRoomExtraPhotos.filter((_, i) => i !== index);
  }

  /** Comprime la foto en segundo plano (core/listings.compressImage) antes de guardarla en el formulario. */
  private processPhoto(file: File, done: (url: string) => void): void {
    this.newRoomPhotosProcessing++;
    compressImage(file)
      .then(url => this.ngZone.run(() => done(url)))
      .catch(() => this.ngZone.run(() => this.showToast(`No se pudo leer «${file.name}». Prueba con otra foto (JPG o PNG).`, 'error')))
      .finally(() => this.ngZone.run(() => {
        this.newRoomPhotosProcessing--;
        this.cdr.detectChanges();
      }));
  }

  /**
   * Fotos en el orden en que se mostrarán. La primera es la portada del catálogo:
   * el cuarto para quien busca un cuarto; la fachada para casas y departamentos.
   */
  private buildNewRoomPhotos(): RoomPhoto[] {
    const order: ('FACADE' | 'ROOM' | 'BATHROOM')[] = this.newRoomType === 'ROOM'
      ? ['ROOM', 'BATHROOM', 'FACADE']
      : ['FACADE', 'ROOM', 'BATHROOM'];
    const required = order
      .filter(c => this.newRoomRequiredPhotos[c])
      .map(c => ({ url: this.newRoomRequiredPhotos[c] as string, category: c as PhotoCategory }));
    return [...required, ...this.newRoomExtraPhotos];
  }

  submitRoomWithoutPayment(): void {
    if (this.newRoomSubmitting) return;
    if (!this.newRoomTitle.trim()) {
      this.showToast('El título de la publicación es obligatorio', 'error');
      return;
    }
    if (this.newRoomPhotosProcessing > 0) {
      this.showToast('Espera a que terminen de cargar las fotografías.', 'info');
      return;
    }
    if (this.newRoomMissingRequired.length) {
      this.showToast(`Faltan fotos obligatorias: ${this.newRoomMissingRequired.join(', ')}.`, 'error');
      return;
    }
    const forSale = this.newRoomOperation === 'SALE';
    if (forSale && !(this.newRoomSalePrice && this.newRoomSalePrice > 0)) {
      this.showToast('Indica el precio de venta.', 'error');
      return;
    }
    if (!forSale && !(this.newRoomPrice !== null && this.newRoomPrice > 0)) {
      this.showToast('Indica la renta mensual.', 'error');
      return;
    }
    if (!forSale && !(this.newRoomDeposit !== null && this.newRoomDeposit >= 0)) {
      this.showToast('Indica el depósito de garantía.', 'error');
      return;
    }
    if (!(this.newRoomCapacity !== null && this.newRoomCapacity >= 1)) {
      this.showToast('Indica la capacidad de personas.', 'error');
      return;
    }
    if (!(this.newRoomSize !== null && this.newRoomSize > 0)) {
      this.showToast('Indica el área del inmueble.', 'error');
      return;
    }
    if (this.newRoomPropertyMode === 'manual') {
      if (!this.manualPropertyTitle.trim() || !this.manualPropertyAddress.trim()) {
        this.showToast('Ingresa el nombre del inmueble y la dirección.', 'error');
        return;
      }
      this.newRoomSubmitting = true;
      this.api.createProperty({
        title: this.manualPropertyTitle.trim(),
        description: `Inmueble ubicado en ${this.manualPropertyDistrict}, Abancay`,
        address: `${this.manualPropertyAddress.trim()} (${this.manualPropertyDistrict})`,
        city: 'Abancay', country: 'Perú',
        ...(this.manualPropertyPoint ?? {})
      }).subscribe({
        next: res => {
          if (!res.success || !res.data) {
            this.newRoomSubmitting = false;
            this.showToast(res.message || 'No se pudo crear el inmueble.', 'error');
            return;
          }
          this.newRoomPropertyId = res.data.id;
          this.newRoomPropertyPoint = null;
          this.myProperties.update(properties => [...properties, res.data]);
          this.newRoomPropertyMode = 'select';
          this.loadOwnerData();
          this.executeCreateRoom(res.data.id);
        },
        error: err => {
          this.newRoomSubmitting = false;
          this.showToast(err.error?.message || 'No se pudo crear el inmueble.', 'error');
        }
      });
      return;
    }
    if (!this.newRoomPropertyId) {
      this.showToast('Selecciona un inmueble o crea uno nuevo.', 'error');
      return;
    }
    this.newRoomSubmitting = true;
    this.executeCreateRoom(this.newRoomPropertyId);
  }

  private executeCreateRoom(propertyId: number): void {
    const forSale = this.newRoomOperation === 'SALE';
    const hasRooms = this.newRoomType !== 'ROOM';
    this.api.createRoom({
      propertyId,
      ...(this.newRoomPropertyPoint ?? {}),
      title: this.newRoomTitle.trim(),
      description: this.newRoomDescription.trim(),
      operation: this.newRoomOperation,
      pricePerMonth: forSale ? null : this.newRoomPrice,
      depositPrice: forSale ? null : this.newRoomDeposit,
      salePrice: forSale ? this.newRoomSalePrice : null,
      roomType: this.newRoomType,
      privateBathroom: this.newRoomBathroom,
      capacity: this.newRoomCapacity!,
      sizeSqm: this.newRoomSize,
      bedrooms: hasRooms ? this.newRoomBedrooms : null,
      bathrooms: hasRooms ? this.newRoomBathrooms : null,
      landAreaSqm: forSale && this.newRoomType === 'HOUSE' ? this.newRoomLandArea : null,
      offersWifi: !forSale && this.newRoomWifi,
      acceptsPets: !forSale && this.newRoomPets,
      photos: this.buildNewRoomPhotos()
    }).subscribe({
      next: res => {
        this.newRoomSubmitting = false;
        if (res.success) {
          this.closeNewRoomModal();
          this.showToast('Publicación enviada para revisión del administrador. Aún no aparece en el catálogo.', 'success');
          this.loadRooms();
          this.loadOwnerData();
        } else {
          this.showToast(res.message || 'No se pudo registrar la publicación.', 'error');
        }
      },
      error: err => {
        this.newRoomSubmitting = false;
        const msg = err.error?.message || 'Error al publicar';
        this.showToast(msg, 'error');
      }
    });
  }

  closeMpReceipt(): void {
    this.showMpSuccessReceipt.set(false);
    this.mpReceiptData = null;
  }

  // ==========================================
  // PAGOS CON MERCADO PAGO (CHECKOUT PRO)
  // El frontend solo redirige a Mercado Pago y pide al backend confirmar el pago;
  // nunca decide por sí mismo si un pago fue aprobado.
  // ==========================================

  /** Una reserva se paga cuando el propietario ya la aprobó y aún no está pagada. */
  canPayBooking(booking: Booking): boolean {
    return booking.status === 'CONFIRMED' && booking.paymentStatus !== 'COMPLETED';
  }

  isPaying(kind: 'booking' | 'room', id: number): boolean {
    return this.payingTargetId === `${kind}-${id}`;
  }

  payBooking(booking: Booking): void {
    if (this.payingTargetId || !this.canPayBooking(booking)) return;
    this.payingTargetId = `booking-${booking.id}`;
    this.mpService.startBookingCheckout(booking.id).subscribe({
      next: session => this.mpService.redirectToCheckout(session),
      error: err => {
        this.payingTargetId = null;
        this.showToast(this.paymentErrorMessage(err), 'error');
      }
    });
  }

  payPublication(room: Room): void {
    if (this.payingTargetId || room.publicationFeePaid) return;
    this.payingTargetId = `room-${room.id}`;
    this.mpService.startPublicationCheckout(room.id).subscribe({
      next: session => this.mpService.redirectToCheckout(session),
      error: err => {
        this.payingTargetId = null;
        this.showToast(this.paymentErrorMessage(err), 'error');
      }
    });
  }

  /** Vuelta desde Checkout Pro (?pago=resultado&payment_id=...): confirma con el backend y muestra el comprobante. */
  private handlePaymentReturn(): void {
    const result = this.mpService.readReturnParams();
    if (!result) return;
    this.mpService.clearReturnParams();

    if (!result.paymentId) {
      this.showToast('No se completó el pago. Puedes intentarlo de nuevo cuando quieras.', 'info');
      return;
    }
    if (!this.auth.isLoggedIn()) {
      this.showToast('Inicia sesión para ver el resultado de tu pago.', 'info');
      return;
    }

    this.confirmingPayment = true;
    this.mpService.confirmPayment(result.paymentId).subscribe({
      next: payment => {
        this.confirmingPayment = false;
        this.mpReceiptData = payment;
        this.showMpSuccessReceipt.set(true);
        if (payment.purpose === 'BOOKING') {
          this.activeTab.set('my-bookings');
          this.loadTenantBookings();
        } else {
          this.activeTab.set('owner-panel');
          this.ownerTab.set('properties');
          this.loadOwnerData();
        }
        this.loadRooms();
        const messages: Record<string, [string, 'success' | 'error' | 'info']> = {
          COMPLETED: ['¡Pago acreditado por Mercado Pago!', 'success'],
          PENDING: ['Tu pago está pendiente. Te avisaremos cuando Mercado Pago lo acredite.', 'info'],
          FAILED: ['El pago no fue aprobado. Puedes intentarlo con otro medio de pago.', 'error'],
          REFUNDED: ['Este pago fue reembolsado.', 'info']
        };
        const [text, type] = messages[payment.status] || messages['PENDING'];
        this.showToast(text, type);
      },
      error: err => {
        this.confirmingPayment = false;
        this.showToast(this.paymentErrorMessage(err), 'error');
      }
    });
  }

  private paymentErrorMessage(err: any): string {
    if (err?.status === 503) return 'Los pagos en línea aún no están disponibles. Intenta más tarde.';
    if (err?.status === 502) return 'Mercado Pago no respondió. Intenta nuevamente en unos minutos.';
    return err?.error?.message || 'No se pudo procesar el pago. Verifica tu conexión.';
  }

  // ==========================================
  // GESTIÓN DE PUBLICACIONES DEL PROPIETARIO (VER, EDITAR Y QUITAR)
  // ==========================================
  openOwnerEditRoomModal(room: Room): void {
    this.ownerEditingRoom = room;
    this.ownerEditPoint = null;
    this.ownerEditTitle = room.title;
    this.ownerEditDescription = room.description || '';
    this.ownerEditPrice = room.pricePerMonth ?? 0;
    this.ownerEditDeposit = room.depositPrice ?? 0;
    this.ownerEditSalePrice = room.salePrice ?? null;
    this.ownerEditType = normalizeRoomType(room.roomType);
    this.ownerEditBathroom = room.privateBathroom;
    this.ownerEditWifi = room.offersWifi;
    this.ownerEditPets = room.acceptsPets;
    this.ownerEditMainImageUrl = room.mainImageUrl || '';
    this.showOwnerEditModal.set(true);
  }

  closeOwnerEditRoomModal(): void {
    this.showOwnerEditModal.set(false);
    this.ownerEditingRoom = null;
    this.ownerEditPoint = null;
    this.ownerEditTitle = '';
    this.ownerEditDescription = '';
    this.ownerEditPrice = 0;
    this.ownerEditDeposit = 0;
    this.ownerEditMainImageUrl = '';
    this.ownerEditPhotos = null;
    this.ownerEditPhotosProcessing = 0;
  }

  saveOwnerEditRoom(): void {
    if (!this.ownerEditingRoom) return;
    if (!this.ownerEditTitle.trim()) {
      this.showToast('El título del cuarto es obligatorio', 'error');
      return;
    }
    const forSale = isForSale(this.ownerEditingRoom);
    if (forSale && !(this.ownerEditSalePrice && this.ownerEditSalePrice > 0)) {
      this.showToast('El precio de venta debe ser mayor a 0', 'error');
      return;
    }
    if (!forSale && this.ownerEditPrice <= 0) {
      this.showToast('El precio mensual debe ser mayor a 0', 'error');
      return;
    }
    if (this.ownerEditPhotosProcessing > 0) {
      this.showToast('Espera a que terminen de cargar las fotografías.', 'info');
      return;
    }
    const photos = this.ownerEditPhotos;
    if (photos) {
      const missing = REQUIRED_PHOTO_CATEGORIES.filter(c => !photos.some(p => p.category === c));
      if (missing.length) {
        this.showToast(`Faltan fotos obligatorias: ${missing.map(c => photoCategoryLabel(c).toLowerCase()).join(', ')}.`, 'error');
        return;
      }
    }
    this.ownerEditSaving = true;
    const roomId = this.ownerEditingRoom.id;
    this.api.updateRoom(roomId, {
      ...(this.ownerEditPoint ?? {}),
      title: this.ownerEditTitle.trim(),
      description: this.ownerEditDescription.trim(),
      pricePerMonth: forSale ? null : this.ownerEditPrice,
      depositPrice: forSale ? null : this.ownerEditDeposit,
      salePrice: forSale ? this.ownerEditSalePrice : null,
      roomType: this.ownerEditType,
      privateBathroom: this.ownerEditBathroom,
      offersWifi: this.ownerEditWifi,
      acceptsPets: this.ownerEditPets,
      // Con fotos nuevas, la portada es la primera; sin cambios, el backend conserva las actuales.
      ...(photos ? { photos } : {})
    }).subscribe({
      next: res => {
        this.ownerEditSaving = false;
        if (res.success) {
          const title = this.ownerEditTitle.trim();
          this.closeOwnerEditRoomModal(); // limpia el formulario, incluido el título
          this.showToast(`Publicación «${title}» actualizada.`, 'success');
          this.loadOwnerData();
          this.loadRooms();
        }
      },
      error: err => {
        this.ownerEditSaving = false;
        this.showToast(apiErrorMessage(err, 'No se pudo actualizar la publicación.'), 'error');
      }
    });
  }

  openOwnerDeleteRoomModal(room: Room): void {
    this.ownerDeletingRoom = room;
    this.showOwnerDeleteModal.set(true);
  }

  closeOwnerDeleteRoomModal(): void {
    this.showOwnerDeleteModal.set(false);
    this.ownerDeletingRoom = null;
  }

  executeOwnerDeleteRoom(): void {
    if (!this.ownerDeletingRoom) return;
    this.ownerDeletingLoading = true;
    const roomId = this.ownerDeletingRoom.id;
    const roomTitle = this.ownerDeletingRoom.title;
    this.api.deleteRoom(roomId).subscribe({
      next: res => {
        this.ownerDeletingLoading = false;
        if (res.success) {
          this.closeOwnerDeleteRoomModal();
          this.showToast(`Publicación "${roomTitle}" quitada exitosamente del sistema`, 'info');
          this.loadOwnerData();
          this.loadRooms();
        }
      },
      error: err => {
        this.ownerDeletingLoading = false;
        this.showToast(err.error?.message || 'Error al quitar la publicación', 'error');
      }
    });
  }

  // ==========================================
  // MODO ADMINISTRADOR GENERAL (ABANCAY, APURÍMAC)
  // ==========================================
  loadAdminData(): void {
    if (!this.auth.isAdmin()) return;
    this.loadingAdmin.set(true);

    this.api.getAdminStats().subscribe({
      next: res => {
        if (res.success) {
          this.adminStats.set(res.data);
        }
      }
    });

    this.api.getPendingRooms().subscribe({
      next: res => {
        if (res.success) {
          this.pendingRooms.set(res.data || []);
        }
        this.loadingAdmin.set(false);
      },
      error: () => this.loadingAdmin.set(false)
    });

    this.api.getAllRoomsAdmin().subscribe({
      next: res => {
        if (res.success) {
          this.adminAllRooms.set(res.data || []);
        }
      }
    });

    this.loadAdminUsers();
  }

  loadAdminUsers(): void {
    if (!this.auth.isAdmin()) return;
    this.loadingAdminUsers.set(true);
    this.api.getAdminUsers().subscribe({
      next: res => {
        if (res.success) this.adminUsers.set(res.data || []);
        this.loadingAdminUsers.set(false);
      },
      error: err => {
        this.loadingAdminUsers.set(false);
        this.showToast(err.error?.message || 'No se pudo cargar la lista de usuarios', 'error');
      }
    });
  }

  get filteredAdminUsers(): User[] {
    const keyword = this.adminUserSearchKeyword.trim().toLowerCase();
    return this.adminUsers().filter(user => {
      const fullName = `${user.firstName || ''} ${user.lastName || ''}`.toLowerCase();
      const matchesKeyword = !keyword || fullName.includes(keyword) || user.email.toLowerCase().includes(keyword);
      const matchesRole = this.adminUserFilterRole === 'ALL' || user.role === this.adminUserFilterRole;
      return matchesKeyword && matchesRole;
    });
  }

  adminUserRoleLabel(role: string): string {
    return role === 'ROLE_ADMIN' ? 'Administrador' : role === 'ROLE_OWNER' ? 'Propietario' : 'Inquilino';
  }

  adminUserStatusLabel(status: string): string {
    return status === 'ACTIVE' ? 'Activo' : status === 'INACTIVE' ? 'Inactivo' : 'Suspendido';
  }

  approveRoom(room: Room): void {
    this.api.approveRoom(room.id).subscribe({
      next: res => {
        if (res.success) {
          this.showToast(`¡Anuncio "${room.title}" aprobado y publicado en Abancay!`, 'success');
          this.loadAdminData();
          this.loadRooms();
        }
      },
      error: err => {
        const msg = err.error?.message || 'Error al aprobar el anuncio';
        this.showToast(msg, 'error');
      }
    });
  }

  rejectRoom(room: Room): void {
    const reason = prompt('Motivo del rechazo de publicación:', 'Comprobante Yape/Plin no verificado o datos incompletos');
    if (reason === null) return;

    this.api.rejectRoom(room.id, reason).subscribe({
      next: res => {
        if (res.success) {
          this.showToast(`Anuncio "${room.title}" rechazado`, 'info');
          this.loadAdminData();
          this.loadRooms();
        }
      },
      error: err => {
        const msg = err.error?.message || 'Error al rechazar el anuncio';
        this.showToast(msg, 'error');
      }
    });
  }

  // ==========================================
  // GESTIÓN CRUD DE ANUNCIOS Y REPORTES (ADMIN GENERAL)
  // ==========================================
  get filteredAdminRooms(): Room[] {
    const kw = (this.adminSearchKeyword || '').trim().toLowerCase();
    const st = this.adminFilterStatus;
    return this.adminAllRooms().filter(r => {
      const matchKw = !kw ||
        (r.title && r.title.toLowerCase().includes(kw)) ||
        (r.propertyAddress && r.propertyAddress.toLowerCase().includes(kw)) ||
        (r.propertyCity && r.propertyCity.toLowerCase().includes(kw)) ||
        (r.ownerName && r.ownerName.toLowerCase().includes(kw)) ||
        (r.description && r.description.toLowerCase().includes(kw));
      const matchSt = st === 'ALL' || r.status === st;
      return matchKw && matchSt;
    });
  }

  adminRoomStatusCount(status: Room['status']): number {
    return this.adminAllRooms().filter(room => room.status === status).length;
  }

  get adminReportStats() {
    const rooms = this.adminAllRooms();
    const total = rooms.length;
    const available = rooms.filter(r => r.status === 'AVAILABLE').length;
    const occupied = rooms.filter(r => r.status === 'OCCUPIED' || r.status === 'RENTED').length;
    const pending = this.pendingRooms().length;
    // Solo cuentan las tarifas efectivamente pagadas por Mercado Pago (antes se multiplicaba el total de cuartos)
    const feePaidRooms = rooms.filter(r => r.publicationFeePaid);
    const feesCollected = feePaidRooms.reduce((s, r) => s + (r.publicationFeeAmount ?? this.publicationFee), 0);
    const avgPrice = total > 0 ? Math.round(rooms.reduce((s, r) => s + (r.pricePerMonth || 0), 0) / total) : 0;
    const feePaidCount = feePaidRooms.length;
    const feePendingCount = total - feePaidCount;

    const tamburco = rooms.filter(r => {
      const txt = `${r.propertyAddress || ''} ${r.propertyCity || ''} ${r.title || ''}`.toLowerCase();
      return txt.includes('tamburco');
    }).length;

    const centro = rooms.filter(r => {
      const txt = `${r.propertyAddress || ''} ${r.propertyCity || ''} ${r.title || ''}`.toLowerCase();
      return txt.includes('centro') || txt.includes('plaza') || txt.includes('lima') || txt.includes('mercado');
    }).length;

    const utea = rooms.filter(r => {
      const txt = `${r.propertyAddress || ''} ${r.propertyCity || ''} ${r.title || ''}`.toLowerCase();
      return txt.includes('utea') || txt.includes('américa') || txt.includes('americas');
    }).length;

    const unamba = rooms.filter(r => {
      const txt = `${r.propertyAddress || ''} ${r.propertyCity || ''} ${r.title || ''}`.toLowerCase();
      return txt.includes('unamba') || txt.includes('arenas');
    }).length;

    return {
      total,
      available,
      occupied,
      pending,
      feesCollected,
      avgPrice,
      feePaidCount,
      feePendingCount,
      tamburco,
      centro,
      utea,
      unamba
    };
  }

  openAdminEditModal(room: Room): void {
    this.adminEditingRoom = room;
    this.adminEditTitle = room.title;
    this.adminEditPrice = room.pricePerMonth ?? 0;
    this.adminEditDeposit = room.depositPrice ?? 0;
    this.adminEditSalePrice = room.salePrice ?? null;
    this.adminEditType = normalizeRoomType(room.roomType);
    this.adminEditStatus = room.status;
    this.adminEditBathroom = room.privateBathroom;
    this.adminEditWifi = room.offersWifi;
    this.adminEditPets = room.acceptsPets;
    this.showAdminEditModal.set(true);
  }

  closeAdminEditModal(): void {
    this.showAdminEditModal.set(false);
    this.adminEditingRoom = null;
    this.adminEditTitle = '';
    this.adminEditPrice = 0;
    this.adminEditDeposit = 0;
    this.adminEditStatus = 'AVAILABLE';
  }

  saveAdminEditRoom(): void {
    if (!this.adminEditingRoom) return;
    if (!this.adminEditTitle.trim()) {
      this.showToast('El título del anuncio es obligatorio', 'error');
      return;
    }
    this.adminEditSaving = true;
    const roomId = this.adminEditingRoom.id;
    const forSale = isForSale(this.adminEditingRoom);
    this.api.updateRoomAdmin(roomId, {
      title: this.adminEditTitle.trim(),
      pricePerMonth: forSale ? null : this.adminEditPrice,
      depositPrice: forSale ? null : this.adminEditDeposit,
      salePrice: forSale ? this.adminEditSalePrice : null,
      roomType: this.adminEditType,
      status: this.adminEditStatus,
      privateBathroom: this.adminEditBathroom,
      offersWifi: this.adminEditWifi,
      acceptsPets: this.adminEditPets
    }).subscribe({
      next: res => {
        this.adminEditSaving = false;
        if (res.success) {
          this.closeAdminEditModal();
          this.showToast(`¡Anuncio #${roomId} actualizado correctamente por el Administrador!`, 'success');
          this.loadAdminData();
          this.loadRooms();
        }
      },
      error: err => {
        this.adminEditSaving = false;
        this.showToast(err.error?.message || 'Error al actualizar el anuncio', 'error');
      }
    });
  }

  openAdminDeleteModal(room: Room): void {
    this.adminDeletingRoom = room;
    this.showAdminDeleteModal.set(true);
  }

  closeAdminDeleteModal(): void {
    this.showAdminDeleteModal.set(false);
    this.adminDeletingRoom = null;
  }

  executeAdminDeleteRoom(): void {
    if (!this.adminDeletingRoom) return;
    this.adminDeletingLoading = true;
    const roomId = this.adminDeletingRoom.id;
    this.api.deleteRoomAdmin(roomId).subscribe({
      next: res => {
        this.adminDeletingLoading = false;
        if (res.success) {
          this.closeAdminDeleteModal();
          this.showToast(`Anuncio #${roomId} eliminado definitivamente del sistema`, 'info');
          this.loadAdminData();
          this.loadRooms();
        }
      },
      error: err => {
        this.adminDeletingLoading = false;
        this.showToast(err.error?.message || 'Error al eliminar el anuncio', 'error');
      }
    });
  }

  printAdminReport(): void {
    this.exportInventoryToPdf();
  }

  // ==========================================
  // EXPORTACIÓN DE AUDITORÍA DETALLADA (PDF & EXCEL)
  // ==========================================
  exportInventoryToExcel(): void {
    const rooms = this.adminAllRooms();
    if (!rooms || rooms.length === 0) {
      this.showToast('No hay datos en el inventario para exportar', 'info');
      return;
    }

    const now = new Date();
    const dateStr = now.toLocaleDateString('es-PE', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-');
    const timeStr = now.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });

    let html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>Auditoria Inventario General</x:Name>
                <x:WorksheetOptions>
                  <x:DisplayGridlines/>
                </x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
        <style>
          th { background-color: #0052ff; color: #ffffff; font-weight: bold; border: 1px solid #cbd5e1; padding: 10px 14px; font-size: 11pt; text-align: left; }
          td { border: 1px solid #e2e8f0; padding: 8px 12px; font-size: 10pt; font-family: Calibri, sans-serif; }
          .title { font-size: 16pt; font-weight: bold; color: #0052ff; }
          .subtitle { font-size: 10pt; color: #475569; }
          .price { font-weight: bold; color: #059669; }
        </style>
      </head>
      <body>
        <table>
          <tr><td colspan="8" class="title">ROOMIGO - AUDITORÍA DETALLADA DEL INVENTARIO GENERAL</td></tr>
          <tr><td colspan="8" class="subtitle">Provincia de Abancay, Región Apurímac • Fecha de emisión: ${dateStr} ${timeStr} • Total registros: ${rooms.length} cuartos</td></tr>
          <tr><td colspan="8"></td></tr>
          <thead>
            <tr>
              <th style="width: 70px; text-align: center;">ID</th>
              <th style="width: 260px;">Habitación / Inmueble</th>
              <th style="width: 190px;">Propietario</th>
              <th style="width: 240px;">Dirección en Abancay</th>
              <th style="width: 130px; text-align: right;">Precio / Mes (PEN)</th>
              <th style="width: 110px; text-align: center;">Billetera</th>
              <th style="width: 140px; text-align: center;">Código Op.</th>
              <th style="width: 130px; text-align: center;">Estado</th>
            </tr>
          </thead>
          <tbody>
    `;

    rooms.forEach(r => {
      const price = Number(r.pricePerMonth || 0).toFixed(2);
      const owner = r.ownerName || 'Propietario';
      const address = r.propertyAddress || 'Abancay';
      const wallet = r.paymentMethod || 'YAPE';
      const opCode = r.paymentReference || 'N/A';
      const statusText = r.status === 'AVAILABLE' ? 'DISPONIBLE' : (r.status === 'RENTED' ? 'ALQUILADO' : r.status);

      html += `
        <tr>
          <td style="text-align: center;">#${r.id}</td>
          <td><b>${r.title}</b></td>
          <td>${owner}</td>
          <td>${address}</td>
          <td class="price" style="text-align: right;">S/. ${price}</td>
          <td style="text-align: center;">${wallet}</td>
          <td style="text-align: center;">${opCode}</td>
          <td style="text-align: center;">${statusText}</td>
        </tr>
      `;
    });

    html += `
          </tbody>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Auditoria_Inventario_General_Abancay_${dateStr}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    this.showToast('Auditoría del Inventario exportada a Excel exitosamente', 'success');
  }

  exportInventoryToPdf(): void {
    const rooms = this.adminAllRooms();
    if (!rooms || rooms.length === 0) {
      this.showToast('No hay datos en el inventario para descargar', 'info');
      return;
    }

    const now = new Date();
    const fileDate = now.toISOString().slice(0, 10);
    const dateFormatted = now.toLocaleDateString('es-PE', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
    const adminUser = this.auth.currentUser();
    const adminName = adminUser
      ? `${adminUser.firstName || ''} ${adminUser.lastName || ''}`.trim()
      : 'Administrador General';
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

    doc.setProperties({
      title: 'Auditoría del Inventario General - RoomiGo',
      subject: 'Reporte de inventario',
      author: adminName,
      creator: 'RoomiGo'
    });
    doc.setTextColor(0, 82, 255);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('ROOMIGO · APURÍMAC', 14, 16);
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Auditoría del inventario · ${dateFormatted} · ${adminName}`, 14, 23);
    doc.setDrawColor(0, 82, 255);
    doc.setLineWidth(0.6);
    doc.line(14, 27, 283, 27);

    autoTable(doc, {
      startY: 33,
      head: [['ID', 'Habitación / Inmueble', 'Propietario', 'Dirección', 'Precio / Mes', 'Billetera', 'Código Op.', 'Estado']],
      body: rooms.map(room => [
        `#${room.id}`,
        room.title || 'Sin título',
        room.ownerName || 'Propietario',
        room.propertyAddress || 'Abancay',
        `S/. ${Number(room.pricePerMonth || 0).toFixed(2)}`,
        room.paymentMethod || 'YAPE',
        room.paymentReference || 'N/A',
        room.status === 'AVAILABLE' ? 'Disponible' : (room.status === 'RENTED' ? 'Alquilado' : room.status)
      ]),
      theme: 'grid',
      headStyles: { fillColor: [0, 82, 255], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.5, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 13, halign: 'center' },
        1: { cellWidth: 45 },
        2: { cellWidth: 35 },
        3: { cellWidth: 53 },
        4: { cellWidth: 25, halign: 'right' },
        5: { cellWidth: 24, halign: 'center' },
        6: { cellWidth: 30, halign: 'center' },
        7: { cellWidth: 25, halign: 'center' }
      },
      margin: { left: 14, right: 14 }
    });

    const finalY = (doc as any).lastAutoTable?.finalY || 40;
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Total de registros: ${rooms.length} · Documento generado desde RoomiGo.`, 14, finalY + 10);
    doc.save(`Auditoria_Inventario_General_Abancay_${fileDate}.pdf`);
    this.showToast('Reporte PDF descargado exitosamente', 'success');
  }

  private exportInventoryToPdfLegacy(): void {
    const rooms = this.adminAllRooms();
    if (!rooms || rooms.length === 0) {
      this.showToast('No hay datos en el inventario para imprimir', 'info');
      return;
    }

    const now = new Date();
    const dateFormatted = now.toLocaleDateString('es-PE', { 
      day: '2-digit', 
      month: 'long', 
      year: 'numeric' 
    });
    const timeFormatted = now.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
    const adminUser = this.auth.currentUser();
    const adminName = adminUser ? `${adminUser.firstName || ''} ${adminUser.lastName || ''}`.trim() : 'Administrador General';

    const printWindow = window.open('', '_blank', 'width=1050,height=800');
    if (!printWindow) {
      this.showToast('Por favor permite ventanas emergentes para imprimir el reporte PDF', 'info');
      return;
    }

    let rowsHtml = '';
    rooms.forEach(r => {
      const price = Number(r.pricePerMonth || 0).toFixed(2);
      const owner = r.ownerName || 'Propietario';
      const address = r.propertyAddress || 'Abancay';
      const wallet = r.paymentMethod || 'YAPE';
      const opCode = r.paymentReference || 'N/A';
      const statusLabel = r.status === 'AVAILABLE' ? 'Disponible' : (r.status === 'RENTED' ? 'Alquilado' : r.status);
      const statusClass = r.status === 'AVAILABLE' ? 'status-available' : 'status-rented';

      rowsHtml += `
        <tr>
          <td class="center font-mono">#${r.id}</td>
          <td><strong>${r.title}</strong></td>
          <td>${owner}</td>
          <td>${address}</td>
          <td class="right text-emerald"><strong>S/. ${price}</strong></td>
          <td class="center"><span class="wallet-pill">${wallet}</span></td>
          <td class="center font-mono">${opCode}</td>
          <td class="center"><span class="badge ${statusClass}">${statusLabel}</span></td>
        </tr>
      `;
    });

    const docContent = `
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="utf-8">
        <title>Auditoría del Inventario General - RoomiGo</title>
        <style>
          @page {
            size: A4 landscape;
            margin: 1.2cm 1.5cm;
          }
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            color: #0f172a;
            background: #ffffff;
            padding: 24px;
            font-size: 11px;
            line-height: 1.4;
          }
          .header-bar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2.5px solid #0052ff;
            padding-bottom: 14px;
            margin-bottom: 16px;
          }
          .brand-title {
            font-size: 18px;
            font-weight: 800;
            color: #0052ff;
            letter-spacing: -0.5px;
          }
          .brand-subtitle {
            font-size: 11px;
            color: #475569;
            margin-top: 3px;
          }
          .meta-info {
            text-align: right;
            font-size: 10px;
            color: #64748b;
          }
          .meta-info strong { color: #0f172a; }
          .summary-strip {
            display: flex;
            gap: 16px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 9px 14px;
            margin-bottom: 16px;
          }
          .summary-item {
            font-size: 10.5px;
            color: #475569;
          }
          .summary-item strong {
            color: #0052ff;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10.5px;
            margin-bottom: 20px;
          }
          th {
            background-color: #0052ff;
            color: #ffffff;
            font-weight: 700;
            text-align: left;
            padding: 8px 10px;
            border: 1px solid #0044d4;
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: 0.03em;
          }
          td {
            padding: 7px 10px;
            border: 1px solid #e2e8f0;
            color: #334155;
            vertical-align: middle;
          }
          tr:nth-child(even) {
            background-color: #f8fafc;
          }
          .center { text-align: center; }
          .right { text-align: right; }
          .font-mono { font-family: monospace; font-size: 10px; }
          .text-emerald { color: #059669; }
          .badge {
            display: inline-block;
            padding: 2px 7px;
            border-radius: 4px;
            font-size: 9.5px;
            font-weight: 700;
          }
          .status-available {
            background: #d1fae5;
            color: #047857;
            border: 1px solid #a7f3d0;
          }
          .status-rented {
            background: #fee2e2;
            color: #b91c1c;
            border: 1px solid #fecaca;
          }
          .wallet-pill {
            background: #eff6ff;
            color: #0052ff;
            border: 1px solid #bfdbfe;
            padding: 2px 6px;
            border-radius: 4px;
            font-weight: 700;
            font-size: 9.5px;
          }
          .footer-sign {
            margin-top: 25px;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            padding-top: 15px;
            border-top: 1px dashed #cbd5e1;
            font-size: 9.5px;
            color: #64748b;
          }
          @media print {
            body { padding: 0; }
            .no-print { display: none !important; }
          }
        </style>
      </head>
      <body>
        <div class="header-bar">
          <div>
            <div class="brand-title">ROOMIGO • APURÍMAC</div>
            <div class="brand-subtitle">Auditoría Detallada del Inventario General de Cuartos y Alojamiento</div>
          </div>
          <div class="meta-info">
            <div>Fecha: <strong>${dateFormatted} - ${timeFormatted}</strong></div>
            <div>Emitido por: <strong>${adminName}</strong></div>
            <div>Jurisdicción: <strong>Provincia de Abancay, Región Apurímac</strong></div>
          </div>
        </div>

        <div class="summary-strip">
          <div class="summary-item">Total Registros: <strong>${rooms.length} habitaciones</strong></div>
          <div class="summary-item">Disponibles: <strong>${this.adminReportStats.available}</strong></div>
          <div class="summary-item">Ocupados: <strong>${this.adminReportStats.occupied}</strong></div>
          <div class="summary-item">Recaudación Tarifas (S/. 15): <strong>S/. ${this.adminReportStats.feesCollected}.00</strong></div>
          <div class="summary-item">Base de Datos: <strong>PostgreSQL</strong></div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 5%; text-align: center;">ID</th>
              <th style="width: 25%;">Habitación / Inmueble</th>
              <th style="width: 18%;">Propietario</th>
              <th style="width: 20%;">Dirección (Abancay)</th>
              <th style="width: 10%; text-align: right;">Precio / Mes</th>
              <th style="width: 7%; text-align: center;">Billetera</th>
              <th style="width: 8%; text-align: center;">Código Op.</th>
              <th style="width: 7%; text-align: center;">Estado</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="footer-sign">
          <div>Documento emitido electrónicamente desde la plataforma oficial RoomiGo. Válido para control y auditoría general.</div>
          <div>Página 1 de 1</div>
        </div>

        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 300);
          };
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(docContent);
    printWindow.document.close();
  }

  // ==========================================
  // CONFIGURACIÓN MANUAL DE UBICACIÓN (ADMIN GENERAL)
  // ==========================================
  openEditLocationModal(room: Room): void {
    this.editLocationRoom = room;
    this.editAddress = room.propertyAddress || '';
    this.editDistrict = room.propertyCity || 'Abancay';
    this.editReference = '';
    this.editLatitude = room.latitude?.toString() ?? '';
    this.editLongitude = room.longitude?.toString() ?? '';
    this.showEditLocationModal.set(true);
  }

  closeEditLocationModal(): void {
    this.showEditLocationModal.set(false);
    this.resetEditLocationForm();
  }

  resetEditLocationForm(): void {
    this.editLocationRoom = null;
    this.editAddress = '';
    this.editDistrict = 'Abancay Centro';
    this.editReference = '';
    this.editLatitude = '-13.6339';
    this.editLongitude = '-72.8814';
    this.editLocationSaving = false;
  }

  setQuickCoordinates(zone: 'centro' | 'unamba' | 'utea' | 'tamburco' | 'patibamba'): void {
    if (zone === 'centro') {
      this.editLatitude = '-13.6339';
      this.editLongitude = '-72.8814';
      this.editDistrict = 'Abancay Centro';
      if (!this.editAddress) this.editAddress = 'Jr. Lima / Plaza de Armas';
    } else if (zone === 'unamba') {
      this.editLatitude = '-13.6190';
      this.editLongitude = '-72.8715';
      this.editDistrict = 'Tamburco (UNAMBA)';
      if (!this.editAddress) this.editAddress = 'Av. Arenas s/n frente a UNAMBA';
    } else if (zone === 'utea') {
      this.editLatitude = '-13.6385';
      this.editLongitude = '-72.8860';
      this.editDistrict = 'Las Américas (UTEA)';
      if (!this.editAddress) this.editAddress = 'Av. Perú cuadra 3 cerca a UTEA';
    } else if (zone === 'tamburco') {
      this.editLatitude = '-13.6150';
      this.editLongitude = '-72.8700';
      this.editDistrict = 'Tamburco';
      if (!this.editAddress) this.editAddress = 'Plaza Principal de Tamburco';
    } else if (zone === 'patibamba') {
      this.editLatitude = '-13.6280';
      this.editLongitude = '-72.8750';
      this.editDistrict = 'Patibamba Baja';
      if (!this.editAddress) this.editAddress = 'Sector Patibamba Baja';
    }
  }

  saveRoomLocation(): void {
    if (!this.editLocationRoom) return;
    if (!this.editAddress.trim()) {
      this.showToast('Ingresa la dirección o calle del cuarto en Abancay', 'error');
      return;
    }

    this.editLocationSaving = true;
    const roomId = this.editLocationRoom.id;
    const fullAddress = this.editReference.trim()
      ? `${this.editAddress.trim()} (Ref: ${this.editReference.trim()})`
      : this.editAddress.trim();

    this.api.updateRoomLocation(roomId, {
      address: fullAddress,
      district: this.editDistrict.trim() || 'Abancay',
      city: 'Abancay',
      latitude: this.editLatitude,
      longitude: this.editLongitude
    }).subscribe({
      next: res => {
        this.editLocationSaving = false;
        if (res.success) {
          this.closeEditLocationModal();
          this.showToast(`¡Ubicación del cuarto #${roomId} fijada manualmente con éxito!`, 'success');
          this.loadAdminData();
          this.loadRooms();
        }
      },
      error: err => {
        this.editLocationSaving = false;
        const msg = err.error?.message || 'Error al actualizar la ubicación manual';
        this.showToast(msg, 'error');
      }
    });
  }

  // ==========================================
  // GOOGLE MAPS ZONE SELECTOR (ABANCAY)
  // ==========================================
  selectMapZone(zone: string): void {
    this.activeMapZone.set(zone);
    let mapQuery = 'Abancay, Apurimac, Peru';
    let zoom = 14;

    switch (zone) {
      case 'unamba':
        mapQuery = 'Universidad Nacional Micaela Bastidas de Apurimac, Abancay';
        zoom = 16;
        break;
      case 'utea':
        mapQuery = 'Universidad Tecnologica de los Andes, Abancay';
        zoom = 16;
        break;
      case 'centro':
        mapQuery = 'Plaza de Armas de Abancay, Apurimac';
        zoom = 16;
        break;
      case 'tamburco':
        mapQuery = 'Tamburco, Abancay, Peru';
        zoom = 15;
        break;
      case 'patibamba':
        mapQuery = 'Patibamba Baja, Abancay, Peru';
        zoom = 15;
        break;
      default:
        mapQuery = 'Abancay, Apurimac, Peru';
        zoom = 14;
    }

    const encoded = encodeURIComponent(mapQuery);
    this.currentMapUrl.set(`https://maps.google.com/maps?q=${encoded}&t=&z=${zoom}&ie=UTF8&iwloc=&output=embed`);
  }

  exploreMapZone(zone: string): void {
    this.selectMapZone(zone);
    this.applyChipFilter(zone);
    this.scrollToSection('cuartos-section');
  }

  // ==========================================
  // STAR RATING METHODS
  // ==========================================
  setRating(star: number): void {
    this.reviewRating = star;
  }

  setHoverRating(star: number): void {
    this.hoverRating.set(star);
  }

  // ==========================================
  // AUTHENTICATION MODAL & DEMO LOGINS
  // ==========================================
  openRegistration(): void {
    this.authMode.set('register');
    this.authEmailVerifiedByGoogle = false;
    this.authError = '';
    this.authSuccessMessage = '';
    this.showAuthModal.set(true);
  }

  closeAuth(): void {
    this.showAuthModal.set(false);
    this.resetAuthForm();
  }

  resetAuthForm(): void {
    this.authEmail = '';
    this.authEmailVerifiedByGoogle = false;
    this.authPassword = '';
    this.authConfirmPassword = '';
    this.showAuthPassword.set(false);
    this.showAuthConfirmPassword.set(false);
    this.authFirstName = '';
    this.authLastName = '';
    this.authPhone = '';
    this.authRole = '';
    this.authFieldErrors = {};
    this.authError = '';
    this.authSuccessMessage = '';
    this.authOtpCode = '';
    this.authResetEmail = '';
    this.authResetCode = '';
    this.authNewPassword = '';
    this.authResetStep = 'REQUEST_CODE';
    this.authResetSuccessMessage = '';
    this.authRememberMe = false;
  }

  sanitizeAuthPhone(value: string): string {
    return (value || '').replace(/\D/g, '').slice(0, 9);
  }

  clearAuthFieldError(field: keyof AuthFieldErrors): void {
    if (this.authFieldErrors[field]) {
      const { [field]: _removed, ...remaining } = this.authFieldErrors;
      this.authFieldErrors = remaining;
    }
  }

  private showFirstAuthFieldError(errors: AuthFieldErrors): void {
    this.authFieldErrors = errors;
    const firstField = Object.keys(errors)[0];
    if (!firstField) return;
    window.setTimeout(() => {
      document.getElementById(`register-${firstField}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  authPasswordHasMinLength(): boolean {
    return this.authPassword.length >= 8;
  }

  authPasswordHasUppercase(): boolean {
    return /[A-ZÁÉÍÓÚÜÑ]/.test(this.authPassword);
  }

  authPasswordHasNumber(): boolean {
    return /\d/.test(this.authPassword);
  }

  authPasswordHasSpecialCharacter(): boolean {
    return /[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\d\s]/.test(this.authPassword);
  }

  authPasswordIsValid(): boolean {
    return this.authPasswordHasMinLength()
      && this.authPasswordHasUppercase()
      && this.authPasswordHasNumber()
      && this.authPasswordHasSpecialCharacter();
  }

  authPasswordsMatch(): boolean {
    return Boolean(this.authConfirmPassword) && this.authPassword === this.authConfirmPassword;
  }

  isAllowedEmail(value: string): boolean {
    const email = (value || '').trim().toLowerCase();
    return /^[^\s@]+@(gmail|hotmail|outlook)\.com$/.test(email)
      || /^[^\s@]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.edu\.pe$/.test(email);
  }

  submitAuth(mode: 'login' | 'register'): void {
    if (this.authLoading) return;
    this.authError = '';
    this.authSuccessMessage = '';
    const emailVal = this.authEmail.trim();
    const passwordVal = this.authPassword;
    const isRegister = mode === 'register';

    if (isRegister) {
      const firstName = this.authFirstName.trim();
      const lastName = this.authLastName.trim();
      const phone = this.sanitizeAuthPhone(this.authPhone);
      const errors: AuthFieldErrors = {};

      if (!firstName || firstName.length < 2 || firstName.length > 50) errors.firstName = 'Por favor, ingresa tu nombre.';
      if (!lastName || lastName.length < 2 || lastName.length > 50) errors.lastName = 'Por favor, ingresa tu apellido.';
      if (!this.authRole) errors.role = 'Selecciona si buscas cuarto o tienes cuartos.';
      if (!/^\d{9}$/.test(phone)) errors.phone = 'Ingresa tu número de celular de 9 dígitos.';
      if (!this.isAllowedEmail(emailVal)) errors.email = 'Ingresa un correo electrónico válido.';
      if (!this.authPasswordIsValid()) errors.password = 'La contraseña debe cumplir con los 4 requisitos de seguridad.';
      if (!this.authConfirmPassword) errors.confirmPassword = 'Confirma tu contraseña.';
      else if (passwordVal !== this.authConfirmPassword) errors.confirmPassword = 'Las contraseñas no coinciden';

      if (errors.phone) errors.phone = 'Ingresa tu n\u00famero de celular de 9 d\u00edgitos.';
      if (errors.email) errors.email = 'Ingresa un correo electr\u00f3nico v\u00e1lido.';
      if (errors.password) errors.password = 'La contrase\u00f1a debe cumplir con los 4 requisitos de seguridad.';
      if (errors.confirmPassword && !this.authConfirmPassword) errors.confirmPassword = 'Confirma tu contrase\u00f1a.';

      if (Object.keys(errors).length) {
        this.showFirstAuthFieldError(errors);
        return;
      }
      this.authFieldErrors = {};
    }

    // Validación rápida e instantánea de campos requeridos
    if (!emailVal && !passwordVal) {
      this.authError = isRegister
        ? 'Por favor ingresa tu correo y contraseña para crear tu cuenta.'
        : 'Por favor ingresa tu correo y contraseña.';
      return;
    }
    if (!emailVal) {
      this.authError = 'Por favor ingresa tu correo electrónico.';
      return;
    }
    // Validación básica de formato de correo
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailVal)) {
      this.authError = 'El formato del correo electrónico no es válido.';
      return;
    }
    if (!this.isAllowedEmail(emailVal)) {
      this.authError = 'Usa Gmail, Hotmail, Outlook o tu correo institucional terminado en .edu.pe.';
      return;
    }
    if (!passwordVal) {
      this.authError = 'Por favor ingresa tu contraseña.';
      return;
    }

    if (isRegister) {
      const firstName = this.authFirstName.trim();
      const lastName = this.authLastName.trim();
      if (!firstName || !lastName) {
        this.authError = 'Por favor ingresa tu nombre y apellido.';
        return;
      }
      if (firstName.length < 2 || lastName.length < 2) {
        this.authError = 'El nombre y el apellido deben tener al menos 2 caracteres.';
        return;
      }
      if (firstName.length > 50 || lastName.length > 50) {
        this.authError = 'El nombre y el apellido no pueden superar los 50 caracteres.';
        return;
      }
      if (passwordVal.length < 8) {
        this.authError = 'La contraseña debe tener al menos 8 caracteres.';
        return;
      }
      if (!this.authPasswordIsValid()) {
        this.authError = 'La contraseña debe tener 8 caracteres e incluir una mayúscula, un número y un símbolo.';
        return;
      }
      if (!this.authConfirmPassword) {
        this.authError = 'Por favor confirma tu contraseña.';
        return;
      }
      if (passwordVal !== this.authConfirmPassword) {
        this.authError = 'Las contraseñas no coinciden. Por favor verifica ambos campos.';
        return;
      }
    }

    this.authLoading = true;
    if (!isRegister) {
      this.auth.login({ email: emailVal, password: passwordVal }).subscribe({
        next: res => {
          this.authLoading = false;
          if (res.success) {
            // Limpieza estricta de formularios y seguridad (no guardar correos ni claves en memoria de formulario)
            this.closeAuth();
            this.showToast(`¡Bienvenido de nuevo, ${res.data.user.firstName}!`, 'success');
            if (this.auth.isAdmin()) {
              this.activeTab.set('admin-panel');
              this.loadAdminData();
            } else if (this.auth.isOwner()) {
              this.activeTab.set('owner-panel');
              this.loadOwnerData();
            } else {
              this.activeTab.set('my-bookings');
              this.loadTenantBookings();
            }
          }
        },
        error: err => {
          this.authLoading = false;
          if (err.status === 401 && err.error?.message === 'Verifica tu correo electrónico antes de iniciar sesión.') {
            this.openEmailVerification(emailVal);
            return;
          }
          this.authError = apiErrorMessage(err, 'Correo o contraseña incorrectos');
          this.cdr.markForCheck();
        }
      });
    } else {
      this.auth.register({
        firstName: this.authFirstName.trim(),
        lastName: this.authLastName.trim(),
        email: emailVal,
        password: passwordVal,
        phone: this.authPhone.trim(),
        role: this.authRole as UserRole
      }).subscribe({
        next: res => {
          this.authLoading = false;
          if (res.success) {
            this.openEmailVerification(emailVal);
          } else {
            this.authError = res.message || 'No se pudo completar el registro. Inténtalo nuevamente.';
          }
        },
        error: err => {
          this.authLoading = false;
          const details = err.error?.errors?.join(', ');
          this.authError = err.status === 409
            ? (err.error?.message || 'Este correo ya está registrado. Inicia sesión o utiliza otro correo.')
            : (details || err.error?.message || 'Error al registrar la cuenta');
        }
      });
    }
  }

  // ==========================================
  // RECUPERACIÓN DE CONTRASEÑAS FUNCIONAL
  // ==========================================
  private openEmailVerification(email: string): void {
    this.authEmail = email;
    this.authPassword = '';
    this.authConfirmPassword = '';
    this.showAuthPassword.set(false);
    this.showAuthConfirmPassword.set(false);
    this.authOtpCode = '';
    this.authError = '';
    this.authSuccessMessage = '';
    this.authMode.set('verify');
    this.showAuthModal.set(true);
  }

  verifyRegistrationOtp(): void {
    if (this.authLoading) return;
    this.authError = '';
    this.authSuccessMessage = '';
    if (!/^[0-9]{6}$/.test(this.authOtpCode)) { this.authError = 'Ingresa los 6 dígitos del código.'; return; }
    this.authLoading = true;
    const email = this.authEmail.trim();
    this.auth.verifyOtp(email, this.authOtpCode).subscribe({
      next: () => {
        this.authLoading = false;
        this.openSignInPage(email);
        this.authSuccessMessage = '¡Cuenta verificada! Ya puedes iniciar sesión.';
        this.cdr.markForCheck();
      },
      error: err => {
        this.authLoading = false;
        this.authError = apiErrorMessage(err, 'No se pudo verificar el código.');
        this.cdr.markForCheck();
      }
    });
  }

  resendRegistrationOtp(): void {
    if (this.authLoading) return;
    this.authError = '';
    this.authSuccessMessage = '';
    this.authLoading = true;
    this.auth.resendOtp(this.authEmail.trim()).subscribe({
      next: () => {
        this.authLoading = false;
        this.authSuccessMessage = 'Si tu cuenta está pendiente, enviamos un código nuevo.';
        this.cdr.markForCheck();
      },
      error: err => {
        this.authLoading = false;
        this.authError = apiErrorMessage(err, 'No se pudo reenviar el código.');
        this.cdr.markForCheck();
      }
    });
  }

  openForgotPassword(): void {
    this.authError = '';
    this.authResetSuccessMessage = '';
    this.authResetEmail = this.authEmail.trim();
    this.authResetCode = '';
    this.authNewPassword = '';
    this.authConfirmPassword = '';
    this.authResetStep = 'REQUEST_CODE';
    this.authMode.set('forgot');
    this.showAuthModal.set(true);
  }

  requestResetCode(): void {
    this.authError = '';
    this.authResetSuccessMessage = '';
    if (!this.authResetEmail.trim() || !this.authResetEmail.includes('@')) {
      this.authError = 'Por favor ingresa un correo electrónico válido.';
      return;
    }

    this.authResetLoading = true;
    this.auth.requestPasswordReset(this.authResetEmail.trim()).subscribe({
      next: res => {
        this.authResetLoading = false;
        if (res.success) {
          this.authResetStep = 'ENTER_NEW_PASSWORD';
          this.authResetSuccessMessage = res.message;
        } else {
          this.authError = res.message;
        }
        this.cdr.markForCheck(); // sin zone.js: la respuesta llega fuera de un evento de la vista
      },
      error: err => {
        this.authResetLoading = false;
        this.authError = apiErrorMessage(err, 'No se pudo enviar el código. Inténtalo de nuevo.');
        this.cdr.markForCheck();
      }
    });
  }

  submitResetPassword(): void {
    this.authError = '';
    this.authResetSuccessMessage = '';

    if (!this.authResetCode.trim() || this.authResetCode.trim().length !== 6) {
      this.authError = 'Ingresa el código de 6 dígitos que fue enviado a tu correo.';
      return;
    }

    const weakness = passwordWeakness(this.authNewPassword);
    if (weakness) {
      this.authError = weakness;
      return;
    }

    if (this.authNewPassword !== this.authConfirmPassword) {
      this.authError = 'Las contraseñas no coinciden. Por favor verifícalas.';
      return;
    }

    this.authResetLoading = true;
    this.auth.resetPassword(this.authResetEmail.trim(), this.authResetCode.trim(), this.authNewPassword).subscribe({
      next: res => {
        this.authResetLoading = false;
        if (res.success) {
          this.openSignInPage(this.authResetEmail.trim());
          this.showToast(res.message || 'Tu contraseña se actualizó. Ya puedes iniciar sesión.', 'success');
        } else {
          this.authError = res.message;
        }
      },
      error: err => {
        this.authResetLoading = false;
        this.authError = apiErrorMessage(err, 'No se pudo restablecer la contraseña.');
        this.cdr.markForCheck();
      }
    });
  }

  // ==========================================
  // ACCESO CON GOOGLE (flujo en GoogleAuthService)
  // ==========================================
  private setupGoogleSignIn(): void {
    this.googleAuth.registrationPrefill.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(profile => {
      this.authMode.set('register');
      this.authEmail = profile.email;
      this.authFirstName = profile.firstName;
      this.authLastName = profile.lastName;
      this.authPhone = profile.phone;
      this.authEmailVerifiedByGoogle = true;
      this.authError = '';
      this.authSuccessMessage = 'Correo verificado con Google. Completa los demás campos para crear tu cuenta.';
      this.showAuthModal.set(true);
      this.cdr.markForCheck();
    });
    this.googleAuth.signedIn.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ user, isNew }) => {
      this.closeAuth();
      this.showToast(isNew ? `¡Bienvenido a RoomiGo, ${user.firstName}!` : `¡Bienvenido de nuevo, ${user.firstName}!`, 'success');
      if (this.auth.isAdmin()) {
        this.activeTab.set('admin-panel');
        this.loadAdminData();
      } else if (this.auth.isOwner()) {
        this.activeTab.set('owner-panel');
        this.loadOwnerData();
      } else {
        this.activeTab.set('my-bookings');
        this.loadTenantBookings();
      }
    });
    this.googleAuth.failures.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(message => {
      this.authError = message;
      this.showToast(message, 'error');
      this.cdr.markForCheck();
    });
  }

  logout(): void {
    this.mobileMenuOpen.set(false);
    this.auth.logout();
    this.googleAuth.forgetAutoSelect();
    this.activeTab.set('explore');
    this.showToast('Has cerrado sesión correctamente', 'success');
  }

  // ==========================================
  // MI CUENTA (página /cuenta; el formulario vive en AccountComponent)
  // ==========================================
  openAccountPage(): void {
    this.mobileMenuOpen.set(false);
    this.switchTab('account');
    window.scrollTo({ top: 0 });
  }

  // ==========================================
  // CONFIGURACIONES (el tema vive en ThemeService)
  // ==========================================
  readonly showSettingsModal = signal<boolean>(false);
  readonly notificationsOpen = signal<boolean>(true);

  /** Tras cambiar de modo en Configuración: si estaba en un panel, abre el del modo nuevo. */
  openPanelForCurrentRole(): void {
    const tab = this.activeTab();
    if (tab !== 'owner-panel' && tab !== 'my-bookings') return;
    if (this.auth.isOwner()) {
      this.activeTab.set('owner-panel');
      this.loadOwnerData();
    } else if (this.auth.isTenant()) {
      this.activeTab.set('my-bookings');
      this.loadTenantBookings();
    }
  }

  openSettingsModal(): void {
    this.showSettingsModal.set(true);
  }

  closeSettingsModal(): void {
    this.showSettingsModal.set(false);
  }

  toggleNotifications(): void {
    this.notificationsOpen.update(v => !v);
  }

  // ==========================================
  // NAVIGATION & TABS
  // ==========================================
  switchTab(tab: AppTab): void {
    this.mobileMenuOpen.set(false);
    this.dashboardDrawerOpen.set(false);
    if (tab === 'account' && !this.auth.isLoggedIn()) {
      this.openSignInPage();
      return;
    }
    if (tab === 'my-bookings') {
      if (!this.auth.isLoggedIn()) {
        this.openSignInPage();
        return;
      }
      if (!this.auth.isTenant()) {
        this.showToast('Acceso exclusivo para inquilinos', 'info');
        return;
      }
    }
    if (tab === 'owner-panel') {
      if (!this.auth.isLoggedIn()) {
        this.showToast('Acceso exclusivo para propietarios', 'info');
        this.openSignInPage();
        return;
      }
      if (!this.auth.isOwner()) {
        this.showToast('Acceso exclusivo para propietarios', 'info');
        return;
      }
    }
    if (tab === 'admin-panel') {
      if (!this.auth.isLoggedIn()) {
        this.showToast('Acceso exclusivo para el Administrador General', 'info');
        this.openSignInPage();
        return;
      }
      if (!this.auth.isAdmin()) {
        this.showToast('Acceso exclusivo para el Administrador General', 'info');
        return;
      }
    }
    this.activeTab.set(tab);
    if (tab === 'my-bookings') this.loadTenantBookings();
    if (tab === 'owner-panel') this.loadOwnerData();
    if (tab === 'admin-panel') this.loadAdminData();
  }

  // ==========================================
  // TOAST NOTIFICATIONS
  // ==========================================
  showToast(message: string, type: 'success' | 'error' | 'info' = 'info'): void {
    if (this.toastTimeout) clearTimeout(this.toastTimeout);
    this.toast.set({ message, type });
    this.toastTimeout = setTimeout(() => {
      this.toast.set(null);
    }, 4000);
  }

  // ==========================================
  // PUBLIC SECTIONS SCROLL & HELP
  // ==========================================
  scrollToSection(sectionId: string): void {
    this.mobileMenuOpen.set(false);
    if (this.activeTab() !== 'explore') {
      this.switchTab('explore');
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          this.scrollToElement(el);
        }
      }, 150);
    } else {
      const el = document.getElementById(sectionId);
      if (el) {
        this.scrollToElement(el);
      }
    }
  }

  onSearchRoomsClick(): void {
    this.switchTab('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  submitLandingSearch(): void {
    this.loadRooms();
    this.onSearchRoomsClick();
  }

  openSignInPage(email?: string): void {
    if (this.showAuthModal()) this.closeAuth();
    this.authError = '';
    this.authSuccessMessage = '';
    if (email) this.authEmail = email;
    this.switchTab('sign-in');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private scrollToElement(el: HTMLElement): void {
    const scrollMarginTop = Number.parseFloat(window.getComputedStyle(el).scrollMarginTop) || 0;
    const top = window.scrollY + el.getBoundingClientRect().top - scrollMarginTop;
    window.scrollTo({ top, behavior: 'smooth' });
  }

  onPublishPropertyClick(): void {
    if (!this.auth.isLoggedIn()) {
      this.authRole = 'ROLE_OWNER';
      this.openRegistration();
      this.showToast('Regístrate o inicia sesión como Propietario para publicar tu inmueble', 'info');
      return;
    }
    if (!this.auth.isOwner()) {
      this.showToast('Tu cuenta actual es de Inquilino. Inicia sesión como Propietario para publicar inmuebles.', 'info');
      return;
    }
    this.openNewRoomModal();
  }
}
