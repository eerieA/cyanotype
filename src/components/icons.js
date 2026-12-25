// The icon drawings. GLYPHS draw at every fidelity stop, because the symbol is
// what the author means by it, such as a card's suit. PICTURES are
// in the markup at every stop too, and each stop's stylesheet shows them or
// draws its placeholder instead (theme.css.js).

const GLYPHS = {
  heart: "&#9829;", diamond: "&#9830;", club: "&#9827;", spade: "&#9824;",
  more: "&#8942;",
};

// Outlines on a 24px grid, scaled to the icon's box.
const OUTLINES = {
  alert: `<path d="M12 3L2 20h20z"/><path d="M12 10v4M12 17v.1"/>`,
  "arrow-right": `<path d="M4 12h16M14 6l6 6-6 6"/>`,
  back: `<path d="M20 12H4M10 6l-6 6 6 6"/>`,
  battery: `<rect x="1" y="7" width="19" height="10" rx="2"/><path d="M23 11v2M5 11v2M9 11v2M13 11v2"/>`,
  bell: `<path d="M5 17h14l-2-3V10a5 5 0 0 0-10 0v4z"/><path d="M10 20.5h4M12 5V3"/>`,
  briefcase: `<rect x="2" y="7" width="20" height="13" rx="2"/><path d="M8 7V4h8v3M2 13h20"/>`,
  building: `<path d="M5 21V3h14v18M2 21h20M10 21v-4h4v4"/><path d="M9 7h.1M15 7h.1M9 12h.1M15 12h.1"/>`,
  calendar: `<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 2v5M16 2v5"/>`,
  chart: `<path d="M3 3v18h18M8 17v-5M13 17V7M18 17v-8"/>`,
  check: `<path d="M4 12.5l5.5 5.5L20 6.5"/>`,
  dashboard: `<rect x="3" y="3" width="8" height="10" rx="1"/><rect x="14" y="3" width="7" height="6" rx="1"/>`
    + `<rect x="3" y="16" width="8" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/>`,
  folder: `<path d="M2 20V4h7l2 3h11v13z"/>`,
  help: `<circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.7M12 17.5v.1"/>`,
  home: `<path d="M3 11l9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6"/>`,
  mail: `<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>`,
  paw: `<path d="M12 12c-3 0-6 3.5-6 6 0 2 1.5 3 3 3 1.2 0 2-.6 3-.6s1.8.6 3 .6c1.5 0 3-1 3-3 0-2.5-3-6-6-6z"/>`
    + `<circle cx="4.5" cy="11" r="1.7"/><circle cx="9" cy="5.5" r="1.9"/>`
    + `<circle cx="15" cy="5.5" r="1.9"/><circle cx="19.5" cy="11" r="1.7"/>`,
  pin: `<path d="M12 22c5-6 7-9 7-12a7 7 0 0 0-14 0c0 3 2 6 7 12z"/><circle cx="12" cy="10" r="2.5"/>`,
  search: `<circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5 5"/>`,
  settings: `<path d="M3 6h9M18 6h3M3 12h3M12 12h9M3 18h11M20 18h1"/>`
    + `<circle cx="15" cy="6" r="2.5"/><circle cx="9" cy="12" r="2.5"/><circle cx="17" cy="18" r="2.5"/>`,
  signal: `<path d="M4 20v-3M9.5 20v-7M15 20V9M20.5 20V4"/>`,
  user: `<circle cx="12" cy="8" r="4.5"/><path d="M3.5 21c.5-4.5 4-6 8.5-6s8 1.5 8.5 6"/>`,
  users: `<circle cx="9" cy="8" r="4"/><path d="M1.5 20c.4-4 3.5-5.5 7.5-5.5s7.1 1.5 7.5 5.5M16 4.3a4 4 0 0 1 0 7.4M19 15c2 .8 3.2 2.4 3.5 5"/>`,
  walk: `<circle cx="13" cy="3.5" r="1.7"/><path d="M8 12l1.5-4L13 7.5l2 3.5 3.5 1.5M13 7.5L11.5 14l3.5 3 1 5M11.5 14L10 18l-3 4"/>`,
  wifi: `<path d="M2 9a15 15 0 0 1 20 0M5.5 13a10 10 0 0 1 13 0M9 16.8a5 5 0 0 1 6 0M12 20.5v.1"/>`,
};
const svg = (body) =>
  `<svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" stroke="currentColor"`
  + ` stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const PICTURES = Object.fromEntries(Object.entries(OUTLINES).map(([name, body]) => [name, svg(body)]));

module.exports = { GLYPHS, PICTURES };
