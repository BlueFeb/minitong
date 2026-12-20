// components.js — shared widgets for every screen. All functions return DOM elements
// (or Promises/handles for overlays). Owned by the shell agent. Full docs: docs/UI.md.

import { store, StoreError } from '../core/store.js';
import { h, svg, clear, formatNumber } from './dom.js';
import { pushOverlay, back as routerBack } from './router.js';
import { play } from './sound.js';

// ---------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------

export const GENERIC_ERROR = '앗, 문제가 생겼어. 다시 해볼래?';

export function isStoreError(err) {
  if (!err) return false;
  if (typeof StoreError === 'function' && err instanceof StoreError) return true;
  return err.name === 'StoreError' && typeof err.message === 'string';
}

/** Show an error the friendly way: StoreError → its message; anything else → generic + logError. */
export function showError(err) {
  if (isStoreError(err)) {
    toast(err.message, { type: 'error' });
    return;
  }
  console.error(err);
  try { store.logError(err && err.message ? String(err.message) : String(err)); } catch {}
  toast(GENERIC_ERROR, { type: 'error' });
}

/**
 * Wrap an (async) handler so it can't run twice at once. While running, `el` (if given) is
 * disabled and marked busy. Errors are shown with showError() and NOT rethrown.
 * const onTap = guard(async () => { … }, myButton);
 */
export function guard(fn, el = null) {
  let running = false;
  return async function guarded(...args) {
    if (running) return undefined;
    running = true;
    const target = el || (args[0] && args[0].currentTarget) || null;
    const wasDisabled = target ? target.disabled : false;
    if (target) {
      if ('disabled' in target) target.disabled = true;
      target.setAttribute('aria-busy', 'true');
      target.classList.add('is-busy');
    }
    try {
      return await fn.apply(this, args);
    } catch (err) {
      showError(err);
      return undefined;
    } finally {
      running = false;
      if (target) {
        if ('disabled' in target) target.disabled = wasDisabled;
        target.removeAttribute('aria-busy');
        target.classList.remove('is-busy');
      }
    }
  };
}

// ---------------------------------------------------------------------------------------
// Icons — inline stroke SVG, 24×24 grid, currentColor
// ---------------------------------------------------------------------------------------

