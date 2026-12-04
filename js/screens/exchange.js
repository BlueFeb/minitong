// exchange.js — 모아의 환전소 (screens-C).
// Points → won with a live preview (store.previewExchange), optional auto-save to the jar,
// confirm → exchangePoints → celebrate, and the list of past exchanges.

import { h, clear, formatNumber, formatWon, formatPoints, formatDateKo } from '../ui/dom.js';
import { screenHeader, speech, card, pill, button, amountInput, icon, emptyState } from '../ui/components.js';
import { play } from '../ui/sound.js';
import { store } from '../core/store.js';
import { LIMITS } from '../core/catalog.js';

const STYLE_ID = 'screen-style-exchange';
const CSS = `
.x-wallet { display: flex; align-items: center; gap: 14px; }
.x-wallet__coin { width: 64px; height: 64px; flex: none; border-radius: 50%; background: var(--c-moa-bg); display: inline-flex; align-items: center; justify-content: center; }
.x-wallet__coin img { width: 46px; height: 46px; }
.x-wallet__main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.x-wallet__num { font-family: var(--font-title); font-size: 36px; line-height: 1.15; font-variant-numeric: tabular-nums; color: var(--c-moa-text); }
.x-all { display: flex; gap: 8px; }
.x-preview { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; background: var(--c-moa-bg); box-shadow: var(--shadow-sm); }
.x-preview__flow { display: flex; align-items: center; justify-content: center; gap: 10px; flex-wrap: wrap; font-family: var(--font-title); }
.x-preview__pts { font-size: 22px; color: var(--text-soft); }
.x-preview__won { font-size: 34px; line-height: 1.15; color: var(--c-moa-text); font-variant-numeric: tabular-nums; }
.x-preview__split { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
.x-preview__msg { color: var(--text-soft); }
.x-auto { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 15px; color: var(--text-soft); }
.x-auto a { font-family: var(--font-title); min-height: 44px; display: inline-flex; align-items: center; }
`;
function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  document.head.append(h('style', { id: STYLE_ID }, CSS));
}

