// stickers.js — 몰랑의 스티커북: sticker albums (판) with a cover carousel, the selected album's
// 3 sets, 내가 만든 스티커 (make / delete), 배지 진열장, and a link to this month's decorate page.
// Owner: screens-D (1.0), albums-ui (1.1.0 albums).

import { h, clear, append, formatDateKo } from '../ui/dom.js';
import {
  speech, card, button, pill, icon, stickerImg, badgeMedal, progressBar, guard, showError, isStoreError,
  glitterSparkles, glitterTier, albumLabel, albumTitle, albumBaseName, albumArt, monthDayKo, safeAlbums,
  mysteryArt, ownedFirstAt,
} from '../ui/components.js';
import { play } from '../ui/sound.js';
import { store } from '../core/store.js';
import { dateKeyOfISO, monthKey } from '../core/dates.js';
import { loadImageFile, processImage, releaseImage } from '../core/images.js';

const ALBUM_KEY = 'minitong:stickers-album';
const TAB_KEY = 'minitong:stickers-tab';

// Screen-local styles (static text only). Shared CSS (glitter frame, picker) lives in app.css.
const STYLE_ID = 'screen-style-stickers';
const CSS = `
.stk-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.stk-sec { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.stk-sec__sub { font-size: 15px; color: var(--text-soft); white-space: nowrap; }
.alb-strip {
  position: relative; display: flex; gap: 10px; overflow-x: auto; overflow-y: hidden;
  margin: -8px calc(-1 * var(--pad)) -4px; padding: 16px var(--pad) 10px;
  scroll-snap-type: x proximity; scroll-padding-inline: var(--pad);
  scrollbar-width: none; overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch;
}
.alb-strip::-webkit-scrollbar { display: none; }
.alb-cover {
  position: relative; flex: none; width: 116px; min-height: 178px; margin: 0; scroll-snap-align: start;
  display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 16px 8px 10px;
  border: 0; border-radius: 22px; background: #fff; box-shadow: var(--shadow-sm); color: var(--text);
  text-align: center; touch-action: manipulation; transition: transform .12s ease, box-shadow .15s ease;
}
.alb-cover:active { transform: scale(.95); }
.alb-cover[aria-pressed="true"] { box-shadow: 0 0 0 3px #7C5CC4, 0 10px 20px -12px rgba(91, 63, 160, .6); }
.alb-cover.is-current { background: linear-gradient(180deg, #fff 30%, #F1E9FF); }
.alb-cover.is-seasonal { background: linear-gradient(180deg, #fff 30%, #E6F4FD); }
.alb-cover.is-seasonal.is-current { background: linear-gradient(180deg, #fff 20%, #DDF0FC); }
.alb-cover.is-done { background: linear-gradient(180deg, #fff 30%, #FFF6D6); }
.alb-cover.is-locked { background: rgba(255, 255, 255, .55); box-shadow: inset 0 0 0 2px var(--line-strong); }
.alb-cover.is-locked[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--line-strong), 0 0 0 3px #7C5CC4; }
.alb-cover.is-glitter { border: 3px solid transparent; padding: 13px 5px 7px; background: linear-gradient(#FFFDF6, #FFF8E4) padding-box, var(--cover-ring) border-box; }
.alb-cover.is-glitter.is-locked { box-shadow: none; }
.alb-cover.is-glitter[aria-pressed="true"] { box-shadow: 0 0 0 3px #7C5CC4; }
.alb-tier--gold { --cover-ring: linear-gradient(135deg, #FFE58A, #F2B43C, #FFF6C2, #E39A2D); }
.alb-tier--rainbow { --cover-ring: linear-gradient(135deg, #FF9AB5, #FFC48A, #FFE77A, #9EE6B8, #8FCBF5, #BBA2F2); }
.alb-tier--silver { --cover-ring: linear-gradient(135deg, #EEF1F7, #A9B2C3, #FFFFFF, #95A0B4); }
.alb-cover__flag {
  position: absolute; top: -11px; left: 50%; transform: translateX(-50%); z-index: 1;
  display: inline-flex; align-items: center; gap: 3px; padding: 2px 10px 2px 8px; border-radius: 999px; white-space: nowrap;
  background: #FF8FAB; color: #3E2236; font-family: var(--font-title); font-size: 14px; line-height: 20px;
  box-shadow: 0 3px 8px -3px rgba(247, 122, 154, .9);
}
.alb-cover.is-current .alb-cover__flag { animation: alb-bob 2.2s ease-in-out infinite; }
@keyframes alb-bob { 0%, 100% { transform: translateX(-50%); } 50% { transform: translateX(-50%) translateY(-2px); } }
.alb-cover__ribbon {
  position: absolute; top: 8px; right: -6px; z-index: 1; padding: 1px 9px; border-radius: 7px;
  background: linear-gradient(90deg, #FFE58A, #FFC94D); color: #6B3A00; box-shadow: 0 3px 6px -3px rgba(214, 150, 40, .9);
  font-family: var(--font-title); font-size: 14px; line-height: 20px; transform: rotate(10deg);
}
.alb-cover__art {
  position: relative; width: 66px; height: 66px; flex: none; margin-bottom: 4px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; background: var(--c-mollang-bg);
}
.alb-cover.is-seasonal .alb-cover__art { background: #DCEEFB; }
.alb-cover.is-done .alb-cover__art { background: #FFEFB8; }
.alb-cover.is-locked .alb-cover__art { background: #F1ECF6; }
.alb-cover.is-glitter .alb-cover__art { background: #FFF3C9; }
.alb-cover__art .sticker-img { width: 54px; height: 54px; }
.alb-cover__lock {
  position: absolute; right: -6px; bottom: -4px; width: 28px; height: 28px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; background: #fff; color: #76668A; box-shadow: var(--shadow-sm);
}
.alb-cover__label { font-family: var(--font-title); font-size: 18px; line-height: 1.2; max-width: 100%; }
.alb-cover__name { font-size: 14px; line-height: 1.3; color: var(--text-soft); max-width: 100%; }
.alb-cover__date {
  max-width: 100%; padding: 0 8px; border-radius: 999px; background: #DCEEFB; color: #245E8C;
  font-family: var(--font-title); font-size: 14px; line-height: 21px; white-space: nowrap;
}
.alb-cover__date.is-off { background: #EFEAF4; color: var(--text-soft); }
.alb-cover__foot { width: 100%; margin-top: auto; padding-top: 4px; display: flex; flex-direction: column; gap: 3px; }
.alb-cover__foot .progress { height: 8px; }
.alb-cover__num { font-family: var(--font-title); font-size: 14px; line-height: 1.2; color: var(--text-soft); }
.alb-cover.is-done .progress__fill { background: #FFC94D; }
.alb-cover.is-seasonal .progress__fill { background: #8FCBF5; }
.alb-cover__hint {
  margin-top: auto; font-size: 14px; line-height: 1.3; color: var(--text-soft);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.alb-panel { display: flex; flex-direction: column; gap: 12px; }
.alb-top { display: flex; align-items: center; gap: 12px; }
.alb-top__art {
  position: relative; width: 70px; height: 70px; flex: none; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; background: var(--c-mollang-bg);
}
.alb-top__art .sticker-img { width: 56px; height: 56px; }
.alb-top__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.alb-top__kind { align-self: flex-start; padding: 0 10px; border-radius: 999px; font-family: var(--font-title); font-size: 14px; line-height: 22px; background: var(--c-mollang-bg); color: var(--c-mollang-text); }
.alb-top__kind.is-current { background: #FFD3DE; color: #9E2F52; }
.alb-top__kind.is-done { background: #FFEFB8; color: #6B3A00; }
.alb-top__kind.is-season { background: #DCEEFB; color: #245E8C; }
.alb-top__kind.is-locked { background: #EFEAF4; color: var(--text-soft); }
.alb-top__title { font-family: var(--font-title); font-size: 21px; line-height: 1.25; overflow-wrap: anywhere; }
.alb-top__count { font-size: 15px; color: var(--text-soft); }
.alb-top__count b { font-family: var(--font-title); font-weight: 400; font-size: 19px; color: var(--text); }
.alb-note {
  display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; border-radius: 16px;
  background: #F6F1FE; color: var(--text); font-size: 15px; line-height: 1.45;
}
.alb-note .icon, .alb-note img { flex: none; margin-top: 1px; }
.alb-note img { width: 22px; height: 22px; }
.alb-note.is-season { background: #EAF5FD; }
.alb-note.is-locked { background: #F3F0F6; }
.alb-note.is-glitter { background: #FFF6D6; }
.stk-tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; overflow: visible; margin: 0; padding: 2px 0 0; }
.stk-tab {
  flex-direction: column; justify-content: center; gap: 2px; min-width: 0; min-height: 66px; padding: 6px 4px;
  border-radius: 18px; font-size: 15px; line-height: 1.2; text-align: center;
}
.stk-tab__t { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stk-tab img { width: 28px; height: 28px; object-fit: contain; }
.stk-tab img.is-glitter { padding: 3px; }
.stk-panel { display: flex; flex-direction: column; gap: 12px; }
.stk-panel:focus-visible { outline-offset: 4px; }
.stk-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.stk-tile {
  position: relative; aspect-ratio: 1; min-height: 64px; border: 0; padding: 0; margin: 0;
  display: flex; align-items: center; justify-content: center;
  background: #fff; border-radius: 18px; box-shadow: var(--shadow-sm); color: var(--text);
  transition: transform .12s ease; touch-action: manipulation;
}
button.stk-tile:active { transform: scale(.94); }
.stk-tile .sticker-img { width: 74%; height: 74%; }
.stk-tile .sticker-img.is-glitter { padding: 8%; }
.alb-panel .stk-tile { background: #FBF8FF; box-shadow: 0 0 0 1px #EFE7FB; }
.alb-panel .stk-tile.is-locked, .stk-tile.is-locked { background: rgba(255,255,255,.5); box-shadow: none; border: 2px dashed var(--line-strong); }
.stk-tile.is-rare, .alb-panel .stk-tile.is-rare {
  border: 3px solid transparent;
  background: linear-gradient(#fff, #fff) padding-box, linear-gradient(135deg, #FFE58A, #FFC6D9 45%, #CDB8F5) border-box;
  box-shadow: 0 0 0 1px rgba(255, 217, 120, .25), var(--shadow-sm);
}
/* v1.1.1 mystery slot (not collected yet): pastel dashed square + "?" bubble; no picture, no name. */
.stk-tile.is-mystery, .alb-panel .stk-tile.is-mystery {
  border: 2px dashed var(--m-line, #CDB9F1); box-shadow: none;
  background: linear-gradient(160deg, var(--m-top), var(--m-bot));
}
.stk-mystery--0 { --m-top: #FFF6F9; --m-bot: #FFE5EE; --m-line: #F3B6CA; --m-ink: #D2618A; }
.stk-mystery--1 { --m-top: #FAF6FF; --m-bot: #EEE5FD; --m-line: #CDB9F1; --m-ink: #8E6FD3; }
.stk-mystery--2 { --m-top: #F3FBF7; --m-bot: #E0F4E9; --m-line: #A6DBBF; --m-ink: #3E9A6E; }
.stk-mystery--3 { --m-top: #F3F9FE; --m-bot: #E1EFFB; --m-line: #ADD1EE; --m-ink: #4A8AC0; }
.stk-tile.is-mystery.is-rare, .alb-panel .stk-tile.is-mystery.is-rare {
  --m-ink: #C4840F;
  border: 3px solid transparent;
  background: linear-gradient(160deg, #FFFCF1, #FFF0CF) padding-box, linear-gradient(135deg, #FFD95C, #FFB8CF 45%, #C7B0F5) border-box;
  box-shadow: 0 0 0 1px rgba(255, 217, 120, .3);
}
.stk-mystery__bubble {
  width: 58%; height: 58%; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(circle at 36% 30%, #fff 0 45%, rgba(255,255,255,.75) 100%);
  box-shadow: 0 3px 8px -4px var(--m-line), inset 0 -2px 0 rgba(0,0,0,.03);
}
.stk-mystery__q { font-family: var(--font-title); font-size: 26px; line-height: 1; color: var(--m-ink); transform: translateY(1px); }
.stk-mystery__spark {
  position: absolute; top: 9%; right: 10%; display: inline-flex; color: var(--m-ink); opacity: .7; pointer-events: none;
  animation: stk-twinkle 2.6s ease-in-out infinite;
}
.stk-tile.is-rare .stk-mystery__spark { top: -9px; right: -8px; color: #F2A81D; opacity: 1; filter: drop-shadow(0 1px 0 #fff); }
.stk-tile:nth-child(2n) .stk-mystery__spark { animation-delay: -1.3s; }
.stk-mystery__no {
  position: absolute; left: 8px; top: 5px; font-family: var(--font-title); font-size: 14px; line-height: 1;
  color: var(--m-ink); opacity: .55; pointer-events: none;
}
.stk-tile.is-nudge { animation: stk-nudge .45s ease; }
@keyframes stk-nudge { 0%, 100% { transform: none; } 25% { transform: rotate(-6deg) scale(.96); } 60% { transform: rotate(5deg); } }
.alb-cover__art.is-mystery .mystery-art, .alb-top__art.is-mystery .mystery-art { background: radial-gradient(circle at 38% 32%, #fff 0 24%, rgba(255,255,255,.55) 70%, rgba(255,255,255,.2) 100%); }
.is-kind-seasonal .mystery-art { color: #4A8AC0; }
.is-kind-glitter .mystery-art { color: #C4840F; }
.alb-cover.is-locked .mystery-art { color: #9A8CB0; }
.stk-tab .mystery-art { box-shadow: none; }
.stk-tab .mystery-art .mystery-art__spark { display: none; }
@keyframes stk-twinkle { 0%, 100% { transform: scale(.85) rotate(0); opacity: .75; } 50% { transform: scale(1.1) rotate(12deg); opacity: 1; } }
.stk-qty {
  position: absolute; right: 4px; bottom: 4px; min-width: 26px; padding: 0 6px; border-radius: 999px;
  background: var(--c-mollang-bg); color: var(--c-mollang-text);
  font-family: var(--font-title); font-size: 14px; line-height: 22px; text-align: center;
}
.stk-del {
  position: absolute; top: -6px; right: -6px; width: 26px; height: 26px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--danger-text); color: #fff; box-shadow: 0 2px 6px rgba(163,50,79,.35); pointer-events: none;
}
.stk-tile.is-editing { animation: stk-wiggle .9s ease-in-out infinite; }
.stk-tile.is-editing:nth-child(2n) { animation-delay: -.45s; }
@keyframes stk-wiggle { 0%, 100% { transform: rotate(-2deg); } 50% { transform: rotate(2deg); } }
.stk-make {
  flex-direction: column; gap: 2px; background: rgba(255,255,255,.6); box-shadow: none;
  border: 2px dashed var(--c-mollang); color: var(--c-mollang-text); font-family: var(--font-title); font-size: 15px;
}
.stk-make__plus { width: 34px; height: 34px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; background: var(--c-mollang-bg); }
.stk-hint { display: flex; align-items: center; gap: 8px; font-size: 15px; color: var(--text-soft); }
.stk-hint img { width: 24px; height: 24px; flex: none; }
.stk-badges { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.stk-badge {
  display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 4px 10px; min-height: 44px;
  border: 0; border-radius: 18px; background: #fff; box-shadow: var(--shadow-sm); color: var(--text); text-align: center;
  touch-action: manipulation; transition: transform .12s ease;
}
.stk-badge:active { transform: scale(.95); }
.stk-badge.is-locked { background: rgba(255,255,255,.55); box-shadow: none; border: 2px dashed var(--line); }
.stk-badge__name { font-family: var(--font-title); font-size: 15px; line-height: 1.25; }
.stk-badge__sub { font-size: 14px; color: var(--text-soft); line-height: 1.2; }
.stk-badge__sub.is-earned { color: #8A5A00; }
.stk-detail { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; padding-bottom: 4px; }
.stk-detail__art {
  position: relative; width: 168px; height: 168px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(circle at 50% 40%, #FBF8FF 0, var(--c-mollang-bg) 75%);
  box-shadow: inset 0 0 0 6px #fff, var(--shadow-sm);
}
.stk-detail__art.is-rare { background: radial-gradient(circle at 50% 40%, #FFFBEA 0, #FFE6A8 60%, #FFD3E2 100%); }
.stk-detail__art .sticker-img { width: 128px; height: 128px; animation: stk-pop .5s var(--ease-bounce) both; }
.stk-detail__art .sticker-img.is-glitter { width: 136px; height: 136px; animation: stk-pop .5s var(--ease-bounce) both, glitter-turn 5s linear infinite; }
@keyframes stk-pop { from { transform: scale(.4) rotate(-10deg); opacity: 0; } to { transform: none; opacity: 1; } }
.stk-detail__name { font-size: 24px; }
.stk-detail .row { justify-content: center; }
.stk-maker { display: flex; flex-direction: column; gap: 14px; }
.stk-preview {
  align-self: center; width: 200px; height: 200px; border-radius: 22px; display: flex; align-items: center; justify-content: center;
  background: conic-gradient(#F1EAFB 25%, #fff 0 50%, #F1EAFB 0 75%, #fff 0) 0 0 / 20px 20px;
  box-shadow: inset 0 0 0 2px var(--line);
}
.stk-preview img { max-width: 172px; max-height: 172px; object-fit: contain; display: block; }
.stk-preview.is-busy img { opacity: .4; }
.stk-preview__wait { font-family: var(--font-title); color: var(--text-soft); text-align: center; padding: 0 16px; }
@media (prefers-reduced-motion: reduce) { .stk-mystery__spark, .stk-tile.is-editing, .stk-tile.is-nudge, .alb-cover__flag { animation: none; } }
`;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  document.head.append(h('style', { id: STYLE_ID }, CSS));
}

