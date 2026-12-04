// router.js — hash router + history management for overlays (dialogs/sheets).
// Owned by the shell agent. See docs/UI.md.
//
// History model
// - Every history entry we create carries state { mt: 1, idx, overlay }.
//   idx = how many in-app pages are below this one (0 = first page we saw).
//   overlay = number of overlays (dialog/sheet) open on this page when the entry was pushed.
// - Opening an overlay pushes a same-URL entry, so Android back / browser back closes the
//   overlay instead of leaving the page. Closing an overlay from code pops that entry again
//   (the resulting popstate is ignored). We never push more than one entry per overlay and
//   never block a back press when nothing is open, so the user is never trapped.

import { store } from '../core/store.js';
import { h, clear } from './dom.js';
import { tabBar, toast, confirmDialog, celebrate, sheet, choiceDialog, button, characterImg, showError } from './components.js';

const ROUTES = {
  home:       { title: '홈',              load: () => import('../screens/home.js') },
  onboarding: { title: '시작하기',        load: () => import('../screens/onboarding.js') },
  record:     { title: '기록하기',        load: () => import('../screens/record.js') },
  ledger:     { title: '기록장',          load: () => import('../screens/ledger.js') },
  review:     { title: '한 달 돌아보기',  load: () => import('../screens/review.js') },
  missions:   { title: '미션',            load: () => import('../screens/missions.js') },
  exchange:   { title: '환전소',          load: () => import('../screens/exchange.js') },
  savings:    { title: '저금통',          load: () => import('../screens/savings.js') },
  stickers:   { title: '스티커북',        load: () => import('../screens/stickers.js') },
  decorate:   { title: '꾸미기',          load: () => import('../screens/decorate.js') },
  settings:   { title: '설정',            load: () => import('../screens/settings.js') },
  characters: { title: '캐릭터 바꾸기',   load: () => import('../screens/characters.js') },
};

export const ROUTE_NAMES = Object.freeze(Object.keys(ROUTES));

// Per-screen page background (SPEC §6) — also used for <meta name=theme-color>.
const SCREEN_BG = {
  home: '#FFF8F1', onboarding: '#FFF8F1', settings: '#FFF8F1', characters: '#FFF8F1',
  record: '#EEF7FD', ledger: '#EEF7FD', missions: '#FFFBEA', exchange: '#FFF3E8',
  savings: '#EFFAF5', stickers: '#F6F1FE', decorate: '#F6F1FE', review: '#FDF3FA',
};

let appRoot = null;      // <div id="app">
let tabSlot = null;      // <div id="tabbar-slot">
let current = null;      // { name, hash, cleanup, unsubs: [] }
let renderToken = 0;
let started = false;

// ---------- hash parsing ----------

/** '#/record?id=1' | '/record?id=1' | 'record?id=1' → '#/record?id=1' */
export function normalizePath(path) {
  let p = String(path ?? '').trim();
  if (p.startsWith('#')) p = p.slice(1);
  if (!p.startsWith('/')) p = '/' + p;
  return '#' + p;
}

