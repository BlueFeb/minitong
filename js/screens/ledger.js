// ledger.js — 기록장 (보리): a month of income/expense records grouped by day.
// Owned by screens-B. Route: #/ledger (optional ?m=YYYY-MM&f=all|income|expense|cat:<id>)

import { h, clear, wrapNum, formatWon, formatSignedWon, formatDateKo, formatMonthKo } from '../ui/dom.js';
import { speech, card, button, emptyState, icon, stickerImg } from '../ui/components.js';
import { store } from '../core/store.js';
import { addDays, addMonths, addYears, monthKey, monthRange, isValidMonthKey } from '../core/dates.js';

const STYLE_ID = 'sb-ledger-style';
const CSS = `
.lg-msw {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  background: #fff; border-radius: var(--r-pill); padding: 6px; box-shadow: var(--shadow-sm);
}
.lg-msw__label { flex: 1; min-width: 0; text-align: center; font-size: 21px; }
.lg-msw__btn:disabled { opacity: .35; box-shadow: none; }
.lg-totals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; text-align: center; }
.lg-total { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.lg-total + .lg-total { border-left: 2px dashed var(--line); }
.lg-total__label { font-size: 14px; color: var(--text-soft); }
.lg-total__num { font-family: var(--font-title); font-size: 18px; line-height: 1.25; font-variant-numeric: tabular-nums; overflow-wrap: normal; }
.lg-now { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 15px; }
.lg-now b { font-family: var(--font-title); font-weight: 400; font-size: 18px; }
.lg-list { display: flex; flex-direction: column; gap: 12px; }
.lg-day { padding: 12px 16px 4px; }
.lg-day__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-bottom: 6px; border-bottom: 2px dashed var(--line); }
.lg-day__date { font-size: 18px; display: flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: wrap; }
.lg-day__tag { font-family: var(--font-title); font-size: 14px; padding: 1px 9px; white-space: nowrap; flex: none; border-radius: var(--r-pill); background: var(--c-bori-bg); color: var(--c-bori-text); }
.lg-day__sum { display: flex; flex-wrap: wrap; justify-content: flex-end; column-gap: 8px; white-space: nowrap; font-family: var(--font-title); font-size: 15px; font-variant-numeric: tabular-nums; }
.lg-row .list-row__icon { background: var(--cat, #E8DDE6); color: #4A3A5A; border-radius: 50%; }
.lg-row__stk { flex: none; width: 34px; height: 34px; }
.lg-row .list-row__end { font-variant-numeric: tabular-nums; }
.lg-jar { display: flex; align-items: center; gap: 10px; font-size: 15px; color: var(--text-soft); }
.lg-jar .icon { color: var(--c-dotori-text); }
.lg-jar a { font-family: var(--font-title); white-space: nowrap; }
.lg-filter-empty { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; padding: 8px 0; }
`;

