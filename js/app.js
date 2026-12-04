// app.js — bootstrap. Owned by the shell agent.
// Order: global error handlers → IndexedDB check → store.init() (loading screen) → router → service worker.

import { store } from './core/store.js';
import { startRouter } from './ui/router.js';
import { toast, isStoreError, GENERIC_ERROR, watchKeyboard, whenNoUnsavedInput, hasUnsavedInput } from './ui/components.js';
import { h, clear } from './ui/dom.js';

// ---------- global error handlers ----------

let lastGenericToast = 0;
let booted = false;

function report(err) {
  const msg = err && err.message ? String(err.message) : String(err);
  console.error(err);
  try { store.logError(msg.slice(0, 300)); } catch { /* store not ready */ }
}

function friendlyToast(err) {
  if (isStoreError(err)) {
    toast(err.message, { type: 'error' });
    return;
  }
  const now = Date.now();
  if (now - lastGenericToast < 2500) return;
  lastGenericToast = now;
  toast(GENERIC_ERROR, { type: 'error' });
}

window.addEventListener('error', (e) => {
  const msg = String((e && e.message) || '');
  if (/ResizeObserver loop/.test(msg)) return;
  // Errors from extensions/injected scripts on other origins carry no info: ignore.
  if (msg === 'Script error.' && !e.error) return;
  report(e.error || msg);
  if (booted) friendlyToast(e.error);
});

window.addEventListener('unhandledrejection', (e) => {
  const reason = e.reason;
  if (reason && reason.name === 'AbortError') return;
  report(reason);
  if (booted) friendlyToast(reason);
});

// ---------- boot screen ----------

function bootEl() {
  return document.getElementById('boot');
}

function showBootProblem({ title, lines, detail }) {
  window.__mtBootDone = true; // stop the inline watchdog
  const boot = bootEl();
  if (!boot) return;
  boot.classList.add('boot--problem');
  boot.setAttribute('role', 'alert');
  const retry = h('button', { type: 'button', class: 'btn btn--primary btn--lg' }, h('span', { class: 'btn__label' }, '다시 열어보기'));
  retry.addEventListener('click', () => location.reload());
  clear(boot).append(
    h('div', { class: 'boot__card' },
      h('img', { class: 'boot__img', src: 'assets/img/mouse.png', alt: '', width: 96, height: 96 }),
      h('h1', { class: 'boot__title' }, title),
      h('ul', { class: 'boot__list' }, lines.map((l) => h('li', null, l))),
      detail ? h('p', { class: 'boot__detail' }, detail) : null,
      retry,
    ),
  );
}

function idbAvailable() {
  try { return typeof indexedDB !== 'undefined' && indexedDB !== null && typeof indexedDB.open === 'function'; } catch { return false; }
}

async function boot() {
  if (!idbAvailable()) {
    showBootProblem({
      title: '여기서는 통장을 저장할 수 없어요',
      lines: [
        '이 브라우저 창은 기록을 저장하는 기능(IndexedDB)을 쓸 수 없어요.',
        '시크릿(비밀) 모드라면 일반 창에서 다시 열어주세요.',
        '삼성 인터넷이나 크롬 최신 버전에서 가장 잘 돼요.',
      ],
    });
    return;
  }

  const slowTimer = setTimeout(() => {
    const hint = document.getElementById('boot-hint');
    if (hint) hint.textContent = '조금 오래 걸리네… 다른 창에서 미니 통장이 열려 있으면 닫고 기다려줘.';
  }, 8000);

  try {
    await store.init();
  } catch (err) {
    clearTimeout(slowTimer);
    report(err);
    showBootProblem({
      title: '통장을 여는 중에 문제가 생겼어요',
      lines: [
        '시크릿(비밀) 모드에서는 저장이 안 될 수 있어요. 일반 창에서 열어주세요.',
        '휴대폰 저장 공간이 꽉 찼다면 조금 비워주세요.',
        '다른 창에 미니 통장이 열려 있다면 닫고 다시 열어주세요.',
      ],
      detail: isStoreError(err) ? err.message : null,
    });
    return;
  }
  clearTimeout(slowTimer);

  // DB closed by a newer version in another tab, or an upgrade is blocked → tell the user.
  if (typeof store.onDbEvent === 'function') {
    store.onDbEvent((ev) => {
      if (ev && ev.message) toast(ev.message, { type: 'error', duration: ev.type === 'versionchange' ? 0 : 6000 });
    });
  }

  watchOtherTabs();

  booted = true;
  window.__mtBootDone = true;
  const b = bootEl();
  if (b) {
    b.classList.add('boot--done');
    setTimeout(() => b.remove(), 400);
  }
  startRouter({ root: document.getElementById('app'), tabbarSlot: document.getElementById('tabbar-slot') });
  watchKeyboard();

  if (document.readyState === 'complete') registerServiceWorker();
  else window.addEventListener('load', registerServiceWorker, { once: true });
}

// ---------- other tabs / windows ----------
// The installed app and a browser tab share one database. The store refuses writes from a stale
// cache and reloads by itself (BroadcastChannel + a revision check before every action); here we also
// re-check when this window comes back to the front, and tell the child when data was refreshed.

let lastReloadToast = 0;

function watchOtherTabs() {
  const check = () => { if (document.visibilityState === 'visible') store.syncFromDisk(); };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', (e) => { if (e.persisted) check(); }); // back/forward cache
  window.addEventListener('focus', check);
  store.subscribe((info) => {
    if (!info || info.action !== 'reload') return;
    // 'conflict' = an action was refused (STALE); its own error toast already explains it.
    if (info.cause === 'conflict' || document.visibilityState !== 'visible') return;
    const now = Date.now();
    if (now - lastReloadToast < 4000) return;
    lastReloadToast = now;
    toast('다른 창에서 바뀐 내용이 있어서 새로 불러왔어', { type: 'info' });
  });
}

// ---------- service worker + update flow ----------

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (location.protocol !== 'https:' && !local) return;

  let reloading = false;
  let offered = false;
  // First install also fires controllerchange (clients.claim) — that one needs no reload.
  const hadController = !!navigator.serviceWorker.controller;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // A new version took over (this window or ANOTHER one tapped "업데이트"). Every open window reloads,
    // so no window keeps running old code that lazily loads new screens from the new cache.
    if (!hadController || reloading) return;
    // Loop guard: never reload twice within 15 s because of controller changes.
    const KEY = 'minitong:sw-reload-at';
    let last = 0;
    try { last = Number(sessionStorage.getItem(KEY)) || 0; } catch { /* storage blocked */ }
    if (Date.now() - last < 15_000) return;
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ }
    reloading = true;
    location.reload();
  });

  const offer = (worker) => {
    if (offered || !worker) return;
    offered = true;
    toast('새 버전이 있어요', {
      type: 'info',
      duration: 0,
      action: {
        label: '업데이트',
        onClick: () => {
          // Updating reloads every window. Don't throw away a half-typed form (review L11): wait
          // until it is saved or left, then update.
          if (hasUnsavedInput()) toast('적던 걸 저장하거나 그만두면 바로 업데이트할게!', { type: 'info', duration: 4200 });
          whenNoUnsavedInput(() => worker.postMessage({ type: 'SKIP_WAITING' }));
        },
      },
    });
  };

  navigator.serviceWorker.register('./sw.js').then((reg) => {
    if (!reg) return; // e.g. registration blocked by the browser/automation
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch((err) => console.warn('service worker registration failed', err));
}

boot();