/** Parse location.hash → { name, params, hash } (name may be unknown) */
export function parseHash(hash = location.hash) {
  const raw = (hash || '').replace(/^#/, '');
  const [pathPart, query = ''] = raw.split('?');
  const name = pathPart.replace(/^\/+/, '').replace(/\/+$/, '') || 'home';
  return { name, params: new URLSearchParams(query), hash: '#/' + name + (query ? '?' + query : '') };
}

/** Current route info { name, params } */
export function currentRoute() {
  const { name, params } = parseHash();
  return { name, params };
}

// ---------- history / overlay bookkeeping ----------
//
// Every history mutation (overlay push, overlay pop, page push/replace, in-app back) runs through ONE
// serialized queue. A pop (history.go/back) is asynchronous: the next operation starts only after its
// popstate arrived (or a safety timeout). This is what keeps "close sheet → open celebrate" or
// "confirm → choice → celebrate" from pushing a new entry while the previous go(-1) is still in flight
// (which used to land the user on an earlier page).

const overlayStack = [];   // [{ dismiss(), inHistory, done }]
let queueTail = Promise.resolve();
let ownPopWaiter = null;   // resolves our own (silent) history.go(-n)
let backWaiter = null;     // resolves an in-app back() once its popstate arrived
const POP_TIMEOUT = 800;

function state() {
  const s = history.state;
  return s && s.mt === 1 ? s : { mt: 1, idx: 0, overlay: 0 };
}

function urlFor(hash) {
  return location.pathname + location.search + hash;
}

/** Append a history operation to the queue. Returns a promise for its completion. */
function enqueue(op) {
  const run = queueTail.then(op).catch((err) => console.error('[router] history op failed', err));
  queueTail = run;
  return run;
}

/** Resolves when every history operation queued so far has finished. */
export function historyIdle() {
  return queueTail;
}

/** Queue history.go(-n) and swallow the popstate it causes. */
function silentGo(n) {
  if (n <= 0) return;
  enqueue(() => new Promise((resolve) => {
    let timer = null;
    const done = () => { clearTimeout(timer); if (ownPopWaiter === done) ownPopWaiter = null; resolve(); };
    ownPopWaiter = done;
    timer = setTimeout(done, POP_TIMEOUT);
    history.go(-n);
  }));
}

/**
 * Register an open overlay so the back button closes it.
 * `dismiss(reason)` is called (once) if the user presses back (reason 'back') or when every overlay
 * is closed at once because the page changes (reason 'all'); it must close the overlay WITHOUT
 * touching history. Returns { release() } — call release() when the overlay closes for any
 * other reason (button, Esc, backdrop); it removes the history entry again.
 * The history entry is pushed through the queue, so it never races a pending pop.
 */
export function pushOverlay(dismiss) {
  const entry = { dismiss, inHistory: false, done: false };
  overlayStack.push(entry);
  enqueue(() => {
    if (entry.done) return; // closed before its entry was pushed: nothing to add or remove
    const s = state();
    try {
      history.pushState({ mt: 1, idx: s.idx, overlay: (s.overlay || 0) + 1 }, '', location.href);
      entry.inHistory = true;
    } catch { /* history unavailable: overlay still works, back just won't close it */ }
  });
  return {
    release() {
      if (entry.done) return;
      entry.done = true;
      const i = overlayStack.indexOf(entry);
      if (i >= 0) overlayStack.splice(i, 1);
      if (entry.inHistory) {
        entry.inHistory = false;
        silentGo(1);
      }
    },
  };
}

/** Number of open overlays (dialogs, sheets, celebrate). */
export function overlayCount() {
  return overlayStack.length;
}

/** Close every open overlay (as "cancel") and drop their history entries in one step. */
export function closeAllOverlays() {
  if (!overlayStack.length) return;
  const entries = overlayStack.splice(0, overlayStack.length);
  let n = 0;
  for (const e of entries.reverse()) {
    if (e.done) continue;
    e.done = true;
    if (e.inHistory) n += 1;
    e.inHistory = false;
    try { e.dismiss('all'); } catch (err) { console.error(err); }
  }
  silentGo(n);
}

function onPopState() {
  if (ownPopWaiter) {
    ownPopWaiter();
    return;
  }
  if (backWaiter) {
    const w = backWaiter;
    backWaiter = null;
    w();
  }
  if (overlayStack.length) {
    // Back pressed while an overlay is open → close only the top overlay.
    const top = overlayStack.pop();
    const hadEntry = top.inHistory;
    if (!top.done) {
      top.done = true;
      top.inHistory = false;
      try { top.dismiss('back'); } catch (err) { console.error(err); }
    }
    // If its entry wasn't pushed yet, this back press left the page itself: follow it.
    if (!hadEntry && parseHash().hash !== current?.hash) route();
    return;
  }
  const s = history.state;
  if (s && s.mt === 1 && s.overlay > 0 && parseHash().hash === current?.hash) {
    // A stale overlay entry (e.g. page was reloaded with a dialog open). Step past it.
    history.back();
    return;
  }
  route();
}

function onHashChange() {
  // Only fires for manual URL edits / plain links we didn't intercept.
  if (parseHash().hash !== current?.hash) {
    if (overlayStack.length) {
      overlayStack.splice(0).forEach((e) => { e.done = true; try { e.dismiss('all'); } catch {} });
    }
    const s = history.state;
    if (!s || s.mt !== 1) history.replaceState({ mt: 1, idx: (current ? 1 : 0), overlay: 0 }, '', location.href);
    route();
  }
}

// ---------- navigation API ----------

/**
 * Go to a route. navigate('/ledger'), navigate('#/record?id=abc'), navigate('home', { replace: true })
 * Closes any open overlays first.
 */
export async function navigate(path, { replace = false } = {}) {
  const target = normalizePath(path);
  if (overlayStack.length) closeAllOverlays();
  await enqueue(() => {
    const s = state();
    const same = target === location.hash;
    if (replace || same) {
      history.replaceState({ mt: 1, idx: s.idx, overlay: 0 }, '', urlFor(target));
    } else {
      history.pushState({ mt: 1, idx: (s.idx || 0) + 1, overlay: 0 }, '', urlFor(target));
    }
  });
  await route({ force: true });
}

// Bottom tab bar (review L1): moving between the tab roots does not pile up history. From 홈 a tab
// push one entry (marked belowHome); tab → tab replaces it; 홈 goes back to that 홈 entry. So Android
// back from any tab goes to 홈, and back on 홈 leaves the app, as on usual Android bottom navigation.
const TAB_ROOTS = new Set(['home', 'ledger', 'missions', 'savings']);

function navigateTab(path) {
  const target = normalizePath(path);
  const targetName = parseHash(target).name;
  if (overlayStack.length) closeAllOverlays();
  // Decided inside the history queue, from the URL as it is by then: fast repeated taps each see
  // the result of the previous one (a decision made at tap time would see a stale screen).
  let popped = false;
  return enqueue(() => {
    const cur = parseHash().name;
    const s = state();
    if (targetName === 'home' && cur !== 'home' && TAB_ROOTS.has(cur) && s.belowHome && s.idx > 0) {
      popped = true;
      return new Promise((resolve) => {
        let timer = null;
        const done = () => { clearTimeout(timer); if (backWaiter === done) backWaiter = null; resolve(); };
        backWaiter = done;
        timer = setTimeout(done, POP_TIMEOUT);
        history.back(); // its popstate routes to the 홈 entry below (see onPopState)
      });
    }
    let replace = false;
    let belowHome = false;
    if (TAB_ROOTS.has(cur) && TAB_ROOTS.has(targetName)) {
      if (targetName === cur || cur !== 'home') { replace = true; belowHome = targetName !== 'home' && !!s.belowHome; }
      else belowHome = true; // 홈 → a tab: one entry above 홈
    } else if (target === location.hash) replace = true;
    if (replace) {
      history.replaceState({ mt: 1, idx: s.idx, overlay: 0, ...(belowHome ? { belowHome: true } : {}) }, '', urlFor(target));
    } else {
      history.pushState({ mt: 1, idx: (s.idx || 0) + 1, overlay: 0, ...(belowHome ? { belowHome: true } : {}) }, '', urlFor(target));
    }
  }).then(() => (popped ? undefined : route({ force: true })));
}

/**
 * Go back one page inside the app. If this is the first page (deep link / fresh start),
 * goes to `fallback` (default home) instead of leaving the app.
 */
export async function back(fallback = '/home') {
  if (overlayStack.length) closeAllOverlays();
  let atFirstPage = false;
  await enqueue(() => new Promise((resolve) => {
    if (!(state().idx > 0)) { atFirstPage = true; resolve(); return; }
    let timer = null;
    const done = () => { clearTimeout(timer); if (backWaiter === done) backWaiter = null; resolve(); };
    backWaiter = done;
    timer = setTimeout(done, POP_TIMEOUT);
    history.back(); // its popstate routes to the previous page (see onPopState)
  }));
  if (atFirstPage) await navigate(fallback, { replace: true });
}

// ---------- rendering ----------

function setScreenChrome(name, hasTabs) {
  const docEl = document.documentElement;
  docEl.dataset.screen = name;
  document.body.classList.toggle('has-tabbar', !!hasTabs);
  const bg = SCREEN_BG[name] || '#FFF8F1';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', bg);
}

function cleanupCurrent() {
  if (!current) return;
  for (const off of current.unsubs) { try { off(); } catch {} }
  current.unsubs = [];
  if (typeof current.cleanup === 'function') {
    try { current.cleanup(); } catch (err) { console.error('screen cleanup failed', err); }
  }
  current.cleanup = null;
}

// ---------- day change ----------
// Screens that show "today" must not keep acting on a day that is over (a screen left open across
// midnight). One watcher for the whole app: a timer to the next local midnight, a 30 s check (clock
// changes, timers throttled in the background) and a check when the window comes back.
const dayListeners = new Set();
let watchedDay = null;
let midnightTimer = null;

function checkDay() {
  let today;
  try { today = store.todayKey(); } catch { return; }
  if (watchedDay === null) watchedDay = today;
  if (today !== watchedDay) {
    watchedDay = today;
    for (const fn of [...dayListeners]) {
      try { fn(today); } catch (err) { logErr('onDayChange', err); }
    }
  }
  scheduleMidnight();
}

function scheduleMidnight() {
  clearTimeout(midnightTimer);
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  midnightTimer = setTimeout(checkDay, Math.min(Math.max(next - now, 1000), 6 * 60 * 60 * 1000));
}

function startDayWatch() {
  checkDay();
  setInterval(checkDay, 10_000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkDay(); });
  // Before any tap is handled, so a tap right after the clock jumped (timers can lag after a clock
  // change) already sees the new day on screen and in "오늘" chips (fixer-ui, review M4).
  document.addEventListener('pointerdown', checkDay, true);
  document.addEventListener('keydown', checkDay, true);
}

