// record.js — 기록하기 (보리): add a new income/expense, or edit/delete one (?id=).
// Owned by screens-B. Routes: #/record · #/record?kind=income · #/record?id=<txId>

import { h, clear, formatWon, formatPoints, formatDateKo } from '../ui/dom.js';
import {
  screenHeader, speech, card, button, amountInput, stickerImg, icon, emptyState, charInfo, pill, leaveGuard,
} from '../ui/components.js';
import { store } from '../core/store.js';
import { addDays, addYears } from '../core/dates.js';

const MEMO_MAX = 100;

// Half-typed form kept for this tab session (review L3): a reload, or Android killing the tab while
// the child counts coins, brings it back. Keyed by the route's query (new / ?kind= / ?id=).
const DRAFT_KEY = 'minitong:record-draft';
function readDraft(key) {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    return d && d.key === key && d.state && typeof d.state === 'object' ? d : null;
  } catch { return null; }
}
function writeDraft(d) {
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* storage full/blocked: no draft */ }
}
function clearDraft() {
  try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
}

// Screen-local styles (static text only; app.css belongs to the shell).
const STYLE_ID = 'sb-record-style';
const CSS = `
.rec-section { display: flex; flex-direction: column; gap: 10px; }
.rec-cats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.rec-cat {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 6px;
  min-height: 96px; padding: 12px 4px 10px; border: 2px solid transparent; border-radius: var(--r-md);
  background: #fff; box-shadow: var(--shadow-sm); color: var(--text);
  font-family: var(--font-title); font-size: 15px; line-height: 1.25; text-align: center;
  touch-action: manipulation; transition: transform .12s ease, border-color .15s, background-color .15s;
}
.rec-cat:active:not(:disabled) { transform: scale(.95); }
.rec-cat:disabled { cursor: default; }
.rec-cat__icon {
  width: 46px; height: 46px; border-radius: 50%; flex: none;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--cat, #E8DDE6); color: #4A3A5A; box-shadow: inset 0 -3px 0 rgba(0, 0, 0, .06);
}
.rec-cat__name { word-break: keep-all; overflow-wrap: anywhere; }
.rec-cat__check {
  position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 50%;
  display: none; align-items: center; justify-content: center; background: var(--c-bori-text); color: #fff;
}
.rec-cat[aria-pressed="true"] { border-color: var(--c-bori-text); background: var(--c-bori-bg); }
.rec-cat[aria-pressed="true"] .rec-cat__check { display: inline-flex; }
.rec-cat--single { flex-direction: row; justify-content: flex-start; min-height: 64px; padding: 8px 14px; gap: 12px; font-size: 17px; box-shadow: none; border: 2px solid var(--line); background: #FBF7FA; }
.rec-hint { font-size: 15px; text-align: center; color: var(--text-soft); min-height: 1.4em; }
.rec-hint.is-over { color: var(--expense); }
.rec-locked-amount { display: flex; align-items: baseline; justify-content: center; gap: 8px; padding: 6px 0; }
.rec-date-row { display: flex; gap: 8px; align-items: center; }
.rec-date-row .input { flex: 1 1 auto; min-width: 0; }
.rec-date-row .chip { padding: 8px 12px; }
.rec-note {
  display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: var(--r-md);
  background: #FFF6DA; color: var(--text); font-size: 15px; line-height: 1.5;
}
.rec-note .icon { margin-top: 2px; color: #8A5A00; }
.rec-sticker-row { display: flex; gap: 12px; align-items: center; }
.rec-stkbtn {
  width: 76px; height: 76px; flex: none; border-radius: var(--r-md); border: 2px dashed var(--line-strong);
  background: #fff; color: var(--text-soft); display: inline-flex; align-items: center; justify-content: center;
  touch-action: manipulation; transition: transform .12s ease;
}
.rec-stkbtn:active { transform: scale(.94); }
.rec-stkbtn.has-sticker { border: 2px solid var(--c-bori); background: var(--c-bori-bg); }
.rec-stkgrid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.rec-stk {
  aspect-ratio: 1; min-height: 64px; border-radius: var(--r-md); border: 2px solid transparent; background: #FBF7FA;
  display: flex; align-items: center; justify-content: center; padding: 4px; touch-action: manipulation;
}
.rec-stk[aria-pressed="true"] { border-color: var(--c-bori-text); background: var(--c-bori-bg); }
.rec-stk img { width: 80%; height: 80%; }
.rec-savebar {
  position: sticky; bottom: 0; z-index: 4;
  margin: 0 calc(-1 * var(--pad)); padding: 16px var(--pad) calc(10px + var(--safe-bottom));
  background: linear-gradient(to bottom, rgba(238, 247, 253, 0), var(--screen-bg) 40%);
}
.rec-kind-pill { display: flex; gap: 8px; flex-wrap: wrap; }
`;

