const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Exercise the Writing enhancement independently of unrelated header controls.
const source = '//' + fs.readFileSync('gallery.js', 'utf8').split('// Enhance only the Writing page;')[1].split('function restoreLegacyLink')[0];
function writingPage(featuredIndexes = []) {
  const node = (filter, id) => ({dataset:{writingFilter:filter}, id, hidden:false, attributes:{},
    setAttribute(k,v) {this.attributes[k]=v;},
    addEventListener(k,fn) {this[k]=fn;},
    focus() {this.focused=true;},
    querySelector() {return {focus() {node.focused = id;}};},
    scrollIntoView(options) {this.scrolled=true;this.scrollOptions=options;this.focusedWhenScrolled=node.focused===id;},
  });
  const featured = ['ai','ai','ai'].map((f,i) => node(f,`selected-${i}`));
  const archive = Array.from({length:30}, (_,i) => node(i < 15 ? 'all' : 'crypto', `archive-${i}`));
  for (const index of featuredIndexes) {
    archive[index].dataset = {writingFilter:'ai', featured:'true'};
    archive[index].hidden = true;
  }
  const filters = ['all','ai','crypto','marketing','life'].map(f => Object.assign(node(),{dataset:{filter:f}}));
  const elements = Object.fromEntries(['#selected-writing','#more-writing','.writing-show-more','#writing-results','.writing-filters','.writing-empty','.writing-reset'].map(k => [k,node()]));
  const carousel=Object.assign(node(),{scrollLeft:0,scrollWidth:1336,clientWidth:996,querySelectorAll:()=>featured});
  carousel.scrollTo=({left})=>{carousel.scrollLeft=left;carousel.scroll();};
  const previous=node(),next=node();
  elements['.writing-carousel']=carousel;
  elements['.writing-carousel-controls']={querySelector:s=>s==='[data-writing-previous]'?previous:next};
  featured.forEach((card,i)=>{card.offsetLeft=i*340;});
  const root = {dataset:{},querySelector:s=>elements[s],querySelectorAll:s=>s==='[data-filter]'?filters:s==='.writing-row'?archive:featured};
  const handlers = {};
  const windowHandlers = {};
  const location = {hash:'',href:'https://example.com/writing/'};
  let currentRoot = root;
  const document = {querySelector:()=>currentRoot, getElementById:id=>archive.find(n=>n.id===id), addEventListener:(k,fn)=>{handlers[k]=fn;}};
  const history = {state:{},replaceState(state) {this.state=state;}};
  const window = {history,scrollTo(position) {this.position=position;},addEventListener:(k,fn)=>{windowHandlers[k]=fn;},removeEventListener:k=>{delete windowHandlers[k];}};
  const timers=new Map();let timerId=0;
  vm.runInNewContext(source,{document,window,location,decodeURIComponent,AbortController,
    setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id)});
  return {root,featured,archive,filters,elements,handlers,windowHandlers,location,window,history,carousel,setRoot:next=>{currentRoot=next;}};
}