function isOnboarded() {
  try { return !!store.getProfile().onboarded; } catch { return false; }
}

function logErr(prefix, err) {
  console.error(prefix, err);
  try { store.logError(`${prefix}: ${err && err.message ? err.message : String(err)}`); } catch {}
}

function fallbackCard(main, name) {
  clear(main);
  main.append(
    h('div', { class: 'fallback card' },
      characterImg('mini', 96, { bg: true }),
      h('h1', { class: 'title', tabindex: '-1' }, '앗, 화면을 여는 중에 문제가 생겼어'),
      h('p', { class: 'muted' }, '걱정 마! 기록은 그대로 있어. 홈으로 갔다가 다시 해볼래?'),
      h('div', { class: 'row center wrap' },
        button('다시 해보기', { variant: 'soft', onClick: () => route({ force: true }) }),
        name !== 'home' ? button('홈으로', { variant: 'primary', icon: 'home', onClick: () => navigate('/home', { replace: true }) }) : null,
      ),
    ),
  );
}

/** Render the route in location.hash. */
export async function route({ force = false } = {}) {
  if (!appRoot) return;
  let { name, params, hash } = parseHash();

  // Guards / redirects (replace, so back never loops).
  if (!ROUTES[name]) {
    history.replaceState({ ...state(), overlay: 0 }, '', urlFor('#/home'));
    ({ name, params, hash } = parseHash());
  }
  const onboarded = isOnboarded();
  if (!onboarded && name !== 'onboarding') {
    history.replaceState({ ...state(), overlay: 0 }, '', urlFor('#/onboarding'));
    ({ name, params, hash } = parseHash());
  } else if (onboarded && name === 'onboarding') {
    history.replaceState({ ...state(), overlay: 0 }, '', urlFor('#/home'));
    ({ name, params, hash } = parseHash());
  }
  if (!force && current && current.hash === hash) return;

  if (overlayStack.length) closeAllOverlays();
  const token = ++renderToken;
  cleanupCurrent();

  const main = h('main', { class: 'screen', id: 'screen', tabindex: '-1' });
  const record = { name, hash, cleanup: null, unsubs: [] };
  current = record;

  let screen;
  try {
    const mod = await ROUTES[name].load();
    screen = mod.default;
    if (!screen || typeof screen.render !== 'function') throw new Error(`screen "${name}" has no render()`);
  } catch (err) {
    if (token !== renderToken) return;
    logErr(`load ${name}`, err);
    setScreenChrome(name, false);
    clear(tabSlot);
    clear(appRoot).append(main);
    fallbackCard(main, name);
    return;
  }
  if (token !== renderToken) return;

  const hasTabs = screen.tab !== null && screen.tab !== undefined;
  setScreenChrome(name, hasTabs);
  document.title = `${ROUTES[name].title} · 미니 통장`;
  clear(tabSlot);
  if (hasTabs) tabSlot.append(tabBar(screen.tab));
  clear(appRoot).append(main);
  window.scrollTo(0, 0);

  const ctx = {
    params,
    route: name,
    navigate,
    back,
    toast,
    confirm: confirmDialog,
    celebrate,
    sheet,
    choice: choiceDialog,
    /** fn(todayKey) when the local date changes while this screen is open (auto-removed on leave). */
    onDayChange(fn) {
      if (token !== renderToken) return () => {};
      const wrapped = (today) => { if (token === renderToken) fn(today); };
      dayListeners.add(wrapped);
      const off = () => dayListeners.delete(wrapped);
      record.unsubs.push(off);
      return off;
    },
    onStoreChange(fn) {
      if (token !== renderToken) return () => {};
      const off = store.subscribe((info) => {
        if (token !== renderToken) return;
        try { fn(info); } catch (err) { logErr(`onStoreChange ${name}`, err); showError(err); }
      });
      record.unsubs.push(off);
      return off;
    },
  };

  try {
    let result = screen.render(main, ctx);
    if (result && typeof result.then === 'function') result = await result;
    if (token !== renderToken) {
      if (typeof result === 'function') { try { result(); } catch {} }
      return;
    }
    if (typeof result === 'function') record.cleanup = result;
  } catch (err) {
    if (token !== renderToken) return;
    logErr(`render ${name}`, err);
    fallbackCard(main, name);
  }

  // Move focus to the new screen for screen readers (without scrolling).
  if (token === renderToken && !overlayStack.length) {
    const target = main.querySelector('h1') || main;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    try { target.focus({ preventScroll: true }); } catch {}
  }
}

