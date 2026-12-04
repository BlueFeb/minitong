// stickers.js — 몰랑의 스티커북: collected stickers by set, 내가 만든 스티커 (make / delete),
// 배지 진열장, and a link to this month's decorate page.  Owner: screens-D.

import { h, clear, append, formatDateKo } from '../ui/dom.js';
import {
  speech, card, button, pill, icon, stickerImg, badgeMedal, progressBar, guard, showError, isStoreError,
} from '../ui/components.js';
import { play } from '../ui/sound.js';
import { store } from '../core/store.js';
import { STICKER_SETS } from '../core/catalog.js';
import { dateKeyOfISO, monthKey } from '../core/dates.js';
import { loadImageFile, processImage, releaseImage } from '../core/images.js';

const TAB_KEY = 'minitong:stickers-tab';
const CUSTOM_TAB = 'custom';
const TABS = [...STICKER_SETS.map((s) => ({ key: s.key, name: s.name })), { key: CUSTOM_TAB, name: '내가 만든' }];
const SET_ART = { dessert: 'cupcake', gem: 'gem', sky: 'star', custom: 'sparkheart' };

// Screen-local styles (static text only). Shared CSS belongs to the shell; see docs/REQUESTS.md.
const STYLE_ID = 'screen-style-stickers';
const CSS = `
.stk-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.stk-count { display: flex; align-items: center; gap: 14px; }
.stk-count__img { width: 58px; height: 58px; flex: none; filter: drop-shadow(0 4px 6px rgba(91,63,160,.18)); }
.stk-count__num { font-family: var(--font-title); font-size: 30px; line-height: 1.1; }
.stk-count__num small { font-size: 20px; color: var(--text-soft); }
.stk-tabs { padding-top: 4px; }
.stk-tab { gap: 4px; padding: 8px 14px 8px 8px; }
.stk-tab img { width: 26px; height: 26px; }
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
.stk-tile.is-locked { background: rgba(255,255,255,.5); box-shadow: none; border: 2px dashed var(--line-strong); }
.stk-tile.is-rare {
  border: 3px solid transparent;
  background: linear-gradient(#fff, #fff) padding-box, linear-gradient(135deg, #FFE58A, #FFC6D9 45%, #CDB8F5) border-box;
  box-shadow: 0 0 0 1px rgba(255, 217, 120, .25), var(--shadow-sm);
}
.stk-tile.is-rare.is-locked {
  background: linear-gradient(rgba(255,255,255,.75), rgba(255,255,255,.75)) padding-box, linear-gradient(135deg, #FFE9A8, #FFD6E4 45%, #E1D3FA) border-box;
  box-shadow: none;
}
.stk-spark { position: absolute; top: -7px; right: -6px; width: 22px; height: 22px; pointer-events: none; animation: stk-twinkle 2.4s ease-in-out infinite; }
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
  width: 168px; height: 168px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(circle at 50% 40%, #FBF8FF 0, var(--c-mollang-bg) 75%);
  box-shadow: inset 0 0 0 6px #fff, var(--shadow-sm);
}
.stk-detail__art.is-rare { background: radial-gradient(circle at 50% 40%, #FFFBEA 0, #FFE6A8 60%, #FFD3E2 100%); }
.stk-detail__art .sticker-img { width: 128px; height: 128px; animation: stk-pop .5s var(--ease-bounce) both; }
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
.stk-deco { display: flex; align-items: center; gap: 12px; }
.stk-deco img { width: 54px; height: 54px; flex: none; }
@media (prefers-reduced-motion: reduce) { .stk-spark, .stk-tile.is-editing { animation: none; } }
`;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  document.head.append(h('style', { id: STYLE_ID }, CSS));
}

function readTab() {
  try {
    const v = sessionStorage.getItem(TAB_KEY);
    if (TABS.some((t) => t.key === v)) return v;
  } catch { /* storage blocked */ }
  return TABS[0].key;
}

function writeTab(key) {
  try { sessionStorage.setItem(TAB_KEY, key); } catch { /* storage blocked */ }
}

function monthNum(m) {
  return Number(m.slice(5, 7));
}

