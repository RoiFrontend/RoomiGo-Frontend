import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { AppTab } from './view-url';
import { Room } from './models';
import { isForSale, mainPrice, roomTypeLabel } from './listings';

const SITE_NAME = 'RoomiGo';
const DEFAULT_TITLE = 'RoomiGo | Habitaciones y departamentos en Abancay';
const DEFAULT_DESCRIPTION = 'Encuentra habitaciones y departamentos en Abancay. Compara zonas, precios y servicios, '
  + 'y conversa directamente con propietarios locales.';
const DEFAULT_IMAGE = '/images/landing/hero-room.jpg';

/** Vistas privadas o de cuenta: no deben aparecer en Google. */
const PRIVATE_TABS: readonly AppTab[] = ['my-bookings', 'owner-panel', 'admin-panel', 'account', 'favorites', 'sign-in'];

interface PageMeta {
  title: string;
  description: string;
  image: string;
  index: boolean;
  type: 'website' | 'product';
}

/**
 * Título, descripción, canonical, robots y Open Graph de cada vista (Search Console y redes sociales).
 * La app es una SPA: Google ejecuta el JavaScript y lee estos valores tras el renderizado.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  apply(tab: AppTab, path: string, room: Room | null): void {
    const page = this.pageFor(tab, room);
    const origin = this.document.location?.origin ?? '';
    const url = origin + path;
    const image = page.image.startsWith('http') ? page.image : origin + page.image;

    this.title.setTitle(page.title);
    this.setName('description', page.description);
    this.setName('robots', page.index ? 'index, follow, max-image-preview:large' : 'noindex, nofollow');
    this.setCanonical(page.index ? url : null);

    this.setProperty('og:site_name', SITE_NAME);
    this.setProperty('og:locale', 'es_PE');
    this.setProperty('og:type', page.type);
    this.setProperty('og:title', page.title);
    this.setProperty('og:description', page.description);
    this.setProperty('og:url', url);
    this.setProperty('og:image', image);
    this.setName('twitter:card', 'summary_large_image');
    this.setName('twitter:title', page.title);
    this.setName('twitter:description', page.description);
    this.setName('twitter:image', image);
  }

  private pageFor(tab: AppTab, room: Room | null): PageMeta {
    const base: PageMeta = { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, image: DEFAULT_IMAGE, index: true, type: 'website' };
    switch (tab) {
      case 'catalog':
        return { ...base, title: `Buscar inmuebles en Abancay | ${SITE_NAME}`,
          description: 'Cuartos, minidepartamentos, departamentos y casas en alquiler o venta en Abancay. '
            + 'Filtra por zona, precio, dormitorios y servicios.' };
      case 'room-detail': {
        if (!room) return { ...base, title: `Inmueble en Abancay | ${SITE_NAME}` };
        const sale = isForSale(room);
        const price = mainPrice(room);
        const where = room.propertyDistrict || room.propertyCity || 'Abancay';
        const priceText = price ? ` · S/ ${price.toLocaleString('es-PE')}${sale ? '' : ' al mes'}` : '';
        const summary = `${roomTypeLabel(room.roomType)} ${sale ? 'en venta' : 'en alquiler'} en ${where}${priceText}. `;
        return {
          title: `${room.title} | ${SITE_NAME}`,
          description: this.clip(summary + (room.description || ''), 158),
          image: room.photos?.[0]?.url || room.mainImageUrl || DEFAULT_IMAGE,
          index: true,
          type: 'product'
        };
      }
      default:
        return PRIVATE_TABS.includes(tab)
          ? { ...base, title: `${this.privateTitle(tab)} | ${SITE_NAME}`, index: false }
          : base;
    }
  }

  private privateTitle(tab: AppTab): string {
    switch (tab) {
      case 'my-bookings': return 'Panel de inquilino';
      case 'owner-panel': return 'Panel de propietario';
      case 'admin-panel': return 'Administración';
      case 'account': return 'Mi cuenta';
      case 'favorites': return 'Mis favoritos';
      default: return 'Iniciar sesión';
    }
  }

  private clip(text: string, max: number): string {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length <= max ? clean : clean.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  }

  private setName(name: string, content: string): void {
    this.meta.updateTag({ name, content }, `name="${name}"`);
  }

  private setProperty(property: string, content: string): void {
    this.meta.updateTag({ property, content }, `property="${property}"`);
  }

  private setCanonical(href: string | null): void {
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!href) {
      link?.remove();
      return;
    }
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'canonical';
      this.document.head.appendChild(link);
    }
    link.href = href;
  }
}