const ICONS = {
  home: ['M3 10.5 12 3l9 7.5', 'M5.5 9v11a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9'],
  book: ['M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  star: ['M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z'],
  piggy: ['M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z', 'M2 9v1c0 1.1.9 2 2 2h1', 'M16 11h.01'],
  back: ['M19 12H5', 'M12 19l-7-7 7-7'],
  gear: ['M19.1 9.3 21.8 10v4l-2.7.7-.2.4 1.4 2.4-2.8 2.8-2.4-1.4-.4.2-.7 2.7h-4l-.7-2.7-.4-.2-2.4 1.4-2.8-2.8 1.4-2.4-.2-.4-2.7-.7v-4l2.7-.7.2-.4-1.4-2.4 2.8-2.8 2.4 1.4.4-.2.7-2.7h4l.7 2.7.4.2 2.4-1.4 2.8 2.8-1.4 2.4z', { circle: [12, 12, 3] }],
  camera: ['M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z', { circle: [12, 13, 3.5] }],
  image: [{ rect: [3, 3, 18, 18, 2] }, { circle: [9, 9, 2] }, 'M21 15l-3.1-3.1a2 2 0 0 0-2.8 0L6 21'],
  check: ['M20 6 9 17l-5-5'],
  trash: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2', 'M10 11v6', 'M14 11v6'],
  edit: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'],
  calendar: [{ rect: [3, 4, 18, 18, 2] }, 'M16 2v4', 'M8 2v4', 'M3 10h18'],
  'chevron-left': ['M15 18l-6-6 6-6'],
  'chevron-right': ['M9 18l6-6-6-6'],
  'chevron-down': ['M6 9l6 6 6-6'],
  close: ['M18 6 6 18', 'M6 6l12 12'],
  snack: ['M5 8h14', 'M6.5 8l1.3 12.2A2 2 0 0 0 9.8 22h4.4a2 2 0 0 0 2-1.8L17.5 8', 'M6 8a6 3.2 0 0 1 12 0', 'M12 5l1.5-3H17'],
  stationery: ['M9 3h6v13l-3 5-3-5z', 'M9 7h6', 'M9 16h6'],
  toy: ['M12 3a6 6 0 0 1 6 6c0 4-3.5 7-6 7s-6-3-6-7a6 6 0 0 1 6-6z', 'M11 16l-1 2h4l-1-2', 'M12 18c0 2-2 2-2 4', 'M9.5 7.5a2.5 2.5 0 0 1 2-1.5'],
  gift: [{ rect: [3, 8, 18, 4, 1] }, 'M12 8v13', 'M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7', 'M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5'],
  etc: [{ dot: [6, 12] }, { dot: [12, 12] }, { dot: [18, 12] }],
  allowance: [{ rect: [2, 6, 20, 12, 2] }, { circle: [12, 12, 2.5] }, 'M6 12h.01', 'M18 12h.01'],
  exchange: ['M7 4 3 8l4 4', 'M3 8h14', 'M17 20l4-4-4-4', 'M21 16H7'],
  start: ['M12 21v-9', 'M12 12C12 8.5 9 6 5 6c0 4 3 6 7 6z', 'M12 10.5c0-3 2.5-5.5 6.5-5.5 0 3.5-2.5 5.5-6.5 5.5z'],
  goal: [{ circle: [12, 12, 9] }, { circle: [12, 12, 5] }, { dot: [12, 12] }],
  homework: [{ rect: [5, 3, 14, 18, 2] }, 'M9 12l2 2 4-4', 'M9 7h6'],
  bath: ['M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z', 'M6 12V5.5a2 2 0 0 1 3.6-1.2', 'M7 19l-1 2', 'M17 19l1 2', { circle: [14, 8, 1] }, { circle: [17.5, 5.5, 1.3] }],
  timer: [{ circle: [12, 13, 8] }, 'M12 9v4l2.5 2', 'M10 2h4', 'M12 2v3'],
  lock: [{ rect: [5, 11, 14, 10, 2] }, 'M8 11V7a4 4 0 0 1 8 0v4'],
  heart: ['M12 20s-7.5-4.5-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.5 12 20 12 20z'],
  sparkle: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', 'M19 17v4', 'M17 19h4'],
  coin: [{ circle: [12, 12, 9] }, 'M8 8.5l1.8 7 2.2-5.5 2.2 5.5 1.8-7', 'M7 11.5h10'],
  info: [{ circle: [12, 12, 9] }, 'M12 11v5', 'M12 8h.01'],
  download: ['M12 3v12', 'M7 10l5 5 5-5', 'M5 21h14'],
  upload: ['M12 15V3', 'M7 8l5-5 5 5', 'M5 21h14'],
  refresh: ['M20 12a8 8 0 1 1-2.4-5.7L20 8.5', 'M20 3.5v5h-5'],
  backspace: ['M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z', 'M17 9.5l-5 5', 'M12 9.5l5 5'],
  music: ['M9 18V5l11-2v13', { circle: [6, 18, 3] }, { circle: [17, 16, 3] }],
  sun: [{ circle: [12, 12, 4] }, 'M12 2v2', 'M12 20v2', 'M4.9 4.9l1.4 1.4', 'M17.7 17.7l1.4 1.4', 'M2 12h2', 'M20 12h2', 'M4.9 19.1l1.4-1.4', 'M17.7 6.3l1.4-1.4'],
  moon: ['M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z'],
  smile: [{ circle: [12, 12, 9] }, 'M8 14s1.5 2 4 2 4-2 4-2', 'M9 9.5h.01', 'M15 9.5h.01'],
  run: [{ circle: [14, 4.5, 2] }, 'M7 21l3-6 3 2v5', 'M13 17l-1-6 4 3h3', 'M6 11l3-3h4'],
  tooth: ['M7 3c-2.5 0-4 2-4 4.5 0 3 1.5 4.5 2 7.5.5 3 1 6 2.5 6s1.8-4 2.5-6c.4-1 1.6-1 2 0 .7 2 1 6 2.5 6s2-3 2.5-6c.5-3 2-4.5 2-7.5C21 5 19.5 3 17 3c-2 0-3 1-5 1S9 3 7 3z'],
  broom: ['M14 4l-4 8', 'M7 12h8l2 9H5z', 'M9 16v5', 'M13 16v5'],
  palette: ['M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4c0-4.5-4-8.2-9-8.2z', { dot: [7.5, 11] }, { dot: [10, 7] }, { dot: [15, 7.5] }],
  search: [{ circle: [11, 11, 7] }, 'M21 21l-4.5-4.5'],
  rotate: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
  'zoom-in': [{ circle: [11, 11, 7] }, 'M21 21l-4.5-4.5', 'M11 8v6', 'M8 11h6'],
  'zoom-out': [{ circle: [11, 11, 7] }, 'M21 21l-4.5-4.5', 'M8 11h6'],
};

export const ICON_NAMES = Object.freeze(Object.keys(ICONS));

/**
 * Inline stroke icon. icon('home', 24) — aria-hidden unless { label } is given.
 */
export function icon(name, size = 24, { label = null, strokeWidth = 2, className = '' } = {}) {
  const def = ICONS[name] || ICONS.sparkle;
  if (!ICONS[name]) console.warn(`icon(): unknown icon "${name}"`);
  const parts = def.map((p) => {
    if (typeof p === 'string') return svg('path', { d: p });
    if (p.circle) return svg('circle', { cx: p.circle[0], cy: p.circle[1], r: p.circle[2] });
    if (p.rect) return svg('rect', { x: p.rect[0], y: p.rect[1], width: p.rect[2], height: p.rect[3], rx: p.rect[4] || 0 });
    if (p.dot) return svg('circle', { cx: p.dot[0], cy: p.dot[1], r: 1.6, fill: 'currentColor', stroke: 'none' });
    return null;
  });
  const el = svg('svg', {
    class: ['icon', `icon-${name}`, className],
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': strokeWidth, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    focusable: 'false',
    ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' }),
  }, parts);
  return el;
}

// ---------------------------------------------------------------------------------------
// Characters, stickers, badges
// ---------------------------------------------------------------------------------------

const CHAR_FALLBACK = {
  mini:    { name: '미니',   animal: 'mouse',    color: '#FFB5C5', bg: '#FFD3DE', textColor: '#9E2F52' },
  kong:    { name: '콩이',   animal: 'dog',      color: '#FFE58A', bg: '#FFF1B8', textColor: '#7A5300' },
  moa:     { name: '모아',   animal: 'bear',     color: '#FFCBA4', bg: '#FFE3CC', textColor: '#8A4B1F' },
  dotori:  { name: '도토리', animal: 'squirrel', color: '#A8E6CF', bg: '#D7F3E7', textColor: '#1F6B50' },
  bori:    { name: '보리',   animal: 'cat',      color: '#A9D6F5', bg: '#DCEEFB', textColor: '#245E8C' },
  mollang: { name: '몰랑',   animal: 'rabbit',   color: '#CDB8F5', bg: '#E6DCFA', textColor: '#5B3FA0' },
  chocho:  { name: '초초',   animal: 'hamster',  color: '#F5C6E6', bg: '#FADCEF', textColor: '#8E3378' },
};

/** Character info from the store, with a safe fallback (never throws). */
export function charInfo(characterId) {
  let c = null;
  try { c = store.getCharacter(characterId); } catch { c = null; }
  const fb = CHAR_FALLBACK[characterId] || CHAR_FALLBACK.mini;
  return {
    id: characterId,
    ...fb,
    defaultName: fb.name,
    imageUrl: `assets/img/${fb.animal}.png`,
    isCustom: false,
    ...(c || {}),
  };
}

/** CSS custom properties for a character tint: --tint, --tint-bg, --tint-text */
export function tintStyle(characterId) {
  const c = charInfo(characterId);
  return { '--tint': c.color, '--tint-bg': c.bg, '--tint-text': c.textColor };
}

/**
 * Character picture. characterImg('mini', 64, { bg: true }) → round pastel circle with the image.
 * opts.alt: alt text (default: character name; pass '' when the name is shown next to it).
 */
export function characterImg(characterId, size = 64, { bg = false, alt } = {}) {
  const c = charInfo(characterId);
  const fallbackUrl = `assets/img/${(CHAR_FALLBACK[characterId] || CHAR_FALLBACK.mini).animal}.png`;
  const img = h('img', {
    class: ['char-img__img', c.isCustom ? 'is-custom' : ''],
    src: c.imageUrl || fallbackUrl,
    alt: alt !== undefined ? alt : c.name,
    width: size, height: size, draggable: 'false', decoding: 'async',
  });
  img.addEventListener('error', () => {
    if (!img.src.endsWith(fallbackUrl)) { img.src = fallbackUrl; img.classList.remove('is-custom'); }
  }, { once: true });
  return h('span', {
    class: ['char-img', bg ? 'char-img--bg' : '', c.isCustom ? 'char-img--custom' : ''],
    style: { '--size': `${size}px`, '--tint-bg': c.bg, '--tint': c.color },
    dataset: { character: characterId },
  }, img);
}

/**
 * Character + speech bubble. speech('bori', '오늘 쓴 돈 적어볼까?')
 * Returned element has .setText(text).
 */
export function speech(characterId, text, { size = 68 } = {}) {
  const c = charInfo(characterId);
  const textEl = h('p', { class: 'speech__text' }, text);
  const el = h('div', { class: 'speech', style: tintStyle(characterId) },
    characterImg(characterId, size, { bg: true, alt: '' }),
    h('div', { class: 'speech__bubble' },
      h('span', { class: 'speech__name' }, c.name),
      textEl,
    ),
  );
  el.setText = (t) => { textEl.textContent = t; };
  return el;
}

const STICKER_PLACEHOLDER = 'assets/img/sparkles.png';
const GLITTER_TIERS = ['gold', 'rainbow', 'silver'];

/** Glitter frame tier for a glitter round: 1 → 'gold', 2 → 'rainbow', 3 → 'silver', 4 → 'gold', … ; 0/invalid → null. */
export function glitterTier(round) {
  const r = Math.trunc(Number(round));
  return Number.isFinite(r) && r >= 1 ? GLITTER_TIERS[(r - 1) % GLITTER_TIERS.length] : null;
}

/**
 * Sticker picture for a StickerRef. stickerImg({type:'catalog', key:'cake'}, 56, { locked })
 * Glitter stickers (resolveSticker → glitterRound ≥ 1) get a CSS-only ring (gold / rainbow / silver).
 * Always lazy + async decoded; a broken image falls back to the placeholder (never a broken icon).
 * opts.eager: load at once (pictures that are visible right away and big, e.g. the decorate paper).
 */
export function stickerImg(ref, size = 56, { locked = false, alt, eager = false } = {}) {
  let info = null;
  try { info = store.resolveSticker(ref); } catch { info = null; }
  const url = (info && typeof info.url === 'string' && info.url) || STICKER_PLACEHOLDER;
  const name = (info && typeof info.name === 'string' && info.name) || '스티커';
  const tier = glitterTier(info && info.glitterRound);
  // loading/decoding come before src so the browser sees "lazy" before it decides to fetch.
  const img = h('img', {
    loading: eager ? 'eager' : 'lazy',
    decoding: 'async',
    class: ['sticker-img', locked ? 'is-locked' : '', tier ? `is-glitter glitter--${tier}` : ''],
    alt: alt !== undefined ? alt : (locked ? '아직 못 모은 스티커' : name),
    width: size, height: size, draggable: 'false',
    style: { '--size': `${size}px` },
    src: url,
  });
  img.addEventListener('error', () => {
    if (!img.src.endsWith(STICKER_PLACEHOLDER)) { img.src = STICKER_PLACEHOLDER; img.classList.add('is-fallback'); }
  }, { once: true });
  return img;
}

/** Twinkling CSS sparkles to lay over a glitter picture (parent must be position: relative). Decorative. */
export function glitterSparkles(tier = 'gold') {
  return h('span', { class: ['glitter-sparks', `glitter-sparks--${GLITTER_TIERS.includes(tier) ? tier : 'gold'}`], 'aria-hidden': 'true' },
    h('i', null), h('i', null), h('i', null));
}

// ---------------------------------------------------------------------------------------
// Albums (판) — display helpers shared by the sticker book, pickers and celebrate (1.1.0)
// ---------------------------------------------------------------------------------------

const SEASON_SHORT = { xmas: '크리스마스', newyear: '설날', spring: '봄꽃', summer: '여름 바다', autumn: '가을' };

export function safeAlbums() {
  try {
    const list = typeof store.getAlbums === 'function' ? store.getAlbums() : [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.error(err);
    return [];
  }
}

/** Album glitter round (0 for regular/seasonal). */
function albumRound(a) {
  const r = Math.trunc(Number(a && a.glitterRound));
  return Number.isFinite(r) && r > 0 ? r : 0;
}

/** The album's own name without the "반짝 N판 · " prefix of glitter albums. */
export function albumBaseName(a) {
  const name = (a && typeof a.name === 'string') ? a.name : '';
  if (a && a.kind === 'glitter') {
    const i = name.indexOf(' · ');
    if (i >= 0) return name.slice(i + 3);
  }
  return name;
}

/** Short label: '2판', '반짝 1판', '크리스마스 1판'. */
export function albumLabel(a) {
  if (!a) return '';
  if (a.kind === 'regular' && Number.isSafeInteger(a.no)) return `${a.no}판`;
  if (a.kind === 'glitter') return `반짝 ${albumRound(a) || 1}판`;
  return typeof a.name === 'string' ? a.name : '';
}

/** Full title: '2판 · 동물 친구', '반짝 1판 · 달콤 반짝', '크리스마스 1판'. */
export function albumTitle(a) {
  if (!a) return '';
  if (a.kind === 'seasonal') return typeof a.name === 'string' ? a.name : '';
  const base = albumBaseName(a);
  return base ? `${albumLabel(a)} · ${base}` : albumLabel(a);
}

/** Heading for the "album complete" moment: '2판 완성!', '크리스마스 판 완성!', '반짝 1판 완성!'. */
export function albumDoneTitle(a) {
  if (a && a.kind === 'seasonal') return `${SEASON_SHORT[a.season] || albumLabel(a)} 판 완성!`;
  return `${albumLabel(a) || '스티커 판'} 완성!`;
}

/** key → firstAt (ISO) of every owned album sticker (for albumArt; build once per draw). */
export function ownedFirstAt() {
  const map = new Map();
  try {
    for (const o of store.getOwnedStickers()) {
      if (o && typeof o.key === 'string') map.set(o.key, typeof o.firstAt === 'string' ? o.firstAt : '');
    }
  } catch (err) { console.error(err); }
  return map;
}

/**
 * Cover sticker of an album — only ever an OWNED one (v1.1.1: a child must not see a sticker before she
 * gets it): the album's first sticker if owned, else the one received most recently (latest firstAt;
 * ties → later in the album). No owned sticker → null (draw mysteryArt instead).
 * `firstAt` = ownedFirstAt() result (optional; read from the store when left out).
 */
export function albumArt(a, firstAt = null) {
  const all = [];
  for (const set of (a && Array.isArray(a.sets) ? a.sets : [])) for (const s of (set && Array.isArray(set.stickers) ? set.stickers : [])) {
    if (s && typeof s.key === 'string') all.push(s);
  }
  const owned = all.filter((s) => s.owned === true);
  if (!owned.length) return null;
  if (all[0].owned === true) return all[0];
  const times = firstAt instanceof Map ? firstAt : ownedFirstAt();
  let best = null;
  let bestAt = null;
  for (const s of owned) {
    const at = times.get(s.key) || '';
    if (best === null || at >= bestAt) { best = s; bestAt = at; }
  }
  return best;
}

/**
 * Picture for something not collected yet: no <img>, no name — a pastel "?" bubble with a tiny sparkle.
 * mysteryArt(size, { rare }) → decorative <span class="mystery-art"> (aria-hidden; label the parent).
 */
export function mysteryArt(size = 54, { rare = false } = {}) {
  return h('span', {
    class: ['mystery-art', rare ? 'is-rare' : ''], 'aria-hidden': 'true', style: { '--size': `${size}px` },
  },
  h('span', { class: 'mystery-art__q' }, '?'),
  h('span', { class: 'mystery-art__spark' }, icon('sparkle', Math.max(10, Math.round(size * 0.3)), { strokeWidth: 2.4 })));
}

/** 'MM-DD' or 'YYYY-MM-DD' → '1월 6일' ('' if malformed). */
export function monthDayKo(key) {
  const m = /^(?:\d{4}-)?(\d{2})-(\d{2})$/.exec(String(key || ''));
  return m ? `${Number(m[1])}월 ${Number(m[2])}일` : '';
}

// ---------------------------------------------------------------------------------------
// Sticker picker — every owned sticker grouped by album (record sheet, decorate tray, goal icon)
// ---------------------------------------------------------------------------------------

const refId = (ref) => (ref && ref.type ? `${ref.type}:${ref.key ?? ref.id}` : '');

/**
 * Owned stickers grouped by album, newest first: [{ id, title, items: [{ ref, name }] }].
 * The album whose sticker came most recently is first; inside a group the album's own order.
 * opts.custom: 'first' | 'last' | false — where the 내가 만든 group goes (default 'first').
 */
export function ownedStickerGroups({ custom = 'first' } = {}) {
  let owned = [];
  try { owned = store.getOwnedStickers(); } catch (err) { console.error(err); }
  const albums = safeAlbums();
  const albumIdx = new Map(albums.map((a, i) => [a.id, i]));
  const byAlbum = new Map();
  for (const s of owned) {
    if (!s || typeof s.key !== 'string') continue;
    const id = typeof s.albumId === 'string' ? s.albumId : 'a1';
    let g = byAlbum.get(id);
    if (!g) { g = { id, latest: '', items: [] }; byAlbum.set(id, g); }
    const at = typeof s.firstAt === 'string' ? s.firstAt : '';
    if (at > g.latest) g.latest = at;
    g.items.push({ ref: { type: 'catalog', key: s.key }, name: typeof s.name === 'string' && s.name ? s.name : '스티커' });
  }
  const groups = [...byAlbum.values()].sort((x, y) => (x.latest === y.latest
    ? (albumIdx.get(y.id) ?? -1) - (albumIdx.get(x.id) ?? -1)
    : (x.latest < y.latest ? 1 : -1)));
  const out = groups.map((g) => {
    const a = albums[albumIdx.get(g.id)];
    return { id: g.id, title: a ? albumTitle(a) : '모은 스티커', items: g.items };
  });
  if (custom) {
    let customs = [];
    try { customs = store.getCustomStickers(); } catch (err) { console.error(err); }
    if (customs.length) {
      const cg = { id: 'custom', title: '내가 만든 스티커', custom: true,
        items: customs.map((c, i) => ({ ref: { type: 'custom', id: c.id }, name: `내가 만든 스티커 ${i + 1}`, custom: true })) };
      if (custom === 'last') out.push(cg); else out.unshift(cg);
    }
  }
  return out;
}

const PICKER_FIRST = 48;  // tiles drawn at once; the rest follow in chunks (fast sheets with 400+)
const PICKER_CHUNK = 120;

/**
 * Scrollable, grouped sticker picker. Sticky group headers; tiles are buttons with lazy images.
 * stickerPicker({ groups = ownedStickerGroups(), onPick(ref, item), selected = ref|null, size = 48,
 *                 label = '스티커 고르기', className, tileClass, tileLabel(item) → aria-label })
 * → element with .setSelected(ref), .dispose() (stop pending chunks; call it when the sheet closes),
 *   .count (number of tiles). Only the group headers are created up front; tiles come in chunks
 *   (first 48 synchronously, then 120 per animation frame).
 */
export function stickerPicker({
  groups = null, onPick = null, selected = null, size = 48, label = '스티커 고르기', className = '', tileClass = '',
  tileLabel = null,
} = {}) {
  const list = Array.isArray(groups) ? groups : ownedStickerGroups();
  const selectable = selected !== undefined && selected !== false;
  let sel = refId(selected);
  const tiles = new Map();
  const el = h('div', { class: ['spk', className], role: 'group', 'aria-label': label });
  const queue = [];
  for (const g of list) {
    if (!g || !Array.isArray(g.items) || !g.items.length) continue;
    const grid = h('div', { class: 'spk-grid', style: { '--spk-size': `${size}px` } });
    el.append(h('section', { class: ['spk-group', g.custom ? 'is-custom' : ''], dataset: { group: g.id } },
      h('h3', { class: 'spk-head' }, h('span', { class: 'spk-head__t ellipsis' }, g.title || '스티커'), h('span', { class: 'spk-head__n' }, `${g.items.length}개`)),
      grid));
    for (const it of g.items) queue.push([grid, it, g]);
  }
  el.count = queue.length;

  function tile([grid, it, g]) {
    const id = refId(it.ref);
    const b = h('button', {
      type: 'button', class: ['spk-tile', g.custom || it.custom ? 'is-custom' : '', tileClass],
      'aria-label': typeof tileLabel === 'function' ? tileLabel(it) : (it.name || '스티커'),
      'aria-pressed': selectable ? String(id === sel) : null,
      dataset: { ref: id },
    }, stickerImg(it.ref, size, { alt: '' }));
    if (typeof onPick === 'function') b.addEventListener('click', () => onPick(it.ref, it));
    if (!tiles.has(id)) tiles.set(id, b);
    grid.append(b);
  }

  let pos = 0;
  let raf = 0;
  let disposed = false;
  const drawUntil = (n) => { const end = Math.min(queue.length, n); while (pos < end) tile(queue[pos++]); };
  const step = () => {
    raf = 0;
    if (disposed) return;
    drawUntil(pos + PICKER_CHUNK);
    if (pos < queue.length) raf = requestAnimationFrame(step);
  };
  drawUntil(PICKER_FIRST);
  if (pos < queue.length) raf = requestAnimationFrame(step);

  el.setSelected = (ref) => {
    sel = refId(ref);
    if (!selectable) return;
    for (const [id, b] of tiles) b.setAttribute('aria-pressed', String(id === sel));
  };
  el.dispose = () => { disposed = true; if (raf) cancelAnimationFrame(raf); raf = 0; };
  /** Draw everything now (tests, or before scrolling to a tile). */
  el.flush = () => { if (!disposed) drawUntil(queue.length); };
  return el;
}

const BADGE_ART = {
  first_record: 'star', streak_3: 'sun', streak_7: 'glowstar', streak_14: 'rainbow', streak_30: 'crown',
  first_exchange: 'coin', first_goal: 'moneybag', goal_done: 'gift', mission_10: 'sparkheart',
  mission_50: 'heartribbon', mission_100: 'gem', bath_5: 'cloud', review_done: 'moonface',
  album_1: 'ribbon', album_5: 'ring', season_1: 'dizzy',
};

/** Round medal for a badge. badgeMedal({ key, name }, { size, locked }) — name is used as alt text. */
export function badgeMedal(badge, { size = 64, locked = false } = {}) {
  const art = BADGE_ART[badge && badge.key] || 'sparkles';
  return h('span', {
    class: ['medal', locked ? 'is-locked' : ''],
    style: { '--size': `${size}px` },
    role: 'img',
    'aria-label': locked ? `${badge.name} (아직)` : badge.name,
  }, h('img', { src: `assets/img/${art}.png`, alt: '', width: Math.round(size * 0.62), height: Math.round(size * 0.62), draggable: 'false' }));
}

// ---------------------------------------------------------------------------------------
// Basic building blocks
// ---------------------------------------------------------------------------------------

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !(v instanceof Node) && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}

/** card(...children) or card({ class, style, ... }, ...children) → <div class="card"> */
export function card(...children) {
  let props = {};
  if (isPlainObject(children[0])) props = children.shift();
  const extra = props.class || props.className;
  return h('div', { ...props, class: ['card', extra] }, children);
}

/** Small rounded label. pill('3일 연속', '#FFD3DE') */
export function pill(text, color = '#FFF1F5', { textColor, icon: iconName } = {}) {
  return h('span', { class: 'pill', style: { background: color, color: textColor } },
    iconName ? icon(iconName, 16) : null, h('span', null, text));
}

/**
 * Button. button('저장하기', { variant: 'primary', onClick: async () => {...}, icon: 'check' })
 * Async onClick: the button disables itself until it settles; thrown errors are toasted.
 * opts: variant 'primary'|'soft'|'ghost'|'danger', icon, iconRight, size 'sm'|'md'|'lg', block,
 *       disabled, type, ariaLabel, className, href (renders <a> instead; no onClick guard)
 */
export function button(label, opts = {}) {
  const {
    variant = 'primary', onClick, icon: iconName, iconRight, size = 'md', block = false,
    disabled = false, type = 'button', ariaLabel, className, href,
  } = opts;
  const content = [
    iconName ? icon(iconName, size === 'lg' ? 24 : 20) : null,
    label !== null && label !== undefined && label !== '' ? h('span', { class: 'btn__label' }, label) : null,
    iconRight ? icon(iconRight, size === 'lg' ? 24 : 20) : null,
  ];
  const cls = ['btn', `btn--${variant}`, `btn--${size}`, block ? 'btn--block' : '', className];
  if (href) {
    return h('a', { class: cls, href, 'aria-label': ariaLabel }, content);
  }
  const el = h('button', { class: cls, type, disabled, 'aria-label': ariaLabel }, content);
  if (typeof onClick === 'function') el.addEventListener('click', guard(onClick, el));
  return el;
}

/** Round 44px icon-only button. iconButton('gear', { label: '설정', onClick }) */
export function iconButton(name, { label, onClick, variant = 'soft', href, size = 22, className } = {}) {
  const cls = ['icon-btn', `icon-btn--${variant}`, className];
  if (href) return h('a', { class: cls, href, 'aria-label': label, title: label }, icon(name, size));
  const el = h('button', { class: cls, type: 'button', 'aria-label': label, title: label }, icon(name, size));
  if (typeof onClick === 'function') el.addEventListener('click', guard(onClick, el));
  return el;
}

/** Progress bar 0..1. progressBar(0.4, { color: '#A8E6CF', label: '목표까지 40%' }) — has .setValue(v) */
export function progressBar(value, { color, label = '진행도' } = {}) {
  const clamp = (v) => Math.max(0, Math.min(1, Number(v) || 0));
  const fill = h('span', { class: 'progress__fill', style: { width: `${clamp(value) * 100}%`, background: color } });
  const el = h('div', {
    class: 'progress', role: 'progressbar', 'aria-label': label,
    'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(clamp(value) * 100),
  }, fill);
  el.setValue = (v) => {
    fill.style.width = `${clamp(v) * 100}%`;
    el.setAttribute('aria-valuenow', String(Math.round(clamp(v) * 100)));
  };
  return el;
}

/**
 * Header with optional back button. screenHeader({ title: '기록하기', back: true })
 * back: true → router back (falls back to home at the first page); a path string → router back with
 * that path as the fallback (it never pushes a new page, so Android back afterwards doesn't return
 * here); a function → called instead (e.g. leaveGuard().back).
 */
export function screenHeader({ title, back = false, right = null } = {}) {
  let backBtn = null;
  if (back) {
    backBtn = h('button', { class: 'icon-btn icon-btn--soft screen-header__back', type: 'button', 'aria-label': '뒤로 가기' },
      icon('chevron-left', 24));
    backBtn.addEventListener('click', () => {
      if (typeof back === 'function') back();
      else if (typeof back === 'string') routerBack(back);
      else routerBack();
    });
  }
  return h('header', { class: ['screen-header', back ? 'has-back' : ''] },
    backBtn,
    h('h1', { class: 'screen-header__title' }, title),
    right ? h('div', { class: 'screen-header__right' }, right) : null,
  );
}

/**
 * Bottom tab bar: 홈 · 기록장 · (＋ 기록하기) · 미션 · 저금통.
 * Normally the router adds it for you (screens with a non-null `tab`).
 */
export function tabBar(active) {
  const item = (key, href, label, iconName) => h('a', {
    class: ['tabbar__item', active === key ? 'is-active' : ''],
    href,
    'data-tab': key, // the router replaces history between tab roots (see navigateTab)
    'aria-current': active === key ? 'page' : null,
  }, h('span', { class: 'tabbar__icon' }, icon(iconName, 24)), h('span', { class: 'tabbar__label' }, label));
  return h('nav', { class: 'tabbar', 'aria-label': '메뉴' },
    item('home', '#/home', '홈', 'home'),
    item('ledger', '#/ledger', '기록장', 'book'),
    h('a', { class: 'tabbar__plus', href: '#/record', 'aria-label': '기록하기' },
      h('span', { class: 'tabbar__plus-circle' }, icon('plus', 32, { strokeWidth: 2.6 }))),
    item('missions', '#/missions', '미션', 'star'),
    item('savings', '#/savings', '저금통', 'piggy'),
  );
}

/**
 * Friendly empty state. emptyState({ characterId: 'bori', text: '아직 기록이 없어', action })
 * action: a Node, or { label, onClick } / { label, href }.
 */
export function emptyState({ characterId = 'mini', text = '', action = null } = {}) {
  let act = null;
  if (action instanceof Node) act = action;
  else if (action && action.label) act = button(action.label, { variant: 'primary', onClick: action.onClick, href: action.href, icon: action.icon });
  return h('div', { class: 'empty', style: tintStyle(characterId) },
    characterImg(characterId, 88, { bg: true, alt: '' }),
    h('p', { class: 'empty__text' }, text),
    act,
  );
}

// ---------------------------------------------------------------------------------------
// Amount input with keypad
// ---------------------------------------------------------------------------------------

const MAX_DIGITS = 8;

/**
 * Big amount display + numeric keypad (1-9, 00, 0, ⌫) + quick buttons (+1,000 / +5,000 / +10,000 / 지우기).
 * amountInput({ value: 0, onChange: (n) => {}, max: 10000000 })
 * Extra opts: unit ('원'), quick ([1000, 5000, 10000]), label ('금액'), disabled.
 * Returned element has .getValue(), .setValue(n, { silent }), .setDisabled(bool).
 */
export function amountInput({ value = 0, onChange, max = 10_000_000, unit = '원', quick = [1000, 5000, 10000], label = '금액', disabled = false } = {}) {
  const limit = Math.min(Number.isSafeInteger(max) && max > 0 ? max : 10_000_000, 10 ** MAX_DIGITS - 1);
  let val = Math.max(0, Math.min(limit, Math.trunc(Number(value) || 0)));
  let isDisabled = !!disabled;

  const numEl = h('span', { class: 'amount__num' });
  const display = h('output', { class: 'amount__display', 'aria-live': 'polite', tabindex: '0', 'aria-label': label },
    numEl, h('span', { class: 'amount__unit' }, unit));
  const hint = h('p', { class: 'amount__hint', 'aria-live': 'polite' });
  let hintTimer = null;

  function render() {
    numEl.textContent = formatNumber(val);
    display.classList.toggle('is-zero', val === 0);
  }
  function warn(msg) {
    hint.textContent = msg;
    display.classList.remove('is-shake');
    void display.offsetWidth; // restart animation
    display.classList.add('is-shake');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hint.textContent = ''; }, 2600);
  }
  function set(next, { silent = false } = {}) {
    next = Math.max(0, Math.trunc(Number(next) || 0));
    if (next > limit) {
      warn(`${formatNumber(limit)}${unit}까지만 적을 수 있어`);
      next = limit;
    }
    if (next === val) { render(); return; }
    val = next;
    render();
    if (!silent && typeof onChange === 'function') onChange(val);
  }
  function pressDigit(d) {
    if (isDisabled) return;
    const s = val === 0 ? d.replace(/^0+/, '') : String(val) + d;
    if (s === '') return;
    if (s.length > MAX_DIGITS || Number(s) > limit) {
      warn(`${formatNumber(limit)}${unit}까지만 적을 수 있어`);
      return;
    }
    set(Number(s));
  }
  function backspace() {
    if (isDisabled) return;
    const s = String(val).slice(0, -1);
    set(s ? Number(s) : 0);
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'back'].map((k) => {
    const b = h('button', {
      type: 'button',
      class: ['keypad__key', k === 'back' ? 'keypad__key--back' : ''],
      'aria-label': k === 'back' ? '한 글자 지우기' : null,
    }, k === 'back' ? icon('backspace', 26) : k);
    b.addEventListener('click', () => (k === 'back' ? backspace() : pressDigit(k)));
    return b;
  });
  const quickBtns = [
    ...quick.map((q) => {
      const b = h('button', { type: 'button', class: 'quick-btn', 'aria-label': `${formatNumber(q)}${unit} 더하기` }, `+${formatNumber(q)}`);
      b.addEventListener('click', () => { if (!isDisabled) set(val + q); });
      return b;
    }),
    (() => {
      const b = h('button', { type: 'button', class: 'quick-btn quick-btn--clear' }, '지우기');
      b.addEventListener('click', () => { if (!isDisabled) set(0); });
      return b;
    })(),
  ];

  const el = h('div', { class: 'amount', role: 'group', 'aria-label': label },
    display,
    hint,
    h('div', { class: 'quick-row' }, quickBtns),
    h('div', { class: 'keypad' }, keys),
  );

  el.addEventListener('keydown', (e) => {
    if (isDisabled || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); pressDigit(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); backspace(); }
    else if (e.key === 'Delete') { e.preventDefault(); set(0); }
  });

  el.getValue = () => val;
  el.setValue = (n, opts) => set(n, opts);
  el.setDisabled = (b) => {
    isDisabled = !!b;
    el.classList.toggle('is-disabled', isDisabled);
    [...keys, ...quickBtns].forEach((k) => { k.disabled = isDisabled; });
  };
  render();
  if (isDisabled) el.setDisabled(true);
  return el;
}