export default {
  id: 'stickers',
  tab: 'home',
  render(root, ctx) {
    ensureStyle();

    let activeTab = readTab();
    let editMode = false;
    let disposed = false;
    const cleanups = new Set(); // functions to run on leave (open maker sheet etc.)

    const thisMonth = monthKey(store.todayKey());

    // ---------- static frame ----------
    const sp = speech('mollang', '');
    const countNum = h('p', { class: 'stk-count__num' });
    const countBar = progressBar(0, { label: '모은 스티커' });
    const countCard = card({ class: 'stack' },
      h('div', { class: 'stk-count' },
        h('img', { class: 'stk-count__img', src: 'assets/img/heartribbon.png', alt: '', width: 58, height: 58 }),
        h('div', { class: 'grow' }, h('p', { class: 'muted small' }, '모은 스티커'), countNum),
      ),
      countBar,
      button(`${monthNum(thisMonth)}월 꾸미기 페이지`, {
        variant: 'soft', block: true, icon: 'palette', iconRight: 'chevron-right',
        href: `#/decorate?m=${thisMonth}`,
      }),
    );

    const tabButtons = TABS.map((t) => h('button', {
      type: 'button', role: 'tab', class: 'chip stk-tab', id: `stk-tab-${t.key}`,
      'aria-controls': 'stk-panel', dataset: { tab: t.key },
    }, h('img', { src: `assets/img/${SET_ART[t.key]}.png`, alt: '', width: 26, height: 26 }), t.name));
    const tablist = h('div', { class: 'chips stk-tabs', role: 'tablist', 'aria-label': '스티커 묶음' }, tabButtons);
    const panel = h('div', { class: 'stk-panel', role: 'tabpanel', id: 'stk-panel', tabindex: '0' });

    tabButtons.forEach((b, i) => {
      b.addEventListener('click', () => selectTab(TABS[i].key));
      b.addEventListener('keydown', (e) => {
        let j = null;
        if (e.key === 'ArrowRight') j = (i + 1) % TABS.length;
        else if (e.key === 'ArrowLeft') j = (i - 1 + TABS.length) % TABS.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = TABS.length - 1;
        if (j === null) return;
        e.preventDefault();
        selectTab(TABS[j].key);
        tabButtons[j].focus();
      });
    });

    const badgeGrid = h('div', { class: 'stk-badges' });

    root.append(
      h('div', { class: 'stk-head' }, h('h1', { class: 'title' }, '스티커북')),
      sp,
      countCard,
      h('h2', { class: 'section-title' }, '스티커 모음'),
      tablist,
      panel,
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

    // ---------- drawing ----------
    function drawHeader() {
      const catalog = store.getStickerCatalog();
      const owned = catalog.filter((s) => s.owned).length;
      const total = catalog.length;
      clear(countNum).append(`${owned} `, h('small', null, `/ ${total}`));
      countBar.setValue(total ? owned / total : 0);
      countBar.setAttribute('aria-label', `모은 스티커 ${owned}개 / ${total}개`);
      let text;
      if (owned === 0) text = '미션을 하면 스티커를 받을 수 있어! 같이 모아볼까?';
      else if (owned >= total) text = `우와, ${total}개 다 모았어! 진짜 대단하다!`;
      else text = `벌써 ${owned}개나 모았네! 반짝반짝 예쁘다~`;
      sp.setText(text);
    }

    function selectTab(key) {
      if (key === activeTab) return;
      activeTab = key;
      editMode = false;
      writeTab(key);
      drawPanel();
    }

    function drawPanel() {
      tabButtons.forEach((b, i) => {
        const on = TABS[i].key === activeTab;
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      panel.setAttribute('aria-labelledby', `stk-tab-${activeTab}`);
      clear(panel);
      if (activeTab === CUSTOM_TAB) drawCustom();
      else drawSet(activeTab);
    }

    function drawSet(setKey) {
      const list = store.getStickerCatalog().filter((s) => s.set === setKey);
      const grid = h('div', { class: 'stk-grid' });
      let lockedRare = false;
      for (const s of list) {
        const ref = { type: 'catalog', key: s.key };
        if (s.owned) {
          const t = h('button', {
            type: 'button', class: ['stk-tile', s.rare && 'is-rare'],
            'aria-label': `${s.name}${s.count > 1 ? `, ${s.count}개` : ''}${s.rare ? ', 희귀 스티커' : ''}`,
          },
          stickerImg(ref, 56, { alt: '' }),
          s.count > 1 ? h('span', { class: 'stk-qty', 'aria-hidden': 'true' }, `×${s.count}`) : null);
          t.addEventListener('click', () => openStickerDetail(s));
          grid.append(t);
        } else {
          if (s.rare) lockedRare = true;
          grid.append(h('div', {
            class: ['stk-tile', 'is-locked', s.rare && 'is-rare'], role: 'img',
            'aria-label': s.rare ? '아직 못 모은 희귀 스티커. 특별한 날에 받을 수 있어' : '아직 못 모은 스티커',
          },
          stickerImg(ref, 56, { locked: true, alt: '' }),
          s.rare ? h('img', { class: 'stk-spark', src: 'assets/img/sparkles.png', alt: '', width: 22, height: 22 }) : null));
        }
      }
      const ownedN = list.filter((s) => s.owned).length;
      append(panel,
        h('p', { class: 'muted small' }, `${TABS.find((t) => t.key === setKey).name} ${ownedN} / ${list.length}`),
        grid,
        lockedRare ? h('p', { class: 'stk-hint' },
          h('img', { src: 'assets/img/sparkles.png', alt: '' }), '반짝이 테두리 스티커는 특별한 날에 받을 수 있어') : null,
      );
    }

    function drawCustom() {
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
            onClick: () => { editMode = !editMode; drawPanel(); focusEditToggle(); },
          });
          b.setAttribute('aria-pressed', String(editMode));
          b.classList.add('stk-edit-toggle');
          return b;
        })() : null,
      );
      panel.append(head, grid,
        editMode
          ? h('p', { class: 'stk-hint' }, icon('info', 20), '지울 스티커를 눌러줘. 그 스티커를 붙인 기록이랑 꾸미기 페이지에서도 사라져.')
          : h('p', { class: 'stk-hint' }, h('img', { src: 'assets/img/sparkles.png', alt: '' }), '흰 종이에 그린 그림을 찍으면 배경이 깔끔하게 지워져!'));
    }

    function focusEditToggle() {
      const b = panel.querySelector('.stk-edit-toggle');
      if (b) b.focus();
    }

    function drawBadges() {
      clear(badgeGrid);
      for (const b of store.getBadges()) {
        const sub = b.earned
          ? h('span', { class: 'stk-badge__sub is-earned' }, '받았어!')
          : h('span', { class: 'stk-badge__sub' }, `${Math.min(b.progress.value, b.progress.target)}/${b.progress.target}`);
        const t = h('button', {
          type: 'button', class: ['stk-badge', !b.earned && 'is-locked'],
          'aria-label': b.earned ? `${b.name} 배지, 받았어` : `${b.name} 배지, ${b.progress.value}/${b.progress.target}`,
        }, badgeMedal(b, { size: 56, locked: !b.earned }), h('span', { class: 'stk-badge__name' }, b.name), sub);
        t.querySelector('.medal').removeAttribute('role');
        t.querySelector('.medal').setAttribute('aria-hidden', 'true');
        t.addEventListener('click', () => openBadgeDetail(b));
        badgeGrid.append(t);
      }
    }

    function drawAll() {
      if (disposed) return;
      drawHeader();
      drawPanel();
      drawBadges();
    }

    // ---------- detail sheets ----------
    function decorateButton(s) {
      return button(`${monthNum(thisMonth)}월 꾸미기에 붙이러 가기`, {
        variant: 'soft', block: true, icon: 'palette',
        onClick: () => { s.close(); ctx.navigate(`/decorate?m=${thisMonth}`); },
      });
    }

    function openStickerDetail(s) {
      const setName = (STICKER_SETS.find((x) => x.key === s.set) || {}).name || '';
      const first = s.firstAt ? formatDateKo(dateKeyOfISO(s.firstAt)) : '';
      ctx.sheet({
        title: '내 스티커',
        content: (api) => h('div', { class: 'stk-detail' },
          h('div', { class: ['stk-detail__art', s.rare && 'is-rare'] }, stickerImg({ type: 'catalog', key: s.key }, 128, { alt: '' })),
          h('h3', { class: 'stk-detail__name' }, s.name),
          h('div', { class: 'row wrap' },
            pill(setName, 'var(--c-mollang-bg)'),
            pill(`${s.count}개 모았어`, '#FFF1B8'),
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
          h('div', { class: 'stk-detail__art' }, stickerImg({ type: 'custom', id: c.id }, 128, { alt: '내가 만든 스티커' })),
          made ? h('p', { class: 'muted small' }, `만든 날: ${made}`) : null,
          decorateButton(api),
        ),
      });
    }

    function openBadgeDetail(b) {
      const earnedDay = b.earnedAt ? formatDateKo(dateKeyOfISO(b.earnedAt)) : '';
      const ratio = b.progress.target ? Math.min(1, b.progress.value / b.progress.target) : 0;
      ctx.sheet({
        title: '배지',
        content: h('div', { class: 'stk-detail' },
          badgeMedal(b, { size: 120, locked: !b.earned }),
          h('h3', { class: 'stk-detail__name' }, b.name),
          h('p', null, b.description || ''),
          b.earned
            ? h('p', { class: 'muted small' }, earnedDay ? `${earnedDay}에 받았어!` : '받았어!')
            : h('div', { class: 'stack-sm', style: { width: '100%' } },
              progressBar(ratio, { label: `${b.name}까지 ${b.progress.value}/${b.progress.target}` }),
              h('p', { class: 'muted small' }, `지금 ${b.progress.value} / ${b.progress.target} · 조금씩 하면 금방이야!`)),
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
      if (!store.getCustomStickers().length) { editMode = false; drawPanel(); }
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

    return () => {
      disposed = true;
      for (const fn of [...cleanups]) { try { fn(); } catch { /* ignore */ } }
      cleanups.clear();
    };
  },
};
