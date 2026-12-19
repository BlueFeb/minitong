// savings.js — 도토리 저금통 (screens-C).
// Jar total + free-jar money with an acorn jar picture (1 acorn = 500원), 넣기/꺼내기 sheets,
// up to 3 goals (10 acorn slots, 넣기/꺼내기, 샀어요!, edit/delete), the goal editor sheet,
// the auto-save switch (settings.autoSavePercent 0/10), and goals bought so far.

import { h, svg, clear, wrapNum, formatWon, formatDateKo } from '../ui/dom.js';
import {
  speech, card, pill, button, iconButton, amountInput, stickerImg, emptyState, icon, guard,
  stickerPicker, ownedStickerGroups,
} from '../ui/components.js';
import { play } from '../ui/sound.js';
import { store } from '../core/store.js';
import { daysBetween, dateKeyOfISO } from '../core/dates.js';
import { LIMITS, GOAL_IMAGES } from '../core/catalog.js';

const ACORN_WON = 500;
const MAX_ACORNS = 30;
const SLOTS = 10;

const STYLE_ID = 'screen-style-savings';
const CSS = `
.s-jar { display: flex; align-items: center; gap: 14px; }
.s-jar__pic { position: relative; flex: none; width: 132px; }
.s-jar__pic svg { display: block; width: 100%; height: auto; }
.s-jar__more { position: absolute; top: 0; left: 50%; transform: translateX(-50%); padding: 2px 10px; border-radius: 999px;
  background: #fff; box-shadow: var(--shadow-sm); font-family: var(--font-title); font-size: 16px; color: #8A5A2B; white-space: nowrap; }
.s-jar__info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.s-jar__total { font-family: var(--font-title); font-size: 32px; line-height: 1.15; color: var(--c-dotori-text); font-variant-numeric: tabular-nums; overflow-wrap: normal; }
.s-jar__total.is-long { font-size: 26px; }
.s-jar__line { display: flex; flex-wrap: wrap; justify-content: space-between; column-gap: 6px; font-size: 15px; color: var(--text-soft); }
.s-jar__line > span { white-space: nowrap; }
.s-jar__line b { margin-left: auto; }
.s-jar__line b { font-family: var(--font-title); font-weight: 400; color: var(--text); white-space: nowrap; }
.s-jar__btns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
.s-acorn-hint { font-size: 14px; color: var(--text-soft); text-align: center; }
.s-goal { display: flex; flex-direction: column; gap: 12px; }
.s-goal.is-achieved { background: linear-gradient(170deg, #F2FFF8 0%, #fff 60%); box-shadow: inset 0 0 0 3px #A8E6CF, var(--shadow); }
.s-goal__top { display: flex; align-items: center; gap: 12px; min-width: 0; }
.s-goal__pic { width: 64px; height: 64px; flex: none; border-radius: 20px; background: var(--c-dotori-bg); display: inline-flex; align-items: center; justify-content: center; }
.s-goal__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.s-goal__name { font-family: var(--font-title); font-size: 20px; line-height: 1.3; overflow-wrap: anywhere; }
.s-goal__meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.s-slots { display: grid; grid-template-columns: repeat(${SLOTS}, minmax(0, 1fr)); gap: 3px; padding: 8px 8px; border-radius: 16px; background: #F4FBF7; }
.s-slots svg { width: 100%; max-width: 28px; height: auto; margin: 0 auto; display: block; }
.s-goal__nums { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.s-goal__saved { font-family: var(--font-title); font-size: 22px; color: var(--c-dotori-text); }
.s-goal__btns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
.s-goal__btns--done { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); }
.s-icons {
  max-height: 268px; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
  padding: 0 8px 4px; border-radius: 16px; box-shadow: inset 0 0 0 2px var(--line); --spk-bg: #fff;
}
.s-icons .spk-head { padding-top: 8px; }
.s-icons .spk-tile.s-icon-opt { background: #F4FBF7; }
.s-icons .spk-tile.s-icon-opt[aria-pressed="true"] { background: var(--c-dotori-bg); border-color: #2F8A68; box-shadow: inset 0 0 0 1px #2F8A68; }
.s-icon-label { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.s-icon-now { display: inline-flex; align-items: center; gap: 6px; font-size: 15px; color: var(--text-soft); }
.s-sheet-max { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 10px 14px; border-radius: 16px; background: var(--c-dotori-bg); }
.s-sheet-max b { font-family: var(--font-title); font-weight: 400; font-size: 19px; color: var(--c-dotori-text); white-space: nowrap; }
.s-fill-row { display: flex; gap: 8px; flex-wrap: wrap; }
.s-date-row { display: flex; gap: 8px; align-items: center; }
.s-date-row .input { flex: 1; min-width: 0; }
.s-bought .list-row__icon { background: var(--c-dotori-bg); }
`;
function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  document.head.append(h('style', { id: STYLE_ID }, CSS));
}