function onDocumentClick(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
  e.preventDefault();
  if (a.dataset.tab) navigateTab(a.getAttribute('href'));
  else navigate(a.getAttribute('href'), { replace: a.dataset.replace === 'true' });
}

/** Start the router. Call once after store.init(). */
export function startRouter({ root, tabbarSlot } = {}) {
  if (started) return;
  started = true;
  appRoot = root || document.getElementById('app');
  tabSlot = tabbarSlot || document.getElementById('tabbar-slot');
  const s = history.state;
  // Reloaded with a dialog/sheet open (review L2): the overlay is gone but its history entries are
  // still there. Step back past them silently, so the next back press leaves the page as expected.
  const staleOverlays = s && s.mt === 1 && s.overlay > 0 ? s.overlay : 0;
  if (!s || s.mt !== 1) history.replaceState({ mt: 1, idx: 0, overlay: 0 }, '', location.href);
  window.addEventListener('popstate', onPopState);
  window.addEventListener('hashchange', onHashChange);
  document.addEventListener('click', onDocumentClick);
  // Re-route when onboarding state flips (e.g. resetAll → onboarding, also when it happened in
  // another tab and this one reloaded its data; or onboarding finished in another tab).
  store.subscribe((info) => {
    const onb = isOnboarded();
    if (!onb && current && current.name !== 'onboarding') navigate('/onboarding', { replace: true });
    else if (onb && current && current.name === 'onboarding' && info && info.action === 'reload') navigate('/home', { replace: true });
  });
  startDayWatch();
  route({ force: true });
  if (staleOverlays) {
    silentGo(staleOverlays);
    enqueue(() => { if (parseHash().hash !== current?.hash) route(); });
  }
}
