// review.js — 한 달 돌아보기 (초초): month summary, spending donut, mission calendar,
// 미니's review advice, 한 줄 일기 and "돌아보기 완료". Owned by screens-B. Route: #/review?m=YYYY-MM

import { h, svg, clear, wrapNum, formatWon, formatSignedWon, formatMonthKo } from '../ui/dom.js';
import { speech, card, button, icon, pill, showError } from '../ui/components.js';
import { store } from '../core/store.js';
import { addMonths, addYears, monthKey, monthRange, isValidMonthKey, weekday } from '../core/dates.js';

const DIARY_MAX = 60;

const STYLE_ID = 'sb-review-style';
const CSS = `
.rv-msw {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  background: #fff; border-radius: var(--r-pill); padding: 6px; box-shadow: var(--shadow-sm);
}
.rv-msw__label { flex: 1; min-width: 0; text-align: center; font-size: 21px; }
.rv-msw__btn:disabled { opacity: .35; box-shadow: none; }
.rv-tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.rv-tile {
  display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0;
  padding: 12px 6px; border-radius: var(--r-md); background: #fff; box-shadow: var(--shadow-sm); text-align: center;
}
.rv-tile__icon { width: 34px; height: 34px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; }
.rv-tile__label { font-size: 14px; color: var(--text-soft); }
.rv-tile__num { font-family: var(--font-title); font-size: 18px; line-height: 1.25; font-variant-numeric: tabular-nums; overflow-wrap: normal; }
.rv-donut { position: relative; width: 184px; height: 184px; margin: 4px auto 2px; }
.rv-donut svg { display: block; width: 100%; height: 100%; }
.rv-donut__center {
  position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 0 48px; text-align: center; pointer-events: none;
}
.rv-donut__label { font-size: 14px; color: var(--text-soft); }
.rv-donut__num { font-family: var(--font-title); font-size: 19px; line-height: 1.2; overflow-wrap: normal; }
.rv-legend { list-style: none; display: flex; flex-direction: column; }
.rv-legend li { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 6px 2px; border-bottom: 2px dashed var(--line); }
.rv-legend li:last-child { border-bottom: 0; }
.rv-legend__dot { width: 16px; height: 16px; border-radius: 50%; flex: none; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .06); }
.rv-legend__name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rv-legend__pct { font-family: var(--font-title); font-size: 15px; color: var(--text-soft); min-width: 3.2em; text-align: right; }
.rv-legend__amt { font-family: var(--font-title); font-size: 17px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.rv-cal { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; list-style: none; }
.rv-cal__wd { text-align: center; font-family: var(--font-title); font-size: 14px; color: var(--text-soft); padding-bottom: 2px; }
.rv-cal__wd--sun { color: #B5476A; }
.rv-cal__day {
  position: relative; min-height: 44px; aspect-ratio: 1 / 1.08; border-radius: 12px;
  display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 0;
  padding-top: 3px; background: var(--screen-bg); font-family: var(--font-title); font-size: 14px; line-height: 1.2;
}
.rv-cal__day.is-mission { background: var(--c-kong-bg); }
.rv-cal__day.is-today { box-shadow: inset 0 0 0 2.5px var(--c-chocho-text); }
.rv-cal__day.is-future { background: transparent; color: var(--text-soft); box-shadow: inset 0 0 0 1.5px var(--line); } /* text ≥ 4.5:1 (review L8); "not yet" is shown by the empty, outlined cell */
.rv-cal__day.is-today.is-future { box-shadow: inset 0 0 0 2.5px var(--c-chocho-text); }
.rv-cal__star { width: 22px; height: 22px; margin-top: 1px; }
.rv-cal__dot { position: absolute; top: 5px; right: 5px; width: 7px; height: 7px; border-radius: 50%; background: var(--c-bori-text); }
.rv-cal-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 14px; color: var(--text-soft); }
.rv-cal-legend span { display: inline-flex; align-items: center; gap: 5px; }
.rv-cal-legend img { width: 18px; height: 18px; }
.rv-cal-legend i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--c-bori-text); }
.rv-cal-legend b { display: inline-block; width: 14px; height: 14px; border-radius: 5px; box-shadow: inset 0 0 0 2.5px var(--c-chocho-text); }
.rv-sugs { list-style: none; display: flex; flex-direction: column; gap: 8px; }
.rv-sug {
  display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-radius: var(--r-md);
  background: #fff; border: 2px dashed var(--c-mini); font-size: 16px;
}
.rv-sug .icon { color: var(--c-mini-text); }
.rv-diary-foot { display: flex; justify-content: space-between; gap: 10px; align-items: center; }
.rv-diary-foot .btn { flex: none; white-space: nowrap; }
.rv-diary-meta { display: flex; flex-direction: column; gap: 0; min-width: 0; }
.rv-diary-meta .counter { text-align: left; }
.rv-diary-status { font-size: 14px; color: var(--text-soft); }
.rv-diary-status.is-dirty { color: var(--c-chocho-text); }
.rv-done { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; }
.rv-done__img { width: 64px; height: 64px; }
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
  const label = h('h2', { class: 'rv-msw__label', 'aria-live': 'polite' });
  const mk = (dir, name, text) => {
    const b = h('button', { type: 'button', class: 'icon-btn icon-btn--tint rv-msw__btn', 'aria-label': text, dataset: { dir } }, icon(name, 24));
    b.addEventListener('click', () => { if (!b.disabled) onStep(dir === 'next' ? 1 : -1); });
    return b;
  };
  const prev = mk('prev', 'chevron-left', '이전 달');
  const next = mk('next', 'chevron-right', '다음 달');
  const el = h('div', { class: 'rv-msw' }, prev, label, next);
  el.update = (month, { min, max }) => {
    label.textContent = month === max ? `${formatMonthKo(month)} (이번 달)` : formatMonthKo(month);
    prev.disabled = month <= min;
    next.disabled = month >= max;
  };
  return el;
}

/** Donut chart of expenses by category (inline SVG). Handles 0 and 1 category. */
function donutChart(sum) {
  const size = 184;
  const c = size / 2;
  const sw = 30;
  const r = c - sw / 2 - 2;
  const C = 2 * Math.PI * r;
  const parts = sum.byCategory.filter((p) => p.amount > 0);
  const label = parts.length
    ? `쓴 돈 ${formatWon(sum.expense)}: ${parts.map((p) => `${p.name} ${Math.round(p.ratio * 100)}%`).join(', ')}`
    : '이 달에는 쓴 돈이 없어';
  const g = svg('g', { transform: `rotate(-90 ${c} ${c})` });
  if (!parts.length) {
    g.append(svg('circle', { cx: c, cy: c, r, fill: 'none', stroke: '#F0E4EC', 'stroke-width': sw, 'stroke-dasharray': '6 6' }));
  } else if (parts.length === 1) {
    g.append(svg('circle', { cx: c, cy: c, r, fill: 'none', stroke: parts[0].color, 'stroke-width': sw, dataset: { cat: parts[0].categoryId } }));
  } else {
    const gap = 2.5;
    let offset = 0;
    for (const p of parts) {
      const len = p.ratio * C;
      const draw = len > gap * 2 ? len - gap : len;
      g.append(svg('circle', {
        cx: c, cy: c, r, fill: 'none', stroke: p.color, 'stroke-width': sw,
        'stroke-dasharray': `${draw.toFixed(3)} ${(C - draw).toFixed(3)}`,
        'stroke-dashoffset': (-offset).toFixed(3),
        dataset: { cat: p.categoryId },
      }));
      offset += len;
    }
  }
  const chart = svg('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, role: 'img', 'aria-label': label },
    svg('circle', { cx: c, cy: c, r: r + sw / 2 + 1, fill: '#fff' }),
    g);
  return h('div', { class: 'rv-donut' },
    chart,
    h('div', { class: 'rv-donut__center', 'aria-hidden': 'true' },
      parts.length
        ? [h('span', { class: 'rv-donut__label' }, '쓴 돈'), h('span', { class: 'rv-donut__num expense' }, wrapNum(formatWon(sum.expense)))]
        : [h('span', { class: 'rv-donut__label' }, '쓴 돈이'), h('span', { class: 'rv-donut__num' }, '없어!')]),
  );
}

function pctText(ratio) {
  const p = Math.round(ratio * 100);
  if (p === 0 && ratio > 0) return '1%↓';
  return `${p}%`;
}

export default {
  id: 'review',
  tab: 'home',
  render(root, ctx) {
    ensureStyle();
    const today = store.todayKey();
    const curMonth = monthKey(today);
    const minMonth = monthKey(addYears(today, -2));

    let month = ctx.params.get('m');
    if (!isValidMonthKey(month) || month > curMonth || month < minMonth) month = curMonth;

    function syncUrl() {
      const hash = month === curMonth ? '#/review' : `#/review?m=${month}`;
      if (location.hash !== hash) {
        try { history.replaceState(history.state, '', location.pathname + location.search + hash); } catch { /* ignore */ }
      }
    }

    // ------------------------------------------------------------------ static frame
    const sp = speech('chocho', '');
    let switching = false;
    const msw = monthSwitcher(async (step) => {
      const next = addMonths(month, step);
      if (switching || next > curMonth || next < minMonth) return;
      switching = true;
      try {
        if (diaryDirty()) await saveDiary(false); // never lose a typed diary line
        month = next;
        loadDiary();
        draw();
        syncUrl();
      } catch (err) {
        showError(err);
      } finally {
        switching = false;
      }
    });
    const tiles = h('div', { class: 'rv-tiles' });
    const donutBody = h('div', { class: 'stack' });
    const calBody = h('div', { class: 'stack-sm' });
    const calCount = h('span');
    const adviceBody = h('div', { class: 'stack' });
    const doneBody = h('div');

    // ------------------------------------------------------------------ diary
    const diaryInput = h('input', {
      class: 'input', id: 'rv-diary', type: 'text', maxlength: DIARY_MAX, autocomplete: 'off', enterkeyhint: 'done',
      placeholder: '이번 달을 한 줄로 적어볼까?', 'aria-describedby': 'rv-diary-count',
    });
    const diaryCount = h('span', { class: 'counter', id: 'rv-diary-count' });
    const diaryStatus = h('span', { class: 'rv-diary-status', 'aria-live': 'polite' });
    let synced = ''; // what the input was last filled with / saved as
    let chain = Promise.resolve();
    let lastSavedAt = 0;

    const storedDiary = (m = month) => store.getMonth(m).diary || '';
    const diaryDirty = () => diaryInput.value.trim() !== storedDiary();
    // Typed-but-unsaved diary text is also kept in sessionStorage (synchronous), because the async
    // save on pagehide can be cut off by a reload or by Android killing the tab (review L3).
    const DRAFT_KEY = 'minitong:diary-draft';
    function keepDraft() {
      try {
        if (diaryDirty()) sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ month, text: diaryInput.value }));
        else sessionStorage.removeItem(DRAFT_KEY);
      } catch { /* storage blocked */ }
    }
    function draftFor(m) {
      try {
        const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
        return d && d.month === m && typeof d.text === 'string' ? d.text.slice(0, DIARY_MAX) : null;
      } catch { return null; }
    }
    function updateDiaryMeta() {
      keepDraft();
      const n = diaryInput.value.length;
      diaryCount.textContent = `${n} / ${DIARY_MAX}`;
      diaryCount.classList.toggle('is-over', n > DIARY_MAX);
      const dirty = diaryDirty();
      diaryStatus.classList.toggle('is-dirty', dirty);
      diaryStatus.textContent = dirty ? '아직 저장 안 했어' : (storedDiary() ? '저장돼 있어' : '');
    }
    function loadDiary() {
      synced = storedDiary();
      const draft = draftFor(month);
      diaryInput.value = draft !== null && draft.trim() !== synced ? draft : synced;
      updateDiaryMeta();
    }
    /** Save the diary of the month shown right now. Serialized; skips when nothing changed. */
    function saveDiary(explicit) {
      const m = month;
      const value = diaryInput.value;
      const p = chain.then(async () => {
        const text = value.trim();
        if (text === storedDiary(m)) {
          // (tapping 저장 first blurs the input, which already saved it a moment ago)
          if (explicit && Date.now() - lastSavedAt > 1500) ctx.toast('한 줄 일기가 저장돼 있어!', { type: 'success' });
          return false;
        }
        await store.saveMonth(m, { diary: text });
        lastSavedAt = Date.now();
        if (m === month && diaryInput.value === value) synced = diaryInput.value = text;
        updateDiaryMeta();
        ctx.toast('한 줄 일기를 저장했어!', { type: 'success' });
        return true;
      });
      chain = p.catch(() => {});
      return p;
    }
    diaryInput.addEventListener('input', updateDiaryMeta);
    diaryInput.addEventListener('blur', () => {
      if (diaryDirty()) saveDiary(false).catch(showError);
    });
    diaryInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); diaryInput.blur(); }
    });
    const diarySave = button('일기 저장', { variant: 'soft', size: 'sm', icon: 'check', className: 'rv-diary-save', onClick: () => saveDiary(true) });

    put(root,
      h('h1', { class: 'title' }, '한 달 돌아보기'),
      sp,
      msw,
      tiles,
      card({ class: 'stack' }, h('h2', { class: 'card__title' }, icon('heart', 20), '어디에 썼을까?'), donutBody),
      card({ class: 'stack' },
        h('div', { class: 'row-between' }, h('h2', { class: 'card__title' }, icon('calendar', 20), '미션 달력'), calCount),
        calBody),
      h('section', { class: 'stack' }, h('h2', { class: 'section-title' }, '이번 달 한마디'), adviceBody),
      card({ class: 'stack-sm' },
        h('h2', { class: 'card__title' }, h('label', { for: 'rv-diary' }, '한 줄 일기')),
        diaryInput,
        h('div', { class: 'rv-diary-foot' }, h('div', { class: 'rv-diary-meta' }, diaryCount, diaryStatus), diarySave)),
      doneBody,
    );

    // ------------------------------------------------------------------ dynamic parts
    function drawTiles(sum) {
      const tile = (label, value, cls, iconName, bg) => h('div', { class: 'rv-tile' },
        h('span', { class: 'rv-tile__icon', style: { background: bg } }, icon(iconName, 20)),
        h('span', { class: 'rv-tile__label' }, label),
        h('span', { class: ['rv-tile__num', cls] }, wrapNum(value)));
      put(clear(tiles),
        tile('들어온 돈', formatWon(sum.income), 'income', 'plus', '#D7F3E7'),
        tile('쓴 돈', formatWon(sum.expense), 'expense', 'minus', '#FFE1E8'),
        tile('남은 돈', formatSignedWon(sum.net), sum.net < 0 ? 'expense' : sum.net > 0 ? 'income' : '', 'piggy', '#FADCEF'),
      );
    }

    function drawDonut(sum) {
      const parts = sum.byCategory.filter((p) => p.amount > 0);
      put(clear(donutBody),
        donutChart(sum),
        parts.length
          ? h('ul', { class: 'rv-legend' }, parts.map((p) => h('li', { dataset: { cat: p.categoryId } },
            h('span', { class: 'rv-legend__dot', style: { background: p.color } }),
            h('span', { class: 'rv-legend__name' }, p.name),
            h('span', { class: 'rv-legend__pct' }, pctText(p.ratio)),
            h('span', { class: 'rv-legend__amt' }, formatWon(p.amount)))))
          : h('p', { class: 'muted center small' }, '쓴 돈을 적으면 어디에 썼는지 그림으로 보여줄게!'),
      );
    }

    function drawCalendar(sum) {
      const { from, to, days } = monthRange(month);
      const counts = new Map();
      for (const l of store.getMissionLogs({ from, to })) counts.set(l.date, (counts.get(l.date) || 0) + 1);
      const recordDays = new Set(sum.recordDays);
      const lead = (weekday(from) + 6) % 7; // Monday first
      const cells = [];
      ['월', '화', '수', '목', '금', '토', '일'].forEach((w, i) => cells.push(h('li', { class: ['rv-cal__wd', i === 6 ? 'rv-cal__wd--sun' : ''], 'aria-hidden': 'true' }, w)));
      for (let i = 0; i < lead; i++) cells.push(h('li', { 'aria-hidden': 'true' }));
      for (let d = 1; d <= days; d++) {
        const key = `${month}-${String(d).padStart(2, '0')}`;
        const n = counts.get(key) || 0;
        const rec = recordDays.has(key);
        const future = key > today;
        const parts = [`${d}일`];
        if (key === today) parts.push('오늘');
        if (n) parts.push(`미션 ${n}개`);
        if (rec) parts.push('기록함');
        cells.push(h('li', {
          class: ['rv-cal__day', n ? 'is-mission' : '', key === today ? 'is-today' : '', future ? 'is-future' : ''],
          dataset: { date: key }, 'aria-label': parts.join(', '),
        },
          h('span', { 'aria-hidden': 'true' }, String(d)),
          n ? h('img', { class: 'rv-cal__star', src: 'assets/img/star.png', alt: '', width: 22, height: 22, draggable: 'false' }) : null,
          rec ? h('span', { class: 'rv-cal__dot', 'aria-hidden': 'true' }) : null));
      }
      put(clear(calCount), pill(sum.missionCount ? `${sum.missionDays.length}일 · ${sum.missionCount}번` : '아직 없어', '#FFF1B8', { icon: 'star' }));
      put(clear(calBody),
        h('ol', { class: 'rv-cal', 'aria-label': `${formatMonthKo(month)} 미션 달력` }, cells),
        h('p', { class: 'rv-cal-legend' },
          h('span', null, h('img', { src: 'assets/img/star.png', alt: '' }), '미션 한 날'),
          h('span', null, h('i'), '돈을 기록한 날'),
          month === curMonth ? h('span', null, h('b'), '오늘') : null),
      );
    }

    function drawAdvice() {
      let adv = { text: '이번 달도 수고했어!', suggestions: [] };
      try { adv = store.getAdvice('review', { month }); } catch { /* keep default */ }
      const sugs = Array.isArray(adv.suggestions) ? adv.suggestions.slice(0, 2) : [];
      put(clear(adviceBody),
        speech('mini', adv.text),
        sugs.length
          ? h('ul', { class: 'rv-sugs', 'aria-label': '다음 달에 해볼 것' }, sugs.map((s) => h('li', { class: 'rv-sug' }, icon('sparkle', 20), h('span', null, s))))
          : null,
      );
    }

    function drawDone() {
      const info = store.getMonth(month);
      const m = Number(month.slice(5));
      const decorate = `#/decorate?m=${month}`;
      clear(doneBody);
      if (info.reviewedAt) {
        put(doneBody, card({ class: 'card--tint rv-done' },
          h('img', { class: 'rv-done__img', src: 'assets/img/moonface.png', alt: '' }),
          h('p', { class: 'card__title' }, `${m}월 돌아보기 완료!`),
          h('p', { class: 'muted small' }, '이번 달 이야기를 스티커로 꾸며볼까?'),
          button(`${m}월 꾸미기 페이지 열기`, { variant: 'primary', icon: 'palette', href: decorate, block: true, className: 'rv-decorate' })));
      } else {
        put(doneBody, h('div', { class: 'stack-sm' },
          button('돌아보기 완료', { variant: 'primary', size: 'lg', block: true, icon: 'check', className: 'rv-complete', onClick: onComplete }),
          button(`${m}월 꾸미기 페이지`, { variant: 'ghost', icon: 'palette', href: decorate, block: true, className: 'rv-decorate' })));
      }
    }

    async function onComplete() {
      const m = month;
      if (diaryDirty()) await saveDiary(false);
      const { rewards } = await store.markReviewed(m);
      await ctx.celebrate(rewards, { characterId: 'chocho' });
      if (m === month) {
        drawDone();
        const link = doneBody.querySelector('.rv-decorate');
        if (link) { try { link.focus({ preventScroll: true }); link.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* ignore */ } }
      }
    }

    function draw() {
      const sum = store.getMonthSummary(month);
      const info = store.getMonth(month);
      const m = Number(month.slice(5));
      if (info.reviewedAt) sp.setText(`${m}월 돌아보기 끝! 정말 잘했어. 꾸미기 페이지도 만들어볼까?`);
      else if (!sum.income && !sum.expense && !sum.missionCount) sp.setText(`${m}월은 아직 조용하네. 같이 천천히 채워보자!`);
      else sp.setText(`${m}월 이야기를 같이 돌아보자! 어떤 달이었어?`);
      msw.update(month, { min: minMonth, max: curMonth });
      drawTiles(sum);
      drawDonut(sum);
      drawCalendar(sum);
      drawAdvice();
      drawDone();
      // Refresh the diary only if the child hasn't typed anything new.
      if (document.activeElement !== diaryInput && diaryInput.value === synced) loadDiary();
      else updateDiaryMeta();
    }

    loadDiary();
    draw();
    syncUrl();
    ctx.onStoreChange(draw);

    // Swiping the app away does not blur the input and skips the router cleanup: save a typed line
    // as soon as the page is hidden.
    const saveIfHidden = () => {
      if (document.visibilityState === 'hidden' && diaryDirty()) saveDiary(false).catch(showError);
    };
    const saveOnPagehide = () => { if (diaryDirty()) saveDiary(false).catch(showError); };
    document.addEventListener('visibilitychange', saveIfHidden);
    window.addEventListener('pagehide', saveOnPagehide);

    return () => {
      document.removeEventListener('visibilitychange', saveIfHidden);
      window.removeEventListener('pagehide', saveOnPagehide);
      // Leaving with an unsaved diary line (e.g. Android back while typing): save it quietly.
      if (diaryInput.value.trim() !== storedDiary(month)) {
        const m = month;
        const text = diaryInput.value.trim();
        chain.then(() => store.saveMonth(m, { diary: text })).catch(showError);
      }
    };
  },
};
