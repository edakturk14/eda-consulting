const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');

function page({reduced = false, fragment = false, services = false, scrolled = true, tops = [1000,1000,1000]} = {}) {
  const element = () => {
    const classes = new Set();
    return {classes, classList:{add:className => classes.add(className), remove:className => classes.delete(className),
      toggle:className => classes.has(className) ? classes.delete(className) : classes.add(className)},
      style:{setProperty(name,value) {this[name] = value;}}, contains(node) {return this === node;},
      matches(selector) {return selector.split(',').some(part => part.trim() === this.selector);},
      getBoundingClientRect:() => ({top:1000,bottom:1300})};
  };
  const targets = [element(),element(),element()];
  targets.forEach((target,index) => {target.getBoundingClientRect = () => ({top:tops[index],bottom:tops[index]+300});});
  if (services) targets.forEach(target => {target.selector = '.service-card';});
  const root = element();
  const handlers = {};
  const observers = [];
  const preference = {matches:reduced, addEventListener(type,handler) {this[type] = handler;}};
  let selected;
  let entrances = 0;
  const main = {animate() {entrances++; return {cancel() {}};}};
  const document = {documentElement:root, querySelector(selector) {
    if (selector === '.work-with-me' && services) return {};
    if (selector === '#main') return main;
    if (selector === ':target' && fragment) return targets[0];
    return null;
  }, querySelectorAll(selector) {selected = selector; return services && selector === '.services-header' ? targets.slice(0,1) : targets;},
  addEventListener(type,handler) {handlers[type] = handler;}};
  class IntersectionObserver {
    constructor(callback,options) {Object.assign(this,{callback,options,observed:new Set()}); observers.push(this);}
    observe(node) {this.observed.add(node);}
    unobserve(node) {this.observed.delete(node);}
    disconnect() {this.observed.clear(); this.disconnected = true;}
  }
  const windowHandlers = {};
  const window = {matchMedia:() => preference, IntersectionObserver, innerHeight:800, scrollY:scrolled ? 1 : 0,
    addEventListener(type,handler) {windowHandlers[type] = handler;}};
  vm.runInNewContext(readFileSync('motion.js','utf8'), {window,document,IntersectionObserver,AbortController});
  return {targets,root,handlers,windowHandlers,observers,preference,get selected() {return selected;},get entrances() {return entrances;}};
}

test('scroll reveals stagger individual projects and writing rows; keyboard focus never waits for animation', () => {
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
  assert.ok(p.targets.every(target => target.classes.has('is-revealed')));
  assert.equal(p.observers[1].observed.size,0);
  assert.equal(p.entrances,0);
});

test('homepage projects preserve their sequence even across separate observer callbacks', () => {
  const p = page();
  p.targets.forEach(target => {target.selector = '.home-project';});
  const observer = p.observers[0];
  observer.callback([...p.targets].reverse().map(target => ({target,isIntersecting:true})));
  assert.deepEqual(p.targets.map(target => target.style['--reveal-delay']), ['0ms','400ms','800ms']);
  observer.callback([{target:p.targets[2],isIntersecting:true}]);
  assert.equal(p.targets[2].style['--reveal-delay'],'800ms');
});

test('the portrait follows the text while keyboard focus bypasses its delay', () => {
  const p = page();
  p.targets[0].selector = '.home-portrait';
  p.observers[0].callback([{target:p.targets[0],isIntersecting:true}]);
  assert.equal(p.targets[0].style['--reveal-delay'],'650ms');
  p.handlers.focusin({target:{closest:() => p.targets[0]}});
  assert.ok(p.targets[0].classes.has('reveal-instant'));
});

test('opening service cards enter by visual row without a whole-page fade or changing their hover interaction', () => {
  const p = page({services:true,tops:[300,300,600]});
  assert.equal(p.observers[0].observed.size,0);
  assert.deepEqual(p.targets.map(target => target.style['--reveal-delay']), ['0ms','0ms','180ms']);
  assert.equal(p.entrances,0);
});

test('subpage scroll rows do not accumulate stagger delays or change an earlier row start', () => {
  const p = page({tops:[900,1000,1100]});
  p.targets.forEach(target => {target.selector = '.writing-row';});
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
  const p = page({scrolled:false});
  p.targets.forEach(target => {target.selector = '.home-project';});
  p.observers[0].callback(p.targets.map(target => ({target,isIntersecting:true})));
  assert.ok(p.targets.every(target => !target.classes.has('is-revealed')));
  p.windowHandlers.scroll();
  assert.deepEqual(p.targets.map(target => target.style['--reveal-delay']), ['0ms','400ms','800ms']);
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

test('touch color previews toggle and clear outside, including reduced motion, without handling link clicks', () => {
  const p = page({reduced:true});
  const tap = target => p.handlers.pointerdown({pointerType:'touch',target:{closest:() => target}});
  tap(p.targets[0]);
  assert.ok(p.targets[0].classes.has('image-active'));
  tap(p.targets[1]);
  assert.ok(!p.targets[0].classes.has('image-active'));
  assert.ok(p.targets[1].classes.has('image-active'));
  tap(p.targets[1]);
  assert.ok(!p.targets[1].classes.has('image-active'));
  tap(p.targets[0]);
  tap(null);
  assert.ok(p.targets.every(target => !target.classes.has('image-active')));
  assert.equal(p.handlers.click,undefined);
});
