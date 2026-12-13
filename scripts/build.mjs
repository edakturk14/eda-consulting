import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {items, workGroups} from '../content/gallery.mjs';
import {featuredWriting, featuredIDs, archiveWriting, subscriptionURL, writingFilter} from '../content/writing.mjs';
import {origin, pages, studio} from '../content/site.mjs';
import {services, questions} from '../content/services.mjs';
import {social, structuredData, llmsText} from '../content/seo.mjs';
import {loadThumbnails, imageSizes} from './thumbnails.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const contactEmail = escape(studio.email);
const layout = await read('content/layout.html');
// Content-based URLs keep repeat visitors on the current CSS/runtime without
// relying on manual version bumps or a particular host's cache headers.
async function versionAssets(template) {
  for (const [, asset] of template.matchAll(/(?:src|href)="(\/[^"?#]+\.(?:css|js|png|svg|ico))"/g)) {
    const version = createHash('sha256').update(await readFile(new URL(asset.slice(1), root))).digest('hex').slice(0, 12);
    template = template.replaceAll(`"${asset}"`, `"${asset}?v=${version}"`);
  }
  return template;
}
const template = await versionAssets(layout.replace('{{routeAssets}}', '<script src="/navigation.js" defer></script>'));
// Use full document navigation on tool pages so Back restores their form and handlers.
const toolTemplates = {
  'release-brief': await versionAssets(layout.replace('{{routeAssets}}',
    '<link rel="stylesheet" href="/release-brief.css" />\n  <script src="/release-brief.js" defer></script>')),
  'docs-readiness': await versionAssets(layout.replace('{{routeAssets}}',
    '<link rel="stylesheet" href="/docs-readiness.css" />\n  <script src="/docs-readiness.js" defer></script>')),
};
const thumbnails = await loadThumbnails(root, items);
const external = (url, label, className = '') => `<a${className ? ` class="${className}"` : ''} href="${escape(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;

function projectLink(url, label, className) {
  if (url.startsWith('/work/')) return `<a class="${className}" href="${escape(url)}">${label}</a>`;
  return external(url, label, className);
}

function card(item, index) {
  const image = `/${item.image}`;
  const candidates = thumbnails.get(item.image);
  const thumbnail = candidates?.[0];
  const responsive = thumbnail ? ` srcset="${escape(candidates.map(candidate => `/${candidate.path} ${candidate.width}w`).join(', '))}" sizes="${imageSizes(item.section)}" width="${thumbnail.width}" height="${thumbnail.height}"` : '';
  const heading = item.section === 'work' || item.category ? 'h3' : 'h2';
  const visual = `<div class="card-visual"${item.section === 'events' ? ` style="aspect-ratio:${item.ratio}"` : ''}><img src="${escape(thumbnail ? `/${thumbnail.path}` : image)}"${responsive} alt="${escape(item.alt)}" loading="${index < 3 ? 'eager' : 'lazy'}" decoding="async"${item.fit ? ` style="object-fit:${item.fit}"` : ''} /></div>`;
  if (item.section === 'writing') {
    // Keep metadata links outside the image/title links; anchors cannot nest.
    const title = external(item.url, escape(item.title), 'writing-card-title');
    const readPost = external(item.url, `${escape(item.links[0][0])} <span aria-hidden="true">↗</span>`, 'external-link');
    return `<article class="card" id="card-${item.id}" data-writing-filter="${writingFilter(item)}"><div class="card-inner">${external(item.url, visual, 'card-main-link')}<div class="card-caption"><h3>${title}</h3><p class="card-meta">${writingMetadata(item, true)}</p></div>${item.description ? `<p class="card-description">${escape(item.description)}</p>` : ''}<div class="card-links">${readPost}</div></div></article>`;
  }
  const metadata = item.category ? writingMetadata(item) : escape(item.meta).replace(/\b\d{4}[–—-]\d{4}\b/g, range => `<span class="date-range">${range}</span>`);
  const caption = `<div class="card-caption"><${heading}>${escape(item.title)}</${heading}><p class="card-meta">${metadata}</p></div>`;
  const main = item.group === 'community' ? visual + caption : projectLink(item.links?.[0]?.[1] || image, visual + caption, 'card-main-link');
  // Video thumbnails and titles already link to the first destination.
  // Keep the other platforms without repeating that same watch link.
  const additionalLinks = item.section === 'work' && item.group === 'videos' ? (item.links || []).slice(1) : (item.links || []);
  const links = additionalLinks.map(([label, url]) => projectLink(url, `${escape(label)} <span aria-hidden="true">↗</span>`, 'external-link')).join('\n');
  return `<article class="card" id="card-${item.id}"${item.category ? ` data-writing-filter="${writingFilter(item)}"` : ''}><div class="card-inner">${main}${item.description ? `<p class="card-description">${escape(item.description)}</p>` : ''}<div class="card-links">${links}</div></div></article>`;
}

function writingMetadata(item, featured = false, archive = false) {
  const category = item.category ? `<span>${escape(item.category)}</span>${item.topic ? ` <span class="writing-topic">${escape(item.topic)}</span>` : ''} <span aria-hidden="true">·</span> ` : '';
  const date = new Date(`${item.publishedAt}T12:00:00Z`).toLocaleDateString('en-US', {month:'short', ...(!featured ? {day:'numeric'} : {}), year:'numeric', timeZone:'UTC'});
  const publication = [
    ...(!featured || item.platform !== 'Substack' ? [archive ? `<span class="writing-publisher">${escape(item.platform)}</span>` : external(item.url, escape(item.platform), 'writing-platform-link')] : []),
    ...(item.links || []).slice(1).map(([label, url]) => external(url, `${escape(label)} ↗`, 'writing-cross-post')),
    ...(!archive ? [`<time datetime="${item.publishedAt}">${date}</time>`] : []),
  ].join(' <span aria-hidden="true">·</span> ');
  if (archive) return `<span class="writing-row-details">${category}<span class="writing-publication">${publication}</span></span><span class="writing-row-date"><span class="writing-date-divider" aria-hidden="true">·</span><time datetime="${item.publishedAt}">${date}</time></span>`;
  return `${category}<span class="writing-publication">${publication}</span>`;
}

function homeProjects() {
  const projects = [
    {id:'batches'},
    {id:'web2-web3'},
    {id:'chatgpt-question', description:'An illustrated explanation of how ChatGPT processes a question, from tokenization to generating a response.'},
  ];
  // The homepage uses a 960px canvas, 24px gaps and three, two or one column.
  const sizes = '(min-width: 1056px) 304px, (min-width: 900px) calc((100vw - 144px) / 3), (min-width: 701px) calc((100vw - 120px) / 2), calc(100vw - 48px)';
  const image = item => {
    const candidates = thumbnails.get(item.image);
    const first = candidates?.[0];
    const responsive = first ? ` srcset="${escape(candidates.map(candidate => `/${candidate.path} ${candidate.width}w`).join(', '))}" sizes="${sizes}" width="${first.width}" height="${first.height}"` : '';
    return `<img src="/${escape(first?.path || item.image)}"${responsive} alt="${escape(item.alt)}" loading="lazy" decoding="async" />`;
  };
  const links = item => item.links.map(([label,url]) => external(url, `${escape(label)} <span aria-hidden="true">↗</span>`, 'external-link')).join(' ');
  const cards = projects.map(({id, description}) => {
    const item = items.find(project => project.id === id);
    const titleID = `home-project-${id}`;
    const main = `<a class="home-project-main" href="${escape(item.links[0][1])}" target="_blank" rel="noopener noreferrer" aria-labelledby="${titleID}"><div class="home-project-image">${image(item)}</div><h3 id="${titleID}">${escape(item.title)}</h3></a>`;
    return `<article class="home-project" data-project-card aria-labelledby="${titleID}">${main}<p>${escape(description || item.description || item.meta)}</p><div class="home-project-links">${links(item)}</div></article>`;
  }).join('\n');
  return `<section class="home-work" id="selected-work" aria-labelledby="home-work-title" tabindex="-1"><div class="home-work-heading"><h2 class="home-section-title" id="home-work-title">Selected work</h2><a class="external-link home-all-work" href="/work/">View all work <span aria-hidden="true">↗</span></a></div><div class="home-projects-grid">${cards}</div></section>`;
}

function selectedWriting() {
  const posts = ['writing-post-67', 'lovable', 'writing-post-11', 'writing-post-13'].map(id => {
    const post = archiveWriting.find(item => (item.archiveId || item.id) === id);
    if (!post) throw new Error(`Unknown homepage article: ${id}`);
    return post;
  });
  const rows = posts.map(item => `<li class="home-writing-row">${external(item.url, escape(item.title), 'home-writing-title')}<p class="home-writing-meta"><time datetime="${item.publishedAt}">${new Date(`${item.publishedAt}T12:00:00Z`).toLocaleDateString('en-US', {month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})}</time></p></li>`).join('\n');
  return `<section class="home-latest" aria-labelledby="home-writing-title"><div class="home-work-heading"><h2 class="home-section-title" id="home-writing-title">Selected writing</h2><a class="external-link" href="/writing/">View all writing <span aria-hidden="true">↗</span></a></div><ul class="home-writing-list">${rows}</ul></section>`;
}

function writingPage() {
  const subscribe = () => external(subscriptionURL, 'Subscribe on Substack ↗', 'contact-email writing-subscribe button-primary');
  const filters = [['all','All'], ['ai','AI explainers'], ['crypto','Crypto explainers'], ['marketing','Marketing & growth'], ['life','Life']];
  const rows = archiveWriting.map(item => {
    // Preserve original card anchors without duplicating a selected card's ID.
    const rowID = item.archiveId || (item.id ? `${featuredIDs.includes(item.id) ? 'writing-post' : 'card'}-${item.id}` : null);
    if (!rowID) throw new Error(`Missing stable archiveId for ${item.url}`);
    return `<li class="writing-row" id="${rowID}" data-writing-filter="${writingFilter(item)}"${featuredIDs.includes(item.id) ? ' data-featured="true" hidden' : ''}>${external(item.url, escape(item.title), 'writing-row-title')}<p class="writing-row-meta">${writingMetadata(item, false, true)}</p></li>`;
  }).join('\n');
  return `<section id="portfolio" class="writing-page" aria-labelledby="section-title">
    <header class="writing-heading"><h1 id="section-title">Writing</h1><div class="writing-signup">${subscribe()}<p>Get new posts in your inbox.</p></div></header>
    <div class="writing-platforms"><p>Now: ${external('https://edatweets.substack.com/', 'Substack')} · Previously: ${external('https://paragraph.com/@edatweets', 'Paragraph')} · ${external('https://eda.hashnode.dev/', 'Hashnode')}</p></div>
    <section id="selected-writing" class="writing-selected" aria-labelledby="selected-writing-title" aria-roledescription="carousel"><div class="writing-selected-heading"><h2 id="selected-writing-title" class="writing-section-title">Selected writing</h2><div class="writing-carousel-controls" hidden><button type="button" data-writing-previous aria-label="Previous selected post" aria-controls="gallery" aria-disabled="true"><span aria-hidden="true">←</span></button><button type="button" data-writing-next aria-label="Next selected post" aria-controls="gallery" aria-disabled="false"><span aria-hidden="true">→</span></button></div></div><div class="gallery writing-carousel" id="gallery" data-section="writing" tabindex="0" role="group" aria-label="Selected writing articles">${featuredWriting.map(card).join('\n')}</div></section>
    <section id="more-writing" class="writing-archive" aria-labelledby="more-writing-title"><h2 id="more-writing-title" class="writing-section-title">More writing</h2><div class="writing-filters" role="group" aria-label="Filter more writing" hidden>${filters.map(([value,label]) => `<button type="button" data-filter="${value}" aria-pressed="${value === 'all'}" aria-controls="writing-archive-rows">${escape(label)}</button>`).join('')}</div><p class="sr-only" id="writing-results" role="status" aria-live="polite" aria-atomic="true"></p><ul class="writing-rows" id="writing-archive-rows">${rows}</ul><p class="writing-empty" hidden>No matching posts. <button type="button" class="writing-reset">Return to All</button></p><button type="button" class="writing-show-more" aria-controls="writing-archive-rows" hidden>Show more</button></section>
    <footer class="writing-footer"><p>Get new posts in your inbox.</p>${subscribe()}</footer>
  </section>`;
}

function portfolio(section) {
  if (section === 'writing') return writingPage();
  const selected = items.filter(item => item.section === section);
  if (section === 'writing') selected.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  let content;
  if (section === 'work') {
    let index = 0;
    content = workGroups.map(group => `<section class="work-group" tabindex="-1" id="work-${group.id}" data-group="${group.id}" aria-labelledby="work-${group.id}-title"><h2 class="work-group-title" id="work-${group.id}-title">${escape(group.title)}</h2><div class="work-grid">${group.items.map(id => card(items.find(item => item.id === id), index++)).join('\n')}</div></section>`).join('\n');
    const jumps = workGroups.map((group, i) => `<a href="/work/#work-${group.id}" data-work-section${i === 0 ? ' aria-current="location"' : ''}>${escape(group.title)}</a>`).join('');
    const options = workGroups.map(group => `<option value="#work-${group.id}">${escape(group.title)}</option>`).join('');
    return `<section id="portfolio" class="work-page" aria-labelledby="section-title"><header class="work-heading"><h1 id="section-title">Work</h1></header><nav class="work-section-nav" aria-label="Project sections"><div class="work-section-links">${jumps}</div><div class="work-section-mobile"><label for="work-section-select">Jump to section</label><div class="work-section-control"><select id="work-section-select" data-work-section-select>${options}</select><button class="work-section-go" type="button" data-work-section-go aria-label="Jump to selected section">Go</button></div></div></nav><div class="gallery" id="gallery" data-section="work">${content}</div></section>`;
  } else content = selected.map(card).join('\n');
  const blogs = section === 'writing' ? `<nav class="writing-blogs" aria-label="Writing blogs"><svg class="heading-divider" viewBox="0 0 40 12" aria-hidden="true"><path d="M1 6h38"/></svg><span>Now: ${external('https://edatweets.substack.com/', 'Substack')}</span><span>Previously: ${external('https://paragraph.com/@edatweets', 'Paragraph')} · ${external('https://eda.hashnode.dev/', 'Hashnode')}</span></nav>` : '';
  return `<section id="portfolio" aria-labelledby="section-title"><div class="gallery-heading${section === 'work' ? ' sr-only' : ''}"><div class="gallery-heading-main"><h1 id="section-title">${section === 'writing' ? 'Selected writing' : section === 'work' ? 'Work' : 'Events'}</h1>${blogs}</div><span id="item-count" aria-hidden="true">${String(selected.length).padStart(2, '0')}</span></div><div class="gallery" id="gallery" data-section="${section}">${content}</div></section>`;
}

const navPage = id => pages.find(page => page.id === id);
const workWithUs = navPage('work-with-me');
const navigationPages = [
  navPage('work'),
  {label:'Services', navHref:`${workWithUs.path}#services-title`},
  navPage('writing'),
  navPage('home'),
  workWithUs,
];

