import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, signal } from '@angular/core';

interface Flake { x: number; y: number; size: number; speed: number; phase: number; depth: number; }

@Component({
  selector: 'app-christmas-effects', standalone: true,
  template: `
    <div class="christmas-atmosphere" aria-hidden="true">
      <span class="christmas-orb christmas-orb--ice"></span><span class="christmas-orb christmas-orb--gold"></span>
      <canvas #snow class="christmas-snow"></canvas>
      <svg class="christmas-garland" viewBox="0 0 1000 40" preserveAspectRatio="none">
        <path d="M0 3 Q250 36 500 9 T1000 3" fill="none" stroke="rgba(253,230,138,.35)" stroke-width="1"/>
        <g fill="#fde68a"><circle cx="90" cy="12" r="2"/><circle cx="230" cy="19" r="2"/><circle cx="370" cy="17" r="2"/><circle cx="500" cy="9" r="2"/><circle cx="630" cy="4" r="2"/><circle cx="770" cy="6" r="2"/><circle cx="910" cy="6" r="2"/></g>
      </svg>
    </div>
    <button type="button" class="christmas-motion-toggle" (click)="toggle()" [attr.aria-label]="paused() ? 'Activar animaciones navideñas' : 'Pausar animaciones navideñas'">{{ paused() ? 'Activar animaciones' : 'Pausar animaciones' }}</button>
  `
})
export class ChristmasEffectsComponent implements AfterViewInit, OnDestroy {
  @ViewChild('snow', { static: true }) canvas!: ElementRef<HTMLCanvasElement>;
  readonly paused = signal(false);
  private frame = 0; private last = 0; private elapsed = 0; private width = 0; private height = 0;
  private flakes: Flake[] = []; private visible = true; private pointerX = -1000; private pointerY = -1000;
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private resizeObserver?: ResizeObserver; private intersection?: IntersectionObserver;
  constructor(private zone: NgZone, private host: ElementRef<HTMLElement>) {}
  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas.nativeElement);
      this.intersection = new IntersectionObserver(entries => { this.visible = entries[0]?.isIntersecting ?? false; this.sync(); });
      this.intersection.observe(this.host.nativeElement);
      document.addEventListener('visibilitychange', this.sync);
      this.reduced.addEventListener('change', this.sync);
      window.addEventListener('pointermove', this.move, { passive: true });
      this.resize(); this.sync();
    });
  }
  toggle(): void { this.paused.update(value => !value); this.sync(); }
  private move = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') return;
    const rect = this.canvas.nativeElement.getBoundingClientRect();
    this.pointerX = event.clientX - rect.left; this.pointerY = event.clientY - rect.top;
  };
  private resize(): void {
    const canvas = this.canvas.nativeElement; const rect = canvas.getBoundingClientRect();
    this.width = rect.width; this.height = rect.height;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(this.width * ratio); canvas.height = Math.round(this.height * ratio);
    canvas.getContext('2d')?.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = this.width < 768 ? 24 : 48;
    this.flakes = Array.from({ length: count }, (_, i) => {
      const depth = i % 3;
      return { x: Math.random() * this.width, y: Math.random() * this.height, size: .7 + depth * .65, speed: 8 + depth * 7, phase: Math.random() * 6.28, depth };
    });
  }
  private sync = (): void => {
    const stop = document.hidden || !this.visible || this.reduced.matches || this.paused();
    this.host.nativeElement.classList.toggle('christmas-paused', this.paused());
    document.body.classList.toggle('christmas-motion-paused', this.paused());
    if (stop) { cancelAnimationFrame(this.frame); this.frame = 0; this.last = 0; this.canvas.nativeElement.getContext('2d')?.clearRect(0, 0, this.width, this.height); }
    else if (!this.frame) this.frame = requestAnimationFrame(this.draw);
  };
  private draw = (time: number): void => {
    const ctx = this.canvas.nativeElement.getContext('2d'); if (!ctx) { this.frame = 0; return; }
    const dt = this.last ? Math.min((time - this.last) / 1000, .05) : 0; this.last = time; this.elapsed += dt;
    ctx.clearRect(0, 0, this.width, this.height);
    for (const f of this.flakes) {
      const dx = f.x - this.pointerX; const dy = f.y - this.pointerY; const distance = Math.hypot(dx, dy);
      f.x += (Math.sin(this.elapsed * .7 + f.phase) * (2 + f.depth) + (distance < 80 ? dx / (distance + 1) * 12 : 0)) * dt;
      f.y += f.speed * dt; if (f.y > this.height) f.y = -4;
      if (f.x > this.width) f.x = 0; if (f.x < 0) f.x = this.width;
      ctx.beginPath(); ctx.fillStyle = `rgba(255,255,255,${.25 + f.depth * .1})`; ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2); ctx.fill();
    }
    this.frame = requestAnimationFrame(this.draw);
  };
  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame); this.resizeObserver?.disconnect(); this.intersection?.disconnect();
    document.removeEventListener('visibilitychange', this.sync); this.reduced.removeEventListener('change', this.sync); window.removeEventListener('pointermove', this.move);
    document.body.classList.remove('christmas-motion-paused');
  }
}
