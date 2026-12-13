const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const source = readFileSync('work-sections.js', 'utf8');

test('generated Projects jumps explicitly retain the work route even from a Home URL', () => {
  const html = readFileSync('work/index.html', 'utf8');
  const jumps = [...html.matchAll(/<a href="([^"]+)" data-work-section/g)];
  assert.equal(jumps.length, 4);
  assert.ok(html.includes('<option value="#work-tools">Tools</option>'));
  for (const [, href] of jumps) {
    const url = new URL(href, 'https://example.com/?v=older-home');
    assert.equal(url.pathname, '/work/');
    assert.match(url.hash, /^#work-(community|videos|talks|tools)$/);
    assert.ok(html.includes(`id="${url.hash.slice(1)}"`));
  }
});

function page({hash = '', padding = ''} = {}) {
  const eventTarget = () => {
    const handlers = new Map();
    return {handlers, addEventListener(type, fn, options = {}) {
      if (options.signal?.aborted) return;
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(fn);
      options.signal?.addEventListener('abort', () => handlers.get(type).delete(fn));
    }, fire(type, event = {}) {for (const fn of [...(handlers.get(type) || [])]) fn(event);}};
  };
  const style = () => {
    const properties = new Map();
    return {setProperty:(k,v) => properties.set(k,v), getPropertyValue:k => properties.get(k) || '',
      getPropertyPriority:() => '', removeProperty:k => properties.delete(k)};
  };
  const frames = new Map(); let serial = 0;
  const raf = fn => {frames.set(++serial,fn);return serial;};
  const flush = () => {const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());};
  const location = {hash, href:`https://example.com/work/${hash}`};
  const pageStyle = style();
  if (padding) pageStyle.setProperty('scroll-padding-top', padding);
  const documentElement = {style:pageStyle,scrollHeight:4000};
  const window = Object.assign(eventTarget(),{innerHeight:800,scrollY:0,ResizeObserver:true});
  const sections = ['community','videos','talks'].map((id,i) => ({id:`work-${id}`,top:240+i*1100,
    getBoundingClientRect() {return {top:this.top};}, scrollIntoView(options) {
      this.scrollOptions=options;
      const delta=this.top-parseInt(pageStyle.getPropertyValue('scroll-padding-top'))-16;
      sections.forEach(section=>{section.top-=delta;});window.scrollY+=delta;
    }}));
  const links = sections.map(section => {
    const attributes = {href:`/work/#${section.id}`};
    return {getAttribute:k=>attributes[k],setAttribute:(k,v)=>{attributes[k]=v;},removeAttribute:k=>{delete attributes[k];},
      click() {this.clicked=(this.clicked||0)+1;location.hash=new URL(attributes.href,location.href).hash;section.scrollIntoView({block:'start',behavior:'instant'});}};
  });
  const select = Object.assign(eventTarget(),{value:''});
  const go = eventTarget();
  const header = {height:72,getBoundingClientRect() {return {height:this.height};}};
  const nav = {height:68,getBoundingClientRect() {return {height:this.height};}};
  const root = {style:style(),querySelector:s=>s==='.work-section-nav'?nav:s==='[data-work-section-select]'?select:go,querySelectorAll:()=>links};
  let currentRoot = root;
  const document = Object.assign(eventTarget(),{documentElement,querySelector:s=>s==='.work-page'?currentRoot:header,
    getElementById:id=>sections.find(section=>section.id===id)});
  const observers=[];
  class ResizeObserver {constructor(fn) {this.fn=fn;this.targets=[];observers.push(this);}observe(target) {this.targets.push(target);}disconnect() {this.disconnected=true;}}
  runInNewContext(source,{window,document,location,URL,AbortController,ResizeObserver,requestAnimationFrame:raf,cancelAnimationFrame:id=>frames.delete(id)});
  return {document,window,sections,links,select,go,header,nav,root,pageStyle,observers,frames,flush,setRoot:value=>{currentRoot=value;}};
}

test('section state follows scrolling, including a short final section at the page bottom', () => {
  const p=page();
  assert.equal(p.links[0].getAttribute('aria-current'),'location');
  assert.equal(p.select.value,'#work-community');
  p.sections.forEach(section=>{section.top-=1200;});p.window.scrollY=1200;
  p.window.fire('scroll');p.flush();
  assert.equal(p.select.value,'#work-videos');
  assert.equal(p.links[0].getAttribute('aria-current'),undefined);
  assert.equal(p.links[1].getAttribute('aria-current'),'location');
  p.window.scrollY=3200;p.window.fire('scroll');p.flush();
  assert.equal(p.select.value,'#work-talks');
  assert.equal(p.links.filter(link=>link.getAttribute('aria-current')).length,1);
});

