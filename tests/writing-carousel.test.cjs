const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync('gallery.js', 'utf8');
const source = script.slice(script.indexOf('  function connectWritingCarousel('), script.indexOf('  function connectWriting(event)'));

function setup({mobile=false,reduced=false,initialLeft=0,quotaExceeded=false}={}) {
  const window = new EventTarget();
  window.matchMedia=()=>({matches:reduced});
  const document = new EventTarget();
  function button() {
    const node=new EventTarget();
    node.attributes={};
    node.setAttribute=(k,v)=>{node.attributes[k]=v;};
    node.getAttribute=k=>node.attributes[k];
    return node;
  }
  const previous=button(),next=button();
  const controls={querySelector:s=>s==='[data-writing-previous]'?previous:next};
  const gallery=new EventTarget();
  // Mobile uses four full-width 320px cards with 18px between them.
  Object.assign(gallery,{scrollLeft:0,clientWidth:mobile?320:996,scrollWidth:mobile?1334:1336});
  const step=mobile?338:340;
  const cards=Array.from({length:4},(_,i)=>{
    const link={focus(options) {document.activeElement=link;link.focusOptions=options;}};
    return {offsetLeft:i*step,querySelector:()=>link,contains:target=>target===link};
  });
  gallery.querySelectorAll=()=>cards;
  const moves=[],remembered=[];
  gallery.scrollTo=options=>{moves.push(options);gallery.scrollLeft=options.left;gallery.dispatchEvent(new Event('scroll'));};
  const root={querySelector:s=>s==='.writing-carousel'?gallery:controls};
  const timers=new Map();let timerId=0;
  const setTimeout=fn=>{timers.set(++timerId,fn);return timerId;};
  const clearTimeout=id=>timers.delete(id);
  const flush=()=>{for(const [id,fn] of [...timers]){timers.delete(id);fn();}};
  const context=vm.createContext({window,document,AbortController,setTimeout,clearTimeout});
  vm.runInContext(source,context);
  const cleanup=context.connectWritingCarousel(root,initialLeft,left=>{if(quotaExceeded)throw Error('History quota');remembered.push(left);});
  function key(key,extras={}) {
    const event=new Event('keydown',{cancelable:true});Object.assign(event,{key,...extras});gallery.dispatchEvent(event);return event;
  }
  return {window,document,gallery,previous,next,controls,cards,moves,remembered,cleanup,key,flush,timers,click:b=>b.dispatchEvent(new Event('click'))};
}

test('three-card desktop carousel reveals the fourth, never loops, and keeps endpoint focus available',()=>{
  const p=setup();
  assert.equal(p.moves.length,0); // no autoplay
  assert.equal(p.previous.getAttribute('aria-disabled'),'true');
  p.click(p.previous);assert.equal(p.moves.length,0);
  p.click(p.next);
  assert.equal(p.gallery.scrollLeft,340);
  assert.equal(p.next.getAttribute('aria-disabled'),'true');
  p.click(p.next);assert.equal(p.moves.length,1);
  p.click(p.previous);assert.equal(p.gallery.scrollLeft,0);
});
test('manual carousel never schedules automatic movement on connection or resize',()=>{
  const p=setup();
  assert.equal(p.timers.size,0);
  p.window.dispatchEvent(new Event('resize'));
  p.flush();
  assert.equal(p.moves.length,0);
  assert.equal(p.timers.size,0);
});
test('mobile carousel supports all cards, native scroll updates and reduced-motion keyboard controls',()=>{
  const p=setup({mobile:true,reduced:true});
  p.click(p.next);assert.equal(p.gallery.scrollLeft,338);
  p.click(p.next);assert.equal(p.gallery.scrollLeft,676);
  p.click(p.next);assert.equal(p.gallery.scrollLeft,p.cards[3].offsetLeft);
  assert.equal(p.next.getAttribute('aria-disabled'),'true');
  p.click(p.previous);assert.equal(p.gallery.scrollLeft,p.cards[2].offsetLeft);
  p.key('Home');assert.equal(p.gallery.scrollLeft,0);
  assert.equal(p.document.activeElement,p.cards[0].querySelector('a'));
  p.key('ArrowRight');assert.equal(p.document.activeElement,p.cards[1].querySelector('a'));
  p.key('End');assert.equal(p.document.activeElement,p.cards[3].querySelector('a'));
  assert.equal(p.moves.at(-1).behavior,'auto');
  assert.equal(p.key('ArrowLeft',{metaKey:true}).defaultPrevented,false);
  p.gallery.scrollLeft=170;p.gallery.dispatchEvent(new Event('scroll'));
  assert.equal(p.previous.getAttribute('aria-disabled'),'false');
  assert.equal(p.next.getAttribute('aria-disabled'),'false');
  p.flush();
  assert.equal(p.remembered.at(-1),170);
});
test('history restores horizontal reading position and navigation cleans up carousel handlers',()=>{
  const p=setup({initialLeft:340});
  assert.equal(p.gallery.scrollLeft,340);
  assert.equal(p.next.getAttribute('aria-disabled'),'true');
  p.cleanup();p.click(p.previous);assert.equal(p.moves.length,0);
  p.gallery.clientWidth=p.gallery.scrollWidth;p.window.dispatchEvent(new Event('resize'));
  assert.equal(p.controls.hidden,false); // resize listener removed too
});
test('smooth scrolling coalesces history writes and flushes the latest position before navigation',()=>{
  const p=setup();
  for(let i=0;i<180;i++){p.gallery.scrollLeft=i;p.gallery.dispatchEvent(new Event('scroll'));}
  assert.equal(p.remembered.length,0);
  assert.equal(p.timers.size,1);
  p.flush();assert.deepEqual(p.remembered,[179]);
  p.gallery.scrollLeft=220;p.gallery.dispatchEvent(new Event('scroll'));
  p.document.dispatchEvent(new Event('site:navigate'));
  assert.deepEqual(p.remembered,[179,220]);assert.equal(p.timers.size,0);
  p.gallery.scrollLeft=280;p.gallery.dispatchEvent(new Event('scroll'));
  p.cleanup();p.flush();
  assert.deepEqual(p.remembered,[179,220]); // no write into the next page's entry
});
test('history quota failures do not break carousel controls or navigation dispatch',()=>{
  const p=setup({quotaExceeded:true});
  p.click(p.next);assert.doesNotThrow(()=>p.flush());
  assert.equal(p.next.getAttribute('aria-disabled'),'true');
  p.click(p.previous);
  assert.doesNotThrow(()=>p.document.dispatchEvent(new Event('site:navigate')));
  assert.equal(p.gallery.scrollLeft,0);
});
