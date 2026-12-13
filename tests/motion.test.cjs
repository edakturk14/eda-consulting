const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');

function page({reduced = false, fragment = false, selector = '.home-writing-row', scrolled = true, width = 1200, tops = [820,820,820]} = {}) {
  const element = () => {
    const classes = new Set();
    return {classes, classList:{add:className => classes.add(className), remove:className => classes.delete(className),
      toggle:className => classes.has(className) ? classes.delete(className) : classes.add(className)},
      style:{setProperty(name,value) {this[name] = value;}}, contains(node) {return this === node;},
      matches(selector) {return selector.split(',').some(part => part.trim() === this.selector);}};
  };
  const targets = tops.map(top => ({...element(), selector, getBoundingClientRect:() => ({top,bottom:top+300})}));
  const root = element();
  const handlers = {};
  const observers = [];
  const preference = {matches:reduced, addEventListener(type,handler) {this[type] = handler;}};
  let selected;
  let entrances = 0;
  const main = {animate() {entrances++; return {cancel() {}};}};
  const document = {documentElement:root, querySelector(selector) {
    if (selector === '#main') return main;
    if (selector === '.home-intro > h1') return targets.find(target => target.matches(selector)) || null;
    if (selector === ':target' && fragment) return targets[0];
    return null;
  }, querySelectorAll(selector) {
    if (selector === '.image-active') return targets.filter(target => target.classes.has('image-active'));
    selected = selector;
    return targets.filter(target => target.matches(selector));
  },
  addEventListener(type,handler) {handlers[type] = handler;}};
  class IntersectionObserver {
    constructor(callback,options) {Object.assign(this,{callback,options,observed:new Set()}); observers.push(this);}
    observe(node) {this.observed.add(node);}
    unobserve(node) {this.observed.delete(node);}
    disconnect() {this.observed.clear(); this.disconnected = true;}
  }
  const windowHandlers = {};
  const window = {
    matchMedia:query => query === '(min-width: 900px)' ? {matches:width >= 900} : preference,
    IntersectionObserver, innerHeight:800, scrollY:scrolled ? 1 : 0,
    addEventListener(type,handler) {windowHandlers[type] = handler;}};
  vm.runInNewContext(readFileSync('motion.js','utf8'), {window,document,IntersectionObserver,AbortController});
  return {targets,root,handlers,windowHandlers,observers,preference,get selected() {return selected;},get entrances() {return entrances;}};
}

test('the hero enters once as an intact heading and skips its entrance on fragment visits', () => {
  const hero = page({selector:'.home-intro > h1', tops:[120]});
  assert.ok(hero.root.classes.has('motion-ready'));
  assert.ok(hero.targets[0].classes.has('is-revealed'));
  assert.ok(!hero.targets[0].classes.has('reveal-instant'));
  assert.equal(hero.targets[0].style['--reveal-delay'], '0ms');
  const linked = page({selector:'.home-intro > h1', fragment:true, tops:[120]});
  assert.ok(linked.targets[0].classes.has('reveal-instant'));
});

test('writing rows enter without stagger and keyboard focus never waits for animation', () => {
  const p = page();
  assert.ok(p.selected.split(',').includes('.home-project'));
  assert.ok(p.selected.split(',').includes('.home-writing-row'));
  assert.ok(!p.selected.split(',').includes('.home-work'));
  const observer = p.observers[0];
  assert.equal(observer.observed.size,3);
  assert.ok(!p.targets[0].classes.has('is-revealed'));
  observer.callback(p.targets.slice(0,2).map(target => ({target,isIntersecting:true})));
  assert.equal(p.targets[0].style['--reveal-delay'],'0ms');
  assert.equal(p.targets[1].style['--reveal-delay'],'0ms');
  assert.equal(observer.observed.size,1);
  p.handlers.focusin({target:{closest:() => p.targets[2]}});
  assert.ok(p.targets[2].classes.has('reveal-instant'));
  assert.equal(observer.observed.size,0);
});

test('fragment and history restoration are immediate, and navigation disconnects stale observers', () => {
  const p = page({fragment:true});
  assert.ok(p.targets[0].classes.has('reveal-instant'));
  p.handlers['site:before-render']();
  assert.ok(p.observers[0].disconnected);
  p.handlers['site:page-ready']({detail:{navigation:true,restoring:true}});
  assert.ok(p.targets.every(target => target.classes.has('is-revealed') && target.classes.has('reveal-instant')));
  assert.equal(p.observers[1].observed.size,0);
  assert.equal(p.entrances,0);
});