// ---------------------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------------------

function toastRegion() {
  let r = document.getElementById('toast-region');
  if (!r) {
    r = h('div', { id: 'toast-region', class: 'toast-region', 'aria-live': 'polite', 'aria-atomic': 'false' });
    document.body.appendChild(r);
  }
  return r;
}

/**
 * toast('저장했어!', { type: 'success' }) → { close() }
 * opts: type 'info'|'error'|'success', duration ms (default 2800; 4500 for errors; 0 = stays),
 *       action { label, onClick } (adds a button, e.g. "업데이트").
 */
export function toast(message, { type = 'info', duration, action = null } = {}) {
  const region = toastRegion();
  const text = String(message ?? '');
  // Don't stack the very same message twice.
  for (const t of region.children) {
    if (t.dataset.msg === text && !t.classList.contains('is-leaving')) return { close: () => t._close && t._close() };
  }
  while (region.children.length >= 3) region.firstElementChild.remove();
  const iconName = type === 'success' ? 'check' : type === 'error' ? 'info' : 'sparkle';
  let actBtn = null;
  const el = h('div', { class: ['toast', `toast--${type}`], role: type === 'error' ? 'alert' : 'status', dataset: { msg: text } },
    h('span', { class: 'toast__icon' }, icon(iconName, 18)),
    h('span', { class: 'toast__text' }, text),
  );
  let timer = null;
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 220);
  }
  el._close = close;
  if (action && action.label) {
    actBtn = h('button', { type: 'button', class: 'toast__action' }, action.label);
    actBtn.addEventListener('click', guard(async () => { close(); if (action.onClick) await action.onClick(); }, actBtn));
    el.appendChild(actBtn);
    // A toast with an action can always be put away (review L11: the update toast used to stay forever).
    const x = h('button', { type: 'button', class: 'toast__close', 'aria-label': '닫기' }, icon('close', 18));
    x.addEventListener('click', close);
    el.appendChild(x);
  }
  region.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-in'));
  const ms = duration !== undefined ? duration : (action ? 0 : type === 'error' ? 4500 : 2800);
  if (ms > 0) timer = setTimeout(close, ms);
  if (!actBtn) el.addEventListener('click', close);
  return { close };
}