/** el.append() that skips null/false and flattens arrays (native append would print "null"). */
function put(el, ...kids) {
  el.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

function ensureStyle() {
  if (!document.getElementById(STYLE_ID)) document.head.append(h('style', { id: STYLE_ID }, CSS));
}

const LINK_NOTES = {
  start: '처음 가진 돈 기록이라 금액·분류·날짜는 바꿀 수 없어. 메모랑 스티커는 마음대로 바꿔도 돼!',
  exchange: '포인트를 돈으로 바꾼 기록이라 금액·분류·날짜는 바꿀 수 없어. 메모랑 스티커는 마음대로 바꿔도 돼!',
  goal_purchase: '저금통 목표로 산 기록이라 금액·분류·날짜는 바꿀 수 없어. 메모랑 스티커는 마음대로 바꿔도 돼!',
};
const LINK_NOTE_DEFAULT = '다른 기록과 이어져 있어서 금액·분류·날짜는 바꿀 수 없어. 메모랑 스티커는 바꿀 수 있어!';

/** Spendable effect of one transaction record (SPEC §3 derived values). */
function effect(t) {
  if (t.kind === 'income' || t.kind === 'from_jar') return t.amount;
  return -t.amount; // expense, to_jar
}

export default {
  id: 'record',
  tab: null,
  render(root, ctx) {
    ensureStyle();
    // `today`/`minDate` are refreshed when the date changes while the form is open (refreshToday).
    let today = store.todayKey();
    let minDate = addYears(today, -2);
    const editId = ctx.params.get('id');
    const bori = () => charInfo('bori').name;

    // ------------------------------------------------------------------ edit target
    let tx = null;
    if (editId) {
      tx = store.getTransaction(editId);
      if (!tx || (tx.kind !== 'income' && tx.kind !== 'expense')) {
        put(root,
          screenHeader({ title: '기록 고치기', back: true }),
          card(emptyState({
            characterId: 'bori',
            text: tx ? '저금통에 넣고 꺼낸 기록은 저금통에서 볼 수 있어.' : '이 기록을 찾을 수 없어. 벌써 지워졌나 봐.',
            action: { label: tx ? '저금통으로' : '기록장으로', href: tx ? '#/savings' : '#/ledger', icon: tx ? 'piggy' : 'book' },
          })),
        );
        return undefined;
      }
    }
    const isEdit = !!tx;
    const linked = isEdit && !!tx.link;

    const state = {
      kind: isEdit ? tx.kind : (ctx.params.get('kind') === 'income' ? 'income' : 'expense'),
      amount: isEdit ? tx.amount : 0,
      categoryId: isEdit ? tx.categoryId : null,
      date: isEdit ? tx.date : today,
      memo: isEdit ? (tx.memo || '') : '',
      sticker: isEdit ? (tx.sticker || null) : null,
    };
    let done = false; // set after a successful save/delete (the screen is about to close)
    let dateTouched = isEdit; // false while a new record still has the default date ("today")
    const initial = { ...state };

    // ------------------------------------------------------------------ draft (restore)
    const draftKey = ctx.params.toString();
    let restored = false;
    {
      const d = readDraft(draftKey);
      const ds = d && d.state;
      if (ds && (!isEdit || d.updatedAt === tx.updatedAt)) {
        if (!isEdit && (ds.kind === 'income' || ds.kind === 'expense')) state.kind = ds.kind;
        if (!linked && Number.isSafeInteger(ds.amount) && ds.amount >= 0 && ds.amount <= 10_000_000) state.amount = ds.amount;
        if (!linked && typeof ds.categoryId === 'string') {
          const c = store.getCategory(ds.categoryId);
          if (c && c.kind === state.kind && (!c.archived || ds.categoryId === initial.categoryId)) state.categoryId = c.id;
        }
        if (!linked && d.dateTouched && typeof ds.date === 'string' && ds.date >= minDate && ds.date <= today) {
          state.date = ds.date;
          dateTouched = true;
        }
        if (typeof ds.memo === 'string') state.memo = ds.memo.slice(0, MEMO_MAX);
        if (ds.sticker === null) state.sticker = null;
        else if (ds.sticker && typeof ds.sticker === 'object') {
          try { if (store.resolveSticker(ds.sticker)) state.sticker = ds.sticker; } catch { /* sticker gone */ }
        }
        restored = true;
      }
    }

    function isDirty() {
      if (done) return false;
      if (isEdit) {
        return state.amount !== initial.amount || state.categoryId !== initial.categoryId || state.date !== initial.date
          || state.memo !== initial.memo || JSON.stringify(state.sticker) !== JSON.stringify(initial.sticker);
      }
      return state.amount > 0 || !!state.categoryId || state.memo.trim() !== '' || !!state.sticker
        || (dateTouched && state.date !== store.todayKey());
    }
    let lg = null; // leave guard, created once the form exists
    /** After every change: keep the draft and the "그만 적을까?" guard in step with the form. */
    function changed() {
      if (!lg || done) return;
      if (isDirty()) writeDraft({ key: draftKey, updatedAt: isEdit ? tx.updatedAt : null, dateTouched, state });
      else clearDraft();
      lg.update();
    }

    // ------------------------------------------------------------------ header + bori
    const speechText = () => {
      if (isEdit) return linked ? '이 기록은 메모랑 스티커만 바꿀 수 있어!' : '고칠 곳이 있으면 바꾸고 저장해줘!';
      return state.kind === 'income' ? '와, 돈이 들어왔어? 얼마인지 적어줘!' : '오늘 쓴 돈, 같이 적어볼까?';
    };
    const sp = speech('bori', speechText());

    // ------------------------------------------------------------------ kind toggle
    let kindEl;
    const kindBtns = {};
    if (!isEdit) {
      const mk = (kind, label) => {
        const b = h('button', { type: 'button', 'aria-pressed': state.kind === kind, dataset: { kind } }, label);
        b.addEventListener('click', () => setKind(kind));
        kindBtns[kind] = b;
        return b;
      };
      kindEl = h('div', { class: 'segmented', role: 'group', 'aria-label': '기록 종류' }, mk('income', '들어온 돈'), mk('expense', '쓴 돈'));
    } else {
      kindEl = h('div', { class: 'rec-kind-pill' },
        pill(tx.kind === 'income' ? '들어온 돈 기록' : '쓴 돈 기록', tx.kind === 'income' ? '#D7F3E7' : '#FFE1E8', { icon: tx.kind === 'income' ? 'plus' : 'minus' }),
      );
    }

    function setKind(kind) {
      if (state.kind === kind) return;
      state.kind = kind;
      const cat = state.categoryId ? store.getCategory(state.categoryId) : null;
      if (!cat || cat.kind !== kind) state.categoryId = null;
      for (const [k, b] of Object.entries(kindBtns)) b.setAttribute('aria-pressed', String(k === kind));
      sp.setText(speechText());
      catTitle.textContent = catTitleText();
      memoEl.placeholder = memoPlaceholder();
      renderCats();
      updateHint();
      changed();
    }

    // ------------------------------------------------------------------ amount
    const hintEl = h('p', { class: 'rec-hint', 'aria-live': 'polite' });
    let amountEl;
    if (linked) {
      amountEl = card({ class: 'stack-sm' },
        h('div', { class: 'row-between' }, h('span', { class: 'field__label' }, '금액'), h('span', { class: 'muted small row' }, icon('lock', 16), '바꿀 수 없어')),
        h('p', { class: 'rec-locked-amount' },
          h('span', { class: ['big-num', tx.kind === 'income' ? 'income' : 'expense'] }, `${tx.kind === 'income' ? '+' : '-'}${formatWon(tx.amount)}`)),
      );
    } else {
      const amt = amountInput({
        value: state.amount,
        label: '금액',
        onChange: (n) => { state.amount = n; updateHint(); changed(); },
      });
      amountEl = card({ class: 'stack-sm' }, amt, hintEl);
    }

    function availableToSpend() {
      const { spendable } = store.getBalances();
      // In edit mode the old expense is already subtracted from spendable.
      return spendable + (isEdit && tx.kind === 'expense' ? tx.amount : 0);
    }
    function updateHint() {
      if (linked) return;
      hintEl.classList.remove('is-over');
      if (state.kind !== 'expense') {
        hintEl.textContent = state.amount > 0 ? `들어온 돈 ${formatWon(state.amount)}을 적을게` : '받은 돈을 적어줘';
        return;
      }
      const avail = availableToSpend();
      const over = state.amount - Math.max(avail, 0);
      if (state.amount > 0 && over > 0) {
        hintEl.classList.add('is-over');
        hintEl.textContent = `쓸 수 있는 돈(${formatWon(avail)})보다 ${formatWon(over)} 많아`;
      } else {
        hintEl.textContent = `지금 쓸 수 있는 돈 ${formatWon(avail)}`;
      }
    }

    // ------------------------------------------------------------------ categories
    const catTitleText = () => (state.kind === 'income' ? '어디서 받은 돈이야?' : '어디에 쓴 돈이야?');
    const catTitle = h('h2', { class: 'section-title', id: 'rec-cat-title' }, catTitleText());
    const catGrid = h('div', { class: 'rec-cats', role: 'group', 'aria-labelledby': 'rec-cat-title' });
    const catSection = h('section', { class: 'rec-section' }, catTitle, catGrid);

    function catButton(c, { single = false } = {}) {
      const pressed = state.categoryId === c.id;
      const b = h('button', {
        type: 'button',
        class: ['rec-cat', single ? 'rec-cat--single' : ''],
        'aria-pressed': single ? null : pressed,
        disabled: single,
        dataset: { cat: c.id },
        style: { '--cat': c.color },
      },
        h('span', { class: 'rec-cat__icon' }, icon(c.icon || 'etc', 24)),
        h('span', { class: 'rec-cat__name' }, c.name),
        single ? null : h('span', { class: 'rec-cat__check' }, icon('check', 14, { strokeWidth: 3 })),
      );
      if (!single) {
        b.addEventListener('click', () => {
          state.categoryId = c.id;
          for (const el of catGrid.querySelectorAll('.rec-cat')) el.setAttribute('aria-pressed', String(el.dataset.cat === c.id));
          changed();
        });
      }
      return b;
    }

    function renderCats() {
      clear(catGrid);
      if (linked) {
        const c = store.getCategory(tx.categoryId) || { id: tx.categoryId, name: '기타', color: '#E8DDE6', icon: 'etc' };
        catGrid.style.gridTemplateColumns = '1fr';
        put(catGrid, catButton(c, { single: true }));
        return;
      }
      const cats = store.getCategories(state.kind);
      // Edit mode: keep the record's own category even if it was archived since.
      if (isEdit && state.categoryId && !cats.some((c) => c.id === state.categoryId)) {
        const own = store.getCategory(state.categoryId);
        if (own && own.kind === state.kind) cats.unshift(own);
      }
      put(catGrid, cats.map((c) => catButton(c)));
    }

    // ------------------------------------------------------------------ date
    const dateHint = h('p', { class: 'field__hint' });
    const dateInput = h('input', {
      class: 'input', type: 'date', id: 'rec-date', value: state.date, max: today, min: minDate,
      disabled: linked, 'aria-describedby': 'rec-date-hint',
    });
    dateHint.id = 'rec-date-hint';
    const quickDay = (label, key) => {
      const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': state.date === key, dataset: { day: key } }, label);
      b.addEventListener('click', () => setDate(b.dataset.day)); // dataset follows refreshToday()
      return b;
    };
    const dayChips = linked ? [] : [quickDay('오늘', today), quickDay('어제', addDays(today, -1))];
    for (const c of dayChips) c.addEventListener('click', () => { dateTouched = true; });
    /** The local date changed (screen left open across midnight): move "today" along. */
    function refreshToday() {
      const now = store.todayKey();
      if (now === today) return;
      today = now;
      minDate = addYears(today, -2);
      dateInput.max = today;
      dateInput.min = minDate;
      if (dayChips.length) {
        dayChips[0].dataset.day = today;
        dayChips[1].dataset.day = addDays(today, -1);
      }
      // A new record whose date the child never chose stays "today".
      if (!isEdit && !dateTouched) setDate(today);
      else setDate(state.date, { fromInput: true });
    }
    dateInput.addEventListener('focus', refreshToday);
    function setDate(key, { fromInput = false } = {}) {
      state.date = key;
      if (!fromInput) dateInput.value = key;
      dateHint.textContent = key ? formatDateKo(key) : '날짜를 골라줘';
      for (const c of dayChips) c.setAttribute('aria-pressed', String(c.dataset.day === key));
      changed();
    }
    dateInput.addEventListener('change', () => {
      dateTouched = true;
      refreshToday();
      const v = dateInput.value;
      if (!v) { setDate('', { fromInput: true }); return; }
      if (v > today) { ctx.toast('아직 오지 않은 날은 고를 수 없어', { type: 'error' }); setDate(today); return; }
      if (v < minDate) { ctx.toast('2년보다 더 예전 날짜는 고를 수 없어', { type: 'error' }); setDate(minDate); return; }
      setDate(v, { fromInput: true });
    });
    setDate(state.date);
    const dateSection = h('section', { class: 'rec-section' },
      h('h2', { class: 'section-title' }, h('label', { for: 'rec-date' }, '언제야?')),
      h('div', { class: 'rec-date-row' }, dateInput, dayChips),
      dateHint,
    );

    // ------------------------------------------------------------------ memo
    const memoPlaceholder = () => (state.kind === 'income' ? '누가 줬는지 적어볼까? (안 써도 돼)' : '무엇을 샀는지 적어볼까? (안 써도 돼)');
    const memoEl = h('textarea', {
      class: 'textarea', id: 'rec-memo', rows: 2, maxlength: MEMO_MAX, placeholder: memoPlaceholder(),
      value: state.memo, 'aria-describedby': 'rec-memo-count',
    });
    memoEl.value = state.memo;
    const counter = h('p', { class: 'counter', id: 'rec-memo-count' });
    const updateCounter = () => {
      const n = memoEl.value.length;
      counter.textContent = `${n} / ${MEMO_MAX}`;
      counter.classList.toggle('is-over', n > MEMO_MAX);
    };
    memoEl.addEventListener('input', () => { state.memo = memoEl.value; updateCounter(); changed(); });
    updateCounter();
    const memoSection = h('section', { class: 'rec-section' },
      h('h2', { class: 'section-title' }, h('label', { for: 'rec-memo' }, '메모')),
      memoEl, counter,
    );

    // ------------------------------------------------------------------ sticker
    const stkBtn = h('button', { type: 'button', class: 'rec-stkbtn', id: 'rec-sticker' });
    const stkText = h('p', { class: 'small muted' });
    const stkRemove = button('떼기', { variant: 'ghost', size: 'sm', icon: 'close', onClick: () => { state.sticker = null; renderSticker(); } });
    stkBtn.addEventListener('click', openStickerSheet);
    function renderSticker() {
      clear(stkBtn);
      if (state.sticker) {
        stkBtn.classList.add('has-sticker');
        stkBtn.setAttribute('aria-label', '스티커 바꾸기');
        put(stkBtn, stickerImg(state.sticker, 56, { alt: '' }));
        let name = '스티커';
        try { name = store.resolveSticker(state.sticker).name; } catch { /* keep default */ }
        stkText.textContent = `${name} 스티커를 붙였어! 누르면 바꿀 수 있어.`;
        stkRemove.hidden = false;
      } else {
        stkBtn.classList.remove('has-sticker');
        stkBtn.setAttribute('aria-label', '스티커 고르기');
        put(stkBtn, icon('plus', 28));
        stkText.textContent = '기록에 스티커를 붙여볼까? (안 붙여도 돼)';
        stkRemove.hidden = true;
      }
      changed();
    }
    function openStickerSheet() {
      ctx.sheet({
        title: '스티커 고르기',
        content: (s) => {
          const owned = store.getOwnedStickers();
          const custom = store.getCustomStickers();
          const same = (a, b) => !!a && !!b && a.type === b.type && (a.key ?? a.id) === (b.key ?? b.id);
          const tile = (ref, name) => {
            const b = h('button', { type: 'button', class: 'rec-stk', 'aria-pressed': same(state.sticker, ref), 'aria-label': name },
              stickerImg(ref, 52, { alt: '' }));
            b.addEventListener('click', () => { state.sticker = ref; renderSticker(); s.close(); });
            return b;
          };
          if (!owned.length && !custom.length) {
            return emptyState({
              characterId: 'mollang',
              text: '아직 모은 스티커가 없어. 미션을 하면 스티커를 받을 수 있어!',
              action: button('미션 보러 가기', { variant: 'soft', icon: 'star', onClick: () => ctx.navigate('/missions') }),
            });
          }
          return h('div', { class: 'stack' },
            owned.length ? h('h3', { class: 'card__title' }, `모은 스티커 ${owned.length}개`) : null,
            owned.length ? h('div', { class: 'rec-stkgrid' }, owned.map((st) => tile({ type: 'catalog', key: st.key }, st.name))) : null,
            custom.length ? h('h3', { class: 'card__title' }, '내가 만든 스티커') : null,
            custom.length ? h('div', { class: 'rec-stkgrid' }, custom.map((c, i) => tile({ type: 'custom', id: c.id }, `내가 만든 스티커 ${i + 1}`))) : null,
            state.sticker ? button('스티커 떼기', { variant: 'ghost', block: true, icon: 'close', onClick: () => { state.sticker = null; renderSticker(); s.close(); } }) : null,
          );
        },
      });
    }
    renderSticker();
    const stickerSection = h('section', { class: 'rec-section' },
      h('h2', { class: 'section-title' }, '스티커'),
      h('div', { class: 'rec-sticker-row' }, stkBtn, h('div', { class: 'grow stack-sm' }, stkText, h('div', null, stkRemove))),
    );

    // ------------------------------------------------------------------ overspend + save
    async function askOverspend(err) {
      const shortfall = Number(err.shortfall) || 0;
      const jarFree = Number(err.jarFree) || 0;
      const canCover = shortfall > 0 && jarFree >= shortfall;
      const choices = [];
      if (canCover) {
        choices.push({ label: '저금통에서 꺼내기', value: 'cover', variant: 'primary', hint: `저금통에서 ${formatWon(shortfall)}을 꺼내서 쓸게` });
      }
      choices.push({ label: '그대로 적어두기', value: 'record', variant: canCover ? 'soft' : 'primary', hint: '쓸 수 있는 돈이 마이너스로 적혀' });
      const message = canCover
        ? `쓸 수 있는 돈보다 ${formatWon(shortfall)} 많아. 어떻게 할까?`
        : `쓸 수 있는 돈보다 ${formatWon(shortfall)} 많아. 저금통 돈(${formatWon(jarFree)})으로도 모자라서 꺼낼 수는 없어. 어떻게 할까?`;
      return ctx.choice({ title: '앗, 돈이 모자라!', message, choices, cancelLabel: '취소', characterId: 'bori' });
    }

    /** Runs fn('ask'); on OVERSPEND asks and re-runs with the chosen mode. null = cancelled. */
    async function withOverspend(fn) {
      try {
        return await fn('ask');
      } catch (err) {
        if (!err || err.code !== 'OVERSPEND') throw err;
        const mode = await askOverspend(err);
        if (mode !== 'cover' && mode !== 'record') return null;
        return fn(mode);
      }
    }

    function invalid(msg, target) {
      ctx.toast(msg, { type: 'error' });
      if (target) {
        try { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* old browser */ }
      }
    }

    async function onSave() {
      if (done) return;
      refreshToday(); // the default date means "today" at the moment of saving
      const memo = memoEl.value;
      if (!linked) {
        if (!Number.isSafeInteger(state.amount) || state.amount < 1) return invalid('얼마인지 적어줘!', amountEl);
        if (!state.categoryId) return invalid(state.kind === 'income' ? '어디서 받은 돈인지 골라줘!' : '어디에 쓴 돈인지 골라줘!', catSection);
        if (!state.date) return invalid('날짜를 골라줘!', dateSection);
      }
      if (memo.length > MEMO_MAX) return invalid(`메모는 ${MEMO_MAX}글자까지 쓸 수 있어`, memoSection);

      if (isEdit) {
        const patch = linked
          ? { memo, sticker: state.sticker }
          : { amount: state.amount, categoryId: state.categoryId, date: state.date, memo, sticker: state.sticker };
        const res = await withOverspend((mode) => store.updateTransaction(tx.id, { ...patch, overspend: mode }));
        if (!res) return;
        finished();
        ctx.toast(`${bori()}: 기록을 고쳤어!`, { type: 'success' });
        await ctx.back('/ledger');
        return;
      }

      const data = { kind: state.kind, amount: state.amount, categoryId: state.categoryId, date: state.date, memo, sticker: state.sticker };
      const res = await withOverspend((mode) => store.addTransaction({ ...data, overspend: mode }));
      if (!res) return;
      finished();
      try { await ctx.celebrate(res.rewards, { characterId: 'bori' }); } catch { /* overlay problem must not block leaving */ }
      let line = '';
      try { line = store.getAdvice('afterRecord').text; } catch { /* fall back below */ }
      ctx.toast(`${bori()}: ${line || '잘 적었어!'}`, { type: 'success', duration: 4200 });
      await ctx.back('/home');
    }

    /** Saved or deleted: the form is no longer "unsaved". */
    function finished() {
      done = true;
      clearDraft();
      if (lg) lg.release();
    }

    // ------------------------------------------------------------------ delete
    function deleteMessage() {
      const lines = [];
      const all = store.getTransactions({ kinds: ['income', 'expense', 'to_jar', 'from_jar'] });
      let removed = [tx];
      const link = tx.link;
      if (link && link.type === 'exchange') {
        const ex = store.getExchanges().find((e) => e.id === link.refId);
        lines.push(ex ? `바꿨던 ${formatPoints(ex.points)}, 포인트가 다시 돌아가.` : '바꿨던 포인트가 다시 돌아가.');
        removed = all.filter((t) => t.id === tx.id || (t.link && t.link.type === 'exchange' && t.link.refId === link.refId));
        const saved = removed.filter((t) => t.kind === 'to_jar').reduce((s, t) => s + t.amount, 0);
        if (saved > 0) lines.push(`그때 저금통에 넣었던 ${formatWon(saved)}도 같이 빠져.`);
      } else if (link && link.type === 'goal_purchase') {
        const g = store.getGoal(link.refId);
        lines.push(g ? `'${g.name}' 목표가 저금통에 다시 생기고, 모은 돈도 목표로 돌아가.` : '저금통 목표가 다시 생기고, 모은 돈도 목표로 돌아가.');
        removed = all.filter((t) => t.id === tx.id || (t.link && t.link.type === 'goal_purchase' && t.link.refId === link.refId));
      } else if (link && link.type === 'start') {
        lines.push('처음 가진 돈 기록이 사라져.');
      } else if (tx.kind === 'expense') {
        const covers = all.filter((t) => t.link && t.link.type === 'cover' && t.link.refId === tx.id);
        const back = covers.reduce((s, t) => s + t.amount, 0);
        if (back > 0) lines.push(`저금통에서 꺼냈던 ${formatWon(back)}은 다시 저금통으로 돌아가.`);
        removed = [tx, ...covers];
      }
      const after = store.getBalances().spendable - removed.reduce((s, t) => s + effect(t), 0);
      if (after < 0) lines.push(`지우고 나면 쓸 수 있는 돈이 ${formatWon(after)}이 돼.`);
      lines.push('지운 기록은 되돌릴 수 없어.');
      return h('div', { class: 'stack-sm' }, lines.map((l) => h('p', null, l)));
    }

    async function onDelete() {
      if (done) return;
      const ok = await ctx.confirm({
        title: '이 기록을 지울까?', message: deleteMessage(), okLabel: '지우기', cancelLabel: '그만두기', danger: true, characterId: 'bori',
      });
      if (!ok) return;
      await store.deleteTransaction(tx.id);
      finished();
      ctx.toast(tx.link && tx.link.type === 'exchange' ? '기록을 지웠어. 포인트가 다시 돌아왔어!' : '기록을 지웠어', { type: 'success' });
      await ctx.back('/ledger');
    }

    // ------------------------------------------------------------------ assemble
    const saveBtn = button(isEdit ? '고친 내용 저장하기' : '저장하기', {
      variant: 'primary', size: 'lg', block: true, icon: 'check', className: 'rec-save', onClick: onSave,
    });

    put(root,
      screenHeader({ title: isEdit ? '기록 고치기' : '기록하기', back: () => lg.back() }),
      sp,
      kindEl,
      linked ? h('div', { class: 'rec-note', role: 'note' }, icon('info', 20), h('p', null, LINK_NOTES[tx.link.type] || LINK_NOTE_DEFAULT)) : null,
      h('section', { class: 'rec-section' }, h('h2', { class: 'section-title' }, '얼마야?'), amountEl),
      catSection,
      dateSection,
      memoSection,
      stickerSection,
      isEdit ? button('이 기록 지우기', { variant: 'danger', block: true, icon: 'trash', className: 'rec-delete mt-8', onClick: onDelete }) : null,
      h('div', { class: 'rec-savebar' }, saveBtn),
    );
    renderCats();
    updateHint();

    // Keep the form as typed; only refresh parts that come from the store.
    ctx.onStoreChange(() => {
      if (done) return;
      renderCats();
      renderSticker();
      updateHint();
    });
    ctx.onDayChange(() => { if (!done) refreshToday(); });

    lg = leaveGuard({
      isDirty,
      title: isEdit ? '고치던 걸 그만할까?' : '그만 적을까?',
      message: isEdit ? '바꾼 내용은 저장되지 않아.' : '지금 적은 건 사라져.',
      okLabel: isEdit ? '그만하기' : '그만 적기',
      cancelLabel: isEdit ? '계속 고치기' : '계속 적기',
      characterId: 'bori',
      onLeave: clearDraft,
    });
    // Armed after the router has finished showing the screen (it moves focus to the <h1> first).
    setTimeout(changed, 0);
    if (restored && isDirty()) ctx.toast(`${bori()}: 적던 기록을 다시 가져왔어!`);
    return () => { lg.release(); };
  },
};