/** el.append() that skips null/false and flattens arrays (native append would print "null"). */
function put(el, ...kids) {
  el.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

function ensureStyle() {
  if (!document.getElementById(STYLE_ID)) document.head.append(h('style', { id: STYLE_ID }, CSS));
}

function monthSwitcher(onStep) {
  const label = h('h2', { class: 'lg-msw__label', 'aria-live': 'polite' });
  const mk = (dir, name, text) => {
    const b = h('button', { type: 'button', class: 'icon-btn icon-btn--tint lg-msw__btn', 'aria-label': text, dataset: { dir } }, icon(name, 24));
    b.addEventListener('click', () => { if (!b.disabled) onStep(dir === 'next' ? 1 : -1); });
    return b;
  };
  const prev = mk('prev', 'chevron-left', '이전 달');
  const next = mk('next', 'chevron-right', '다음 달');
  const el = h('div', { class: 'lg-msw' }, prev, label, next);
  el.update = (month, { min, max }) => {
    label.textContent = month === max ? `${formatMonthKo(month)} (이번 달)` : formatMonthKo(month);
    prev.disabled = month <= min;
    next.disabled = month >= max;
  };
  return el;
}

export default {
  id: 'ledger',
  tab: 'ledger',
  render(root, ctx) {
    ensureStyle();
    const today = store.todayKey();
    const curMonth = monthKey(today);
    const minMonth = monthKey(addYears(today, -2));

    let month = ctx.params.get('m');
    if (!isValidMonthKey(month) || month > curMonth || month < minMonth) month = curMonth;
    let filter = ctx.params.get('f') || 'all';
    if (!(filter === 'all' || filter === 'income' || filter === 'expense' || /^cat:.+/.test(filter))) filter = 'all';

    // Keep month/filter in the URL (without re-rendering) so "back" from an edit returns to the same view.
    function syncUrl() {
      const q = new URLSearchParams();
      if (month !== curMonth) q.set('m', month);
      if (filter !== 'all') q.set('f', filter);
      const qs = q.toString();
      const hash = `#/ledger${qs ? `?${qs}` : ''}`;
      if (location.hash !== hash) {
        try { history.replaceState(history.state, '', location.pathname + location.search + hash); } catch { /* ignore */ }
      }
    }

    const sp = speech('bori', '');
    const msw = monthSwitcher((step) => {
      const next = addMonths(month, step);
      if (next > curMonth || next < minMonth) return;
      month = next;
      draw();
      syncUrl();
    });
    const totalsCard = card({ class: 'stack-sm' });
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': '기록 고르기' });
    const list = h('div', { class: 'lg-list' });
    const jarNote = h('div');

    put(root,
      h('h1', { class: 'title' }, '기록장'),
      sp,
      msw,
      totalsCard,
      chips,
      list,
      jarNote,
    );

    function catMap() {
      return new Map(store.getCategories(undefined, { includeSystem: true, includeArchived: true }).map((c) => [c.id, c]));
    }

    function drawTotals(sum) {
      const { spendable } = store.getBalances();
      const cell = (label, value, cls) => h('div', { class: 'lg-total' },
        h('span', { class: 'lg-total__label' }, label),
        h('span', { class: ['lg-total__num', cls] }, wrapNum(value)));
      put(clear(totalsCard),
        h('div', { class: 'lg-totals' },
          cell('들어온 돈', formatSignedWon(sum.income), 'income'),
          cell('쓴 돈', sum.expense ? `-${formatWon(sum.expense)}` : formatWon(0), 'expense'),
          cell('남은 돈', formatSignedWon(sum.net), sum.net < 0 ? 'expense' : sum.net > 0 ? 'income' : '')),
        h('hr', { class: 'divider mt-0', style: { margin: '4px 0' } }),
        h('p', { class: 'lg-now' },
          h('span', { class: 'row' }, icon('allowance', 18), '지금 쓸 수 있는 돈'),
          h('b', { class: ['lg-now__num', spendable < 0 ? 'expense' : ''], dataset: { spendable: String(spendable) } }, formatWon(spendable))),
      );
    }

    function drawChips(monthTxs, cats) {
      const used = new Set(monthTxs.map((t) => t.categoryId));
      if (filter.startsWith('cat:')) used.add(filter.slice(4));
      const catList = [...used]
        .map((id) => cats.get(id) || { id, name: '기타', color: '#E8DDE6', kind: 'expense', order: 999 })
        .sort((a, b) => (a.kind === b.kind ? (a.order ?? 0) - (b.order ?? 0) : a.kind === 'expense' ? -1 : 1));
      const chip = (value, label, color) => {
        const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': filter === value, dataset: { filter: value } },
          color ? h('span', { class: 'chip__dot', style: { background: color } }) : null, label);
        b.addEventListener('click', () => {
          if (filter === value) return;
          filter = value;
          draw();
          syncUrl();
        });
        return b;
      };
      put(clear(chips),
        chip('all', '전체'),
        chip('income', '들어온 돈'),
        chip('expense', '쓴 돈'),
        catList.map((c) => chip(`cat:${c.id}`, c.name, c.color)),
      );
      const active = chips.querySelector('[aria-pressed="true"]');
      if (active && active.scrollIntoView && filter.startsWith('cat:')) {
        try { active.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* ignore */ }
      }
    }

    function rowFor(t, cats, covers) {
      const c = cats.get(t.categoryId) || { name: '기타', color: '#E8DDE6', icon: 'etc' };
      const memo = (t.memo || '').trim();
      const subs = [];
      if (memo) subs.push(c.name);
      const cover = covers.get(t.id);
      if (cover) subs.push(`저금통에서 ${formatWon(cover)} 꺼내 씀`);
      const income = t.kind === 'income';
      const row = h('button', {
        type: 'button', class: 'list-row lg-row', style: { '--cat': c.color }, dataset: { id: t.id },
        'aria-label': `${memo || c.name}, ${income ? '들어온 돈' : '쓴 돈'} ${formatWon(t.amount)}. 눌러서 고치기`,
      },
        h('span', { class: 'list-row__icon' }, icon(c.icon || 'etc', 22)),
        h('span', { class: 'list-row__main' },
          h('span', { class: 'list-row__title' }, memo || c.name),
          subs.length ? h('span', { class: 'list-row__sub ellipsis' }, subs.join(' · ')) : null),
        t.sticker ? stickerImg(t.sticker, 34, { alt: '' }) : null,
        h('span', { class: ['list-row__end', income ? 'income' : 'expense'] }, `${income ? '+' : '-'}${formatWon(t.amount)}`),
      );
      const stk = row.querySelector('.sticker-img');
      if (stk) stk.classList.add('lg-row__stk');
      row.addEventListener('click', () => ctx.navigate(`/record?id=${encodeURIComponent(t.id)}`));
      return row;
    }

    function drawList(rows, monthHasAny, cats) {
      clear(list);
      if (!rows.length) {
        if (!monthHasAny) {
          put(list, card(emptyState({
            characterId: 'bori',
            text: month === curMonth ? '이번 달은 아직 기록이 없어. 첫 기록을 남겨볼까?' : `${Number(month.slice(5))}월에는 기록이 없어.`,
            action: month === curMonth ? { label: '기록하기', href: '#/record', icon: 'plus' } : null,
          })));
        } else {
          put(list, card(h('div', { class: 'lg-filter-empty' },
            h('p', { class: 'muted' }, '여기에 맞는 기록은 없어.'),
            button('전체 보기', { variant: 'soft', size: 'sm', onClick: () => { filter = 'all'; draw(); syncUrl(); } }))));
        }
        return;
      }
      const covers = new Map();
      for (const t of store.getTransactions({ kinds: ['from_jar'] })) {
        if (t.link && t.link.type === 'cover') covers.set(t.link.refId, (covers.get(t.link.refId) || 0) + t.amount);
      }
      const yesterday = addDays(today, -1);
      const groups = new Map();
      for (const t of rows) {
        if (!groups.has(t.date)) groups.set(t.date, []);
        groups.get(t.date).push(t);
      }
      for (const [date, txs] of groups) {
        let inc = 0;
        let exp = 0;
        for (const t of txs) { if (t.kind === 'income') inc += t.amount; else exp += t.amount; }
        const tag = date === today ? '오늘' : date === yesterday ? '어제' : null;
        put(list, card({ class: 'lg-day', dataset: { date } },
          h('div', { class: 'lg-day__head' },
            h('h3', { class: 'lg-day__date' }, formatDateKo(date), tag ? h('span', { class: 'lg-day__tag' }, tag) : null),
            h('p', { class: 'lg-day__sum', 'aria-label': `이날 들어온 돈 ${formatWon(inc)}, 쓴 돈 ${formatWon(exp)}` },
              inc ? h('span', { class: 'income' }, `+${formatWon(inc)}`) : null,
              exp ? h('span', { class: 'expense' }, `-${formatWon(exp)}`) : null)),
          h('div', { class: 'list' }, txs.map((t) => rowFor(t, cats, covers))),
        ));
      }
    }

    function drawJarNote(from, to) {
      const n = store.getTransactions({ from, to, kinds: ['to_jar', 'from_jar'] }).length;
      clear(jarNote);
      if (!n) return;
      put(jarNote, card({ class: 'card--dashed lg-jar' },
        icon('piggy', 22),
        h('p', { class: 'grow' }, `저금통에 넣고 꺼낸 기록 ${n}개는 저금통에서 볼 수 있어.`),
        h('a', { href: '#/savings' }, '보러 가기')));
    }

    function draw() {
      const { from, to } = monthRange(month);
      const cats = catMap();
      const monthTxs = store.getTransactions({ from, to });
      const sum = store.getMonthSummary(month);
      const rows = monthTxs.filter((t) => {
        if (filter === 'all') return true;
        if (filter === 'income' || filter === 'expense') return t.kind === filter;
        return t.categoryId === filter.slice(4);
      });
      const m = Number(month.slice(5));
      if (month === curMonth) {
        sp.setText(monthTxs.length ? `이번 달에 ${monthTxs.length}번 적었어! 차곡차곡 잘하고 있어.` : '이번 달 첫 기록을 같이 남겨볼까?');
      } else {
        sp.setText(monthTxs.length ? `${m}월에는 ${monthTxs.length}번 적었어. 눌러서 고칠 수도 있어!` : `${m}월에는 적은 기록이 없네.`);
      }
      msw.update(month, { min: minMonth, max: curMonth });
      drawTotals(sum);
      drawChips(monthTxs, cats);
      drawList(rows, monthTxs.length > 0, cats);
      drawJarNote(from, to);
    }

    draw();
    syncUrl();
    ctx.onStoreChange(draw);
    return undefined;
  },
};