function readSession(key) {
  try { return sessionStorage.getItem(key); } catch { return null; } // storage blocked
}
function writeSession(key, value) {
  try { sessionStorage.setItem(key, value); } catch { /* storage blocked */ }
}

function monthNum(m) {
  return Number(m.slice(5, 7));
}

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const albumTotal = (a) => (Number.isSafeInteger(a && a.total) && a.total > 0 ? a.total : 24);
const albumOwned = (a) => Math.max(0, Math.min(albumTotal(a), Math.trunc(num(a && a.ownedCount))));
const isInSeason = (a) => !!(a && a.kind === 'seasonal' && a.status !== 'offseason' && a.window && a.window.endsOn);
const tierOf = (a) => (a && a.kind === 'glitter' ? glitterTier(a.glitterRound) : null);

/** Text for the small status chip / screen-reader label. */
function statusText(a) {
  switch (a.status) {
    case 'current': return '지금 모으는 판';
    case 'done': return '다 모은 판';
    case 'locked': return '아직 잠긴 판';
    case 'offseason': return '시즌이 끝난 판';
    default: return '모으는 중인 판';
  }
}

export default {
  id: 'stickers',
  tab: 'home',
  render(root, ctx) {
    ensureStyle();

    let albums = [];
    let firstAtMap = new Map(); // owned key → firstAt, refreshed with the albums (cover = newest owned)
    let selectedId = readSession(ALBUM_KEY);
    let setIdx = Math.max(0, Math.min(2, Math.trunc(num(readSession(TAB_KEY)))));
    let editMode = false;
    let disposed = false;
    let firstDraw = true;
    const cleanups = new Set(); // functions to run on leave (open maker sheet etc.)

    const thisMonth = monthKey(store.todayKey());

    // ---------- static frame ----------
    const sp = speech('mollang', '');
    const doneCount = h('span', { class: 'stk-sec__sub' });
    const strip = h('div', { class: 'alb-strip', role: 'group', 'aria-label': '스티커 판 고르기' });
    const albumCard = card({ class: 'alb-panel' });
    const tablist = h('div', { class: 'chips stk-tabs', role: 'tablist', 'aria-label': '스티커 묶음' });
    const panel = h('div', { class: 'stk-panel', role: 'tabpanel', id: 'stk-panel', tabindex: '0' });
    const customCard = card({ class: 'stk-panel' });
    const badgeGrid = h('div', { class: 'stk-badges' });

    root.append(
      h('div', { class: 'stk-head' }, h('h1', { class: 'title' }, '스티커북')),
      sp,
      h('div', { class: 'stk-sec' }, h('h2', { class: 'section-title' }, '스티커 판'), doneCount),
      strip,
      albumCard,
      button(`${monthNum(thisMonth)}월 꾸미기 페이지`, {
        variant: 'soft', block: true, icon: 'palette', iconRight: 'chevron-right',
        href: `#/decorate?m=${thisMonth}`,
      }),
      h('h2', { class: 'section-title mt-8' }, '내가 만든 스티커'),
      customCard,
      h('h2', { class: 'section-title mt-8' }, '배지 진열장'),
      card(badgeGrid),
    );

    // ---------- file input for 만들기 ----------
    const fileInput = h('input', { type: 'file', accept: 'image/*', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true', id: 'stk-file' });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (file) openMaker(file);
    });
    root.append(fileInput);

    // ---------- data ----------
    function loadAlbums() {
      albums = safeAlbums().filter((a) => a && typeof a.id === 'string' && Array.isArray(a.sets));
      firstAtMap = ownedFirstAt();
      let cur = null;
      try { cur = store.getCurrentAlbums(); } catch { cur = null; }
      const curRegular = cur && cur.regular ? albums.find((a) => a.id === cur.regular.id) : null;
      if (!albums.some((a) => a.id === selectedId)) {
        selectedId = (curRegular || albums.find((a) => a.status === 'current') || albums[0] || {}).id || null;
      }
      return { curRegular, curSeason: cur && cur.seasonal ? albums.find((a) => a.id === cur.seasonal.id) || null : null };
    }
    const selectedAlbum = () => albums.find((a) => a.id === selectedId) || null;

    // ---------- drawing ----------
    function drawSpeech({ curRegular, curSeason }) {
      const totalOwned = (() => { try { return store.getOwnedStickers().length; } catch { return 0; } })();
      let text;
      if (!totalOwned) text = '미션을 하면 스티커를 받을 수 있어! 같이 1판부터 모아볼까?';
      else if (curRegular) {
        const left = albumTotal(curRegular) - albumOwned(curRegular);
        text = `지금은 ${albumLabel(curRegular)} ‘${albumBaseName(curRegular)}’ 모으는 중! ${left}개만 더 모으면 완성이야.`;
      } else text = '우와, 스티커 판을 정말 많이 모았네! 반짝반짝 예쁘다~';
      if (curSeason && curSeason.window && curSeason.window.endsOn) {
        text += ` ${curSeason.name}은 ${monthDayKo(curSeason.window.endsOn)}까지만 모을 수 있어!`;
      }
      sp.setText(text);
    }

    function coverArt(a, size, { cls }) {
      // v1.1.1: only an OWNED sticker may be the cover (first sticker if owned, else the newest one);
      // nothing owned yet (incl. locked albums and the glitter teaser) → a "?" mystery bubble, no <img>.
      const art = albumArt(a, firstAtMap);
      const tier = tierOf(a);
      const locked = a.status === 'locked';
      const wrap = h('span', { class: [cls, art ? '' : 'is-mystery', `is-kind-${a.kind}`] });
      if (art) append(wrap, stickerImg({ type: 'catalog', key: art.key }, size, { alt: '', eager: true }));
      else append(wrap, mysteryArt(size));
      if (tier) wrap.append(glitterSparkles(tier));
      if (locked) wrap.append(h('span', { class: 'alb-cover__lock' }, icon('lock', 16)));
      return wrap;
    }

    function cover(a) {
      const owned = albumOwned(a);
      const total = albumTotal(a);
      const tier = tierOf(a);
      const locked = a.status === 'locked';
      const on = a.id === selectedId;
      let second = null;
      if (a.kind === 'seasonal') {
        if (isInSeason(a)) second = h('span', { class: 'alb-cover__date' }, `${monthDayKo(a.window.endsOn)}까지`);
        else if (a.window && a.window.from) second = h('span', { class: 'alb-cover__date is-off' }, `${monthDayKo(a.window.from)}부터`);
      } else {
        second = h('span', { class: 'alb-cover__name ellipsis' }, albumBaseName(a));
      }
      const bar = progressBar(owned / total, { label: `${albumTitle(a)} ${owned}/${total}` });
      bar.setAttribute('aria-hidden', 'true');
      const label = [albumTitle(a), statusText(a), locked ? (a.lockHint || '') : `${owned}/${total}`,
        isInSeason(a) ? `${monthDayKo(a.window.endsOn)}까지` : ''].filter(Boolean).join(', ');
      const b = h('button', {
        type: 'button',
        class: ['alb-cover', `is-${a.status}`, `is-${a.kind}`, tier && `alb-tier--${tier}`],
        'aria-pressed': String(on), 'aria-label': label, dataset: { album: a.id },
      },
      a.status === 'current' ? h('span', { class: 'alb-cover__flag', 'aria-hidden': 'true' }, icon('star', 14, { strokeWidth: 2.6 }), '모으는 중') : null,
      a.status === 'done' ? h('span', { class: 'alb-cover__ribbon', 'aria-hidden': 'true' }, '완성!') : null,
      coverArt(a, 54, { cls: 'alb-cover__art' }),
      h('span', { class: 'alb-cover__label ellipsis' }, albumLabel(a)),
      second,
      locked
        ? h('span', { class: 'alb-cover__hint' }, a.lockHint || '앞의 판을 다 모으면 열려')
        : h('span', { class: 'alb-cover__foot' }, bar, h('span', { class: 'alb-cover__num' }, `${owned} / ${total}`)));
      b.addEventListener('click', () => selectAlbum(a.id));
      return b;
    }

    function drawStrip() {
      const keep = strip.scrollLeft;
      clear(strip);
      for (const a of albums) strip.append(cover(a));
      const done = albums.filter((a) => a.status === 'done').length;
      doneCount.textContent = done ? `${done}판 완성!` : '';
      if (firstDraw) {
        // Bring the selected (normally the current) album into view without moving the page.
        requestAnimationFrame(() => {
          if (disposed) return;
          const el = strip.querySelector('.alb-cover[aria-pressed="true"]');
          if (el) strip.scrollLeft = Math.max(0, el.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2);
        });
      } else {
        strip.scrollLeft = keep;
      }
    }

    function selectAlbum(id) {
      if (id === selectedId) return;
      selectedId = id;
      writeSession(ALBUM_KEY, id);
      editMode = false;
      for (const b of strip.children) b.setAttribute('aria-pressed', String(b.dataset.album === id));
      drawAlbum();
    }

    function drawAlbum() {
      clear(albumCard);
      const a = selectedAlbum();
      if (!a) {
        albumCard.append(h('p', { class: 'muted' }, '스티커 판을 불러오지 못했어. 잠시 뒤에 다시 열어줘.'));
        return;
      }
      const owned = albumOwned(a);
      const total = albumTotal(a);
      const locked = a.status === 'locked';
      const tier = tierOf(a);
      const kindCls = a.status === 'current' ? 'is-current' : a.status === 'done' ? 'is-done' : locked ? 'is-locked' : isInSeason(a) ? 'is-season' : '';
      let kindText = statusText(a);
      if (a.status === 'current' && isInSeason(a)) kindText = `지금 모으는 계절 판 · ${monthDayKo(a.window.endsOn)}까지`;
      const bar = progressBar(owned / total, { label: `${albumTitle(a)} 모은 스티커 ${owned}개 / ${total}개` });
      append(albumCard,
        h('div', { class: 'alb-top' },
          coverArt(a, 56, { cls: 'alb-top__art' }),
          h('div', { class: 'alb-top__main' },
            h('span', { class: ['alb-top__kind', kindCls] }, kindText),
            h('h3', { class: 'alb-top__title', id: 'alb-title' }, albumTitle(a)),
            h('p', { class: 'alb-top__count' }, '모은 스티커 ', h('b', null, String(owned)), ` / ${total}`))),
        bar,
        albumNote(a, tier),
      );

      // set tabs (3 per album)
      const sets = a.sets.slice(0, 3);
      if (setIdx >= sets.length) setIdx = 0;
      clear(tablist);
      const tabButtons = sets.map((set, i) => {
        // Tab picture: an owned sticker of the set (first non-rare one, as before) or a tiny "?" — never an un-owned picture.
        const own = (set.stickers || []).filter((s) => s && s.owned === true && typeof s.key === 'string');
        const art = own.find((s) => !s.rare) || own[0] || null;
        const t = h('button', {
          type: 'button', role: 'tab', class: 'chip stk-tab', id: `stk-tab-${i}`,
          'aria-controls': 'stk-panel', 'aria-selected': String(i === setIdx), tabindex: i === setIdx ? '0' : '-1',
        },
        art ? stickerImg({ type: 'catalog', key: art.key }, 26, { alt: '', eager: true }) : mysteryArt(26),
        h('span', { class: 'stk-tab__t' }, set.name || `${i + 1}번 묶음`));
        t.addEventListener('click', () => selectSet(i));
        t.addEventListener('keydown', (e) => {
          let j = null;
          if (e.key === 'ArrowRight') j = (i + 1) % sets.length;
          else if (e.key === 'ArrowLeft') j = (i - 1 + sets.length) % sets.length;
          else if (e.key === 'Home') j = 0;
          else if (e.key === 'End') j = sets.length - 1;
          if (j === null) return;
          e.preventDefault();
          selectSet(j);
          const nb = tablist.children[j];
          if (nb) nb.focus();
        });
        return t;
      });
      append(tablist, tabButtons);
      panel.setAttribute('aria-labelledby', `stk-tab-${setIdx}`);
      albumCard.append(tablist, panel);
      drawSet(a, sets[setIdx]);
    }

    function albumNote(a, tier) {
      if (a.status === 'locked') {
        return h('p', { class: 'alb-note is-locked' }, icon('lock', 20),
          h('span', null, a.lockHint || '앞의 판을 다 모으면 열려', tier ? ' 반짝이 테두리가 생긴 스티커들이 기다리고 있어!' : ''));
      }
      if (a.status === 'offseason') {
        const from = a.window && a.window.from ? monthDayKo(a.window.from) : '';
        return h('p', { class: 'alb-note is-season' }, icon('calendar', 20),
          h('span', null, from ? `지금은 시즌이 아니야. ${from}부터 다시 모을 수 있어. ` : '지금은 시즌이 아니야. ', '모은 스티커는 언제든 붙일 수 있어!'));
      }
      if (a.kind === 'seasonal' && isInSeason(a)) {
        return h('p', { class: 'alb-note is-season' }, icon('calendar', 20),
          h('span', null, a.status === 'done'
            ? '이번 시즌 스티커를 다 모았어! 모은 스티커는 언제든 붙일 수 있어.'
            : `${monthDayKo(a.window.endsOn)}까지만 나오는 계절 스티커야. 미션을 하면 가끔 나와!`));
      }
      if (a.status === 'done') {
        return h('p', { class: 'alb-note' }, h('img', { src: 'assets/img/crown.png', alt: '', width: 22, height: 22 }),
          h('span', null, `${albumTotal(a)}개를 다 모았어! 정말 대단해!`));
      }
      if (tier) {
        return h('p', { class: 'alb-note is-glitter' }, h('img', { src: 'assets/img/sparkles.png', alt: '', width: 22, height: 22 }),
          h('span', null, '반짝 판은 지금까지 모은 판을 반짝이 테두리로 다시 모으는 거야!'));
      }
      return null;
    }

    function selectSet(i) {
      if (i === setIdx) return;
      setIdx = i;
      writeSession(TAB_KEY, String(i));
      [...tablist.children].forEach((b, j) => {
        b.setAttribute('aria-selected', String(j === i));
        b.tabIndex = j === i ? 0 : -1;
      });
      panel.setAttribute('aria-labelledby', `stk-tab-${i}`);
      const a = selectedAlbum();
      if (a) drawSet(a, a.sets[i]);
    }

    function drawSet(a, set) {
      clear(panel);
      const list = (set && Array.isArray(set.stickers)) ? set.stickers : [];
      const grid = h('div', { class: 'stk-grid' });
      let lockedRare = false;
      let slot = 0;
      for (const s of list) {
        if (!s || typeof s.key !== 'string') continue;
        slot++;
        const ref = { type: 'catalog', key: s.key };
        const name = s.name || '스티커';
        const count = Math.max(0, Math.trunc(num(s.count)));
        if (s.owned) {
          const t = h('button', {
            type: 'button', class: ['stk-tile', s.rare && 'is-rare'],
            'aria-label': `${name}${count > 1 ? `, ${count}개` : ''}${s.rare ? ', 희귀 스티커' : ''}`,
          },
          stickerImg(ref, 56, { alt: '' }),
          count > 1 ? h('span', { class: 'stk-qty', 'aria-hidden': 'true' }, `×${count}`) : null);
          t.addEventListener('click', () => openStickerDetail(s, a, set));
          grid.append(t);
        } else {
          // v1.1.1 mystery slot: no picture, no name, not even the image URL in the DOM — the surprise is
          // kept until she gets it. Tapping only says how stickers come.
          if (s.rare) lockedRare = true;
          const t = h('button', {
            type: 'button',
            class: ['stk-tile', 'is-locked', 'is-mystery', `stk-mystery--${(slot - 1) % 4}`, s.rare && 'is-rare'],
            'aria-label': s.rare ? '아직 못 받은 특별한 스티커' : '아직 못 받은 스티커',
          },
          h('span', { class: 'stk-mystery__bubble', 'aria-hidden': 'true' }, h('span', { class: 'stk-mystery__q' }, '?')),
          h('span', { class: 'stk-mystery__spark', 'aria-hidden': 'true' }, icon('sparkle', s.rare ? 18 : 14, { strokeWidth: 2.4 })),
          h('span', { class: 'stk-mystery__no', 'aria-hidden': 'true' }, String(slot)));
          t.addEventListener('click', () => mysteryTapped(t, a, s.rare));
          grid.append(t);
        }
      }
      const ownedN = list.filter((s) => s && s.owned).length;
      append(panel,
        h('p', { class: 'muted small' }, `${set && set.name ? set.name : '스티커'} ${ownedN} / ${list.length}`),
        grid,
        lockedRare && a.status !== 'locked' ? h('p', { class: 'stk-hint' },
          h('img', { src: 'assets/img/sparkles.png', alt: '' }), '희귀 스티커는 목표를 이루거나, 나머지를 다 모으면 받을 수 있어') : null,
      );
    }

    function mysteryTapped(tile, a, rare) {
      tile.classList.remove('is-nudge');
      void tile.offsetWidth; // restart the wiggle
      tile.classList.add('is-nudge');
      // Why it can't come yet comes first (locked album, season over) — also for a rare slot (review-v111 L1).
      let text = '아직 못 받은 스티커야. 미션을 하면 받을 수 있어!';
      if (a.status === 'locked') text = '아직 못 받은 스티커야. 앞의 판을 다 모으면 받을 수 있어!';
      else if (a.status === 'offseason' && a.window && a.window.from) text = `아직 못 받은 스티커야. ${monthDayKo(a.window.from)}부터 미션을 하면 받을 수 있어!`;
      else if (rare) text = '특별한 날에 받을 수 있는 스티커야!';
      ctx.toast(text);
    }

    function drawCustom() {
      clear(customCard);
      const customs = store.getCustomStickers();
      const grid = h('div', { class: 'stk-grid' });
      if (!editMode) {
        const make = h('button', { type: 'button', class: 'stk-tile stk-make', 'aria-label': '새 스티커 만들기' },
          h('span', { class: 'stk-make__plus' }, icon('plus', 22)), '만들기');
        make.addEventListener('click', () => fileInput.click());
        grid.append(make);
      }
      customs.forEach((c, i) => {
        const ref = { type: 'custom', id: c.id };
        const t = h('button', {
          type: 'button', class: ['stk-tile', editMode && 'is-editing'],
          'aria-label': editMode ? `내가 만든 스티커 ${i + 1} 지우기` : `내가 만든 스티커 ${i + 1}`,
          dataset: { id: c.id },
        },
        stickerImg(ref, 56, { alt: '' }),
        editMode ? h('span', { class: 'stk-del', 'aria-hidden': 'true' }, icon('close', 16, { strokeWidth: 3 })) : null);
        if (editMode) t.addEventListener('click', guard(() => deleteCustom(c.id), t));
        else t.addEventListener('click', () => openCustomDetail(c));
        grid.append(t);
      });

      const head = h('div', { class: 'row-between' },
        h('p', { class: 'muted small' }, customs.length ? `내가 만든 스티커 ${customs.length}개` : '사진이나 그림으로 나만의 스티커를 만들어봐!'),
        customs.length ? (() => {
          const b = button(editMode ? '다 했어' : '지우기', {
            variant: editMode ? 'primary' : 'ghost', size: 'sm', icon: editMode ? 'check' : 'trash',
            onClick: () => { editMode = !editMode; drawCustom(); focusEditToggle(); },
          });
          b.setAttribute('aria-pressed', String(editMode));
          b.classList.add('stk-edit-toggle');
          return b;
        })() : null,
      );
      customCard.append(head, grid,
        editMode
          ? h('p', { class: 'stk-hint' }, icon('info', 20), '지울 스티커를 눌러줘. 그 스티커를 붙인 기록이랑 꾸미기 페이지에서도 사라져.')
          : h('p', { class: 'stk-hint' }, h('img', { src: 'assets/img/sparkles.png', alt: '' }), '흰 종이에 그린 그림을 찍으면 배경이 깔끔하게 지워져!'));
    }

    function focusEditToggle() {
      const b = customCard.querySelector('.stk-edit-toggle');
      if (b) b.focus();
    }

    function drawBadges() {
      clear(badgeGrid);
      for (const b of store.getBadges()) {
        const p = b.progress || { value: 0, target: 1 };
        const sub = b.earned
          ? h('span', { class: 'stk-badge__sub is-earned' }, '받았어!')
          : h('span', { class: 'stk-badge__sub' }, `${Math.min(p.value, p.target)}/${p.target}`);
        const t = h('button', {
          type: 'button', class: ['stk-badge', !b.earned && 'is-locked'],
          'aria-label': b.earned ? `${b.name} 배지, 받았어` : `${b.name} 배지, ${p.value}/${p.target}`,
        }, badgeMedal(b, { size: 56, locked: !b.earned }), h('span', { class: 'stk-badge__name' }, b.name), sub);
        t.querySelector('.medal').removeAttribute('role');
        t.querySelector('.medal').setAttribute('aria-hidden', 'true');
        t.addEventListener('click', () => openBadgeDetail(b));
        badgeGrid.append(t);
      }
    }

    function drawAll() {
      if (disposed) return;
      const cur = loadAlbums();
      drawSpeech(cur);
      drawStrip();
      drawAlbum();
      drawCustom();
      drawBadges();
      firstDraw = false;
    }

    // ---------- detail sheets ----------
    function decorateButton(s) {
      return button(`${monthNum(thisMonth)}월 꾸미기에 붙이러 가기`, {
        variant: 'soft', block: true, icon: 'palette',
        onClick: () => { s.close(); ctx.navigate(`/decorate?m=${thisMonth}`); },
      });
    }

    function openStickerDetail(s, a, set) {
      let firstAt = null;
      try { const o = store.getOwnedStickers().find((x) => x.key === s.key); firstAt = o ? o.firstAt : null; } catch { /* ignore */ }
      const first = firstAt ? formatDateKo(dateKeyOfISO(firstAt)) : '';
      const count = Math.max(0, Math.trunc(num(s.count)));
      const img = stickerImg({ type: 'catalog', key: s.key }, 128, { alt: '', eager: true });
      const tierCls = [...img.classList].find((k) => k.startsWith('glitter--'));
      const tier = tierCls ? tierCls.slice(9) : null;
      ctx.sheet({
        title: '내 스티커',
        content: (api) => h('div', { class: 'stk-detail' },
          h('div', { class: ['stk-detail__art', s.rare && 'is-rare'] }, img, tier ? glitterSparkles(tier) : null),
          h('h3', { class: 'stk-detail__name' }, s.name || '스티커'),
          h('div', { class: 'row wrap' },
            pill(albumLabel(a), 'var(--c-mollang-bg)'),
            set && set.name ? pill(set.name, '#F6F1FE') : null,
            count ? pill(`${count}개 모았어`, '#FFF1B8') : null,
            s.rare ? h('span', { class: 'pill pill--rare' }, '희귀') : null),
          first ? h('p', { class: 'muted small' }, `처음 받은 날: ${first}`) : null,
          decorateButton(api),
        ),
      });
    }

    function openCustomDetail(c) {
      const made = c.createdAt ? formatDateKo(dateKeyOfISO(c.createdAt)) : '';
      ctx.sheet({
        title: '내가 만든 스티커',
        content: (api) => h('div', { class: 'stk-detail' },
          h('div', { class: 'stk-detail__art' }, stickerImg({ type: 'custom', id: c.id }, 128, { alt: '내가 만든 스티커', eager: true })),
          made ? h('p', { class: 'muted small' }, `만든 날: ${made}`) : null,
          decorateButton(api),
        ),
      });
    }

    function openBadgeDetail(b) {
      const earnedDay = b.earnedAt ? formatDateKo(dateKeyOfISO(b.earnedAt)) : '';
      const p = b.progress || { value: 0, target: 1 };
      const ratio = p.target ? Math.min(1, p.value / p.target) : 0;
      ctx.sheet({
        title: '배지',
        content: h('div', { class: 'stk-detail' },
          badgeMedal(b, { size: 120, locked: !b.earned }),
          h('h3', { class: 'stk-detail__name' }, b.name),
          h('p', null, b.description || ''),
          b.earned
            ? h('p', { class: 'muted small' }, earnedDay ? `${earnedDay}에 받았어!` : '받았어!')
            : h('div', { class: 'stack-sm', style: { width: '100%' } },
              progressBar(ratio, { label: `${b.name}까지 ${p.value}/${p.target}` }),
              h('p', { class: 'muted small' }, `지금 ${p.value} / ${p.target} · 조금씩 하면 금방이야!`)),
        ),
      });
    }

    // ---------- custom sticker: delete ----------
    async function deleteCustom(id) {
      const ok = await ctx.confirm({
        title: '이 스티커를 지울까?',
        message: '지우면 이 스티커를 붙인 기록이랑 꾸미기 페이지에서도 사라져. 되돌릴 수 없어.',
        okLabel: '지우기', danger: true, characterId: 'mollang',
      });
      if (!ok) return;
      await store.deleteCustomSticker(id);
      ctx.toast('스티커를 지웠어', { type: 'success' });
      if (!store.getCustomStickers().length) { editMode = false; drawCustom(); }
    }

    // ---------- custom sticker: make ----------
    async function openMaker(file) {
      let src;
      try {
        src = await loadImageFile(file);
      } catch (err) {
        showError(err);
        return;
      }
      if (disposed) { releaseImage(src); return; }

      let removeWhite = true;
      let blob = null;
      let previewUrl = null;
      let seq = 0;
      let busy = false;

      const previewImg = h('img', { alt: '만들 스티커 미리보기', hidden: true });
      const wait = h('span', { class: 'stk-preview__wait' }, '만드는 중…');
      const preview = h('div', { class: 'stk-preview', 'aria-live': 'polite' }, previewImg, wait);
      const toggle = h('input', { type: 'checkbox', role: 'switch', checked: true });
      const addBtn = button('스티커로 만들기', {
        variant: 'primary', size: 'lg', block: true, icon: 'sparkle', disabled: true,
        onClick: async () => {
          if (!blob || busy) return;
          await store.addCustomSticker(blob);
          play('pop');
          api.close();
          ctx.toast('새 스티커를 만들었어!', { type: 'success' });
        },
      });

      function setPreview(b) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = b ? URL.createObjectURL(b) : null;
        if (previewUrl) { previewImg.src = previewUrl; previewImg.hidden = false; } else { previewImg.hidden = true; }
      }

      async function run() {
        const my = ++seq;
        busy = true;
        addBtn.disabled = true;
        preview.classList.add('is-busy');
        wait.textContent = '만드는 중…';
        wait.hidden = !previewImg.hidden;
        try {
          const out = await processImage(src, { maxSize: 256, removeWhite, cropToContent: true });
          if (my !== seq || closed) return;
          blob = out;
          setPreview(out);
        } catch (err) {
          if (my !== seq || closed) return;
          blob = null;
          setPreview(null);
          showError(err);
          // Keep the reason in the sheet too (the toast goes away), e.g. an all-white picture.
          wait.textContent = isStoreError(err) ? err.message : '그림을 만들 수 없어. 다른 그림을 골라줘.';
        } finally {
          if (my === seq && !closed) {
            busy = false;
            preview.classList.remove('is-busy');
            wait.hidden = !!blob;
            addBtn.disabled = !blob;
          }
        }
      }

      let closed = false;
      function release() {
        if (closed) return;
        closed = true;
        seq++;
        releaseImage(src);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = null;
        cleanups.delete(release);
      }
      cleanups.add(release);

      toggle.addEventListener('change', () => { removeWhite = toggle.checked; run(); });

      const api = ctx.sheet({
        title: '스티커 만들기',
        onClose: release,
        content: h('div', { class: 'stk-maker' },
          preview,
          h('label', { class: 'switch' },
            h('span', null, h('span', { style: { display: 'block' } }, '흰 종이 배경 지우기'),
              h('span', { class: 'field__hint' }, '흰 바탕을 투명하게 만들어줘')),
            toggle, h('span', { class: 'switch__track' })),
          addBtn,
          button('다른 그림 고르기', {
            variant: 'ghost', block: true, icon: 'image',
            onClick: () => { api.close(); fileInput.click(); },
          }),
        ),
      });
      run();
    }

    // ---------- lifecycle ----------
    drawAll();
    ctx.onStoreChange(drawAll);
    // Seasons start and end at midnight (e.g. Christmas ends after Jan 31): redraw when the day changes.
    if (typeof ctx.onDayChange === 'function') ctx.onDayChange(drawAll);

    return () => {
      disposed = true;
      for (const fn of [...cleanups]) { try { fn(); } catch { /* ignore */ } }
      cleanups.clear();
    };
  },
};
