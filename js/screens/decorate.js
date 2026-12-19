// decorate.js — 몰랑의 월별 꾸미기 페이지. Stickers on a square paper, dragged with Pointer Events.
// Positions are normalized (0..1). Unsaved edits survive store changes, are saved automatically
// when leaving, and are mirrored to a localStorage draft so a failed save never loses them.
// Owner: screens-D.

import { h, clear, formatMonthKo } from '../ui/dom.js';
import { screenHeader, speech, button, icon, stickerImg, showError, toast, stickerPicker, ownedStickerGroups } from '../ui/components.js';
import { play } from '../ui/sound.js';
import { store } from '../core/store.js';
import { LIMITS } from '../core/catalog.js';
import { addMonths, dateKeyOfISO, isValidMonthKey, monthKey } from '../core/dates.js';

const MAX_ITEMS = (LIMITS && LIMITS.decorationMax) || 80;
const SCALE_MIN = 0.3;
const SCALE_MAX = 3;
const SCALE_STEP = 1.2;
const ROT_STEP = 15;
const BASE_SIZE = 0.24;          // sticker width at scale 1, as a fraction of the paper width
const DRAG_SLOP = 4;              // px before a press becomes a drag
const DRAFT_PREFIX = 'minitong:decorate-draft:';
const PAPERS = ['#FFE6EE', '#FFF3C9', '#E2F2FD', '#E3F6EC', '#EEE6FD', '#FFE9DA', '#FCE5F4'];
const PAPER_DOTS = ['#FFC9D8', '#FFE08A', '#B9DDF7', '#B4E6CD', '#D5C4F6', '#FFCFAE', '#F3C2E3'];