// ---------------------------------------------------------------------------------------
// Unsaved input: leave guard + "is anything half-typed?" (extra)
// ---------------------------------------------------------------------------------------

const dirtyGuards = new Set();
let cleanWaiters = [];

function noteDirty(g, dirty) {
  if (dirty) dirtyGuards.add(g); else dirtyGuards.delete(g);
  if (!dirtyGuards.size && cleanWaiters.length) {
    const ws = cleanWaiters;
    cleanWaiters = [];
    for (const fn of ws) { try { fn(); } catch (err) { console.error(err); } }
  }
}

/** True while some screen has typed input that would be lost (an armed leaveGuard). */
export function hasUnsavedInput() {
  return dirtyGuards.size > 0;
}

/** Run fn now, or as soon as no screen holds unsaved input (saved, or the child chose to leave). */
export function whenNoUnsavedInput(fn) {
  if (!dirtyGuards.size) fn();
  else cleanWaiters.push(fn);
}

/**
 * Ask before a screen with unsaved input is left by Android back or the header ← (review L3).
 * const lg = leaveGuard({ isDirty: () => state.amount > 0 });
 *   lg.update()        after every change: while dirty, one same-URL history entry is held, so a back
 *                      press asks "그만 적을까?" instead of leaving; when clean, the entry is dropped.
 *   lg.back(fallback)  for screenHeader({ back: () => lg.back() }): asks when dirty, then goes back.
 *   lg.release()       for good (saved/deleted, or the screen is closing): never asks again.
 *   onLeave()          option: runs when the child chose "그만 적기" (e.g. drop a sessionStorage draft).
 * Leaving by any other way (tab bar, links, ctx.navigate) does not ask.
 */
