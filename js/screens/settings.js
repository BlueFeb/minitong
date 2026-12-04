// settings.js — 설정 (미니). Owned by screens-A.
// Kid-facing bits keep 미니's voice; parent-facing explanations use plain 해요체.
import { h, clear, formatNumber } from '../ui/dom.js';
import {
  screenHeader, speech, card, button, iconButton, pill, icon, guard, isStoreError,
} from '../ui/components.js';
import { play } from '../ui/sound.js';
import { store } from '../core/store.js';
import { LIMITS, CATEGORY_COLORS, DEFAULT_NICKNAME } from '../core/catalog.js';
import { APP_VERSION } from '../ui/version.js'; // shared constant, kept in step with sw.js VERSION

const COLOR_NAMES = {
  '#FFB5C5': '분홍', '#A9D6F5': '하늘', '#CDB8F5': '보라', '#FFCBA4': '살구',
  '#A8E6CF': '민트', '#FFE58A': '노랑', '#F5C6E6': '연분홍', '#E8DDE6': '회색',
};

function endsWithBatchim(word) {
  const w = String(word ?? '');
  const code = w.charCodeAt(w.length - 1) - 0xAC00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}

const charLength = (s) => Array.from(String(s ?? '')).length;

let uid = 0;
const fid = (p) => `set-${p}-${++uid}`;