export default {
  id: 'exchange',
  tab: 'home',
  render(root, ctx) {
    ensureStyle();

    const { celebrate } = ctx;

    let points = store.getBalances().points;
    let amt = null;
    let value = 0; // in-progress input, kept across re-renders

    const sp = speech('moa', '');
    const walletNum = h('span', { class: 'x-wallet__num' });
    const rateText = h('span', { class: 'muted small' });
    const inputSlot = h('div', { class: 'stack' });
    const allBtn = button('전부 바꾸기', { variant: 'soft', block: true, icon: 'sparkle', className: 'x-all-btn', onClick: () => { if (amt) amt.setValue(points); } });
    const flowPts = h('span', { class: 'x-preview__pts' });
    const flowWon = h('span', { class: 'x-preview__won' });
    const flow = h('div', { class: 'x-preview__flow', 'aria-live': 'polite' }, flowPts, icon('chevron-right', 24), flowWon);
    const split = h('div', { class: 'x-preview__split' });
    const msg = h('p', { class: 'x-preview__msg' });
    const preview = card({ class: 'x-preview' }, flow, split, msg);
    const autoLine = h('div', { class: 'x-auto' });
    const goBtn = button('돈으로 바꾸기', { variant: 'primary', size: 'lg', block: true, icon: 'exchange', className: 'x-go', onClick: doExchange });
    const exchangeArea = h('div', { class: 'stack' });
    const history = h('div');

    root.append(
      screenHeader({ title: '환전소', back: true }),
      sp,
      card({ class: 'x-wallet' },
        h('span', { class: 'x-wallet__coin' }, h('img', { src: 'assets/img/star.png', alt: '', width: 46, height: 46 })),
        h('div', { class: 'x-wallet__main' }, h('span', { class: 'muted small' }, '바꿀 수 있는 포인트'), walletNum, rateText),
      ),
      exchangeArea,
      h('h2', { class: 'section-title' }, '바꾼 기록'),
      history,
    );

    function rateLabel(s) {
      return `${formatNumber(s.pointsPer)}점 = ${formatNumber(s.wonPer)}원`;
    }

    function updatePreview() {
      const v = amt ? amt.getValue() : 0;
      value = v;
      const s = store.getSettings();
      const p = store.previewExchange(v);
      clear(split);
      flowPts.textContent = formatPoints(v);
      flowWon.textContent = formatWon(p.won);
      let ok = false;
      if (v <= 0) {
        msg.textContent = '바꿀 포인트를 골라줘!';
      } else if (v > points) {
        msg.textContent = `포인트는 ${formatPoints(points)}까지 바꿀 수 있어.`;
      } else if (p.won < 1) {
        msg.textContent = `${formatPoints(p.minPoints)}부터 돈으로 바꿀 수 있어.`;
      } else if (p.won > LIMITS.amountMax) {
        // The store would refuse (EXCHANGE_TOO_BIG) only after the confirm (review L6).
        const maxPts = Math.floor((LIMITS.amountMax * s.pointsPer) / s.wonPer);
        msg.textContent = `한 번에 ${formatWon(LIMITS.amountMax)}까지 바꿀 수 있어. ${formatPoints(maxPts)}까지만 골라줘!`;
      } else {
        ok = true;
        if (p.autoSaved > 0) {
          split.append(
            pill(`통장 ${formatWon(p.won - p.autoSaved)}`, '#fff', { icon: 'allowance' }),
            pill(`저금통 ${formatWon(p.autoSaved)}`, '#D7F3E7', { icon: 'piggy', textColor: '#1F6B50' }),
          );
          msg.textContent = `그중 ${s.autoSavePercent}%는 도토리 저금통으로 쏙!`;
        } else {
          msg.textContent = '바꾼 돈은 쓸 수 있는 돈으로 들어가.';
        }
      }
      goBtn.disabled = !ok;
      allBtn.querySelector('.btn__label').textContent = `전부 바꾸기 (${formatPoints(points)})`;
      allBtn.disabled = points <= 0 || v === points;
    }

    function drawAuto() {
      const s = store.getSettings();
      clear(autoLine).append(
        h('span', null, s.autoSavePercent > 0 ? `자동 저금 ${s.autoSavePercent}% 켜짐` : '자동 저금은 꺼져 있어'),
        h('a', { href: '#/savings' }, '저금통에서 바꾸기'),
      );
    }

    function buildInput() {
      if (points <= 0) {
        amt = null;
        value = 0;
        clear(exchangeArea).append(card(emptyState({
          characterId: 'moa', text: '아직 바꿀 포인트가 없어. 콩이랑 미션을 하면 포인트가 생겨!',
          action: { label: '미션 하러 가기', href: '#/missions', icon: 'star' },
        })));
        return;
      }
      amt = amountInput({
        value: Math.min(value, points), max: points, unit: '점', quick: [100, 300, 1000], label: '바꿀 포인트',
        onChange: updatePreview,
      });
      clear(exchangeArea).append(card({ class: 'stack' }, amt, allBtn), preview, autoLine, goBtn);
      updatePreview();
    }

    function drawHistory() {
      const list = store.getExchanges();
      if (!list.length) {
        clear(history).append(card({ class: 'card--dashed center' }, h('p', { class: 'muted' }, '아직 바꾼 적이 없어. 첫 환전을 해볼까?')));
        return;
      }
      const saved = new Map();
      for (const t of store.getTransactions({ kinds: ['to_jar'] })) {
        if (t.link && t.link.type === 'exchange') saved.set(t.link.refId, t.amount);
      }
      clear(history).append(card(h('ul', { class: 'list x-history' }, list.slice(0, 50).map((x) => {
        const auto = saved.get(x.id);
        return h('li', { class: 'list-row' },
          h('span', { class: 'list-row__icon', style: { background: 'var(--c-moa-bg)' } }, icon('exchange', 22)),
          h('div', { class: 'list-row__main' },
            h('span', { class: 'list-row__title' }, `${formatPoints(x.points)} → ${formatWon(x.won)}`),
            h('span', { class: 'list-row__sub' }, formatDateKo(x.date), auto ? ` · 저금통에 ${formatWon(auto)}` : '')),
          h('span', { class: 'list-row__end income' }, `+${formatWon(x.won)}`),
        );
      }))));
    }

    function draw() {
      const before = points;
      points = store.getBalances().points;
      const s = store.getSettings();
      walletNum.textContent = formatPoints(points);
      rateText.textContent = `환전 비율 ${rateLabel(s)}`;
      sp.setText(points > 0
        ? `포인트 ${formatPoints(points)}이 모였네! 얼마나 돈으로 바꿀래?`
        : '포인트가 생기면 언제든 와! 내가 돈으로 바꿔줄게.');
      drawAuto();
      // Rebuild the keypad only when the limit changed, so typing is never wiped.
      if (before !== points || !exchangeArea.firstChild) buildInput();
      else updatePreview();
      drawHistory();
    }

    async function doExchange() {
      const v = amt ? amt.getValue() : 0;
      const p = store.previewExchange(v);
      if (v <= 0 || v > points || p.won < 1 || p.won > LIMITS.amountMax) { updatePreview(); return; }
      const ok = await ctx.confirm({
        title: `${formatPoints(v)}을 ${formatWon(p.won)}으로 바꿀까?`,
        message: p.autoSaved > 0
          ? `그중 ${formatWon(p.autoSaved)}은 저금통에 저금할게.`
          : '바꾼 돈은 바로 통장에 들어가.',
        okLabel: '바꾸기', characterId: 'moa',
      });
      if (!ok) return;
      const res = await store.exchangePoints(v);
      value = 0;
      if (amt) amt.setValue(0);
      play('coin');
      ctx.toast(res.autoSaved > 0
        ? `${formatWon(res.won)}으로 바꿨어! ${formatWon(res.autoSaved)}은 저금통에 넣었어.`
        : `${formatWon(res.won)}이 통장에 들어왔어!`, { type: 'success' });
      await celebrate(res.rewards, { characterId: 'moa' });
    }

    draw();
    ctx.onStoreChange(draw);
  },
};