test('mobile selection waits for Go, survives a remeasure and follows the same native link', () => {
  const p=page();
  assert.equal(p.pageStyle.getPropertyValue('scroll-padding-top'),'140px');
  p.select.value='#work-talks';p.select.fire('change');
  p.observers[0].fn();
  assert.equal(p.select.value,'#work-talks');
  assert.equal(p.links[2].clicked,undefined);
  assert.equal(p.window.scrollY,0);
  p.go.fire('click');
  assert.equal(p.links[2].clicked,1);
  assert.equal(p.links[0].clicked,undefined);
  assert.equal(p.sections[2].getBoundingClientRect().top,156);
  p.header.height=240;p.nav.height=94;p.observers[0].fn();
  assert.equal(p.root.style.getPropertyValue('--work-header-height'),'240px');
  assert.equal(p.pageStyle.getPropertyValue('scroll-padding-top'),'334px');
  p.select.value='#work-videos';p.select.fire('change');
  p.go.fire('click');
  assert.equal(p.sections[1].getBoundingClientRect().top,350);
});

test('the picker holds its destination during a smooth jump and resumes tracking manual scroll', () => {
  const p=page();
  // Defer the final movement so we can send an intermediate scroll event.
  p.links[2].click=()=>{};
  p.select.value='#work-talks';p.go.fire('click');
  p.sections[1].scrollIntoView();p.window.fire('scroll');p.flush();
  assert.equal(p.select.value,'#work-talks');
  p.sections[2].scrollIntoView();p.window.fire('scroll');p.flush();
  assert.equal(p.links[2].getAttribute('aria-current'),'location');
  p.sections[1].scrollIntoView();p.window.fire('scroll');p.flush();
  assert.equal(p.select.value,'#work-videos');
});

test('an interrupted jump restores the actual section even when it stopped near the origin', () => {
  const p=page();
  p.links[2].click=()=>{};
  p.select.value='#work-talks';p.go.fire('click');
  p.document.fire('scrollend');p.flush();
  assert.equal(p.select.value,'#work-community');
});

test('a fresh choice survives the end of the previous scroll until Go is pressed', () => {
  const p=page();
  p.links[2].click=()=>{};
  p.select.value='#work-talks';p.go.fire('click');
  p.select.value='#work-videos';p.select.fire('change');
  p.document.fire('scrollend',{type:'scrollend'});p.flush();
  assert.equal(p.select.value,'#work-videos');
  p.go.fire('click');
  assert.equal(p.links[1].clicked,1);
});

test('direct section bookmarks are corrected without motion; Back keeps its saved position', () => {
  const p=page({hash:'#work-talks'});p.flush();
  assert.equal(p.sections[2].scrollOptions.behavior,'instant');
  assert.equal(p.sections[2].getBoundingClientRect().top,156);
  p.document.fire('site:before-render');
  p.sections.forEach(section=>{delete section.scrollOptions;});
  p.document.fire('site:page-ready',{detail:{restoring:true}});p.flush();
  assert.ok(p.sections.every(section=>!section.scrollOptions));
});

test('Go returns to the active section heading after reading further without changing the picker', () => {
  const p=page();
  p.select.value='#work-videos';p.select.fire('change');p.go.fire('click');
  p.sections.forEach(section=>{section.top-=400;});p.window.scrollY+=400;
  p.window.fire('scroll');p.flush();
  assert.equal(p.select.value,'#work-videos');
  assert.ok(p.sections[1].getBoundingClientRect().top<0);
  p.go.fire('click');
  assert.equal(p.links[1].clicked,2);
  assert.equal(p.sections[1].getBoundingClientRect().top,156);
  assert.equal(p.select.value,'#work-videos');
});

test('leaving Work restores shared offsets and cancels old listeners, observers and pending jumps', () => {
  const p=page({hash:'#work-talks',padding:'104px'});
  p.window.fire('scroll');
  assert.ok(p.frames.size>0);
  p.document.fire('site:before-render');p.setRoot(null);
  p.document.fire('site:page-ready',{detail:{navigation:true}});p.flush();
  assert.equal(p.pageStyle.getPropertyValue('scroll-padding-top'),'104px');
  assert.equal(p.window.handlers.get('scroll').size,0);
  assert.equal(p.document.handlers.get('scrollend').size,0);
  assert.equal(p.go.handlers.get('click').size,0);
  assert.equal(p.observers[0].disconnected,true);
  assert.equal(p.sections[2].scrollOptions,undefined);
  p.setRoot(p.root);p.document.fire('site:page-ready',{detail:{navigation:true,restoring:true}});
  assert.equal(p.window.handlers.get('scroll').size,1);
  const fresh=page();fresh.document.fire('site:before-render');
  assert.equal(fresh.pageStyle.getPropertyValue('scroll-padding-top'),'');
});