const STYLE_ID = 'screen-style-decorate';
const CSS = `
.deco-months { display: grid; grid-template-columns: 44px 1fr 44px; align-items: center; gap: 8px; }
.deco-months__label { text-align: center; font-family: var(--font-title); font-size: 20px; }
.deco-paper-wrap { position: relative; width: 100%; max-width: 440px; margin: 0 auto; }
.deco-paper {
  position: relative; width: 100%; aspect-ratio: 1; border-radius: 24px; overflow: hidden;
  background-color: var(--paper);
  background-image: radial-gradient(var(--paper-dot) 1.6px, transparent 1.8px);
  background-size: 22px 22px; background-position: 11px 11px;
  box-shadow: 0 0 0 6px #fff, 0 14px 30px -14px rgba(91, 63, 160, .45);
  /* pan-y: a swipe on the empty paper scrolls the page to the tray (review L10). Items keep
     touch-action: none and capture their own pointer, so dragging them still works. */
  touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  outline: none;
}
.deco-paper:focus-visible { box-shadow: 0 0 0 6px #fff, 0 0 0 9px #7C5CC4; }
.deco-paper__title {
  position: absolute; top: 14px; left: 50%; transform: translateX(-50%) rotate(-2deg);
  padding: 6px 18px; border-radius: 6px; white-space: nowrap; pointer-events: none;
  background: rgba(255, 255, 255, .78); box-shadow: 0 2px 0 rgba(91, 63, 160, .08);
  font-family: var(--font-title); font-size: 20px; color: var(--c-mollang-text);
}
.deco-paper__title::before, .deco-paper__title::after {
  content: ''; position: absolute; top: -6px; width: 34px; height: 14px; border-radius: 2px;
  background: rgba(205, 184, 245, .7);
}
.deco-paper__title::before { left: -14px; transform: rotate(-24deg); }
.deco-paper__title::after { right: -14px; transform: rotate(24deg); background: rgba(255, 181, 197, .7); }
.deco-paper__empty {
  position: absolute; inset: auto 0 18% 0; text-align: center; pointer-events: none;
  font-family: var(--font-title); font-size: 18px; color: var(--c-mollang-text);
}
.deco-item {
  position: absolute; left: calc(var(--x) * 100%); top: calc(var(--y) * 100%);
  width: calc(${BASE_SIZE * 100}% * var(--s)); aspect-ratio: 1;
  transform: translate(-50%, -50%) rotate(var(--r));
  padding: 0; margin: 0; border: 0; background: none; border-radius: 14px;
  touch-action: none; cursor: grab; -webkit-tap-highlight-color: transparent;
}
.deco-item img { width: 100%; height: 100%; object-fit: contain; display: block; pointer-events: none; filter: drop-shadow(0 3px 3px rgba(91, 63, 160, .22)); }
.deco-item .sticker-img.is-glitter { padding: 14%; }
.deco-item.is-selected { outline: 2.5px dashed #7C5CC4; outline-offset: 3px; background: rgba(255, 255, 255, .28); }
.deco-item.is-dragging { cursor: grabbing; z-index: 99; }
.deco-item.is-dragging img { filter: drop-shadow(0 10px 10px rgba(91, 63, 160, .32)); }
.deco-item:focus-visible { outline: 3px solid #7C5CC4; outline-offset: 3px; }
.deco-item.is-new { animation: deco-pop .4s var(--ease-bounce); }
@keyframes deco-pop { from { scale: .3; opacity: 0; } to { scale: 1; opacity: 1; } }
.deco-tools { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
.deco-tool {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  min-height: 58px; padding: 6px 2px; border: 0; border-radius: 16px;
  background: #fff; color: var(--text); box-shadow: var(--shadow-sm);
  font-family: var(--font-title); font-size: 14px; line-height: 1.2; touch-action: manipulation;
  transition: transform .12s ease, opacity .15s;
}
.deco-tool:active:not(:disabled) { transform: scale(.92); }
.deco-tool:disabled { opacity: .45; box-shadow: none; background: rgba(255, 255, 255, .6); cursor: default; }
.deco-tool--danger:not(:disabled) { background: var(--danger-bg); color: var(--danger-text); }
.deco-tool .icon-flip { transform: scaleX(-1); }
.deco-status { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; font-size: 15px; color: var(--text-soft); }
.deco-status__dirty { display: inline-flex; align-items: center; gap: 6px; color: var(--danger-text); font-family: var(--font-title); }
.deco-status__dirty::before { content: ''; width: 9px; height: 9px; border-radius: 50%; background: #F77A9A; box-shadow: 0 0 0 3px #FFE1E8; }
.deco-save { position: relative; }
.deco-save.is-dirty::before {
  content: ''; position: absolute; top: 4px; right: 6px; width: 10px; height: 10px; border-radius: 50%;
  background: #fff; box-shadow: 0 0 0 2.5px #E9718F;
}
.deco-tray-card { padding: 14px 0 8px; }
.deco-tray-card .card__title { padding: 0 16px; display: flex; align-items: center; gap: 6px; }
.deco-tray-card__n { margin-left: auto; font-family: var(--font-body); font-size: 15px; color: var(--text-soft); }
/* Vertical, grouped by album (sticky headers) so 400+ stickers stay easy to browse (albums-ui, 1.1.0). */
.deco-tray {
  max-height: min(320px, 48vh); overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
  margin-top: 6px; padding: 0 12px 4px; scrollbar-width: thin; --spk-bg: #fff;
}
.deco-tray .spk-tile.deco-tray__item { background: var(--c-mollang-bg); }
.deco-tray .spk-tile.deco-tray__item.is-custom { background: #FFF1F5; }
.deco-tray-empty { padding: 4px 16px 6px; }
@media (prefers-reduced-motion: reduce) { .deco-item.is-new { animation: none; } }
`;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  document.head.append(h('style', { id: STYLE_ID }, CSS));
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const round4 = (n) => Math.round(n * 10000) / 10000;
const wrapDeg = (d) => { let r = ((d + 180) % 360 + 360) % 360 - 180; if (r === -180) r = 180; return r; };

function serialize(items) {
  return items.map((it) => ({
    ref: it.ref.type === 'custom' ? { type: 'custom', id: it.ref.id } : { type: 'catalog', key: it.ref.key },
    x: round4(clamp(it.x, 0, 1)),
    y: round4(clamp(it.y, 0, 1)),
    scale: round4(clamp(it.scale, SCALE_MIN, SCALE_MAX)),
    rot: round4(clamp(it.rot, -180, 180)),
  }));
}

