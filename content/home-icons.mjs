// Both pages use the same inline service icons, colored by the active theme.
const shapes = {
  'product-communications': 'M5.5 3.75h13a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9L3 21v-3.95a3 3 0 0 1-.5-1.66V6.75a3 3 0 0 1 3-3Z',
  'technical-content': 'M6.25 2.5h8L20 8.25v11a2.25 2.25 0 0 1-2.25 2.25H6.25A2.25 2.25 0 0 1 4 19.25V4.75A2.25 2.25 0 0 1 6.25 2.5ZM14 2.75V7a1.5 1.5 0 0 0 1.5 1.5h4.25M8 12h8m-8 4h6',
  'developer-experience': 'M7 7.5 2.5 12 7 16.5M17 7.5l4.5 4.5-4.5 4.5M14.25 4l-4.5 16',
  'community-growth': 'M12 7.75a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM1.75 20a6.5 5.5 0 0 1 13 0M15.5 4.2a3.75 3.75 0 0 1 0 7.1M17.5 14.7q4.75 1 4.75 5.3',
};

export function serviceIcon(id) {
  if (!Object.hasOwn(shapes, id)) throw new Error(`Missing service icon for ${id}`);
  return `<svg class="service-drawing" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><path d="${shapes[id]}"/></svg>`;
}

export const linkArrow = `<svg class="home-arrow" width="15" height="15" viewBox="0 0 18 18" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14 14 4M4.5 4H14v9.5"/></svg>`;
