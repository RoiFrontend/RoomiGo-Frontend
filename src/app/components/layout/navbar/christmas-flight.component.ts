import { Component } from '@angular/core';

@Component({
  selector: 'app-christmas-flight', standalone: true,
  template: `<div class="christmas-flight-rail" aria-hidden="true"><div class="christmas-flight"><div class="christmas-flight__bob">
    <svg viewBox="0 0 360 66" xmlns="http://www.w3.org/2000/svg" focusable="false">
      <defs><linearGradient id="flight-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0b2f61"/><stop offset="1" stop-color="#ae7b2b"/></linearGradient></defs>
      <g class="flight-sparkles" fill="#f59e0b"><path d="M10 42l2-5 2 5 5 2-5 2-2 5-2-5-5-2z"/><circle cx="32" cy="30" r="2"/><circle cx="45" cy="47" r="1.5"/><path d="M55 27l1.5-4 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5z"/></g>
      <path d="M8 53 Q42 34 77 47" fill="none" stroke="#d5a64b" stroke-width="1.4"/>
      <g fill="url(#flight-gold)" stroke="#173b6a" stroke-linecap="round" stroke-linejoin="round">
        <path d="M69 33q13 6 48 1l-9 16q-22 8-35-2z" stroke-width="1"/><path d="M71 52q22 10 46-2m-38 4-5 5q23 8 41-4" fill="none" stroke-width="2"/>
        <circle cx="94" cy="23" r="5"/><path d="M85 34q1-12 9-12t10 11"/><path d="M89 18q3-8 9-4l3 5" fill="none" stroke="#ae7b2b" stroke-width="2"/>
        <path d="M118 37 188 28 263 24" fill="none" stroke="#ae7b2b" stroke-width="1.2"/>
        <g transform="translate(142 12)"><path d="M7 24q8-10 26-6l9-10 8 2-2 8-8 6-3 7-6 8-2-1 4-10-11 3-10 9-2-2 7-10-8-1-9 6-2-2z"/><path d="M45 9 43 2m2 5 6-6m-7 5-5-3" fill="none" stroke-width="1.7"/></g>
        <g transform="translate(222 6)"><path d="M7 24q8-10 26-6l9-10 8 2-2 8-8 6-3 7-6 8-2-1 4-10-11 3-10 9-2-2 7-10-8-1-9 6-2-2z"/><path d="M45 9 43 2m2 5 6-6m-7 5-5-3" fill="none" stroke-width="1.7"/></g>
      </g>
    </svg>
  </div></div></div>`
})
export class ChristmasFlightComponent {}