function draftKey(month) { return DRAFT_PREFIX + month; }
function readDraft(month) {
  try {
    const raw = localStorage.getItem(draftKey(month));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function writeDraft(month, data) {
  try { localStorage.setItem(draftKey(month), JSON.stringify(data)); return true; } catch { return false; }
}
function removeDraft(month) {
  try { localStorage.removeItem(draftKey(month)); } catch { /* ignore */ }
}

/** First month the app has data for (profile creation, oldest record or mission). */
function earliestMonth(current) {
  let m = current;
  const consider = (key) => { if (key && isValidMonthKey(key.slice(0, 7)) && key.slice(0, 7) < m) m = key.slice(0, 7); };
  try { consider(dateKeyOfISO(store.getProfile().createdAt)); } catch { /* ignore */ }
  try {
    const txs = store.getTransactions({ kinds: ['income', 'expense', 'to_jar', 'from_jar'] });
    if (txs.length) consider(txs[txs.length - 1].date);
  } catch { /* ignore */ }
  try {
    const logs = store.getMissionLogs({});
    if (logs.length) consider(logs[logs.length - 1].date);
  } catch { /* ignore */ }
  return m;
}

export default {
  id: 'decorate',
  tab: null,
  render(root, ctx) {
    ensureStyle();

    const today = store.todayKey();
    const current = monthKey(today);
    const first = earliestMonth(current);
    let month = ctx.params.get('m');
    if (!isValidMonthKey(month) || month > current) month = current;
    if (month < first) month = first;
    const mNum = Number(month.slice(5, 7));
    const owner = (() => { try { return store.getProfile().createdAt || ''; } catch { return ''; } })();

    // ---------- state ----------
    let uidSeq = 0;
    const mk = (d) => ({ uid: ++uidSeq, ref: d.ref, x: d.x, y: d.y, scale: d.scale, rot: d.rot });
    let items = [];
    let savedJSON = '[]';
    let selected = null;     // uid
    let drag = null;         // { uid, pointerId, el, startX, startY, offX, offY, moved }
    let disposed = false;
    let saving = null;       // Promise while a save runs
    let draftTimer = null;
    let newUid = null;
    let trayCount = 0;

    function loadFromStore() {
      const saved = store.getMonth(month).decoration || [];
      savedJSON = JSON.stringify(serialize(saved));
      items = saved.map(mk);
    }
    loadFromStore();

    const isDirty = () => JSON.stringify(serialize(items)) !== savedJSON;

    // Restore a draft that a failed save (or a closed app) left behind.
    let restored = false;
    const draft = readDraft(month);
    if (draft && draft.owner === owner && draft.base === savedJSON && Array.isArray(draft.items)) {
      const customIds = new Set(store.getCustomStickers().map((c) => c.id));
      const catalogKeys = new Set(store.getStickerCatalog().map((s) => s.key));
      const ok = draft.items.filter((d) => d && d.ref && (d.ref.type === 'catalog' ? catalogKeys.has(d.ref.key) : customIds.has(d.ref.id))
        && [d.x, d.y, d.scale, d.rot].every((n) => typeof n === 'number' && Number.isFinite(n))).slice(0, MAX_ITEMS);
      if (JSON.stringify(serialize(ok)) !== savedJSON) { items = ok.map(mk); restored = true; }
    } else if (draft) {
      removeDraft(month);
    }

    // ---------- frame ----------
    const saveBtn = button('저장', {
      variant: 'primary', size: 'sm', icon: 'check', className: 'deco-save',
      onClick: () => save({ manual: true }),
    });
    const sp = speech('mollang', '', { size: 56 });

    const prevBtn = h('button', { type: 'button', class: 'icon-btn icon-btn--soft', 'aria-label': '이전 달' }, icon('chevron-left', 22));
    const nextBtn = h('button', { type: 'button', class: 'icon-btn icon-btn--soft', 'aria-label': '다음 달' }, icon('chevron-right', 22));
    prevBtn.disabled = month <= first;
    nextBtn.disabled = month >= current;
    prevBtn.addEventListener('click', () => ctx.navigate(`/decorate?m=${addMonths(month, -1)}`, { replace: true }));
    nextBtn.addEventListener('click', () => ctx.navigate(`/decorate?m=${addMonths(month, 1)}`, { replace: true }));

    const paperIdx = (mNum - 1) % PAPERS.length;
    const emptyMsg = h('p', { class: 'deco-paper__empty' }, '아래에서 스티커를 골라 붙여봐!');
    const paper = h('div', {
      class: 'deco-paper', tabindex: '0', role: 'group',
      'aria-label': `${formatMonthKo(month)} 꾸미기 종이. 스티커를 눌러 고르고 끌어서 옮겨. 방향키로도 옮길 수 있어.`,
      style: { '--paper': PAPERS[paperIdx], '--paper-dot': PAPER_DOTS[paperIdx] },
    }, h('p', { class: 'deco-paper__title', 'aria-hidden': 'true' }, `${mNum}월의 페이지`), emptyMsg);
    const layer = h('div', { class: 'deco-layer' });
    paper.append(layer);

    const tool = (ariaLabel, text, iconName, onTap, { danger = false, flip = false } = {}) => {
      const ic = icon(iconName, 22);
      if (flip) ic.classList.add('icon-flip');
      const b = h('button', { type: 'button', class: ['deco-tool', danger && 'deco-tool--danger'], 'aria-label': ariaLabel },
        ic, h('span', { 'aria-hidden': 'true' }, text));
      b.addEventListener('click', onTap);
      return b;
    };
    const tools = {
      bigger: tool('크게', '크게', 'zoom-in', () => scaleSelected(SCALE_STEP)),
      smaller: tool('작게', '작게', 'zoom-out', () => scaleSelected(1 / SCALE_STEP)),
      left: tool('왼쪽으로 돌리기', '돌리기', 'rotate', () => rotateSelected(-ROT_STEP)),
      right: tool('오른쪽으로 돌리기', '돌리기', 'rotate', () => rotateSelected(ROT_STEP), { flip: true }),
      front: tool('맨 앞으로', '앞으로', 'sparkle', () => bringFront()),
      remove: tool('지우기', '지우기', 'trash', () => removeSelected(), { danger: true }),
    };
    const toolbar = h('div', { class: 'deco-tools', role: 'toolbar', 'aria-label': '고른 스티커 바꾸기' }, Object.values(tools));

    const statusLeft = h('span', { 'aria-live': 'polite' });
    const statusCount = h('span', { class: 'num' });
    const status = h('div', { class: 'deco-status' }, statusLeft, statusCount);

    const tray = h('div', { class: 'deco-tray' });
    const trayCountEl = h('span', { class: 'deco-tray-card__n' });
    const trayCard = h('div', { class: 'card deco-tray-card' },
      h('h2', { class: 'card__title' }, icon('heart', 20), '내 스티커', trayCountEl),
      tray);
    let trayPicker = null;
    let traySig = null;

    root.append(
      screenHeader({ title: `${mNum}월 꾸미기`, back: true, right: saveBtn }),
      sp,
      h('div', { class: 'deco-months' }, prevBtn, h('p', { class: 'deco-months__label' }, formatMonthKo(month)), nextBtn),
      h('div', { class: 'deco-paper-wrap' }, paper),
      toolbar,
      status,
      trayCard,
    );

    // ---------- rendering ----------
    function itemEl(it) {
      const el = h('button', {
        type: 'button', class: ['deco-item', it.uid === selected && 'is-selected', it.uid === newUid && 'is-new'],
        dataset: { uid: it.uid },
        'aria-label': store.resolveSticker(it.ref).name,
        'aria-pressed': String(it.uid === selected),
      }, stickerImg(it.ref, 96, { alt: '', eager: true }));
      placeEl(el, it);
      el.addEventListener('pointerdown', onPointerDown);
      el.addEventListener('keydown', onItemKey);
      el.addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0) select(it.uid); });
      return el;
    }

    function placeEl(el, it) {
      el.style.setProperty('--x', String(it.x));
      el.style.setProperty('--y', String(it.y));
      el.style.setProperty('--s', String(it.scale));
      el.style.setProperty('--r', `${it.rot}deg`);
    }

    function drawItems({ keepFocus = false } = {}) {
      if (drag) endDrag();
      const focusedUid = keepFocus && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.uid : null;
      clear(layer);
      for (const it of items) layer.append(itemEl(it));
      newUid = null;
      emptyMsg.hidden = items.length > 0;
      if (focusedUid) {
        const el = layer.querySelector(`[data-uid="${focusedUid}"]`);
        if (el) el.focus({ preventScroll: true });
      }
    }

    function drawChrome() {
      const sel = items.find((it) => it.uid === selected) || null;
      for (const b of Object.values(tools)) b.disabled = !sel;
      if (sel) {
        tools.bigger.disabled = sel.scale >= SCALE_MAX - 1e-6;
        tools.smaller.disabled = sel.scale <= SCALE_MIN + 1e-6;
        tools.front.disabled = items[items.length - 1].uid === sel.uid;
      }
      const dirty = isDirty();
      saveBtn.classList.toggle('is-dirty', dirty);
      saveBtn.classList.toggle('btn--primary', dirty);
      saveBtn.classList.toggle('btn--soft', !dirty);
      saveBtn.querySelector('.btn__label').textContent = dirty ? '저장' : '저장됨';
      saveBtn.setAttribute('aria-label', dirty ? '꾸미기 저장하기 (저장 안 한 변경 있음)' : '모두 저장됨');
      clear(statusLeft).append(dirty
        ? h('span', { class: 'deco-status__dirty' }, '저장 안 한 변경이 있어')
        : h('span', null, items.length ? '모두 저장했어' : '아직 붙인 스티커가 없어'));
      statusCount.textContent = `${items.length} / ${MAX_ITEMS}`;
      let text;
      if (sel) text = '크기랑 방향도 바꿀 수 있어. 손가락으로 끌어서 옮겨봐!';
      else if (!trayCount) text = '아직 스티커가 없네. 미션을 하면 스티커를 받을 수 있어!';
      else if (!items.length) text = '스티커를 눌러서 종이에 붙여봐! 마음대로 꾸며도 돼.';
      else text = '붙인 스티커를 누르면 크기랑 방향을 바꿀 수 있어.';
      sp.setText(text);
    }

    function drawTray() {
      const groups = ownedStickerGroups({ custom: 'first' });
      const n = groups.reduce((sum, g) => sum + g.items.length, 0);
      trayCount = n;
      // Rebuild only when the owned stickers really changed (store events also come from saveMonth).
      // Custom pictures are object URLs that the store re-creates when it re-reads the data (another tab,
      // import): those URLs are part of the signature, so the tray never keeps a revoked one.
      let urls = '';
      try { urls = store.getCustomStickers().map((c) => c.url).join(','); } catch { /* keep '' */ }
      const sig = `${groups.map((g) => `${g.id}:${g.items.map((it) => it.ref.key || it.ref.id).join(',')}`).join('|')}#${urls}`;
      if (sig === traySig) return;
      traySig = sig;
      const keepScroll = tray.scrollTop;
      if (trayPicker) { trayPicker.dispose(); trayPicker = null; }
      clear(tray);
      trayCountEl.textContent = n ? `${n}개` : '';
      if (!n) {
        tray.hidden = true;
        let empty = trayCard.querySelector('.deco-tray-empty');
        if (!empty) {
          empty = h('div', { class: 'deco-tray-empty stack-sm' },
            h('p', { class: 'muted' }, '아직 모은 스티커가 없어. 미션을 하면 받을 수 있어!'),
            button('미션 하러 가기', { variant: 'soft', size: 'sm', icon: 'star', href: '#/missions' }));
          trayCard.append(empty);
        }
        return;
      }
      tray.hidden = false;
      const empty = trayCard.querySelector('.deco-tray-empty');
      if (empty) empty.remove();
      trayPicker = stickerPicker({
        groups, selected: false, size: 48, label: '붙일 수 있는 스티커', tileClass: 'deco-tray__item',
        tileLabel: (it) => `${it.name || '스티커'} 붙이기`,
        onPick: (ref) => addSticker(ref),
      });
      tray.append(trayPicker);
      if (keepScroll) { trayPicker.flush(); tray.scrollTop = keepScroll; }
    }

    // ---------- edits ----------
    function changed({ redraw = true, keepFocus = false } = {}) {
      if (redraw) drawItems({ keepFocus });
      drawChrome();
      scheduleDraft();
    }

    function select(uid) {
      if (selected === uid) return;
      selected = uid;
      for (const el of layer.children) {
        const on = Number(el.dataset.uid) === uid;
        el.classList.toggle('is-selected', on);
        el.setAttribute('aria-pressed', String(on));
      }
      drawChrome();
    }

    function addSticker(ref) {
      if (items.length >= MAX_ITEMS) {
        toast(`한 페이지에는 스티커를 ${MAX_ITEMS}개까지 붙일 수 있어. 몇 개 지우고 붙여볼까?`, { type: 'info' });
        return;
      }
      // Slight offset so repeated taps don't stack exactly on top of each other.
      const n = items.length % 5;
      const it = mk({ ref, x: 0.5 + (n - 2) * 0.03, y: 0.52 + (n - 2) * 0.03, scale: 1, rot: 0 });
      items.push(it);
      selected = it.uid;
      newUid = it.uid;
      try { play('pop'); } catch { /* ignore */ }
      changed();
    }

    function withSelected(fn) {
      const it = items.find((x) => x.uid === selected);
      if (!it) return;
      fn(it);
      changed({ keepFocus: true });
    }
    function scaleSelected(f) { withSelected((it) => { it.scale = clamp(round4(it.scale * f), SCALE_MIN, SCALE_MAX); }); }
    function rotateSelected(d) { withSelected((it) => { it.rot = wrapDeg(Math.round(it.rot + d)); }); }
    function bringFront() {
      const i = items.findIndex((x) => x.uid === selected);
      if (i < 0 || i === items.length - 1) return;
      items.push(items.splice(i, 1)[0]);
      changed({ keepFocus: true });
    }
    function removeSelected() {
      const i = items.findIndex((x) => x.uid === selected);
      if (i < 0) return;
      items.splice(i, 1);
      selected = null;
      changed();
      paper.focus({ preventScroll: true });
    }

    // ---------- pointer dragging ----------
    function onPointerDown(e) {
      if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const el = e.currentTarget;
      const uid = Number(el.dataset.uid);
      const it = items.find((x) => x.uid === uid);
      if (!it) return;
      e.preventDefault();
      e.stopPropagation();
      select(uid);
      const rect = paper.getBoundingClientRect();
      if (!rect.width) return;
      drag = {
        uid, el, pointerId: e.pointerId, rect, startX: e.clientX, startY: e.clientY, moved: false,
        offX: (e.clientX - rect.left) / rect.width - it.x,
        offY: (e.clientY - rect.top) / rect.height - it.y,
      };
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      el.addEventListener('pointermove', onPointerMove);
      el.addEventListener('pointerup', onPointerEnd);
      el.addEventListener('pointercancel', onPointerEnd);
      el.addEventListener('lostpointercapture', onPointerEnd);
      try { el.focus({ preventScroll: true }); } catch { /* ignore */ }
    }

    function onPointerMove(e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < DRAG_SLOP) return;
      if (!drag.moved) { drag.moved = true; drag.el.classList.add('is-dragging'); }
      const it = items.find((x) => x.uid === drag.uid);
      if (!it) return;
      const { rect } = drag;
      it.x = clamp((e.clientX - rect.left) / rect.width - drag.offX, 0, 1);
      it.y = clamp((e.clientY - rect.top) / rect.height - drag.offY, 0, 1);
      placeEl(drag.el, it);
    }

    function endDrag({ commit = true } = {}) {
      if (!drag) return;
      const d = drag;
      drag = null;
      d.el.removeEventListener('pointermove', onPointerMove);
      d.el.removeEventListener('pointerup', onPointerEnd);
      d.el.removeEventListener('pointercancel', onPointerEnd);
      d.el.removeEventListener('lostpointercapture', onPointerEnd);
      try { if (d.el.hasPointerCapture && d.el.hasPointerCapture(d.pointerId)) d.el.releasePointerCapture(d.pointerId); } catch { /* ignore */ }
      d.el.classList.remove('is-dragging');
      if (commit && d.moved) changed({ redraw: false });
    }

    function onPointerEnd(e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      endDrag();
    }

    // Tapping the empty paper deselects (items stop their own pointerdown).
    paper.addEventListener('pointerdown', () => { if (selected !== null) select(null); });

    // ---------- keyboard ----------
    function onItemKey(e) {
      const uid = Number(e.currentTarget.dataset.uid);
      const it = items.find((x) => x.uid === uid);
      if (!it) return;
      const stepMove = e.shiftKey ? 0.1 : 0.02;
      let handled = true;
      switch (e.key) {
        case 'ArrowLeft': it.x = clamp(it.x - stepMove, 0, 1); break;
        case 'ArrowRight': it.x = clamp(it.x + stepMove, 0, 1); break;
        case 'ArrowUp': it.y = clamp(it.y - stepMove, 0, 1); break;
        case 'ArrowDown': it.y = clamp(it.y + stepMove, 0, 1); break;
        case '+': case '=': select(uid); scaleSelected(SCALE_STEP); return void e.preventDefault();
        case '-': select(uid); scaleSelected(1 / SCALE_STEP); return void e.preventDefault();
        case 'r': case 'R': select(uid); rotateSelected(e.shiftKey ? -ROT_STEP : ROT_STEP); return void e.preventDefault();
        case 'Delete': case 'Backspace': select(uid); removeSelected(); return void e.preventDefault();
        case 'Escape': if (selected !== null) { select(null); } else handled = false; break;
        default: handled = false;
      }
      if (!handled) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key.startsWith('Arrow')) {
        select(uid);
        placeEl(e.currentTarget, it);
        changed({ redraw: false });
      }
    }

    // ---------- saving ----------
    function validItems() {
      const customIds = new Set(store.getCustomStickers().map((c) => c.id));
      return items.filter((it) => it.ref.type !== 'custom' || customIds.has(it.ref.id));
    }

    function scheduleDraft() {
      clearTimeout(draftTimer);
      draftTimer = setTimeout(flushDraft, 400);
    }
    function flushDraft() {
      clearTimeout(draftTimer);
      draftTimer = null;
      if (isDirty()) writeDraft(month, { owner, base: savedJSON, items: serialize(items), at: Date.now() });
      else removeDraft(month);
    }

    /** Save the current page. manual = from the 저장 button (errors are thrown so the button toasts them). */
    async function save({ manual = false } = {}) {
      if (drag) endDrag();
      const list = serialize(validItems());
      const json = JSON.stringify(list);
      if (json === savedJSON) {
        removeDraft(month);
        if (manual) toast('이미 다 저장했어!', { type: 'info' });
        return true;
      }
      const run = store.saveMonth(month, { decoration: list });
      saving = run;
      try {
        await run;
      } catch (err) {
        writeDraft(month, { owner, base: savedJSON, items: list, at: Date.now() });
        throw err;
      } finally {
        if (saving === run) saving = null;
      }
      savedJSON = json;
      // Only clear the draft if nothing changed while we were saving.
      if (JSON.stringify(serialize(items)) === json) removeDraft(month); else flushDraft();
      if (!disposed) {
        drawChrome();
        if (manual) { try { play('pop'); } catch { /* ignore */ } toast('꾸미기를 저장했어!', { type: 'success' }); }
      }
      return true;
    }

    function autoSave(reason) {
      if (!isDirty()) return;
      save().catch((err) => {
        const msg = err && err.message ? err.message : '';
        try { store.logError(`decorate autosave (${reason}): ${msg}`); } catch { /* ignore */ }
        toast(`꾸미기를 저장하지 못했어. ${readDraft(month) ? '다시 열면 이어서 할 수 있어.' : msg}`, { type: 'error' });
      });
    }

    const onVisibility = () => { if (document.visibilityState === 'hidden') { flushDraft(); autoSave('hidden'); } };
    const onPageHide = () => { flushDraft(); autoSave('pagehide'); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    // ---------- store changes ----------
    ctx.onStoreChange(({ action } = {}) => {
      if (disposed) return;
      drawTray();
      if (action === 'saveMonth' && saving) { drawChrome(); return; }
      if (action === 'importBackup' || action === 'resetAll') {
        removeDraft(month);
        selected = null;
        loadFromStore();
        changed();
        return;
      }
      const wasDirty = isDirty();
      const savedNow = JSON.stringify(serialize(store.getMonth(month).decoration || []));
      if (!wasDirty) {
        if (savedNow !== savedJSON) { savedJSON = savedNow; const sel = selected; loadFromStore(); selected = items.some((x) => x.uid === sel) ? sel : null; changed(); return; }
      } else {
        savedJSON = savedNow;
      }
      // Drop stickers that no longer exist (e.g. a deleted custom sticker), keep everything else.
      const before = items.length;
      items = validItems();
      if (!items.some((x) => x.uid === selected)) selected = null;
      changed({ redraw: items.length !== before });
    });

    // ---------- start ----------
    drawTray();
    drawItems();
    drawChrome();
    if (restored) {
      toast('저장 못 한 꾸미기를 다시 가져왔어. 저장을 눌러줘!', { type: 'info' });
      scheduleDraft();
    }

    return () => {
      disposed = true;
      if (trayPicker) trayPicker.dispose();
      endDrag({ commit: false });
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      flushDraft();
      autoSave('leave');
    };
  },
};
