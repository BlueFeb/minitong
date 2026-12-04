// onboarding.js — 처음 시작하기 (미니). Owned by screens-A.
// 3 steps: ① 인사 + 이름 ② 지금 가진 돈 ③ 친구 소개 (옆으로 넘기는 카드) → completeOnboarding → home.
import { h, clear, formatWon } from '../ui/dom.js';
import { speech, card, button, iconButton, amountInput, characterImg, pill, tintStyle, charInfo } from '../ui/components.js';
import { pushOverlay } from '../ui/router.js';
import { store } from '../core/store.js';
import { LIMITS, DEFAULT_NICKNAME } from '../core/catalog.js';

const STEPS = 3;

// Friend introductions (미니 introduces the other six).
const FRIENDS = [
  { id: 'bori', role: '기록 담당', line: '들어온 돈, 쓴 돈을 같이 적어줄게. 기록장도 내가 챙겨!' },
  { id: 'kong', role: '미션 담당', line: '숙제랑 미션을 해내면 포인트랑 스티커를 줄게!' },
  { id: 'moa', role: '환전소 담당', line: '모은 포인트를 진짜 돈으로 바꿔줄게.' },
  { id: 'dotori', role: '저금통 담당', line: '갖고 싶은 게 있으면 차곡차곡 같이 모으자!' },
  { id: 'mollang', role: '스티커북 담당', line: '모은 스티커랑 배지를 예쁘게 보관해줄게.' },
  { id: 'chocho', role: '돌아보기 담당', line: '한 달이 끝나면 어땠는지 같이 돌아보자!' },
];

const charLength = (s) => Array.from(s).length;

// Typed values survive a reload or Android killing the tab until onboarding is done (review M3).
const SS_KEY = 'minitong:onboarding';
function readSaved() {
  try {
    const d = JSON.parse(sessionStorage.getItem(SS_KEY) || 'null');
    if (!d || typeof d !== 'object') return null;
    return {
      step: Number.isInteger(d.step) && d.step >= 0 && d.step < STEPS ? d.step : 0,
      nickname: typeof d.nickname === 'string' ? d.nickname.slice(0, 40) : '',
      startAmount: Number.isSafeInteger(d.startAmount) && d.startAmount >= 0 && d.startAmount <= LIMITS.startMax ? d.startAmount : 0,
    };
  } catch { return null; }
}
function clearSaved() {
  try { sessionStorage.removeItem(SS_KEY); } catch { /* ignore */ }
}

