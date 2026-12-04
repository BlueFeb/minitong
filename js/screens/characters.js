// characters.js — 캐릭터 바꾸기. Owned by screens-A.
// Pick a friend → take/choose a picture → preview (re-processed when toggles change, without
// re-reading the file) → name → 저장하기 (setCharacter). 원래 그림으로 = resetCharacter.
import { h, clear } from '../ui/dom.js';
import {
  screenHeader, speech, card, button, pill, icon, characterImg, charInfo, tintStyle, showError, isStoreError, leaveGuard,
} from '../ui/components.js';
import { play } from '../ui/sound.js';
import { store } from '../core/store.js';
import { CHARACTERS, LIMITS } from '../core/catalog.js';
import { loadImageFile, processImage, releaseImage } from '../core/images.js';

const PREVIEW = 196;

/** Korean particle after a name: josa('콩이', '을', '를') → '콩이를'. Non-Hangul endings use the vowel form. */
function josa(word, withBatchim, withoutBatchim, { rieulAsVowel = false } = {}) {
  const w = String(word ?? '');
  const code = w.charCodeAt(w.length - 1) - 0xAC00;
  if (!(code >= 0 && code <= 11171)) return w + withoutBatchim;
  const jong = code % 28;
  const batchim = jong !== 0 && !(rieulAsVowel && jong === 8);
  return w + (batchim ? withBatchim : withoutBatchim);
}
const charLength = (s) => Array.from(String(s ?? '')).length;

const LINES = {
  mini: '나를 네 그림으로 바꿔줄래? 종이에 그려서 찍으면 흰 배경은 내가 지워줄게!',
  kong: '멍! 나를 멋지게 그려줘. 미션 화면에서 기다릴게!',
  moa: '환전소에서 일하는 내 모습, 네 그림으로 보고 싶어!',
  dotori: '도토리처럼 동글동글하게 그려줘도 좋아!',
  bori: '기록할 때마다 네가 그린 내가 나오면 정말 좋겠다!',
  mollang: '스티커처럼 귀엽게 그려줄 거지? 기대돼!',
  chocho: '한 달 돌아볼 때 네 그림으로 인사할게!',
};

