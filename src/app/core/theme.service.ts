import { Injectable, computed, signal } from '@angular/core';

/** Preferencia que elige la persona; «system» sigue al sistema operativo. */
export type ThemePreference = 'light' | 'dark' | 'system';

/** Misma clave que lee public/theme-init.js antes de que arranque Angular. */
export const THEME_KEY = 'roomix_theme';

const DARK_CLASS = 'dark-theme';
const PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];

/**
 * Tema de la interfaz: se aplica al instante y se recuerda en localStorage,
 * así que no hace falta un botón de «Guardar».
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly media = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

  private readonly systemDark = signal<boolean>(this.media?.matches ?? false);

  readonly preference = signal<ThemePreference>(this.readPreference());
  readonly isDark = computed(() => {
    const pref = this.preference();
    return pref === 'system' ? this.systemDark() : pref === 'dark';
  });

  constructor() {
    this.media?.addEventListener?.('change', event => {
      this.systemDark.set(event.matches);
      this.apply();
    });
    this.apply();
  }

  /** Cambia la preferencia; devuelve false si no se pudo guardar (se aplica igual). */
  setPreference(pref: ThemePreference): boolean {
    this.preference.set(pref);
    this.apply();
    try {
      localStorage.setItem(THEME_KEY, pref);
      return true;
    } catch {
      return false;
    }
  }

  private apply(): void {
    if (typeof document === 'undefined') return;
    const dark = this.isDark();
    document.documentElement.classList.toggle(DARK_CLASS, dark);
    document.body?.classList.toggle(DARK_CLASS, dark);
    const colorScheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (colorScheme) colorScheme.content = this.preference() === 'system' ? 'light dark' : dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    let themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!themeColor) {
      themeColor = document.createElement('meta');
      themeColor.name = 'theme-color';
      document.head.appendChild(themeColor);
    }
    themeColor.content = dark ? '#131c2f' : '#ffffff';
  }

  private readPreference(): ThemePreference {
    try {
      const stored = localStorage.getItem(THEME_KEY);
      return PREFERENCES.includes(stored as ThemePreference) ? stored as ThemePreference : 'light';
    } catch {
      return 'light';
    }
  }
}