// ------------------------------------------------------------------ acorn art
// The design's acorn: tan body + darker brown cap with a little stem. 24×24 grid.
function acornParts() {
  return [
    svg('path', { d: 'M4.8 11.5C4.8 18.5 8 22.6 12 23.2C16 22.6 19.2 18.5 19.2 11.5Z', fill: '#D9A066', stroke: '#B57B42', 'stroke-width': 0.8 }),
    svg('ellipse', { cx: 8.7, cy: 15.6, rx: 1.4, ry: 2.7, fill: '#FFFFFF', opacity: 0.45 }),
    svg('path', { d: 'M3.2 12C3.2 6.6 7.3 4.4 12 4.4C16.7 4.4 20.8 6.6 20.8 12C15 13.6 9 13.6 3.2 12Z', fill: '#8B5A2B' }),
    svg('path', { d: 'M6.6 8.8h.01M10 7.3h.01M14 7.3h.01M17.4 8.8h.01M8.3 10.7h.01M12 10.3h.01M15.7 10.7h.01', stroke: '#A8743F', 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
    svg('path', { d: 'M12 4.6Q12.4 2.2 14.6 1.4', stroke: '#6E4520', 'stroke-width': 1.8, fill: 'none', 'stroke-linecap': 'round' }),
  ];
}

function acornIcon(filled) {
  return svg('svg', { viewBox: '0 0 24 24', width: 26, height: 26, 'aria-hidden': 'true', focusable: 'false' },
    filled
      ? acornParts()
      : [
        svg('path', { d: 'M4.8 11.5C4.8 18.5 8 22.6 12 23.2C16 22.6 19.2 18.5 19.2 11.5Z', fill: '#FFFFFF', stroke: '#B9D9CA', 'stroke-width': 1.3, 'stroke-dasharray': '2.4 2' }),
        svg('path', { d: 'M3.2 12C3.2 6.6 7.3 4.4 12 4.4C16.7 4.4 20.8 6.6 20.8 12C15 13.6 9 13.6 3.2 12Z', fill: '#EAF5EF', stroke: '#B9D9CA', 'stroke-width': 1.3, 'stroke-dasharray': '2.4 2' }),
      ]);
}

let clipSeq = 0;
/** Glass jar with up to 30 acorns stacked from the bottom. */
function jarPicture(amount) {
  const count = Math.floor(Math.max(0, amount) / ACORN_WON);
  const drawn = Math.min(count, MAX_ACORNS);
  const clipId = `s-jar-clip-${++clipSeq}`;
  const acorns = [];
  const size = 19;
  for (let i = 0; i < drawn; i++) {
    const row = Math.floor(i / 5);
    const col = i % 5;
    const x = 36 + col * 17.5 + (row % 2 ? 2 : 0);
    const y = 160 - row * 19.5;
    const rot = ((i * 37) % 31) - 15;
    acorns.push(svg('g', { transform: `translate(${x} ${y}) rotate(${rot} ${size / 2} ${size / 2}) scale(${size / 24})` }, acornParts()));
  }
  const body = 'M30 54Q30 38 48 38H112Q130 38 130 54V160Q130 184 106 184H54Q30 184 30 160Z';
  const pic = h('div', { class: 's-jar__pic' },
    svg('svg', { viewBox: '0 0 160 192', role: 'img', 'aria-label': `저금통에 도토리 ${count}개` },
      svg('defs', null, svg('clipPath', { id: clipId }, svg('path', { d: body }))),
      svg('ellipse', { cx: 80, cy: 186, rx: 52, ry: 5, fill: '#5BB592', opacity: 0.18 }),
      svg('path', { d: body, fill: '#F7FFFB' }),
      svg('path', { d: 'M40 62V146', stroke: '#DDF4EA', 'stroke-width': 6, 'stroke-linecap': 'round' }),
      svg('path', { d: 'M40 154v4', stroke: '#DDF4EA', 'stroke-width': 6, 'stroke-linecap': 'round' }),
      svg('path', { d: 'M121 66v22', stroke: '#DDF4EA', 'stroke-width': 4, 'stroke-linecap': 'round' }),
      svg('g', { 'clip-path': `url(#${clipId})` }, acorns),
      svg('path', { d: body, fill: 'none', stroke: '#8FD9BC', 'stroke-width': 4 }),
      svg('rect', { x: 46, y: 26, width: 68, height: 14, rx: 5, fill: '#E6F7F0', stroke: '#8FD9BC', 'stroke-width': 3 }),
      svg('rect', { x: 36, y: 6, width: 88, height: 22, rx: 8, fill: '#A8E6CF', stroke: '#5BB592', 'stroke-width': 3 }),
      svg('path', { d: 'M48 17H112', stroke: '#E8FAF2', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-dasharray': '1 7' }),
    ),
    count > drawn ? h('span', { class: 's-jar__more' }, `+${count - drawn}`) : null,
  );
  return pic;
}

function slotsRow(goal) {
  const filled = goal.achieved ? SLOTS : Math.min(SLOTS, Math.floor(goal.progress * SLOTS));
  return h('div', {
    class: 's-slots', role: 'img', 'aria-label': `도토리 ${SLOTS}칸 중 ${filled}칸 채움 (${Math.floor(goal.progress * 100)}%)`,
  }, Array.from({ length: SLOTS }, (_, i) => acornIcon(i < filled)));
}

function dueText(dueDate, today) {
  if (!dueDate) return null;
  const d = daysBetween(today, dueDate);
  if (d > 0) return `${formatDateKo(dueDate)}까지 · D-${d}`;
  if (d === 0) return '오늘이 바로 그날!';
  return `${formatDateKo(dueDate)}이 지났어`;
}

// ------------------------------------------------------------------ screen
export default {
  id: 'savings',
  tab: 'savings',
  render(root, ctx) {
    ensureStyle();

    const { celebrate } = ctx;

    const sp = speech('dotori', '');
    const body = h('div', { class: 'stack-lg' });
    root.append(h('h1', { class: 'title' }, '도토리 저금통'), sp, body);

    // ---------------------------------------------------------------- sheets
    function openMove(dir, goalId) {
      const b = store.getBalances();
      const goal = goalId ? store.getGoal(goalId) : null;
      const available = dir === 'in' ? Math.max(0, b.spendable) : (goal ? goal.saved : b.jarFree);
      const remaining = goal ? Math.max(0, goal.price - goal.saved) : 0;
      const where = goal ? `‘${goal.name}’` : '저금통';
      const title = dir === 'in' ? `${where}에 넣기` : `${where}에서 꺼내기`;

      ctx.sheet({
        title,
        content: (s) => {
          if (available <= 0) {
            return h('div', { class: 'stack' },
              emptyState({
                characterId: 'dotori',
                text: dir === 'in' ? '지금은 넣을 수 있는 돈이 없어. 용돈이 생기면 다시 와!' : '아직 꺼낼 돈이 없어.',
              }),
              button('알겠어', { variant: 'soft', block: true, onClick: () => s.close() }));
          }
          const amt = amountInput({ value: 0, max: available, label: dir === 'in' ? '넣을 돈' : '꺼낼 돈', onChange: (v) => { go.disabled = v <= 0; } });
          const fills = [];
          if (dir === 'in' && goal && remaining > 0) {
            const v = Math.min(remaining, available);
            fills.push(button(`남은 만큼 (${formatWon(v)})`, { variant: 'soft', size: 'sm', className: 's-fill-rest', onClick: () => amt.setValue(v) }));
          }
          fills.push(button(`전부 (${formatWon(available)})`, { variant: 'soft', size: 'sm', className: 's-fill-all', onClick: () => amt.setValue(available) }));
          const go = button(dir === 'in' ? '넣기' : '꺼내기', {
            variant: 'primary', size: 'lg', block: true, icon: dir === 'in' ? 'plus' : 'minus', className: 's-move-go', disabled: true,
            onClick: async () => {
              const v = amt.getValue();
              if (v <= 0) return;
              if (dir === 'in') {
                const res = await store.moveToJar(v, goal ? goal.id : null);
                s.close();
                play('coin');
                ctx.toast(`${formatWon(v)}을 넣었어! 도토리가 늘었다!`, { type: 'success' });
                await celebrate(res.rewards, { characterId: 'dotori', title: res.achieved ? '목표 금액을 다 모았어!' : null });
              } else {
                await store.moveFromJar(v, goal ? goal.id : null);
                s.close();
                ctx.toast(`${formatWon(v)}을 꺼냈어. 쓸 수 있는 돈으로 돌아갔어.`, { type: 'success' });
              }
            },
          });
          return h('div', { class: 'stack' },
            h('div', { class: 's-sheet-max' },
              h('span', null, dir === 'in' ? '쓸 수 있는 돈' : (goal ? '이 목표에 모은 돈' : '자유 저금')),
              h('b', { class: 's-max' }, formatWon(available))),
            dir === 'in' && goal && remaining > 0 ? h('p', { class: 'muted small' }, `목표까지 ${formatWon(remaining)} 남았어.`) : null,
            amt,
            h('div', { class: 's-fill-row' }, fills),
            go);
        },
      });
    }

    function openGoalEditor(goalId) {
      const goal = goalId ? store.getGoal(goalId) : null;
      const isNew = !goal;
      const today = store.todayKey();
      let iconSel = goal ? goal.icon : { type: 'image', key: 'moneybag' };
      const sameRef = (a, b) => a && b && a.type === b.type && (a.key ?? a.id) === (b.key ?? b.id);

      const nameIn = h('input', { class: 'input', id: 's-goal-name', type: 'text', maxlength: LIMITS.goalNameMax, value: goal ? goal.name : '', placeholder: '예) 곰돌이 인형', autocomplete: 'off' });
      const counter = h('span', { class: 'counter' });
      const nameErr = h('p', { class: 'field__error', 'aria-live': 'polite' });
      const count = () => { counter.textContent = `${[...nameIn.value].length}/${LIMITS.goalNameMax}`; };
      nameIn.addEventListener('input', () => { count(); nameErr.textContent = ''; });
      count();

      const priceErr = h('p', { class: 'field__error', 'aria-live': 'polite' });
      const price = amountInput({ value: goal ? goal.price : 0, max: LIMITS.goalPriceMax, label: '가격', onChange: () => { priceErr.textContent = ''; } });

      // Goal pictures: 기본 그림 + every owned sticker grouped by album (newest first) + 내가 만든.
      // (1.1.0: only owned stickers; a goal that already uses another picture keeps it, listed first.)
      const baseItems = GOAL_IMAGES.map((g) => ({ ref: { type: 'image', key: g.key }, name: g.name }));
      const groups = [{ id: 'images', title: '기본 그림', items: baseItems }, ...ownedStickerGroups({ custom: 'first' })];
      const listed = (ref) => groups.some((g) => g.items.some((it) => sameRef(it.ref, ref)));
      if (iconSel && !listed(iconSel)) {
        let name = '지금 그림';
        try { name = store.resolveSticker(iconSel).name || name; } catch { /* keep */ }
        baseItems.unshift({ ref: iconSel, name });
      }
      const iconNow = h('span', { class: 's-icon-now' });
      const showIconNow = () => {
        iconNow.replaceChildren('고른 그림', stickerImg(iconSel, 32, { alt: '', eager: true }));
      };
      showIconNow();
      const iconPicker = stickerPicker({
        groups, selected: iconSel, size: 40, label: '목표 그림', tileClass: 's-icon-opt',
        onPick: (ref) => { iconSel = ref; iconPicker.setSelected(ref); showIconNow(); },
      });

      const dateIn = h('input', { class: 'input', id: 's-goal-due', type: 'date', min: today, value: goal && goal.dueDate ? goal.dueDate : '' });
      const clearDate = button('지우기', { variant: 'ghost', size: 'sm', onClick: () => { dateIn.value = ''; } });

      ctx.sheet({
        title: isNew ? '목표 만들기' : '목표 고치기',
        onClose: () => iconPicker.dispose(),
        content: (s) => {
          const save = async () => {
            const name = nameIn.value.trim();
            const p = price.getValue();
            let bad = false;
            if (!name) { nameErr.textContent = '갖고 싶은 것의 이름을 적어줘!'; bad = true; }
            if (p < 1) { priceErr.textContent = '가격을 적어줘!'; bad = true; }
            if (bad) { if (!name) nameIn.focus(); return; }
            const data = { name, price: p, icon: iconSel, dueDate: dateIn.value || null };
            const res = isNew ? await store.addGoal(data) : await store.updateGoal(goal.id, data);
            s.close();
            ctx.toast(isNew ? '새 목표가 생겼어! 같이 모아보자!' : '목표를 고쳤어!', { type: 'success' });
            await celebrate(res.rewards, { characterId: 'dotori' });
          };
          const del = async () => {
            const cur = store.getGoal(goal.id);
            const ok = await ctx.confirm({
              title: '이 목표를 지울까?',
              message: cur && cur.saved > 0
                ? `모은 ${formatWon(cur.saved)}은 저금통(자유 저금)으로 돌아가.`
                : '아직 모은 돈은 없어. 지워도 괜찮아.',
              okLabel: '지우기', danger: true, characterId: 'dotori',
            });
            if (!ok) return;
            const { returned } = await store.deleteGoal(goal.id);
            s.close();
            ctx.toast(returned > 0 ? `${formatWon(returned)}이 저금통으로 돌아갔어.` : '목표를 지웠어.');
          };
          return h('div', { class: 'stack-lg' },
            h('div', { class: 'field' },
              h('label', { class: 'field__label', for: 's-goal-name' }, '갖고 싶은 것'),
              nameIn, h('div', { class: 'row-between' }, nameErr, counter)),
            h('div', { class: 'field' }, h('p', { class: 'field__label' }, '가격'), price, priceErr),
            h('div', { class: 'field' }, h('div', { class: 's-icon-label' }, h('p', { class: 'field__label' }, '그림 고르기'), iconNow),
              h('div', { class: 's-icons' }, iconPicker)),
            h('div', { class: 'field' },
              h('label', { class: 'field__label', for: 's-goal-due' }, '언제까지 모을까? (안 정해도 돼)'),
              h('div', { class: 's-date-row' }, dateIn, clearDate)),
            button(isNew ? '목표 만들기' : '저장하기', { variant: 'primary', size: 'lg', block: true, icon: 'check', className: 's-goal-save', onClick: save }),
            isNew ? null : button('목표 지우기', { variant: 'danger', block: true, icon: 'trash', className: 's-goal-delete', onClick: del }),
          );
        },
      });
    }

    async function purchase(goal) {
      const leftover = goal.saved - goal.price;
      const ok = await ctx.confirm({
        title: `‘${goal.name}’ 샀어?`,
        message: `저금통에서 ${formatWon(goal.price)}을 꺼내서 산 걸로 적어둘게.${leftover > 0 ? ` 남은 ${formatWon(leftover)}은 저금통에 그대로 있어.` : ''}`,
        okLabel: '샀어요!', cancelLabel: '아직이야', characterId: 'dotori',
      });
      if (!ok) return;
      const res = await store.purchaseGoal(goal.id);
      play('coin');
      const r = res.rewards || {};
      if ((r.stickers && r.stickers.length) || (r.badges && r.badges.length)) {
        ctx.toast('축하해! 열심히 모아서 샀구나!', { type: 'success' });
        await celebrate(r, { characterId: 'dotori', title: '목표 달성! 축하해!' });
      } else {
        await ctx.choice({
          title: '축하해! 드디어 샀구나!',
          message: `‘${goal.name}’ 사려고 차곡차곡 모은 거, 정말 멋졌어. 다음 목표도 같이 모아볼까?`,
          choices: [{ label: '고마워!', value: true, variant: 'primary' }],
          characterId: 'dotori',
        });
      }
    }

    // ---------------------------------------------------------------- cards
    function jarCard(b, settings) {
      const goalMoney = b.jar - b.jarFree;
      const autoOn = settings.autoSavePercent > 0;
      const sw = h('input', { type: 'checkbox', role: 'switch', checked: autoOn, class: 's-auto' });
      sw.addEventListener('change', guard(async () => {
        const want = sw.checked;
        try {
          await store.updateSettings({ autoSavePercent: want ? 10 : 0 });
        } catch (err) {
          sw.checked = !want;
          throw err;
        }
        ctx.toast(want ? '이제 포인트를 바꿀 때 10%는 저금통으로 쏙!' : '자동 저금을 껐어.', { type: 'success' });
      }, sw));
      return card({ class: 'stack s-jar-card' },
        h('div', { class: 's-jar' },
          jarPicture(b.jar),
          h('div', { class: 's-jar__info' },
            h('span', { class: 'muted small' }, '저금통에 모은 돈'),
            h('span', { class: ['s-jar__total', formatWon(b.jar).length > 9 && 'is-long'] }, wrapNum(formatWon(b.jar))),
            h('p', { class: 's-jar__line' }, h('span', null, '자유 저금'), h('b', { class: 's-jar-free' }, formatWon(b.jarFree))),
            h('p', { class: 's-jar__line' }, h('span', null, '목표에 모은 돈'), h('b', null, formatWon(goalMoney))),
            h('p', { class: 's-jar__line' }, h('span', null, '쓸 수 있는 돈'), h('b', { class: 's-spendable' }, formatWon(b.spendable))),
          ),
        ),
        h('p', { class: 's-acorn-hint' }, '500원마다 도토리가 1개씩 생겨!'),
        h('div', { class: 's-jar__btns' },
          button('넣기', { variant: 'primary', icon: 'plus', className: 's-jar-in', onClick: () => openMove('in', null) }),
          button('꺼내기', { variant: 'soft', icon: 'minus', className: 's-jar-out', disabled: b.jarFree <= 0, onClick: () => openMove('out', null) }),
        ),
        h('hr', { class: 'divider', style: { margin: '2px 0' } }),
        h('label', { class: 'switch' },
          h('span', { class: 'stack-sm', style: { gap: '0' } },
            h('span', { class: 'field__label' }, `포인트 바꿀 때 ${autoOn ? settings.autoSavePercent : 10}% 자동 저금`),
            h('span', { class: 'field__hint' }, '환전소에서 바꾼 돈의 일부가 저절로 저금통에 들어가.')),
          sw, h('span', { class: 'switch__track' })),
      );
    }

    function goalCard(g, today) {
      const due = dueText(g.dueDate, today);
      const left = Math.max(0, g.price - g.saved);
      return card({ class: ['s-goal', g.achieved ? 'is-achieved' : ''], dataset: { goal: g.id } },
        h('div', { class: 's-goal__top' },
          h('span', { class: 's-goal__pic' }, stickerImg(g.icon, 50, { alt: '' })),
          h('div', { class: 's-goal__main' },
            h('h3', { class: 's-goal__name' }, g.name),
            h('div', { class: 's-goal__meta' },
              h('span', { class: 'muted small' }, `가격 ${formatWon(g.price)}`),
              due ? pill(due, '#F3EEF7', { icon: 'calendar' }) : null)),
          iconButton('edit', { label: `${g.name} 고치기`, variant: 'tint', className: 's-goal-edit', onClick: () => openGoalEditor(g.id) }),
        ),
        slotsRow(g),
        h('div', { class: 's-goal__nums' },
          h('span', { class: 's-goal__saved' }, formatWon(g.saved)),
          g.achieved
            ? pill('다 모았어!', '#A8E6CF', { icon: 'check', textColor: '#1F6B50' })
            : h('span', { class: 'muted small' }, `${formatWon(left)} 더 모으면 돼`)),
        g.achieved
          ? h('div', { class: 's-goal__btns s-goal__btns--done' },
            button('샀어요!', { variant: 'primary', icon: 'gift', className: 's-goal-buy', onClick: () => purchase(g) }),
            button('꺼내기', { variant: 'ghost', className: 's-goal-out', onClick: () => openMove('out', g.id) }))
          : h('div', { class: 's-goal__btns' },
            button('넣기', { variant: 'primary', icon: 'plus', className: 's-goal-in', onClick: () => openMove('in', g.id) }),
            button('꺼내기', { variant: 'soft', icon: 'minus', className: 's-goal-out', disabled: g.saved <= 0, onClick: () => openMove('out', g.id) })),
      );
    }

    function boughtList() {
      const bought = store.getGoals({ includeDone: true })
        .filter((g) => g.status === 'purchased')
        .sort((a, b) => String(b.purchasedAt).localeCompare(String(a.purchasedAt)))
        .slice(0, 5);
      if (!bought.length) return [];
      return [
        h('h2', { class: 'section-title' }, '모아서 산 것'),
        card(h('ul', { class: 'list s-bought' }, bought.map((g) => {
          const day = dateKeyOfISO(g.purchasedAt);
          return h('li', { class: 'list-row' },
            h('span', { class: 'list-row__icon' }, stickerImg(g.icon, 30, { alt: '' })),
            h('div', { class: 'list-row__main' },
              h('span', { class: 'list-row__title' }, g.name),
              h('span', { class: 'list-row__sub' }, day ? `${formatDateKo(day)}에 샀어` : '샀어')),
            h('span', { class: 'list-row__end' }, formatWon(g.price)));
        }))),
      ];
    }

    function speechText(b, goals) {
      const done = goals.find((g) => g.achieved);
      if (done) return `‘${done.name}’ 살 돈을 다 모았어! 이제 살 수 있어!`;
      if (goals.some((g) => g.progress >= 0.8)) return '거의 다 모았어! 조금만 더 힘내자!';
      const acorns = Math.floor(b.jar / ACORN_WON);
      if (b.jar <= 0) return goals.length ? '목표를 정했으니 이제 도토리를 모아볼까?' : '도토리를 하나씩 모아볼까? 갖고 싶은 걸 정하면 더 신나!';
      if (acorns === 0) return '조금씩 모이고 있어! 500원이 되면 도토리가 생겨.';
      return `도토리 ${acorns}개 모았어! 차곡차곡 잘하고 있어.`;
    }

    function draw() {
      const today = store.todayKey();
      const b = store.getBalances();
      const settings = store.getSettings();
      const goals = store.getGoals();
      sp.setText(speechText(b, goals));
      const full = goals.length >= LIMITS.activeGoalsMax;

      clear(body).append(
        jarCard(b, settings),
        h('div', { class: 'row-between' },
          h('h2', { class: 'section-title' }, `갖고 싶은 것 ${goals.length}/${LIMITS.activeGoalsMax}`),
          goals.length ? button('목표 만들기', { variant: 'soft', size: 'sm', icon: 'plus', className: 's-goal-new', disabled: full, onClick: () => openGoalEditor(null) }) : null),
        goals.length
          ? h('div', { class: 'stack' },
            goals.map((g) => goalCard(g, today)),
            full ? h('p', { class: 'muted small center' }, '목표는 3개까지 만들 수 있어. 하나를 사거나 지우면 새로 만들 수 있어.') : null)
          : card(emptyState({
            characterId: 'dotori', text: '갖고 싶은 걸 정해볼까?',
            action: { label: '목표 만들기', icon: 'plus', onClick: () => openGoalEditor(null) },
          })),
        ...boughtList(),
      );
    }

    draw();
    ctx.onStoreChange(draw);
  },
};