export default {
  id: 'onboarding',
  tab: null,
  render(root, ctx) {
    let step = 0;
    let nickname = '';
    let startAmount = 0;
    let disposed = false;
    let rafId = 0;
    const saved = readSaved();
    if (saved) ({ nickname, startAmount } = saved);
    const save = () => {
      if (disposed) return;
      try { sessionStorage.setItem(SS_KEY, JSON.stringify({ step, nickname, startAmount })); } catch { /* ignore */ }
    };

    // Each step after the first holds one same-URL history entry, so Android back goes to the
    // previous step instead of leaving the app (review M3).
    const entries = [];
    function pushStepEntry(toStep) {
      const handle = pushOverlay((reason) => {
        const i = entries.indexOf(handle);
        if (i >= 0) entries.splice(i, 1);
        if (reason === 'back' && !disposed) go(toStep - 1);
      });
      entries.push(handle);
    }
    /** Move to step n: forward pushes history entries, backward drops them. */
    function moveTo(n) {
      n = Math.max(0, Math.min(STEPS - 1, n));
      while (entries.length < n) pushStepEntry(entries.length + 1);
      while (entries.length > n) entries.pop().release();
      go(n);
    }

    const body = h('div', { class: 'stack-lg' });
    root.append(body);

    function dots() {
      return h('div', { class: 'row', style: { gap: '6px' }, 'aria-hidden': 'true' },
        Array.from({ length: STEPS }, (_, i) => h('span', {
          style: {
            width: i === step ? '26px' : '10px', height: '10px', borderRadius: '999px',
            background: i <= step ? 'var(--primary)' : 'var(--line-strong)',
            transition: 'width .25s ease',
          },
        })));
    }

    function topBar() {
      const backBtn = step > 0
        ? iconButton('chevron-left', { label: '이전 단계', onClick: () => moveTo(step - 1) })
        : h('span', { style: { width: '44px', height: '44px', flex: 'none' } });
      return h('div', { class: 'row-between', style: { minHeight: '48px' } },
        backBtn,
        h('div', { class: 'row' }, dots(), h('span', { class: 'sr-only' }, `${STEPS}단계 중 ${step + 1}단계`)),
        h('span', { class: 'tiny muted num', style: { width: '44px', textAlign: 'right' }, 'aria-hidden': 'true' }, `${step + 1} / ${STEPS}`),
      );
    }

    function displayName() {
      const n = nickname.trim();
      return n || DEFAULT_NICKNAME;
    }

    // ---------------------------------------------------------------- step 1: 인사 + 이름
    function stepName() {
      const counter = h('span', { class: 'counter', 'aria-live': 'polite' });
      const err = h('p', { class: 'field__error', role: 'alert' });
      const input = h('input', {
        class: 'input', id: 'onb-name', type: 'text', maxlength: LIMITS.nicknameMax, value: nickname,
        placeholder: '부르는 이름', autocomplete: 'off', enterkeyhint: 'next', 'aria-describedby': 'onb-name-hint',
      });
      const sync = () => {
        nickname = input.value;
        save();
        const len = charLength(nickname.trim());
        counter.textContent = `${len} / ${LIMITS.nicknameMax}`;
        counter.classList.toggle('is-over', len > LIMITS.nicknameMax);
        err.textContent = len > LIMITS.nicknameMax ? `이름은 ${LIMITS.nicknameMax}글자까지 쓸 수 있어.` : '';
      };
      input.addEventListener('input', sync);
      const next = () => {
        sync();
        if (charLength(nickname.trim()) > LIMITS.nicknameMax) { input.focus(); return; }
        moveTo(1);
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); next(); } });
      sync();

      return [
        h('div', { class: 'stack center', style: { alignItems: 'center', textAlign: 'center', gap: '6px' } },
          h('div', { style: { position: 'relative', display: 'inline-flex' } },
            characterImg('mini', 132, { bg: true, alt: '미니' }),
            h('img', { src: 'assets/img/sparkles.png', alt: '', width: 40, height: 40, style: { position: 'absolute', right: '-14px', top: '-4px' } }),
            h('img', { src: 'assets/img/heartribbon.png', alt: '', width: 34, height: 34, style: { position: 'absolute', left: '-12px', bottom: '2px' } }),
          ),
          h('h1', { class: 'title', tabindex: '-1', style: { fontSize: '30px', marginTop: '6px' } }, '미니 통장'),
          h('p', { class: 'muted' }, '귀여운 친구들과 함께 쓰는 나만의 용돈 기입장'),
        ),
        speech('mini', '안녕! 나는 미니야. 오늘부터 네 용돈 통장을 같이 지켜줄게. 너를 뭐라고 부르면 좋을까?'),
        card({ class: 'stack-sm' },
          h('div', { class: 'field' },
            h('div', { class: 'row-between' },
              h('label', { class: 'field__label', for: 'onb-name' }, '내 이름'),
              counter),
            input,
            err,
            h('p', { class: 'field__hint', id: 'onb-name-hint' }, `비워두면 "${DEFAULT_NICKNAME}"이라고 부를게. 나중에 설정에서 바꿀 수 있어.`),
          ),
        ),
        h('div', { class: 'stack-sm' },
          button('다음', { variant: 'primary', size: 'lg', block: true, iconRight: 'chevron-right', onClick: next }),
          button('이름 없이 넘어가기', { variant: 'ghost', block: true, onClick: () => { nickname = ''; save(); moveTo(1); } }),
        ),
      ];
    }

    // ---------------------------------------------------------------- step 2: 지금 가진 돈
    function stepMoney() {
      const preview = h('p', { class: 'small muted center', 'aria-live': 'polite' });
      const setPreview = (v) => {
        preview.textContent = v > 0 ? `${formatWon(v)}으로 통장을 시작할게!` : '없으면 0원 그대로 두면 돼.';
      };
      const amt = amountInput({
        value: startAmount, max: LIMITS.startMax, label: '지금 가진 돈',
        onChange: (v) => { startAmount = v; setPreview(v); save(); },
      });
      setPreview(startAmount);
      return [
        h('h1', { class: 'title', tabindex: '-1' }, '지금 가진 돈'),
        speech('mini', `${displayName()}, 지금 가진 돈은 얼마야? 지갑이랑 저금통을 다 세어 봐도 좋아.`),
        card({ class: 'stack-sm' }, amt, preview),
        button('다음', { variant: 'primary', size: 'lg', block: true, iconRight: 'chevron-right', onClick: () => moveTo(2) }),
      ];
    }

    // ---------------------------------------------------------------- step 3: 친구 소개
    function stepFriends() {
      const cards = FRIENDS.map((f, i) => {
        const c = charInfo(f.id);
        return h('li', {
          class: 'card',
          'aria-roledescription': '슬라이드',
          'aria-label': `${FRIENDS.length}명 중 ${i + 1}번째 친구, ${c.name}`,
          style: {
            ...tintStyle(f.id),
            flex: '0 0 76%', scrollSnapAlign: 'center',
            background: c.bg, boxShadow: 'var(--shadow-sm)', borderRadius: 'var(--r-xl)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '8px',
            padding: '22px 16px 20px', whiteSpace: 'normal',
          },
        },
          h('span', { style: { background: '#fff', borderRadius: '50%', padding: '8px', boxShadow: 'var(--shadow-sm)', display: 'inline-flex' } },
            characterImg(f.id, 112, { alt: '' })),
          h('h2', { style: { fontSize: '26px', color: c.textColor, marginTop: '4px' } }, c.name),
          pill(f.role, '#fff', { textColor: c.textColor }),
          h('p', { style: { fontSize: '17px', minHeight: '3em' } }, f.line),
        );
      });
      // Spacers (12% of the track minus the 12px gap) let the first and last 76% cards sit centered.
      const spacer = () => h('li', { 'aria-hidden': 'true', style: { flex: '0 0 calc(12% - 12px)' } });
      const track = h('ul', {
        class: 'chips',
        'aria-label': '친구 소개 카드',
        style: {
          listStyle: 'none', gap: '12px', scrollSnapType: 'x mandatory', padding: '6px 0 14px',
          margin: '0 calc(-1 * var(--pad))',
        },
      }, spacer(), cards, spacer());
      const dotEls = FRIENDS.map((f, i) => h('button', {
        type: 'button', 'aria-label': `${charInfo(f.id).name} 보기`,
        style: {
          width: '28px', height: '44px', border: '0', background: 'transparent', padding: '0',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        },
        onClick: () => scrollToCard(i),
      }, h('span', { class: 'onb-dot', style: { width: '10px', height: '10px', borderRadius: '50%', background: 'var(--line-strong)', transition: 'transform .2s, background-color .2s' } })));
      let current = 0;
      function setCurrent(i) {
        current = i;
        dotEls.forEach((d, j) => {
          const dot = d.firstChild;
          dot.style.background = j === i ? charInfo(FRIENDS[j].id).textColor : 'var(--line-strong)';
          dot.style.transform = j === i ? 'scale(1.3)' : 'none';
          d.setAttribute('aria-current', j === i ? 'true' : 'false');
        });
        prevBtn.disabled = i === 0;
        nextBtn.disabled = i === FRIENDS.length - 1;
      }
      function scrollToCard(i) {
        const el = cards[Math.max(0, Math.min(cards.length - 1, i))];
        const left = el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2;
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        track.scrollTo({ left, behavior: reduce ? 'auto' : 'smooth' });
      }
      function onScroll() {
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (disposed) return;
          const mid = track.scrollLeft + track.clientWidth / 2;
          let best = 0;
          let bestD = Infinity;
          cards.forEach((c, i) => {
            const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
            if (d < bestD) { bestD = d; best = i; }
          });
          if (best !== current) setCurrent(best);
        });
      }
      track.addEventListener('scroll', onScroll, { passive: true });
      const prevBtn = iconButton('chevron-left', { label: '이전 친구', onClick: () => scrollToCard(current - 1) });
      const nextBtn = iconButton('chevron-right', { label: '다음 친구', onClick: () => scrollToCard(current + 1) });
      setCurrent(0);

      return [
        h('h1', { class: 'title', tabindex: '-1' }, '함께할 친구들이야!'),
        speech('mini', '화면마다 친구들이 기다리고 있어. 옆으로 밀어서 한 명씩 만나봐!'),
        track,
        h('div', { class: 'row center', style: { gap: '4px' } }, prevBtn, h('div', { class: 'row', style: { gap: '0' } }, dotEls), nextBtn),
        button('시작하기', {
          variant: 'primary', size: 'lg', block: true, icon: 'sparkle',
          onClick: async () => {
            const { profile } = await store.completeOnboarding({ nickname: nickname.trim(), startAmount });
            clearSaved();
            ctx.toast(`반가워, ${profile.nickname}! 이제 같이 시작해보자!`, { type: 'success' });
            ctx.navigate('/home', { replace: true });
          },
        }),
      ];
    }

    function go(n) {
      step = Math.max(0, Math.min(STEPS - 1, n));
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      const parts = step === 0 ? stepName() : step === 1 ? stepMoney() : stepFriends();
      clear(body).append(topBar(), ...parts);
      save();
      window.scrollTo(0, 0);
      const h1 = body.querySelector('h1');
      if (h1 && n !== 0) { try { h1.focus({ preventScroll: true }); } catch { /* ignore */ } }
    }

    moveTo(saved ? saved.step : 0);
    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  },
};