export function leaveGuard({
  isDirty, title = '그만 적을까?', message = '지금 적은 건 사라져.', okLabel = '그만 적기', cancelLabel = '계속 적기', characterId = null,
  onLeave = null,
} = {}) {
  let entry = null;
  let disposed = false;
  let asking = false;
  const self = {};
  const dirtyNow = () => { try { return !!isDirty(); } catch { return false; } };

  function arm() {
    if (entry || disposed || asking) return;
    entry = pushOverlay((reason) => {
      entry = null;
      if (reason === 'back' && !disposed) ask();      // Android back: its entry is already gone
      else if (reason === 'all') { disposed = true; noteDirty(self, false); } // page is changing
    });
  }
  function disarm() {
    if (!entry) return;
    const e = entry;
    entry = null;
    e.release();
  }
  async function ask(fallback) {
    if (asking) return;
    asking = true;
    const leave = await confirmDialog({ title, message, okLabel, cancelLabel, danger: true, characterId });
    asking = false;
    if (disposed) return;
    if (leave) {
      self.release();
      try { if (onLeave) onLeave(); } catch (err) { console.error(err); }
      await routerBack(fallback);
    } else {
      self.update();
    }
  }
  self.update = () => {
    if (disposed) return;
    const d = dirtyNow();
    noteDirty(self, d);
    if (d) arm(); else disarm();
  };
  self.back = (fallback) => {
    if (asking) return;
    if (!disposed && dirtyNow()) { disarm(); ask(fallback); return; }
    self.release();
    routerBack(fallback);
  };
  self.release = () => {
    disposed = true;
    noteDirty(self, false);
    disarm();
  };
  self.isDirty = dirtyNow;
  return self;
}

