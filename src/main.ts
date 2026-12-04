import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { SEASONAL_THEME } from './app/seasonal-theme';

document.body.classList.toggle('theme-christmas', SEASONAL_THEME.christmas);

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