function formatDateTimeKo(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = d.getHours();
  const ampm = hh < 12 ? '오전' : '오후';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${ampm} ${h12}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function sectionTitle(text) {
  return h('h2', { class: 'section-title' }, text);
}

/** An <input type=text> for small whole numbers (numeric keyboard on phones). */
function numberInput({ id, value, label }) {
  return h('input', {
    class: 'input num', id, type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4,
    autocomplete: 'off', value: String(value), 'aria-label': label,
    style: { width: '92px', textAlign: 'center', fontSize: '20px', padding: '10px 8px' },
  });
}

function parseRate(v) {
  const s = String(v).trim();
  if (!/^\d{1,4}$/.test(s)) return null;
  const n = Number(s);
  return n >= LIMITS.rateMin && n <= LIMITS.rateMax ? n : null;
}

export default {
  id: 'settings',
  tab: 'home',
  render(root, ctx) {
    const updaters = [];
    const timers = new Set();
    const later = (fn, ms = 0) => {
      const t = setTimeout(() => { timers.delete(t); fn(); }, ms);
      timers.add(t);
    };
    const updateAll = () => updaters.forEach((u) => { try { u(); } catch (err) { console.error(err); } });

    // ================================================================ 내 이름
    function profileSection() {
      const id = fid('nick');
      let saved = store.getProfile().nickname;
      const input = h('input', {
        class: 'input', id, type: 'text', maxlength: LIMITS.nicknameMax, value: saved,
        autocomplete: 'off', placeholder: DEFAULT_NICKNAME, enterkeyhint: 'done',
      });
      const counter = h('span', { class: 'counter' });
      const err = h('p', { class: 'field__error', role: 'alert' });
      const saveBtn = button('저장', {
        variant: 'primary', size: 'sm', className: 'set-nick-save',
        onClick: async () => {
          if (!valid()) { input.focus(); return; }
          const { profile } = await store.updateProfile({ nickname: input.value.trim() });
          saved = profile.nickname;
          input.value = saved;
          ctx.toast(`이제 "${saved}"${endsWithBatchim(saved) ? '이라고' : '라고'} 부를게!`, { type: 'success' });
          later(sync);
        },
      });
      saveBtn.style.flex = 'none';
      function valid() { return charLength(input.value.trim()) <= LIMITS.nicknameMax; }
      function sync() {
        const len = charLength(input.value.trim());
        counter.textContent = `${len} / ${LIMITS.nicknameMax}`;
        counter.classList.toggle('is-over', len > LIMITS.nicknameMax);
        err.textContent = valid() ? '' : `이름은 ${LIMITS.nicknameMax}글자까지 쓸 수 있어요.`;
        const dirty = input.value.trim() !== saved && !(input.value.trim() === '' && saved === DEFAULT_NICKNAME);
        if (!saveBtn.classList.contains('is-busy')) saveBtn.disabled = !dirty || !valid();
      }
      input.addEventListener('input', sync);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && !saveBtn.disabled) { e.preventDefault(); saveBtn.click(); } });
      updaters.push(() => {
        const next = store.getProfile().nickname;
        const dirty = input.value.trim() !== saved;
        saved = next;
        if (!dirty) input.value = next;
        sync();
      });
      sync();
      return [
        sectionTitle('내 이름'),
        card({ class: 'stack-sm' },
          h('div', { class: 'row-between' }, h('label', { class: 'field__label', for: id }, '부르는 이름'), counter),
          h('div', { class: 'row' }, h('div', { class: 'grow' }, input), saveBtn),
          err,
          h('p', { class: 'field__hint' }, `비워두고 저장하면 "${DEFAULT_NICKNAME}"이라고 불러요.`),
        ),
      ];
    }

    // ================================================================ 친구들 · 미션
    function friendsSection() {
      return [
        sectionTitle('친구들과 미션'),
        card({ style: { paddingTop: '6px', paddingBottom: '6px' } },
          h('a', { href: '#/characters', class: 'list-row' },
            h('span', { class: 'list-row__icon', style: { background: 'linear-gradient(135deg, #FFD3DE, #E6DCFA)' } },
              h('img', { src: 'assets/img/ribbon.png', alt: '', width: 28, height: 28 })),
            h('span', { class: 'list-row__main' },
              h('span', { class: 'list-row__title' }, '캐릭터 바꾸기'),
              h('span', { class: 'list-row__sub' }, '친구들을 내 그림이나 사진으로 바꿔요')),
            icon('chevron-right', 22)),
          h('a', { href: '#/missions?manage=1', class: 'list-row' },
            h('span', { class: 'list-row__icon', style: { background: 'var(--c-kong-bg)' } }, icon('star', 22)),
            h('span', { class: 'list-row__main' },
              h('span', { class: 'list-row__title' }, '미션 관리'),
              h('span', { class: 'list-row__sub' }, '미션 추가, 포인트, 요일 바꾸기')),
            icon('chevron-right', 22)),
        ),
      ];
    }

    // ================================================================ 포인트 비율
    function rateSection() {
      let s = store.getSettings();
      let savedP = s.pointsPer;
      let savedW = s.wonPer;
      const pId = fid('pts');
      const pIn = numberInput({ id: pId, value: savedP, label: '포인트' });
      const wIn = numberInput({ id: fid('won'), value: savedW, label: '원' });
      const err = h('p', { class: 'field__error', role: 'alert' });
      const example = h('p', { class: 'small muted' });
      const saveBtn = button('비율 저장', {
        variant: 'primary', size: 'sm', className: 'set-rate-save',
        onClick: async () => {
          const p = parseRate(pIn.value);
          const w = parseRate(wIn.value);
          if (p === null || w === null) { sync(); return; }
          const { settings } = await store.updateSettings({ pointsPer: p, wonPer: w });
          savedP = settings.pointsPer;
          savedW = settings.wonPer;
          ctx.toast('포인트 비율을 바꿨어요.', { type: 'success' });
          later(sync);
        },
      });
      function sync() {
        const p = parseRate(pIn.value);
        const w = parseRate(wIn.value);
        const ok = p !== null && w !== null;
        err.textContent = ok ? '' : `${LIMITS.rateMin}부터 ${formatNumber(LIMITS.rateMax)}까지의 숫자로 적어주세요.`;
        pIn.setAttribute('aria-invalid', String(p === null));
        wIn.setAttribute('aria-invalid', String(w === null));
        if (ok) {
          const won = Math.floor((300 * w) / p);
          example.textContent = `예) 미션 300점을 바꾸면 ${formatNumber(won)}원이 돼요.`;
        }
        const dirty = ok && (p !== savedP || w !== savedW);
        if (!saveBtn.classList.contains('is-busy')) saveBtn.disabled = !dirty;
      }
      const onInput = (e) => {
        const cleaned = e.target.value.replace(/[^0-9]/g, '');
        if (cleaned !== e.target.value) e.target.value = cleaned;
        sync();
      };
      pIn.addEventListener('input', onInput);
      wIn.addEventListener('input', onInput);
      updaters.push(() => {
        s = store.getSettings();
        const dirty = parseRate(pIn.value) !== savedP || parseRate(wIn.value) !== savedW;
        savedP = s.pointsPer;
        savedW = s.wonPer;
        if (!dirty) { pIn.value = String(savedP); wIn.value = String(savedW); }
        sync();
      });
      sync();
      return [
        sectionTitle('포인트 비율'),
        card({ class: 'stack-sm' },
          h('p', { class: 'small' }, '미션으로 모은 포인트를 돈으로 바꿀 때의 비율이에요. 기본은 1점 = 1원이에요.'),
          h('div', { class: 'row center wrap', style: { gap: '8px', padding: '6px 0' } },
            h('label', { class: 'row', style: { gap: '6px' } }, pIn, h('span', { class: 'num', style: { fontSize: '20px' } }, '점')),
            h('span', { class: 'num', style: { fontSize: '22px' }, 'aria-hidden': 'true' }, '='),
            h('label', { class: 'row', style: { gap: '6px' } }, wIn, h('span', { class: 'num', style: { fontSize: '20px' } }, '원')),
          ),
          err,
          example,
          saveBtn,
        ),
      ];
    }

    // ================================================================ 자동 저금
    function autoSaveSection() {
      const options = [{ v: 0, label: '안 해요' }, { v: 10, label: '10%' }, { v: 20, label: '20%' }];
      const btns = options.map((o) => {
        const b = h('button', { type: 'button', 'aria-pressed': 'false', dataset: { v: o.v } }, o.label);
        b.addEventListener('click', guard(async () => {
          if (store.getSettings().autoSavePercent === o.v) return;
          await store.updateSettings({ autoSavePercent: o.v });
          play('pop');
          ctx.toast(o.v ? `이제 포인트를 바꿀 때 ${o.v}%는 저금통으로 가요.` : '자동 저금을 껐어요.', { type: 'success' });
        }, b));
        return b;
      });
      const sync = () => {
        const cur = store.getSettings().autoSavePercent;
        btns.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === cur)));
      };
      updaters.push(sync);
      sync();
      return [
        sectionTitle('저금통 자동 저금'),
        card({ class: 'stack-sm' },
          h('p', { class: 'small' }, '포인트를 돈으로 바꿀 때, 그중 일부를 저금통에 자동으로 넣어요.'),
          h('div', { class: 'segmented', role: 'group', 'aria-label': '자동 저금 비율', style: { boxShadow: 'none', background: 'var(--soft-bg)' } }, btns),
        ),
      ];
    }

    // ================================================================ 분류 관리
    function categorySection() {
      let kind = 'expense';
      const list = h('div', { class: 'list' });
      const archivedWrap = h('div', { class: 'stack-sm' });
      const kindBtns = [['expense', '쓴 돈'], ['income', '들어온 돈']].map(([k, label]) => {
        const b = h('button', { type: 'button', 'aria-pressed': String(k === kind) }, label);
        b.addEventListener('click', () => { kind = k; draw(); });
        return b;
      });

      function catIcon(c) {
        return h('span', { class: 'list-row__icon', style: { background: c.color, width: '38px', height: '38px', borderRadius: '12px' } }, icon(c.icon, 20));
      }

      function row(c) {
        const actions = [];
        actions.push(iconButton('edit', { label: `${c.name} 고치기`, variant: 'tint', size: 20, onClick: () => openEditor(c) }));
        if (!c.builtin) {
          actions.push(button('숨기기', {
            variant: 'ghost', size: 'sm', ariaLabel: `${c.name} 숨기기`,
            onClick: async () => {
              const ok = await ctx.confirm({
                title: `'${c.name}' 분류를 숨길까요?`,
                message: '기록할 때 고르는 목록에서 빠져요. 지난 기록은 그대로 남고, 나중에 다시 쓸 수 있어요.',
                okLabel: '숨기기',
              });
              if (!ok) return;
              await store.setCategoryArchived(c.id, true);
              ctx.toast(`'${c.name}' 분류를 숨겼어요.`, { type: 'success' });
            },
          }));
        }
        return h('div', { class: 'list-row', style: { gap: '10px' } },
          catIcon(c),
          h('span', { class: 'list-row__main' },
            h('span', { class: 'list-row__title' }, c.name),
            c.builtin ? h('span', { class: 'list-row__sub' }, '기본 분류') : null),
          h('span', { class: 'row', style: { gap: '6px', flex: 'none' } }, actions),
        );
      }

      function archivedRow(c) {
        return h('div', { class: 'list-row', style: { gap: '10px', opacity: '.9' } },
          catIcon(c),
          h('span', { class: 'list-row__main' }, h('span', { class: 'list-row__title muted' }, c.name)),
          button('다시 쓰기', {
            variant: 'soft', size: 'sm', ariaLabel: `${c.name} 다시 쓰기`,
            onClick: async () => {
              await store.setCategoryArchived(c.id, false);
              ctx.toast(`'${c.name}' 분류를 다시 쓸 수 있어요.`, { type: 'success' });
            },
          }),
        );
      }

      function draw() {
        kindBtns.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0 ? 'expense' : 'income') === kind)));
        const all = store.getCategories(kind, { includeArchived: true });
        const active = all.filter((c) => !c.archived);
        const archived = all.filter((c) => c.archived);
        clear(list).append(...active.map(row));
        clear(archivedWrap);
        if (archived.length) {
          archivedWrap.append(
            h('p', { class: 'field__label', style: { fontSize: '16px', marginTop: '4px' } }, `숨긴 분류 ${archived.length}개`),
            h('div', { class: 'list' }, archived.map(archivedRow)),
          );
        }
      }

      function openEditor(cat) {
        const isNew = !cat;
        const nameId = fid('cat-name');
        let color = cat ? cat.color : CATEGORY_COLORS[0];
        const input = h('input', {
          class: 'input', id: nameId, type: 'text', maxlength: LIMITS.categoryNameMax, value: cat ? cat.name : '',
          autocomplete: 'off', placeholder: kind === 'expense' ? '예) 책, 교통비' : '예) 세뱃돈, 심부름',
        });
        const counter = h('span', { class: 'counter' });
        const err = h('p', { class: 'field__error', role: 'alert' });
        const sync = () => {
          const len = charLength(input.value.trim());
          counter.textContent = `${len} / ${LIMITS.categoryNameMax}`;
          counter.classList.toggle('is-over', len > LIMITS.categoryNameMax);
          err.textContent = len > LIMITS.categoryNameMax ? `이름은 ${LIMITS.categoryNameMax}글자까지 쓸 수 있어요.` : '';
        };
        input.addEventListener('input', sync);
        sync();
        const swatches = CATEGORY_COLORS.map((c) => {
          const b = h('button', {
            type: 'button', role: 'radio', 'aria-checked': String(c === color), 'aria-label': COLOR_NAMES[c] || c,
            style: {
              width: '44px', height: '44px', borderRadius: '50%', border: '3px solid #fff', background: c, padding: '0',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text)',
            },
          });
          b.addEventListener('click', () => { color = c; paint(); });
          return b;
        });
        const paint = () => swatches.forEach((b, i) => {
          const on = CATEGORY_COLORS[i] === color;
          b.setAttribute('aria-checked', String(on));
          b.style.boxShadow = on ? '0 0 0 3px var(--text)' : '0 0 0 2px var(--line-strong)';
          clear(b);
          if (on) b.append(icon('check', 20, { strokeWidth: 3 }));
        });
        paint();
        ctx.sheet({
          title: isNew ? `새 분류 만들기 (${kind === 'expense' ? '쓴 돈' : '들어온 돈'})` : '분류 고치기',
          content: (s) => h('div', { class: 'stack' },
            h('div', { class: 'field' },
              h('div', { class: 'row-between' }, h('label', { class: 'field__label', for: nameId }, '이름'), counter),
              input, err),
            h('div', { class: 'field' },
              h('p', { class: 'field__label', id: `${nameId}-c` }, '색깔'),
              h('div', { class: 'row wrap', role: 'radiogroup', 'aria-labelledby': `${nameId}-c`, style: { gap: '10px' } }, swatches)),
            button(isNew ? '만들기' : '저장하기', {
              variant: 'primary', size: 'lg', block: true, icon: 'check',
              onClick: async () => {
                const name = input.value.trim();
                if (!name) { err.textContent = '이름을 적어주세요.'; input.focus(); return; }
                if (charLength(name) > LIMITS.categoryNameMax) { input.focus(); return; }
                if (isNew) {
                  await store.addCategory({ kind, name, color });
                  ctx.toast(`'${name}' 분류를 만들었어요.`, { type: 'success' });
                } else {
                  const patch = {};
                  if (name !== cat.name) patch.name = name;
                  if (color !== cat.color) patch.color = color;
                  if (Object.keys(patch).length) {
                    await store.updateCategory(cat.id, patch);
                    ctx.toast('분류를 고쳤어요.', { type: 'success' });
                  }
                }
                s.close();
              },
            }),
          ),
        });
      }

      updaters.push(draw);
      draw();
      return [
        sectionTitle('분류 관리'),
        card({ class: 'stack-sm' },
          h('p', { class: 'small' }, '기록할 때 고르는 분류예요. 기본 분류는 이름과 색만 바꿀 수 있어요.'),
          h('div', { class: 'segmented', role: 'group', 'aria-label': '분류 종류', style: { boxShadow: 'none', background: 'var(--soft-bg)' } }, kindBtns),
          list,
          archivedWrap,
          button('새 분류 만들기', { variant: 'soft', block: true, icon: 'plus', onClick: () => openEditor(null) }),
        ),
      ];
    }

    // ================================================================ 효과음
    function soundSection() {
      const id = fid('sound');
      const input = h('input', { type: 'checkbox', role: 'switch', id, checked: store.getSettings().sound });
      input.addEventListener('change', guard(async () => {
        const want = input.checked;
        try {
          await store.updateSettings({ sound: want });
        } catch (err) {
          input.checked = !want;
          throw err;
        }
        if (want) play('pop');
      }, input));
      updaters.push(() => { input.checked = store.getSettings().sound; });
      return [
        sectionTitle('소리'),
        card({ style: { padding: '8px 18px' } },
          h('label', { class: 'switch', for: id },
            h('span', { class: 'row', style: { gap: '10px' } }, icon('music', 22), h('span', null, '효과음')),
            input,
            h('span', { class: 'switch__track' })),
        ),
      ];
    }

    // ================================================================ 백업
    function backupSection() {
      const lastEl = h('p', { class: 'small' });
      const result = h('div', { role: 'status', 'aria-live': 'polite' });
      const fileInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-hidden': 'true', tabindex: '-1' });

      function showResult(ok, title, lines = []) {
        clear(result).append(
          h('div', {
            class: 'stack-sm',
            style: {
              padding: '12px 14px', borderRadius: 'var(--r-md)',
              background: ok ? '#EAF8F1' : 'var(--danger-bg)', color: ok ? '#1C5A43' : 'var(--danger-text)',
            },
          },
            h('p', { class: 'row', style: { gap: '8px', fontFamily: 'var(--font-title)' } }, icon(ok ? 'check' : 'info', 20), title),
            lines.length ? h('ul', { class: 'small', style: { paddingLeft: '20px' } }, lines.map((l) => h('li', null, l))) : null,
          ),
        );
      }

      const sync = () => {
        const last = store.getLastBackupAt();
        lastEl.textContent = last ? `마지막 백업: ${formatDateTimeKo(last)}` : '아직 백업한 적이 없어요.';
      };

      const exportBtn = button('백업 저장', {
        variant: 'primary', block: true, icon: 'download', className: 'set-export',
        onClick: async () => {
          // lastBackupAt is recorded only after the file was handed to the browser (markBackedUp).
          const { blob, filename, exportedAt, skippedImages = [] } = await store.exportBackup({ markBackedUp: false });
          const url = URL.createObjectURL(blob);
          const a = h('a', { href: url, download: filename, style: { display: 'none' } });
          document.body.append(a);
          try { a.click(); } finally { a.remove(); }
          // Give the browser time to start the download before freeing the blob.
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
          // Best effort: a full device must not turn a saved backup into an error message.
          try { await store.markBackedUp(exportedAt); } catch (err) { console.warn('markBackedUp failed', err); }
          const lines = [`파일 이름: ${filename}`, '다운로드 폴더에서 찾을 수 있어요. 다른 곳(구글 드라이브, 카톡 나에게 보내기 등)에도 한 부 보관하면 더 안전해요.'];
          if (skippedImages.length) lines.unshift(`그림 ${skippedImages.length}개는 읽을 수 없어서 빼고 저장했어요. 돈 기록은 모두 들어 있어요.`);
          showResult(true, '백업 파일을 저장했어요.', lines);
          ctx.toast(skippedImages.length ? `백업했어! 그림 ${skippedImages.length}개는 읽을 수 없어서 뺐어.` : '백업 파일을 저장했어!', { type: 'success' });
        },
      });

      const importBtn = button('백업 불러오기', {
        variant: 'ghost', block: true, icon: 'upload', className: 'set-import',
        onClick: () => { fileInput.value = ''; fileInput.click(); },
      });

      fileInput.addEventListener('change', guard(async () => {
        const file = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!file) return;
        const ok = await ctx.confirm({
          title: '백업을 불러올까요?',
          message: '지금 기록이 백업 파일 내용으로 바뀌어. 괜찮아?',
          okLabel: '불러오기',
          danger: true,
          characterId: 'mini',
        });
        if (!ok) return;
        try {
          const { counts } = await store.importBackup(file);
          const n = (k) => formatNumber((counts && counts[k]) || 0);
          showResult(true, '백업을 불러왔어요!', [
            `기록 ${n('transactions')}개 · 미션 완료 ${n('missionLogs')}번 · 목표 ${n('goals')}개`,
            `스티커 ${n('stickerAwards')}개 · 내가 만든 스티커 ${n('customStickers')}개`,
          ]);
          ctx.toast('백업을 불러왔어!', { type: 'success' });
        } catch (err) {
          if (isStoreError(err) && err.code === 'BACKUP_INVALID') {
            const details = Array.isArray(err.errors) ? err.errors.slice(0, 3) : [];
            showResult(false, '불러오지 못했어요. 지금 기록은 그대로예요.', details.map(String));
          } else if (isStoreError(err)) {
            showResult(false, '불러오지 못했어요. 지금 기록은 그대로예요.', [err.message]);
          }
          throw err; // toast (+ log for unexpected errors)
        }
      }, importBtn));

      updaters.push(sync);
      sync();
      return [
        sectionTitle('백업'),
        card({ class: 'stack-sm' },
          h('p', { class: 'small' }, '휴대폰을 바꾸거나 앱을 지워도 기록을 되살릴 수 있도록 백업 파일을 저장해 두세요.'),
          lastEl,
          h('div', { class: 'stack-sm' }, exportBtn, importBtn),
          fileInput,
          result,
        ),
      ];
    }

    // ================================================================ 저장 상태
    function storageSection() {
      const { persisted } = store.getStorageStatus();
      let title;
      let tip;
      let good = false;
      if (persisted === true) {
        good = true;
        title = '이 기기에 안전하게 저장되고 있어요.';
        tip = '브라우저가 저장 공간을 정리할 때도 기록을 지우지 않도록 설정돼 있어요. 그래도 가끔 백업해 두면 좋아요.';
      } else if (persisted === false) {
        title = '저장 공간이 부족하면 브라우저가 기록을 지울 수도 있어요.';
        tip = '홈 화면에 앱을 추가(설치)해서 쓰면 더 안전해요. 그리고 백업 파일을 가끔 저장해 두세요.';
      } else {
        title = '이 브라우저는 저장 상태를 알려주지 않아요.';
        tip = '기록을 지키려면 백업 파일을 가끔 저장해 두세요.';
      }
      return [
        sectionTitle('저장 상태'),
        card({ class: 'row', style: { alignItems: 'flex-start', gap: '12px' } },
          h('span', {
            class: 'list-row__icon',
            style: { background: good ? '#D7F3E7' : '#FFF1B8', color: good ? '#1F6B50' : '#7A5300' },
          }, icon(good ? 'check' : 'info', 22)),
          h('div', { class: 'grow stack-sm', style: { gap: '4px' } },
            h('p', { style: { fontFamily: 'var(--font-title)', fontSize: '17px' } }, title),
            h('p', { class: 'small muted' }, tip)),
        ),
      ];
    }

    // ================================================================ 처음부터 다시
    function resetSection() {
      return [
        sectionTitle('처음부터 다시'),
        card({ class: 'stack-sm' },
          h('p', { class: 'small' }, '모든 기록, 포인트, 스티커, 목표, 바꾼 캐릭터가 지워지고 처음 화면으로 돌아가요. 되돌릴 수 없으니 먼저 백업을 저장해 두세요.'),
          button('처음부터 다시 하기', {
            variant: 'danger', block: true, icon: 'trash', className: 'set-reset',
            onClick: async () => {
              const first = await ctx.confirm({
                title: '정말 처음부터 다시 할까요?',
                message: '지금까지의 기록이 모두 지워져요. 백업 파일이 없으면 되살릴 수 없어요.',
                okLabel: '다음',
                danger: true,
              });
              if (!first) return;
              const inputId = fid('reset');
              const input = h('input', {
                class: 'input', id: inputId, type: 'text', autocomplete: 'off', maxlength: 10,
                placeholder: '다시', 'aria-describedby': `${inputId}-d`,
                style: { textAlign: 'center', fontSize: '20px', marginTop: '8px' },
              });
              const msg = h('div', { class: 'stack-sm' },
                h('p', { id: `${inputId}-d` }, '정말 지우려면 아래 칸에 "다시"라고 적어주세요.'),
                h('label', { class: 'sr-only', for: inputId }, '확인 글자'),
                input);
              const pending = ctx.confirm({ title: '마지막 확인', message: msg, okLabel: '모두 지우기', danger: true });
              // The dialog is in the DOM now: keep its OK button off until "다시" is typed.
              const okBtn = input.closest('.dialog')?.querySelector('.dialog__actions .btn:last-child');
              const syncOk = () => { if (okBtn) okBtn.disabled = input.value.trim() !== '다시'; };
              input.addEventListener('input', syncOk);
              input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.isComposing && okBtn && !okBtn.disabled) { e.preventDefault(); okBtn.click(); }
              });
              syncOk();
              const confirmed = await pending;
              if (!confirmed) return;
              if (input.value.trim() !== '다시') {
                ctx.toast('"다시"라고 정확히 적어야 지울 수 있어요.', { type: 'error' });
                return;
              }
              await store.resetAll();
              ctx.toast('처음부터 다시 시작해요.', { type: 'success' });
              // The router sends us to onboarding by itself after resetAll.
            },
          }),
        ),
      ];
    }

    // ================================================================ 정보 + 오류 기록
    function infoSection() {
      const errList = h('div', { class: 'stack-sm' });
      const count = h('span', null);
      const sync = () => {
        const log = store.getErrorLog().slice().reverse();
        count.textContent = log.length ? `${log.length}개` : '';
        clear(errList);
        if (!log.length) {
          errList.append(h('p', { class: 'small muted' }, '기록된 오류가 없어요.'));
          return;
        }
        errList.append(h('ol', { class: 'stack-sm', style: { listStyle: 'none' } },
          log.map((e) => h('li', { style: { borderBottom: '2px dashed var(--line)', paddingBottom: '6px' } },
            h('p', { class: 'tiny muted' }, formatDateTimeKo(e.at)),
            h('p', { class: 'small', style: { overflowWrap: 'anywhere', wordBreak: 'break-word' } }, e.message)))));
      };
      updaters.push(sync);
      sync();
      return [
        sectionTitle('정보'),
        card({ class: 'stack-sm' },
          h('div', { class: 'row-between' },
            h('p', { class: 'row', style: { gap: '8px' } },
              h('img', { src: 'assets/img/mouse.png', alt: '', width: 28, height: 28 }),
              h('span', { style: { fontFamily: 'var(--font-title)' } }, '미니 통장')),
            pill(`버전 ${APP_VERSION}`, 'var(--soft-bg)')),
          h('p', { class: 'small' },
            '귀여운 그림: Fluent Emoji © Microsoft Corporation, MIT 라이선스. ',
            h('a', { href: 'assets/img/FLUENT-EMOJI-LICENSE.txt', target: '_blank', rel: 'noopener' }, '라이선스 전문 보기')),
          h('hr', { class: 'divider', style: { margin: '6px 0' } }),
          h('details', { class: 'set-errlog' },
            h('summary', { style: { cursor: 'pointer', minHeight: '44px', display: 'flex', alignItems: 'center', gap: '6px', fontFamily: 'var(--font-title)' } },
              '오류 기록 (어른용)', count),
            h('div', { class: 'stack-sm', style: { paddingTop: '6px' } },
              h('p', { class: 'small muted' }, '앱에 문제가 생겼을 때 원인을 찾는 데 쓰는 기록이에요. 이 기기 안에만 있어요.'),
              errList)),
        ),
      ];
    }

    root.append(
      screenHeader({ title: '설정', back: true }),
      speech('mini', '여기서 통장을 내 마음대로 바꿀 수 있어. 어려운 건 어른이랑 같이 보자!'),
      ...profileSection(),
      ...friendsSection(),
      ...rateSection(),
      ...autoSaveSection(),
      ...categorySection(),
      ...soundSection(),
      ...backupSection(),
      ...storageSection(),
      ...resetSection(),
      ...infoSection(),
    );

    ctx.onStoreChange(() => {
      updateAll();
      later(updateAll); // after button() re-enables itself, fix the save buttons' state again
    });

    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  },
};