// ---------------------------------------------------------------------------------------
// On-screen keyboard (extra)
// ---------------------------------------------------------------------------------------

/**
 * Keeps `html.kbd-open` set while the on-screen keyboard is up: a text field has focus AND the visible
 * height is clearly smaller than the tallest height seen at this width. Works with
 * interactive-widget=resizes-content (innerHeight shrinks) and resizes-visual (visualViewport
 * shrinks). When the child closes the keyboard with Android back the field keeps focus, but the
 * height comes back, so the class goes away. Call once (app.js).
 */
export function watchKeyboard() {
  if (watchKeyboard.started) return;
  watchKeyboard.started = true;
  const vv = window.visualViewport;
  let tallest = 0;
  let width = 0;
  const isText = (el) => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|file|button|submit|range|color)$/i.test(el.type)) || el.isContentEditable);
  const check = () => {
    const w = window.innerWidth;
    const hgt = Math.min(window.innerHeight, vv ? vv.height * (vv.scale || 1) : Infinity);
    if (w !== width) { width = w; tallest = 0; }       // rotation / resize: measure again
    const typing = isText(document.activeElement);
    if (!typing || hgt > tallest) tallest = Math.max(tallest, hgt);
    const open = typing && tallest > 0 && hgt < tallest * 0.8;
    document.documentElement.classList.toggle('kbd-open', open);
  };
  window.addEventListener('resize', check);
  if (vv) vv.addEventListener('resize', check);
  document.addEventListener('focusin', () => setTimeout(check, 0));
  document.addEventListener('focusout', () => setTimeout(check, 0));
  check();
}

// ---------------------------------------------------------------------------------------
// Overlay layer manager (dialogs, sheets, celebrate)
// ---------------------------------------------------------------------------------------

const layers = [];
const BACKDROP_GRACE = 350; // ms after opening during which a tap on the dim area doesn't close