test('Writing starts with All, three selected cards and nine archive rows', () => {
  const p=writingPage();
  assert.equal(p.featured.filter(n=>!n.hidden).length,3);
  assert.equal(p.archive.filter(n=>!n.hidden).length,9);
  assert.equal(p.filters[0].attributes['aria-pressed'],'true');
  assert.equal(p.elements['.writing-show-more'].hidden,false);
});
test('All skips selected posts before pagination while topic filters include them', () => {
  const p=writingPage([2,5,9]);
  const visible = () => p.archive.filter(item=>!item.hidden).map(item=>item.id);
  assert.deepEqual(visible(), [0,1,3,4,6,7,8,10,11].map(i=>`archive-${i}`));
  p.elements['.writing-show-more'].click();
  assert.equal(p.archive[12].focusedWhenScrolled,true);
  assert.equal(p.elements['#writing-results'].textContent,'Showing 18 of 27 archive posts.');
  p.filters[1].click();
  assert.deepEqual(visible(), ['archive-2','archive-5','archive-9']);
  assert.equal(p.elements['.writing-show-more'].hidden,true);
  p.filters[0].click();
  assert.equal(visible().length,9);
  assert.ok(p.archive[2].hidden);
});
test('bookmarks select the correct filter and page for featured and ordinary posts', () => {
  const p=writingPage([2,5,9]);
  p.location.hash='#archive-9'; p.windowHandlers.hashchange();
  assert.equal(p.filters[1].attributes['aria-pressed'],'true');
  assert.equal(p.archive[9].hidden,false);
  assert.equal(p.archive[9].scrolled,true);
  p.location.hash='#archive-11'; p.windowHandlers.hashchange();
  assert.equal(p.filters[0].attributes['aria-pressed'],'true');
  assert.equal(p.archive[11].hidden,false);
  assert.equal(p.archive[12].hidden,true);
  assert.equal(p.archive[9].hidden,true);
});
test('filters affect the full archive before pagination, never the three selected cards', () => {
  const p=writingPage();
  p.filters[2].click();
  assert.equal(p.elements['#selected-writing'].hidden,false);
  assert.equal(p.featured.filter(n=>!n.hidden).length,3);
  assert.equal(p.archive.filter(n=>!n.hidden).length,9);
  assert.equal(p.archive[15].hidden,false); // beyond All's initial batch
  assert.equal(p.archive[0].hidden,true);
  p.elements['.writing-show-more'].click();
  assert.equal(p.archive.filter(n=>!n.hidden).length,15);
  assert.equal(p.elements['.writing-show-more'].hidden,true);
  p.filters[1].click();
  assert.equal(p.featured.filter(n=>!n.hidden).length,3);
  assert.equal(p.elements['#more-writing'].hidden,false);
  assert.equal(p.elements['.writing-empty'].hidden,false);
  p.elements['.writing-reset'].click();
  assert.equal(p.elements['.writing-empty'].hidden,true);
  assert.equal(p.filters[0].focused,true);
  assert.equal(p.archive.filter(n=>!n.hidden).length,9);
  p.filters[3].click();
  assert.equal(p.featured.filter(n=>!n.hidden).length,3);
  p.filters[0].click();
  assert.equal(p.archive.filter(n=>!n.hidden).length,9);
  assert.equal(p.elements['#selected-writing'].hidden,false);
});
test('the header platform links and selected carousel precede archive-only filters', () => {
  const html=fs.readFileSync('writing/index.html','utf8');
  const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
  assert.ok(html.indexOf('class="writing-platforms"') < html.indexOf('id="selected-writing"'));
  assert.ok(html.indexOf('id="selected-writing"') < html.indexOf('id="more-writing"'));
  assert.ok(html.indexOf('id="more-writing-title"') < html.indexOf('class="writing-filters"'));
  assert.ok(html.indexOf('class="writing-filters"') < html.indexOf('id="writing-archive-rows"'));
  assert.equal(html.includes('writing-profiles'),false);
  for (const url of ['https://pushtoprodstudio.substack.com/','https://paragraph.com/@edatweets','https://eda.hashnode.dev/']) {
    assert.equal(main.split(`href="${url}"`).length-1,1);
  }
  assert.ok(html.includes('aria-roledescription="carousel"'));
  assert.ok(html.includes('aria-label="Previous selected post"'));
  assert.ok(html.includes('aria-label="Next selected post"'));
});
test('Life finds personal essays beyond the initial page without changing selected writing', async () => {
  const {archiveWriting,writingFilter}=await import('../content/writing.mjs');
  const life=archiveWriting.filter(item=>writingFilter(item)==='life');
  assert.deepEqual(life.map(item=>item.title),['Notes from the future (San Francisco)','A note to my future self on my 30th birthday']);
  assert.equal(writingFilter(archiveWriting.find(item=>item.url==='https://pushtoprodstudio.substack.com/p/what-happened-online-september')),'marketing');
  assert.match(fs.readFileSync('writing/index.html','utf8'),/data-filter="life"[^>]*>Life<\/button>/);
  const p=writingPage();
  p.archive[0].dataset.writingFilter='life';p.archive[20].dataset.writingFilter='life';
  p.carousel.scrollLeft=340;
  p.filters.find(button=>button.dataset.filter==='life').click();
  assert.deepEqual(p.archive.filter(item=>!item.hidden).map(item=>item.id),['archive-0','archive-20']);
  assert.equal(p.elements['.writing-show-more'].hidden,true);
  assert.equal(p.carousel.scrollLeft,340);
  assert.ok(p.featured.every(item=>!item.hidden));
});
test('every archive filter leaves the carousel position, order and all three posts unchanged', () => {
  const p=writingPage();
  p.carousel.scrollLeft=340;p.carousel.scroll();
  p.handlers['site:navigate']();
  for (const filter of p.filters) {
    filter.click();
    assert.equal(p.carousel.scrollLeft,340);
    assert.deepEqual(p.featured.map(n=>n.id),['selected-0','selected-1','selected-2']);
    assert.ok(p.featured.every(n=>!n.hidden));
    assert.equal(p.elements['#selected-writing'].hidden,false);
    assert.equal(p.history.state.writing.carouselLeft,340);
  }
});
test('legacy deep links reveal their archived post and navigation cleans up listeners', () => {
  const p=writingPage();
  p.location.hash='#archive-28'; p.windowHandlers.hashchange();
  assert.equal(p.archive[28].hidden,false);
  assert.equal(p.archive[28].scrolled,true);
  p.handlers['site:before-render']();
  assert.equal(p.windowHandlers.hashchange,undefined);
});
test('a pending carousel save never overwrites the history entry selected by Back', () => {
  const p=writingPage();
  p.carousel.scrollLeft=340;p.carousel.scroll();
  p.location.href='https://example.com/experience/';
  p.history.state={edaScroll:{x:0,y:400}};
  p.handlers['site:navigate']();
  assert.deepEqual(p.history.state,{edaScroll:{x:0,y:400}});
});
test('Show more focuses and scrolls to the first new row for All first/final and filtered batches', () => {
  const p=writingPage();
  function reveal(index) {
    p.elements['.writing-show-more'].click();
    assert.equal(p.archive[index].hidden,false);
    assert.equal(p.archive[index].scrolled,true);
    assert.equal(p.archive[index].focusedWhenScrolled,true);
    assert.equal(p.archive[index].scrollOptions.block,'start');
    assert.equal(p.archive[index].scrollOptions.behavior,'instant');
  }
  reveal(9);
  reveal(18);
  reveal(27);
  assert.equal(p.elements['.writing-show-more'].hidden,true);
  p.filters[2].click();
  reveal(24);
  assert.equal(p.elements['.writing-show-more'].hidden,true);
});
test('Back restores expanded archive state and reading position instead of jumping to the old hash', () => {
  const p=writingPage();
  p.location.hash='#archive-15'; p.windowHandlers.hashchange();
  p.elements['.writing-show-more'].click();
  p.elements['.writing-show-more'].click();
  p.history.state.edaScroll={x:0,y:2700};
  p.archive[15].scrolled=false;
  p.handlers['site:before-render']();
  p.setRoot({...p.root}); // cached soft navigation imports a new DOM root
  p.handlers['site:page-ready']({detail:{restoring:true}});
  assert.equal(p.archive[29].hidden,false);
  assert.equal(p.archive[15].scrolled,false);
  assert.equal(p.window.position.top,2700);
  assert.equal(p.window.position.left,0);
});
test('verified archive has no duplicates, valid categories and descending dates', async () => {
  const {featuredWriting,archiveWriting,originalWriting,subscriptionURL}=await import('../content/writing.mjs');
  assert.deepEqual(featuredWriting.map(p=>p.id),['chatgpt-question','jev','grok-bot']);
  const all=archiveWriting;
  assert.equal(new Set(all.map(p=>p.url)).size,all.length);
  assert.equal(new Set(all.map(p=>p.title.toLowerCase().replace(/[^a-z0-9]/g,''))).size,all.length);
  for (const p of originalWriting) assert.equal(all.filter(x=>x.id===p.id).length,1);
  assert.ok(archiveWriting.length>12);
  assert.deepEqual(archiveWriting.map(p=>p.publishedAt),archiveWriting.map(p=>p.publishedAt).sort().reverse());
  for (const p of all) assert.ok((p.category===null && p.topic===null) || (['Marketing & growth','Life'].includes(p.category) && p.topic===null) || (p.category==='Technical explainer' && ['AI','Crypto'].includes(p.topic)));
  assert.equal(subscriptionURL,'https://pushtoprodstudio.substack.com/subscribe');
});
test('only the three selected AI posts are flagged and hidden in the default archive', async () => {
  const {featuredWriting,archiveWriting,writingFilter}=await import('../content/writing.mjs');
  const html=fs.readFileSync('writing/index.html','utf8');
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(new Set(ids).size,ids.length);
  assert.equal((html.match(/<li class="writing-row"[^>]*data-featured="true"/g)||[]).length,featuredWriting.length);
  for (const post of featuredWriting) {
    assert.equal(writingFilter(post),'ai');
    assert.equal(archiveWriting.find(item=>item.id===post.id),post);
    const row=html.match(new RegExp(`<li class="writing-row" id="writing-post-${post.id}"[\\s\\S]*?</li>`))[0];
    assert.match(row,/data-writing-filter="ai"/);
    assert.match(row,/data-featured="true"/);
    assert.match(row,/<li [^>]*\shidden[\s>]/);
    assert.ok(row.includes(`href="${post.url}"`));
  }
  assert.equal(featuredWriting.some(item=>item.id==='free-hat'),false);
  assert.equal(archiveWriting.filter(item=>item.id==='free-hat').length,1);
  assert.match(html,/<li class="writing-row" id="card-free-hat" data-writing-filter="marketing"/);
});
test('numbered archive bookmarks remain attached to their posts rather than sorted positions', async () => {
  const {additionalWriting}=await import('../content/writing.mjs');
  const html=fs.readFileSync('writing/index.html','utf8');
  assert.ok(additionalWriting.every(post=>/^writing-post-\d+$/.test(post.archiveId)));
  assert.equal(new Set(additionalWriting.map(post=>post.archiveId)).size,additionalWriting.length);
  for (const [anchor,path] of [['writing-post-1','notes-from-the-future-san-francisco'],['writing-post-2','building-in-public-alexandr-wangs'],['writing-post-3','what-happened-online-september']]) {
    const url=`https://pushtoprodstudio.substack.com/p/${path}`;
    assert.equal(additionalWriting.find(post=>post.url===url).archiveId,anchor);
    const row=html.match(new RegExp(`<li class="writing-row" id="${anchor}"[\\s\\S]*?</li>`))[0];
    assert.ok(row.includes(`href="${url}"`));
  }
});
test('featured metadata is compact while preserving complete dates, categories and all post destinations', async () => {
  const {featuredWriting}=await import('../content/writing.mjs');
  const html=fs.readFileSync('writing/index.html','utf8');
  for (const item of featuredWriting) {
    const card=html.match(new RegExp(`<article class="card" id="card-${item.id}"[\\s\\S]*?</article>`))[0];
    const meta=card.match(/<p class="card-meta">([\s\S]*?)<\/p>/)[1];
    assert.equal(meta.includes('Substack'),false);
    const monthYear=new Date(`${item.publishedAt}T12:00:00Z`).toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
    assert.ok(meta.includes(`<time datetime="${item.publishedAt}">${monthYear}</time>`));
    assert.ok(meta.includes(item.category.replace(/&/g,'&amp;')));
    if(item.topic)assert.ok(meta.includes(`class="writing-topic">${item.topic}</span>`));
    for(const [,url] of item.links)assert.ok(card.includes(`href="${url}"`));
    assert.equal(card.match(/>Read the post /g).length,1);
    assert.equal(card.includes('writing-platform-link'),false);
  }
  assert.equal(html.includes('data-writing-rotation'),false);
});
test('archive X links share publication metadata before the unchanged full date', async () => {
  const {archiveWriting}=await import('../content/writing.mjs');
  const html=fs.readFileSync('writing/index.html','utf8');
  for(const item of archiveWriting.filter(item=>item.links?.length>1)) {
    const row=html.match(new RegExp(`<li class="writing-row" id="(?:card|writing-post)-${item.id}"[\\s\\S]*?</li>`))[0];
    const meta=row.match(/<p class="writing-row-meta">([\s\S]*?)<\/p>/)[1];
    const [,url]=item.links[1];
    assert.ok(meta.includes(`<span class="writing-publisher">${item.platform}</span>`));
    assert.ok(meta.indexOf(`>${item.platform}</span>`)<meta.indexOf(`href="${url}"`));
    assert.ok(meta.indexOf(`href="${url}"`)<meta.indexOf('<time'));
    const fullDate=new Date(`${item.publishedAt}T12:00:00Z`).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
    assert.ok(meta.includes(`<time datetime="${item.publishedAt}">${fullDate}</time>`));
    assert.equal(row.split(`href="${url}"`).length-1,1);
    assert.equal(row.includes('writing-row-links'),false);
  }
});
test('archive titles retain every post destination and order while publishers are plain metadata', async () => {
  const {archiveWriting,writingFilter}=await import('../content/writing.mjs');
  const html=fs.readFileSync('writing/index.html','utf8');
  const rows=[...html.matchAll(/<li class="writing-row"[^>]*>[\s\S]*?<\/li>/g)].map(match=>match[0]);
  const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  assert.equal(rows.length,archiveWriting.length);
  archiveWriting.forEach((item,index)=>{
    const row=rows[index];
    const meta=row.match(/<p class="writing-row-meta">([\s\S]*?)<\/p>/)[1];
    assert.ok(row.includes(`class="writing-row-title" href="${escape(item.url)}"`));
    assert.ok(row.includes(`>${escape(item.title)}</a>`));
    assert.ok(row.includes(`data-writing-filter="${writingFilter(item)}"`));
    assert.ok(meta.includes(`<span class="writing-publisher">${escape(item.platform)}</span>`));
    assert.equal(meta.includes('writing-platform-link'),false);
    assert.ok(meta.includes('class="writing-row-date"'));
    const fullDate=new Date(`${item.publishedAt}T12:00:00Z`).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
    assert.ok(meta.includes(`<time datetime="${item.publishedAt}">${fullDate}</time>`));
    if(item.category)assert.ok(meta.includes(escape(item.category)));
    if(item.topic)assert.ok(meta.includes(`class="writing-topic">${item.topic}</span>`));
    for(const [,url] of (item.links||[]).slice(1))assert.ok(meta.includes(`href="${escape(url)}"`));
  });
});