export default {
  id: 'characters',
  tab: null,
  render(root, ctx) {
    const ids = CHARACTERS.map((c) => c.id);
    let selected = ids.includes(ctx.params.get('id')) ? ctx.params.get('id') : 'mini';
    let removeWhite = true;
    let circle = true;
    let source = null;          // decoded picture (ImageBitmap | <img>) kept for re-processing
    let pending = null;         // { blob, url } processed preview, not saved yet
    let busy = false;
    let procToken = 0;
    let disposed = false;
    let savedName = '';         // custom name of the selected character ('' = default name)
    let lg = null;              // asks before leaving with an unsaved picture/name (review L3)

    // ---------------------------------------------------------------- elements
    const speechSlot = h('div');
    const picker = h('div', { class: 'grid-4', role: 'group', 'aria-label': '바꿀 친구 고르기', style: { gap: '8px', rowGap: '10px' } });
    const previewSlot = h('div', { style: { display: 'flex', justifyContent: 'center', position: 'relative' } });
    const nameTitle = h('h2', { style: { fontSize: '26px' } });
    const rolePill = h('span');
    const status = h('p', { class: 'small center', role: 'status', 'aria-live': 'polite', hidden: true });
    const previewCard = card({ class: 'stack-sm', style: { alignItems: 'center', textAlign: 'center', padding: '20px 16px 14px' } },
      previewSlot, nameTitle, rolePill, status);

    const camInput = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, tabindex: '-1', 'aria-hidden': 'true' });
    const albumInput = h('input', { type: 'file', accept: 'image/*', hidden: true, tabindex: '-1', 'aria-hidden': 'true' });
    const camBtn = button('사진 찍기', { variant: 'soft', icon: 'camera', block: true, className: 'chr-camera', onClick: () => pick(camInput) });
    const albumBtn = button('앨범에서 고르기', { variant: 'soft', icon: 'image', block: true, className: 'chr-album', onClick: () => pick(albumInput) });

    const whiteSw = h('input', { type: 'checkbox', role: 'switch', id: 'chr-white', checked: removeWhite });
    const circleSw = h('input', { type: 'checkbox', role: 'switch', id: 'chr-circle', checked: circle });
    whiteSw.addEventListener('change', () => { removeWhite = whiteSw.checked; reprocess(); });
    circleSw.addEventListener('change', () => { circle = circleSw.checked; reprocess(); });

    const nameInput = h('input', {
      class: 'input', id: 'chr-name', type: 'text', maxlength: LIMITS.characterNameMax, autocomplete: 'off', enterkeyhint: 'done',
    });
    const nameCounter = h('span', { class: 'counter' });
    const nameErr = h('p', { class: 'field__error', role: 'alert' });
    const nameHint = h('p', { class: 'field__hint' });
    nameInput.addEventListener('input', syncName);

    const saveBtn = button('저장하기', { variant: 'primary', size: 'lg', block: true, icon: 'check', className: 'chr-save', onClick: save });
    for (const b of [camBtn, albumBtn]) Object.assign(b.style, { whiteSpace: 'nowrap', padding: '10px 8px', gap: '6px', fontSize: '17px' });
    const resetBtn = button('원래 그림으로', { variant: 'ghost', block: true, icon: 'refresh', className: 'chr-reset', onClick: resetToDefault });
    const resetWrap = h('div', null, resetBtn);

    // ---------------------------------------------------------------- helpers
    function setStatus(text, error = false) {
      status.textContent = text;
      status.hidden = !text;
      status.style.color = error ? 'var(--danger-text)' : 'var(--text-soft)';
    }

    function setBusy(on) {
      busy = on;
      camBtn.disabled = on;
      albumBtn.disabled = on;
      previewSlot.setAttribute('aria-busy', String(on));
      drawPreview();
    }

    function clearPendingBlob() {
      if (pending && pending.url) URL.revokeObjectURL(pending.url);
      pending = null;
    }

    function discardPicture() {
      procToken++;
      clearPendingBlob();
      if (source) { releaseImage(source); source = null; }
      busy = false;
      camBtn.disabled = false;
      albumBtn.disabled = false;
      setStatus('');
    }

    function nameDirty() {
      return nameInput.value.trim() !== savedName;
    }

    function hasUnsaved() {
      return !!pending || !!source || nameDirty();
    }

    function syncName() {
      const c = charInfo(selected);
      const len = charLength(nameInput.value.trim());
      nameCounter.textContent = `${len} / ${LIMITS.characterNameMax}`;
      nameCounter.classList.toggle('is-over', len > LIMITS.characterNameMax);
      nameErr.textContent = len > LIMITS.characterNameMax ? `이름은 ${LIMITS.characterNameMax}글자까지 쓸 수 있어.` : '';
      nameInput.placeholder = c.defaultName;
      const ro = josa(c.defaultName, '으로', '로', { rieulAsVowel: true }).slice(c.defaultName.length);
      nameHint.textContent = `비워두면 원래 이름 "${c.defaultName}"${ro} 불러.`;
      drawName();
      if (lg) lg.update();
    }

    function drawName() {
      const c = charInfo(selected);
      const typed = nameInput.value.trim();
      nameTitle.textContent = typed && charLength(typed) <= LIMITS.characterNameMax ? typed : (savedName || c.defaultName);
      nameTitle.style.color = c.textColor;
    }

    function drawSpeech() {
      clear(speechSlot).append(speech(selected, LINES[selected] || LINES.mini));
    }

    function drawPicker() {
      clear(picker).append(...ids.map((id) => {
        const c = charInfo(id);
        const on = id === selected;
        const b = h('button', {
          type: 'button', 'aria-pressed': String(on), 'aria-label': `${c.name}${c.isCustom ? ' (바꾼 그림)' : ''}`,
          class: 'chr-pick', dataset: { id },
          style: {
            ...tintStyle(id),
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', minWidth: '0',
            padding: '8px 2px 6px', border: '0', borderRadius: '18px',
            background: on ? c.bg : 'transparent',
            boxShadow: on ? `inset 0 0 0 2px ${c.color}` : 'none',
            color: 'var(--text)', transition: 'background-color .15s',
          },
        },
          (() => { const ci = characterImg(id, 54, { bg: true, alt: '' }); if (on) ci.style.setProperty('--tint-bg', '#fff'); return ci; })(),
          h('span', { class: 'ellipsis', style: { fontFamily: 'var(--font-title)', fontSize: '15px', maxWidth: '100%', color: on ? c.textColor : 'var(--text)' } }, c.name),
        );
        b.addEventListener('click', () => choose(id));
        return b;
      }));
    }

    function drawPreview() {
      const c = charInfo(selected);
      let art;
      if (pending) {
        art = h('span', {
          class: 'chr-preview is-pending',
          style: {
            width: `${PREVIEW}px`, height: `${PREVIEW}px`, borderRadius: '50%', background: c.bg, flex: 'none',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
            boxShadow: `0 0 0 6px #fff, 0 0 0 9px ${c.color}`,
          },
        }, h('img', {
          src: pending.url, alt: `${c.name} 새 그림 미리보기`, width: PREVIEW, height: PREVIEW, draggable: 'false',
          style: { width: circle ? '100%' : '86%', height: circle ? '100%' : '86%', objectFit: 'contain', display: 'block' },
        }));
      } else {
        art = h('span', {
          class: 'chr-preview',
          style: { display: 'inline-flex', borderRadius: '50%', boxShadow: `0 0 0 6px #fff, 0 0 0 9px ${c.color}` },
        }, characterImg(selected, PREVIEW, { bg: true, alt: `${c.name} 지금 모습` }));
      }
      const badge = pending
        ? h('span', { style: { position: 'absolute', top: '-4px', right: 'calc(50% - 112px)' } }, pill('미리보기', '#fff', { textColor: c.textColor, icon: 'sparkle' }))
        : null;
      const spinner = busy
        ? h('span', {
          'aria-hidden': 'true',
          style: {
            position: 'absolute', inset: '0', margin: 'auto', width: `${PREVIEW}px`, height: `${PREVIEW}px`, borderRadius: '50%',
            background: 'rgba(255,255,255,.72)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'var(--font-title)', fontSize: '18px', color: c.textColor,
          },
        }, '그림 만드는 중…')
        : null;
      clear(previewSlot).append(...[art, badge, spinner].filter(Boolean));
      clear(rolePill).append(pill(c.role.replace(/\s*·\s*/, ' · '), c.bg, { textColor: c.textColor }));
      previewCard.style.background = pending ? `linear-gradient(180deg, ${c.bg}66, #fff 70%)` : '#fff';
      drawName();
      drawButtons();
    }

    function drawButtons() {
      const c = charInfo(selected);
      resetWrap.hidden = !(c.isCustom || c.hasCustomName || pending || source);
      if (!saveBtn.classList.contains('is-busy')) saveBtn.disabled = busy;
      if (lg) lg.update();
    }

    function loadSelected() {
      const c = charInfo(selected);
      savedName = c.hasCustomName ? c.name : '';
      nameInput.value = savedName;
      syncName();
      drawSpeech();
      drawPicker();
      drawPreview();
    }

    // ---------------------------------------------------------------- actions
    async function choose(id) {
      if (id === selected) return;
      if (hasUnsaved()) {
        const ok = await ctx.confirm({
          title: '저장하지 않고 넘어갈까?',
          message: `${charInfo(selected).name}에게 바꾼 그림이나 이름을 아직 저장하지 않았어.`,
          okLabel: '넘어가기', cancelLabel: '계속 고치기',
        });
        if (!ok || disposed) return;
      }
      discardPicture();
      selected = id;
      loadSelected();
    }

    function pick(input) {
      if (busy) return;
      input.value = '';
      input.click();
    }

    async function onFile(input) {
      const file = input.files && input.files[0];
      input.value = '';
      if (!file || disposed) return;
      const token = ++procToken;
      setStatus('그림을 여는 중…');
      setBusy(true);
      let src = null;
      try {
        src = await loadImageFile(file);
      } catch (err) {
        if (token === procToken && !disposed) {
          setBusy(false);
          setStatus(isStoreError(err) ? err.message : '그림을 열 수 없어. 다른 그림을 골라줘.', true);
          showError(err);
        }
        return;
      }
      if (token !== procToken || disposed) { releaseImage(src); return; }
      if (source) releaseImage(source);
      source = src;
      await reprocess();
    }
    camInput.addEventListener('change', () => onFile(camInput));
    albumInput.addEventListener('change', () => onFile(albumInput));

    async function reprocess() {
      if (!source || disposed) { drawPreview(); return; }
      const token = ++procToken;
      setStatus('그림 만드는 중…');
      setBusy(true);
      try {
        const blob = await processImage(source, { maxSize: 512, removeWhite, cropToContent: true, circle });
        if (token !== procToken || disposed) return;
        clearPendingBlob();
        pending = { blob, url: URL.createObjectURL(blob) };
        setStatus('마음에 들면 저장하기를 눌러줘!');
      } catch (err) {
        if (token !== procToken || disposed) return;
        clearPendingBlob();
        setStatus(isStoreError(err) ? err.message : '그림을 만드는 중에 문제가 생겼어. 다른 그림으로 해볼래?', true);
        showError(err);
      } finally {
        if (token === procToken && !disposed) setBusy(false);
      }
    }

    async function save() {
      if (busy) return;
      const c = charInfo(selected);
      const typed = nameInput.value.trim();
      if (charLength(typed) > LIMITS.characterNameMax) { nameInput.focus(); return; }
      const patch = {};
      const wantName = typed && typed !== c.defaultName ? typed : '';
      if (wantName !== savedName) patch.name = wantName || null;
      if (pending) patch.blob = pending.blob;
      if (!Object.keys(patch).length) {
        ctx.toast('바뀐 게 없어. 사진을 고르거나 이름을 바꿔봐!');
        return;
      }
      const { character } = await store.setCharacter(selected, patch);
      if (disposed) return;
      discardPicture();
      loadSelected();
      play('pop');
      ctx.toast(`${character.name} 새 모습 완성! 정말 귀엽다!`, { type: 'success' });
    }

    async function resetToDefault() {
      const c = charInfo(selected);
      if (!c.isCustom && !c.hasCustomName) {
        discardPicture();
        loadSelected();
        ctx.toast(`지금이 ${c.defaultName}의 원래 모습이야.`);
        return;
      }
      const ok = await ctx.confirm({
        title: `${josa(c.name, '을', '를')} 원래 그림으로 돌릴까?`,
        message: `넣은 그림과 이름이 지워지고 원래 ${c.defaultName} 모습으로 돌아가.`,
        okLabel: '원래대로', danger: true, characterId: selected,
      });
      if (!ok || disposed) return;
      await store.resetCharacter(selected);
      if (disposed) return;
      discardPicture();
      loadSelected();
      ctx.toast(`${josa(c.defaultName, '이', '가')} 원래 모습으로 돌아왔어!`, { type: 'success' });
    }

    // ---------------------------------------------------------------- layout
    const switchRow = (input, label, hint) => h('label', { class: 'switch', for: input.id },
      h('span', { class: 'grow' }, h('span', { style: { display: 'block' } }, label), h('span', { class: 'field__hint', style: { display: 'block' } }, hint)),
      input,
      h('span', { class: 'switch__track' }));

    root.append(
      screenHeader({ title: '캐릭터 바꾸기', back: () => lg.back() }),
      speechSlot,
      card({ style: { padding: '12px 8px' } }, picker),
      previewCard,
      h('div', { class: 'grid-2', style: { gap: '8px' } }, camBtn, albumBtn),
      camInput, albumInput,
      card({ style: { padding: '6px 18px' } },
        switchRow(whiteSw, '흰 종이 배경 지우기', '종이에 그린 그림이면 켜 두세요'),
        h('hr', { class: 'divider', style: { margin: '2px 0' } }),
        switchRow(circleSw, '동그랗게 자르기', '얼굴 사진이면 켜 두면 예뻐요')),
      card({ class: 'field' },
        h('div', { class: 'row-between' }, h('label', { class: 'field__label', for: 'chr-name' }, '이름'), nameCounter),
        nameInput, nameErr, nameHint),
      saveBtn,
      resetWrap,
    );

    lg = leaveGuard({
      isDirty: () => !disposed && hasUnsaved(),
      title: '저장하지 않고 나갈까?',
      message: '고른 그림이나 바꾼 이름은 저장되지 않아.',
      okLabel: '나가기',
      cancelLabel: '계속 고치기',
      characterId: selected,
    });
    loadSelected();

    ctx.onStoreChange(() => {
      if (disposed) return;
      // Object URLs of custom pictures change after a save/reset: redraw everything that shows them.
      const c = charInfo(selected);
      const nextSaved = c.hasCustomName ? c.name : '';
      if (!nameDirty() && document.activeElement !== nameInput) nameInput.value = nextSaved;
      savedName = nextSaved;
      syncName();
      drawSpeech();
      drawPicker();
      drawPreview();
      setTimeout(() => { if (!disposed) drawButtons(); }, 0);
    });

    return () => {
      disposed = true;
      lg.release();
      procToken++;
      clearPendingBlob();
      if (source) { releaseImage(source); source = null; }
    };
  },
};