function overlayRoot() {
  let r = document.getElementById('overlay-root');
  if (!r) { r = h('div', { id: 'overlay-root' }); document.body.appendChild(r); }
  return r;
}

function setBackgroundInert(on) {
  for (const id of ['app', 'tabbar-slot']) {
    const el = document.getElementById(id);
    if (el) { el.inert = on; if (on) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden'); }
  }
  document.documentElement.classList.toggle('is-locked', on);
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Low-level: open a layer element on top of everything.
 * onClose(reason) is called exactly once. Returns close(reason).
 * reason: whatever you pass to close(); back button / Esc / backdrop pass 'cancel'.
 */
export function openLayer(layerEl, { onClose, initialFocus = null, dismissible = true } = {}) {
  const prevFocus = document.activeElement;
  const root = overlayRoot();
  layers.forEach((l) => { l.inert = true; });
  layers.push(layerEl);
  root.appendChild(layerEl);
  setBackgroundInert(true);
  let closed = false;

  const hist = pushOverlay(() => finish('cancel', true));

  // Backdrop taps (review M5). Children double-tap: the 2nd tap of a double tap on an opener button
  // lands on the brand-new backdrop and used to close the overlay at once. So a backdrop click is
  // ignored during the first BACKDROP_GRACE ms, and also when the press started somewhere else
  // (e.g. a drag/scroll that began inside the sheet and ended on the dim area).
  const openedAt = performance.now();
  let downTarget = null;
  layerEl.addEventListener('pointerdown', (e) => { downTarget = e.target; }, true);
  layerEl.addEventListener('click', (e) => {
    const t = e.target;
    const startedElsewhere = downTarget && downTarget !== t;
    downTarget = null;
    if (!(t instanceof Element) || !t.classList.contains('backdrop')) return;
    if (performance.now() - openedAt < BACKDROP_GRACE || startedElsewhere) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  }, true);

  function onKey(e) {
    if (layers[layers.length - 1] !== layerEl) return;
    if (e.key === 'Escape' && dismissible) {
      e.preventDefault();
      e.stopPropagation();
      finish('cancel');
    } else if (e.key === 'Tab') {
      const f = [...layerEl.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null || n === document.activeElement);
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !layerEl.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !layerEl.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  }
  document.addEventListener('keydown', onKey, true);

  function finish(reason, fromHistory = false) {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    if (!fromHistory) hist.release();
    const i = layers.indexOf(layerEl);
    if (i >= 0) layers.splice(i, 1);
    if (layers.length) layers[layers.length - 1].inert = false;
    else setBackgroundInert(false);
    layerEl.classList.remove('is-open');
    layerEl.classList.add('is-closing');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => layerEl.remove(), reduce ? 0 : 200);
    const top = layers[layers.length - 1];
    if (prevFocus && document.contains(prevFocus) && (!top || top.contains(prevFocus))) {
      try { prevFocus.focus({ preventScroll: true }); } catch {}
    }
    try { if (onClose) onClose(reason); } catch (err) { console.error(err); }
  }

  requestAnimationFrame(() => {
    layerEl.classList.add('is-open');
    const target = (typeof initialFocus === 'function' ? initialFocus() : initialFocus) || layerEl.querySelector('[data-autofocus]') || layerEl.querySelector('[role="dialog"],[role="alertdialog"]');
    if (target) { try { target.focus({ preventScroll: true }); } catch {} }
  });

  return (reason) => finish(reason);
}

let uid = 0;
const nextId = (p) => `${p}-${++uid}`;

/**
 * confirmDialog({ title, message, okLabel='확인', cancelLabel='취소', danger=false, characterId })
 * → Promise<boolean>. Back button / Esc / tapping outside = false. Resolves exactly once.
 */
export function confirmDialog({ title = '정말 할까?', message = '', okLabel = '확인', cancelLabel = '취소', danger = false, characterId = null } = {}) {
  return new Promise((resolve) => {
    const tId = nextId('dlg-t');
    const mId = nextId('dlg-m');
    const cancelBtn = h('button', { type: 'button', class: 'btn btn--soft btn--md' }, h('span', { class: 'btn__label' }, cancelLabel));
    const okBtn = h('button', { type: 'button', class: ['btn', danger ? 'btn--danger' : 'btn--primary', 'btn--md'] }, h('span', { class: 'btn__label' }, okLabel));
    const dialog = h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': tId, 'aria-describedby': message ? mId : null, tabindex: '-1' },
      characterId ? h('div', { class: 'dialog__char' }, characterImg(characterId, 72, { bg: true, alt: '' })) : null,
      h('h2', { class: 'dialog__title', id: tId }, title),
      message ? (message instanceof Node ? h('div', { class: 'dialog__message', id: mId }, message) : h('p', { class: 'dialog__message', id: mId }, message)) : null,
      h('div', { class: 'dialog__actions' }, cancelBtn, okBtn),
    );
    const backdrop = h('div', { class: 'backdrop' });
    const layer = h('div', { class: 'layer layer--dialog' }, backdrop, dialog);
    const close = openLayer(layer, {
      onClose: (reason) => resolve(reason === 'ok'),
      initialFocus: () => (danger ? cancelBtn : okBtn),
    });
    okBtn.addEventListener('click', () => close('ok'));
    cancelBtn.addEventListener('click', () => close('cancel'));
    backdrop.addEventListener('click', () => close('cancel'));
  });
}

/**
 * choiceDialog({ title, message, choices: [{ label, value, variant, disabled, hint }], cancelLabel })
 * → Promise<value | null>. Back / Esc / outside tap → null. cancelLabel adds a ghost "cancel" button.
 */
export function choiceDialog({ title = '', message = '', choices = [], cancelLabel = null, characterId = null } = {}) {
  return new Promise((resolve) => {
    const tId = nextId('dlg-t');
    const mId = nextId('dlg-m');
    let close = null;
    const btns = choices.map((c) => {
      const b = h('button', {
        type: 'button', class: ['btn', `btn--${c.variant || 'soft'}`, 'btn--md', 'btn--block'], disabled: !!c.disabled,
      }, h('span', { class: 'btn__label' }, c.label), c.hint ? h('span', { class: 'btn__hint' }, c.hint) : null);
      b.addEventListener('click', () => close && close({ value: c.value }));
      return b;
    });
    if (cancelLabel) {
      const b = h('button', { type: 'button', class: 'btn btn--ghost btn--md btn--block' }, h('span', { class: 'btn__label' }, cancelLabel));
      b.addEventListener('click', () => close && close('cancel'));
      btns.push(b);
    }
    const dialog = h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': tId, 'aria-describedby': message ? mId : null, tabindex: '-1' },
      characterId ? h('div', { class: 'dialog__char' }, characterImg(characterId, 72, { bg: true, alt: '' })) : null,
      h('h2', { class: 'dialog__title', id: tId }, title),
      message ? h('p', { class: 'dialog__message', id: mId }, message) : null,
      h('div', { class: 'dialog__choices' }, btns),
    );
    const backdrop = h('div', { class: 'backdrop' });
    const layer = h('div', { class: 'layer layer--dialog' }, backdrop, dialog);
    close = openLayer(layer, {
      onClose: (reason) => resolve(reason && typeof reason === 'object' ? reason.value : null),
      initialFocus: () => btns.find((b) => !b.disabled) || dialog,
    });
    backdrop.addEventListener('click', () => close('cancel'));
  });
}

/**
 * Bottom sheet. const s = sheet({ title: '목표 만들기', content: nodeOr(api => node), onClose })
 * → { close(), closed: Promise<void>, el, body }. Back button / Esc / tapping the dim area close it.
 */