for (const page of pages) {
  let content = ['home', 'work-with-me', 'release-brief', 'docs-readiness'].includes(page.id) ? await read(`content/${page.id}.html`) : portfolio(page.id);
  if (page.id === 'home') {
    const offers = services.map(service => `        <article><h3><a href="/work-with-us/#${escape(service.id)}">${escape(service.name)}</a></h3><p>${escape(service.short)}</p></article>`).join('\n');
    content = content.replace('{{homeServices}}', offers)
      .replace('{{homeProjects}}', homeProjects())
      .replace('{{selectedWriting}}', selectedWriting());
  }
  if (page.id === 'work-with-me') {
    content = content.replaceAll('{{contactEmail}}', contactEmail);
    content = content.replace('{{serviceOptions}}', services.map(service => `<option value="${escape(service.name)}">${escape(service.name)}</option>`).join(''));
    content = content.replace('{{serviceCards}}', services.map(service => `<article class="service-card" id="${escape(service.id)}"><h3>${escape(service.name)}</h3><p class="service-summary">${escape(service.description)}</p><ul role="list">${service.examples.map(example => `<li>${escape(example)}</li>`).join('')}</ul></article>`).join('\n'));
    content = content.replace('{{serviceQuestions}}', questions.map(question => {
      let answer = escape(question.answer);
      if (question.contact) {
        answer = answer.replace('Fill out the form below', '<a class="external-link" href="#project-enquiry" data-native-link>Fill out the form below</a>')
          .replace('email us', `<a class="external-link" href="mailto:${contactEmail}">email us</a>`);
      }
      return `<details class="service-question"><summary>${escape(question.question)}<svg class="faq-toggle" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m4 6 4 4 4-4"/></svg></summary><div class="service-answer"><p>${answer}</p></div></details>`;
    }).join('\n'));
  }
  const navigation = navigationPages.map(item => `      <a class="nav-link" href="${item.navHref || item.path}"${!item.navHref && item.id === (page.parent || page.id) ? ' aria-current="page"' : ''}><span>${item.label}</span></a>`).join('\n');
  const values = {content, navigation, contactEmail, year:new Date().getUTCFullYear(), title:escape(page.title), description:escape(page.description), origin, canonical:`${origin}${page.path}`, siteName:escape(studio.name), socialImage:escape(`${origin}${social.image}`), socialAlt:escape(social.alt), socialWidth:social.width, socialHeight:social.height, structuredData:structuredData(page)};
  const html = (toolTemplates[page.id] || template).replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
  const directory = new URL(`.${page.path}`, root);
  await mkdir(directory, {recursive:true});
  await writeFile(new URL('index.html', directory), html);
}
// The founder bio now lives on the homepage. Keep existing bookmarks working on static hosts.
await mkdir(new URL('experience/', root), {recursive:true});
await writeFile(new URL('experience/index.html', root), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>About | Push to Prod Studio</title><meta name="robots" content="noindex">
<link rel="canonical" href="${origin}/"><meta http-equiv="refresh" content="0;url=/#about">
</head><body><a href="/#about">About Eda and Push to Prod Studio</a></body></html>\n`);
// Preserve shared enquiry links on static hosts as well as Vercel.
await mkdir(new URL('work-with-me/', root), {recursive:true});
await writeFile(new URL('work-with-me/index.html', root), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Work with us | Push to Prod Studio</title><meta name="robots" content="noindex">
<link rel="canonical" href="${origin}/work-with-us/">
<script>location.replace('/work-with-us/' + location.search + location.hash)</script>
<meta http-equiv="refresh" content="0;url=/work-with-us/">
</head><body><a href="/work-with-us/">Work with us</a></body></html>\n`);
// Keep old Events URLs useful on both static hosting and GitHub Pages.
await mkdir(new URL('events/', root), {recursive:true});
await writeFile(new URL('events/index.html', root), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Talks &amp; workshops — Eda Akturk</title><meta name="robots" content="noindex">
<link rel="canonical" href="${origin}/work/"><meta http-equiv="refresh" content="0;url=/work/#work-talks">
</head><body><p>Talks and workshops are now part of <a href="/work/#work-talks">Work</a>.</p></body></html>\n`);
await writeFile(new URL('sitemap.xml', root), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(page => `  <url><loc>${origin}${page.path}</loc></url>`).join('\n')}\n</urlset>\n`);
await writeFile(new URL('robots.txt', root), `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
await writeFile(new URL('llms.txt', root), llmsText());
console.log(`Built ${pages.length} static pages in ${fileURLToPath(root)}`);
