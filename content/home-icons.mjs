// Inline the drawings so they inherit the active theme without extra requests.
const shapes = {
  'product-communications': `
    <path class="paint" d="M14 14C20 13 25 10 30 6v24c-5-4-10-7-16-8Z"/>
    <path d="M8 14h6c6-1 11-4 16-8v24c-5-4-10-7-16-8H8a4 4 0 0 1 0-8ZM14 14v8M8 22l3 10q.4 1.5 2.2 1.5H17l-3-11M30 14a4 4 0 0 1 0 8"/>
    <path class="highlight" d="M36 10l2-2m-2 10h3m-3 8 2 2"/>`,
  'technical-content': `
    <path class="paint" d="M21 23 33 11l4 4-12 12-6 2z"/>
    <path d="M28 10V7a3 3 0 0 0-3-3H9a3 3 0 0 0-3 3v26a3 3 0 0 0 3 3h16a3 3 0 0 0 3-3v-3M11 12h11m-11 5h8m-8 5h4"/>
    <path class="highlight" d="m20 23 12-12q1.5-1.5 3 0l1.5 1.5q1.5 1.5 0 3l-12 12-6.5 2 2-6.5Zm9.5-9.5 4.5 4.5"/>`,
  'developer-experience': `
    <rect class="paint" x="4" y="6" width="32" height="8" rx="3"/>
    <rect x="3.5" y="6" width="33" height="28" rx="4"/>
    <path d="M4 14h32"/>
    <path stroke-width="2.4" d="M9 10h.1m4.3 0h.1"/>
    <path class="highlight" d="m11 20 4.5 4.5L11 29m9 0h8"/>`,
  'community-growth': `
    <circle class="paint" cx="20" cy="15" r="5.5"/>
    <circle cx="20" cy="15" r="5.5"/>
    <path d="M10.5 33a9.5 9.5 0 1 1 19 0z"/>
    <path class="highlight" d="M10.7 18a4.5 4.5 0 1 1 1.5-8.4M7.2 28.5h-5A7.7 7.7 0 0 1 11 21m18.3-3a4.5 4.5 0 1 0-1.5-8.4m5 18.9h5A7.7 7.7 0 0 0 29 21"/>`,
};

export function serviceIcon(id) {
  if (!shapes[id]) throw new Error(`Missing homepage icon for ${id}`);
  return `<svg class="service-drawing" width="38" height="38" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" aria-hidden="true">${shapes[id]}</svg>`;
}

export const linkArrow = `<svg class="home-arrow" width="15" height="15" viewBox="0 0 18 18" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14 14 4M4.5 4H14v9.5"/></svg>`;