export function sheet({ title = '', content = null, onClose = null } = {}) {
  const tId = nextId('sheet-t');
  let resolveClosed;
  const closed = new Promise((r) => { resolveClosed = r; });
  let closeFn = null;
  const api = { close: () => closeFn && closeFn('close'), closed, el: null, body: null };
  const body = h('div', { class: 'sheet__body' });
  const closeBtn = h('button', { type: 'button', class: 'icon-btn icon-btn--ghost', 'aria-label': '닫기' }, icon('close', 22));
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': tId, tabindex: '-1' },
    h('div', { class: 'sheet__handle', 'aria-hidden': 'true' }),
    h('div', { class: 'sheet__head' }, h('h2', { class: 'sheet__title', id: tId }, title), closeBtn),
    body,
  );
  const backdrop = h('div', { class: 'backdrop' });
  const layer = h('div', { class: 'layer layer--sheet' }, backdrop, panel);
  api.el = panel;
  api.body = body;
  const node = typeof content === 'function' ? content(api) : content;
  if (node) body.append(node);
  closeFn = openLayer(layer, {
    onClose: (reason) => {
      resolveClosed();
      try { if (onClose) onClose(reason); } catch (err) { console.error(err); }
    },
    initialFocus: () => panel,
  });
  closeBtn.addEventListener('click', () => api.close());
  backdrop.addEventListener('click', () => api.close());
  return api;
}

// ---------------------------------------------------------------------------------------
// Celebrate overlay
// ---------------------------------------------------------------------------------------

const CHEERS = ['정말 잘했어!', '최고야!', '멋지다!', '대단해!', '반짝반짝 빛나!'];

/**
 * celebrate(rewards, { characterId }) → Promise<void> (resolves when closed).
 * rewards = { stickers: [{ key, name, rare }], badges: [{ key, name }], points?: number }.
 * Nothing to show → resolves immediately without opening anything.
 */
/** The album-complete card inside celebrate: ribbon, cover picture, label, name, full bar. */
function albumDoneItem(info, a, i) {
  const art = a ? albumArt(a) : null; // owned only (a completed album: its first sticker)
  const tier = a && a.kind === 'glitter' ? glitterTier(albumRound(a)) : null;
  const total = a && Number.isSafeInteger(a.total) && a.total > 0 ? a.total : 24;
  return h('li', { class: ['reward', 'reward--album', a ? `is-${a.kind}` : ''], style: { '--i': i } },
    h('span', { class: 'reward-album__ribbon' }, '완성!'),
    h('span', { class: 'reward-album__art glitter-shine' },
      art ? stickerImg({ type: 'catalog', key: art.key }, 66, { alt: '', eager: true }) : mysteryArt(60),
      glitterSparkles(tier || 'gold')),
    h('span', { class: 'reward-album__text' },
      h('span', { class: 'reward-album__label' }, a ? albumLabel(a) : '스티커 판'),
      h('span', { class: 'reward-album__name' }, a ? (a.kind === 'seasonal' ? '계절 스티커 판' : albumBaseName(a)) : (info.name || '')),
      h('span', { class: 'reward-album__count' }, `스티커 ${total}개를 다 모았어!`)));
}

export function celebrate(rewards, { characterId = 'mini', title = null } = {}) {
  const stickers = (rewards && Array.isArray(rewards.stickers)) ? rewards.stickers.filter((s) => s && typeof s.key === 'string') : [];
  const badges = (rewards && Array.isArray(rewards.badges)) ? rewards.badges.filter((b) => b && typeof b.key === 'string') : [];
  const doneAlbums = (rewards && Array.isArray(rewards.albums)) ? rewards.albums.filter((a) => a && typeof a.id === 'string') : [];
  const points = rewards && Number.isSafeInteger(rewards.points) && rewards.points > 0 ? rewards.points : 0;
  if (!stickers.length && !badges.length && !points && !doneAlbums.length) return Promise.resolve();

  // Album completion is 몰랑's moment (the sticker book friend), whoever handed out the sticker.
  const albumMap = doneAlbums.length ? new Map(safeAlbums().map((a) => [a.id, a])) : null;
  const firstAlbum = doneAlbums.length ? (albumMap.get(doneAlbums[0].id) || { ...doneAlbums[0], sets: [] }) : null;
  if (firstAlbum) characterId = 'mollang';

  return new Promise((resolve) => {
    const c = charInfo(characterId);
    const tId = nextId('cel-t');
    const anyRare = stickers.some((s) => s.rare);
    const heading = firstAlbum
      ? albumDoneTitle(firstAlbum)
      : title || (stickers.length ? (anyRare ? '반짝! 희귀 스티커!' : '새 스티커!') : badges.length ? '새 배지를 받았어!' : '포인트를 받았어!');
    let i = 0;
    const items = [];
    if (points) {
      items.push(h('li', { class: 'reward reward--points', style: { '--i': i++ } },
        h('span', { class: 'reward__points' }, `+${formatNumber(points)}점`)));
    }
    for (const s of stickers) {
      const img = stickerImg({ type: 'catalog', key: s.key }, 84, { alt: s.name || '스티커', eager: true });
      const tier = [...img.classList].find((k) => k.startsWith('glitter--'));
      items.push(h('li', { class: ['reward', s.rare ? 'is-rare' : '', tier ? 'is-glitter' : ''], style: { '--i': i++ } },
        h('span', { class: 'reward__art glitter-shine' }, img, tier ? glitterSparkles(tier.slice(9)) : null),
        h('span', { class: 'reward__name' }, s.name || '스티커'),
        s.rare ? h('span', { class: 'pill pill--rare' }, '희귀') : null));
    }
    for (const info of doneAlbums) {
      items.push(albumDoneItem(info, albumMap.get(info.id) || null, i++));
    }
    for (const b of badges) {
      items.push(h('li', { class: 'reward reward--badge', style: { '--i': i++ } },
        badgeMedal(b, { size: 72 }),
        h('span', { class: 'reward__name' }, `배지 · ${b.name}`)));
    }
    const okBtn = h('button', { type: 'button', class: 'btn btn--primary btn--lg btn--block' }, h('span', { class: 'btn__label' }, '좋아!'));
    const confetti = h('div', { class: 'confetti', 'aria-hidden': 'true' },
      Array.from({ length: 16 }, (_, n) => h('span', { style: { '--n': n } })));
    const panel = h('div', { class: ['celebrate', firstAlbum ? 'celebrate--album' : ''], role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': tId, tabindex: '-1', style: tintStyle(characterId) },
      h('div', { class: 'celebrate__char' }, characterImg(characterId, 96, { bg: true, alt: '' })),
      h('h2', { class: 'celebrate__title', id: tId }, heading),
      h('p', { class: 'celebrate__cheer' }, h('b', null, c.name), ` : ${firstAlbum ? '스티커 판 하나를 꽉 채웠어! 정말 대단해!' : CHEERS[Math.floor(Math.random() * CHEERS.length)]}`),
      h('ul', { class: 'celebrate__items', role: 'list' }, items),
      okBtn,
      h('p', { class: 'celebrate__hint' }, '아무 곳이나 눌러도 닫혀'),
    );
    const layer = h('div', { class: 'layer layer--celebrate' }, h('div', { class: 'backdrop backdrop--celebrate' }), confetti, panel);
    const openedAt = Date.now();
    const close = openLayer(layer, { onClose: () => resolve(), initialFocus: () => okBtn });
    okBtn.addEventListener('click', (e) => { e.stopPropagation(); close('ok'); });
    // An album moment gets a little longer before "tap anywhere" closes it (the card pops in last).
    const grace = firstAlbum ? 450 + i * 350 : 450;
    layer.addEventListener('click', () => { if (Date.now() - openedAt > grace) close('ok'); });
    try { play('tada'); } catch {}
  });
}