test('homepage projects preserve their sequence even across separate observer callbacks', () => {
  const p = page({selector:'.home-project', width:900});
  const observer = p.observers[0];
  for (const target of [...p.targets].reverse()) observer.callback([{target,isIntersecting:true}]);
  assert.deepEqual(p.targets.map(target => target.style['--reveal-delay']), ['0ms','45ms','90ms']);
  observer.callback([{target:p.targets[2],isIntersecting:true}]);
  assert.equal(p.targets[2].style['--reveal-delay'],'90ms');
  p.handlers.focusin({target:{closest:() => p.targets[2]}});
  assert.ok(p.targets[2].classes.has('reveal-instant'));
  assert.equal(p.targets[2].style['--reveal-delay'],'0ms');
});

test('stacked and two-column homepage projects enter without delay', () => {
  for (const width of [390, 899]) {
    const p = page({selector:'.home-project', width, tops:[300,820,1240]});
    p.observers[0].callback(p.targets.slice(1).map(target => ({target,isIntersecting:true})));
    assert.deepEqual(p.targets.map(target => target.style['--reveal-delay']), ['0ms','0ms','0ms']);
  }
});

test('the portrait has no extra delay and focus cancels its entrance', () => {
  const p = page({selector:'.home-portrait'});
  p.observers[0].callback([{target:p.targets[0],isIntersecting:true}]);
  assert.equal(p.targets[0].style['--reveal-delay'],'0ms');
  p.handlers.focusin({target:{closest:() => p.targets[0]}});
  assert.ok(p.targets[0].classes.has('reveal-instant'));
});

test('opening service cards enter together without a whole-page fade', () => {
  const p = page({selector:'.service-card',tops:[300,300,600]});
  assert.equal(p.observers[0].observed.size,0);
  assert.deepEqual(p.targets.map(target => target.style['--reveal-delay']), ['0ms','0ms','0ms']);
  assert.equal(p.entrances,0);
});

test('subpage scroll rows do not accumulate stagger delays or change an earlier row start', () => {
  const p = page({selector:'.writing-row:not([hidden])', tops:[900,1000,1100]});
  p.observers[0].callback(p.targets.slice(0,2).map(target => ({target,isIntersecting:true})));
  p.observers[0].callback(p.targets.map(target => ({target,isIntersecting:true})));
  assert.deepEqual(p.targets.map(target => target.style['--reveal-delay']), ['0ms','0ms','0ms']);
});

test('a late observer or fast scroll never fades out content that is already visible', () => {
  const p = page();
  p.targets[0].getBoundingClientRect = () => ({top:700,bottom:1000});
  p.observers[0].callback([{target:p.targets[0],isIntersecting:true}]);
  assert.ok(p.targets[0].classes.has('reveal-instant'));
  assert.ok(p.targets[0].classes.has('is-revealed'));
  assert.equal(p.observers[0].observed.has(p.targets[0]),false);
  assert.ok(!p.selected.includes('.home-work-heading'));
  assert.ok(p.selected.includes('.writing-row:not([hidden])'));
  assert.ok(!p.selected.includes('.home-background > .bio'));
});

test('visuals near the opening fold wait for the first scroll instead of animating offscreen on load', () => {
  const p = page({selector:'.home-project',scrolled:false});
  p.observers[0].callback(p.targets.map(target => ({target,isIntersecting:true})));
  assert.ok(p.targets.every(target => !target.classes.has('is-revealed')));
  p.windowHandlers.scroll();
  assert.deepEqual(p.targets.map(target => target.style['--reveal-delay']), ['0ms','45ms','90ms']);
});

test('reduced motion never hides content, including a preference change during a reveal', () => {
  const reduced = page({reduced:true});
  assert.equal(reduced.observers.length,0);
  assert.ok(!reduced.root.classes.has('motion-ready'));
  const p = page();
  p.preference.change({matches:true});
  assert.ok(!p.root.classes.has('motion-ready'));
  assert.ok(p.observers[0].disconnected);
});

test('touch previews skip linked homepage projects and still clear on outside taps', () => {
  const p = page({reduced:true, selector:'.work-page .card'});
  p.targets[1].selector = '.home-portrait';
  p.targets[2].selector = '.home-project';
  const tap = target => p.handlers.pointerdown({pointerType:'touch',target:{
    closest:selector => target?.matches(selector) ? target : null
  }});
  tap(p.targets[0]);
  assert.ok(p.targets[0].classes.has('image-active'));
  tap(p.targets[1]);
  assert.ok(!p.targets[0].classes.has('image-active'));
  assert.ok(p.targets[1].classes.has('image-active'));
  tap(p.targets[1]);
  assert.ok(!p.targets[1].classes.has('image-active'));
  tap(p.targets[0]);
  tap(p.targets[2]);
  assert.ok(p.targets.every(target => !target.classes.has('image-active')));
  tap(p.targets[0]);
  tap(null);
  assert.ok(p.targets.every(target => !target.classes.has('image-active')));
  assert.equal(p.handlers.click,undefined);
});
