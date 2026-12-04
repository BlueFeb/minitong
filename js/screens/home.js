// home.js — 홈 (미니). Owned by screens-A.
// Logo + streak + gear, advice bubble, balance, points & today's missions, no-spend button,
// 친구들 방, 최근 기록 3, backup reminder.
import { h, clear, wrapNum, formatWon, formatSignedWon, formatPoints, formatDateKo } from '../ui/dom.js';
import {
  speech, card, button, pill, icon, iconButton, characterImg, progressBar, stickerImg, emptyState, tintStyle,
} from '../ui/components.js';
import { store } from '../core/store.js';
import { monthKey, daysBetween, dateKeyOfISO } from '../core/dates.js';

const BACKUP_REMIND_DAYS = 30;

/** Records the child made herself (the onboarding "처음 가진 돈" record doesn't count). */
function ownRecords() {
  return store.getTransactions({ kinds: ['income', 'expense'] }).filter((t) => !(t.link && t.link.type === 'start'));
}

function needsBackup(today) {
  const last = store.getLastBackupAt();
  // Nothing recorded yet → nothing to lose; don't nag on day one (the start-money record alone
  // doesn't count, review L13).
  const hasData = ownRecords().length > 0 || store.getMissionCount() > 0;
  if (!hasData) return false;
  if (!last) return true;
  const lastKey = dateKeyOfISO(last);
  if (!lastKey) return true;
  return daysBetween(lastKey, today) > BACKUP_REMIND_DAYS;
}

function header(streak) {
  // Day one after onboarding: the start-money record alone is not a "1일 연속 기록" (review L13).
  if (streak.current === 1 && !ownRecords().length && !store.getMissionCount()) streak = { ...streak, current: 0 };
  const streakPill = streak.current > 0
    ? pill(`${streak.current}일 연속 기록`, '#FFF1B8', { icon: 'star', textColor: '#6B4700' })
    : pill('오늘 첫 기록!', '#FFF1B8', { icon: 'star', textColor: '#6B4700' });
  streakPill.style.flex = 'none';
  return h('header', { class: 'row-between', style: { gap: '8px' } },
    h('div', { class: 'row grow', style: { gap: '6px' } },
      h('img', { src: 'assets/img/mouse.png', alt: '', width: 34, height: 34, style: { flex: 'none' } }),
      h('h1', { class: 'title ellipsis', style: { fontSize: '23px' } }, '미니 통장'),
    ),
    streakPill,
    iconButton('gear', { label: '설정', href: '#/settings' }),
  );
}

function balanceCard(b) {
  return card({
    class: 'card--pad-lg',
    style: { background: 'linear-gradient(150deg, #FFE1EA 0%, #FFF4F7 60%, #FFFFFF 100%)', overflow: 'hidden' },
  },
    h('img', {
      src: 'assets/img/moneybag.png', alt: '', width: 76, height: 76,
      style: { position: 'absolute', right: '14px', top: '14px', opacity: '.95', pointerEvents: 'none' },
    }),
    h('p', { class: 'card__title', style: { color: 'var(--c-mini-text)' } }, '내 통장'),
    h('p', {
      class: 'big-num',
      // Long totals shrink a little and may wrap only between digit groups (never "원" alone).
      style: { marginTop: '2px', paddingRight: '70px', overflowWrap: 'normal', fontSize: formatWon(b.total).length > 9 ? '32px' : null },
    }, wrapNum(formatWon(b.total))),
    h('div', { class: 'row wrap mt-8', style: { gap: '6px' } },
      h('a', { href: '#/ledger', class: 'pill', style: { background: '#fff', textDecoration: 'none', minHeight: '44px' } },
        h('span', null, '쓸 수 있는 돈 '),
        h('span', { class: b.spendable < 0 ? 'expense' : '' }, formatWon(b.spendable))),
      h('a', { href: '#/savings', class: 'pill', style: { background: 'var(--c-dotori-bg)', textDecoration: 'none', minHeight: '44px' } },
        h('img', { src: 'assets/img/squirrel.png', alt: '', width: 18, height: 18 }),
        h('span', null, `저금통 ${formatWon(b.jar)}`)),
    ),
  );
}

/** Compact full-width link button that never wraps inside the narrow half-width cards. */
function cardLink(label, href) {
  const a = button(label, { variant: 'soft', size: 'sm', block: true, href, iconRight: 'chevron-right' });
  Object.assign(a.style, { whiteSpace: 'nowrap', padding: '8px 6px 8px 12px', gap: '2px', fontSize: '16px' });
  return a;
}

function pointsCard(points) {
  return card({ class: 'stack-sm', style: { ...tintStyle('kong'), background: '#FFFBEA', padding: '14px' } },
    h('p', { class: 'card__title' },
      h('img', { src: 'assets/img/coin.png', alt: '', width: 26, height: 26 }), '포인트 지갑'),
    h('p', { class: 'mid-num', style: { color: 'var(--c-kong-text)' } }, formatPoints(points)),
    h('div', { class: 'grow' }),
    cardLink('돈으로 바꾸기', '#/exchange'),
  );
}

function missionCard(today) {
  const list = store.getMissionsForDate(today);
  const relevant = list.filter((m) => m.scheduled || m.log);
  const done = relevant.filter((m) => m.log).length;
  const total = relevant.length;
  const allDone = total > 0 && done === total;
  // A running 번개 목욕-style challenge: remind the child that the timer is still going (review L14).
  const timer = store.getActiveTimer();
  const timerMission = timer ? store.getMissions({ includeInactive: true }).find((m) => m.id === timer.missionId) : null;
  if (timer) {
    return card({ class: 'stack-sm home-timer-card', style: { ...tintStyle('kong'), padding: '14px' } },
      h('p', { class: 'card__title' },
        h('img', { src: 'assets/img/star.png', alt: '', width: 26, height: 26 }), '오늘 미션'),
      h('p', { class: 'row', style: { gap: '6px', fontFamily: 'var(--font-title)', fontSize: '19px', color: 'var(--c-kong-text)' } },
        icon('timer', 22), h('span', { class: 'ellipsis' }, `${timerMission ? timerMission.name : '도전'} 중!`)),
      h('p', { class: 'small muted' }, '시계가 돌아가고 있어'),
      h('div', { class: 'grow' }),
      cardLink('끝내러 가기', '#/missions'),
    );
  }
  return card({ class: 'stack-sm', style: { ...tintStyle('kong'), padding: '14px' } },
    h('p', { class: 'card__title' },
      h('img', { src: 'assets/img/star.png', alt: '', width: 26, height: 26 }), '오늘 미션'),
    total > 0
      ? h('p', { class: 'mid-num' }, h('span', { style: { color: 'var(--c-kong-text)' } }, String(done)), h('span', { class: 'muted', style: { fontSize: '20px' } }, ` / ${total}`))
      : h('p', { class: 'small muted', style: { minHeight: '31px' } }, '오늘은 쉬는 날!'),
    total > 0
      ? progressBar(done / total, { label: `오늘 미션 ${total}개 중 ${done}개 완료`, color: allDone ? '#7FD3B0' : 'var(--c-kong)' })
      : null,
    h('div', { class: 'grow' }),
    cardLink(allDone ? '다 했어!' : '미션 하러 가기', '#/missions'),
  );
}

function todayCard(ctx, today, streak) {
  if (streak.recordedToday) {
    // Show the "no spend" mark with an undo, so a mistaken tap can be fixed.
    const todays = store.getTransactions({ from: today, to: today });
    const isNoSpendDay = todays.length === 0 && store.getMonthSummary(monthKey(today)).recordDays.includes(today);
    if (!isNoSpendDay) return null;
    return card({ class: 'card--flat row-between', style: { padding: '10px 10px 10px 16px', background: '#F4FBF7', borderColor: '#CDEFDD' } },
      h('p', { class: 'row', style: { gap: '8px' } },
        h('span', { class: 'list-row__icon', style: { width: '34px', height: '34px', background: '#D7F3E7', color: '#1F6B50' } }, icon('check', 20)),
        h('span', null, '오늘은 쓴 돈 없는 날!')),
      button('되돌리기', {
        variant: 'ghost', size: 'sm',
        onClick: async () => {
          await store.setNoSpend(today, false);
          ctx.toast('되돌렸어. 오늘 기록은 언제든 적을 수 있어!');
        },
      }),
    );
  }
  return card({ class: 'card--dashed stack-sm', style: { padding: '14px 16px' } },
    h('p', { class: 'row', style: { gap: '8px' } },
      h('img', { src: 'assets/img/sun.png', alt: '', width: 28, height: 28 }),
      h('span', null, '오늘 기록이 아직 없어')),
    h('div', { class: 'grid-2', style: { gap: '8px' } },
      button('기록하기', { variant: 'primary', size: 'sm', block: true, href: '#/record', icon: 'plus' }),
      button('오늘은 쓴 돈 없음', {
        variant: 'ghost', size: 'sm', block: true,
        onClick: async () => {
          const { rewards } = await store.setNoSpend(store.todayKey(), true); // the day of the tap
          ctx.toast('오늘은 안 쓴 날로 적어뒀어. 멋지다!', { type: 'success' });
          await ctx.celebrate(rewards, { characterId: 'mini' });
        },
      }),
    ),
  );
}

function roomButton({ href, label, art }) {
  return h('a', {
    href,
    class: 'stack-sm',
    style: {
      alignItems: 'center', textAlign: 'center', textDecoration: 'none', color: 'var(--text)', gap: '6px',
      minWidth: '0', padding: '4px 0', borderRadius: '18px',
    },
  }, art, h('span', { style: { fontFamily: 'var(--font-title)', fontSize: '15px', lineHeight: '1.25' } }, label));
}

function friendsRoom(today) {
  const circle = (bg, child) => h('span', {
    style: {
      width: '64px', height: '64px', borderRadius: '50%', background: bg, display: 'inline-flex',
      alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-sm)', flex: 'none',
    },
  }, child);
  return [
    h('h2', { class: 'section-title' }, '친구들 방'),
    card({ style: { padding: '14px 8px' } },
      h('nav', { class: 'grid-4', 'aria-label': '친구들 방', style: { gap: '4px' } },
        roomButton({ href: '#/exchange', label: '환전소', art: characterImg('moa', 64, { bg: true, alt: '' }) }),
        roomButton({ href: '#/stickers', label: '스티커북', art: characterImg('mollang', 64, { bg: true, alt: '' }) }),
        roomButton({ href: `#/review?m=${monthKey(today)}`, label: '돌아보기', art: characterImg('chocho', 64, { bg: true, alt: '' }) }),
        roomButton({
          href: '#/characters', label: '캐릭터 바꾸기',
          art: circle('linear-gradient(135deg, #FFD3DE, #E6DCFA)', h('img', { src: 'assets/img/ribbon.png', alt: '', width: 40, height: 40 })),
        }),
      ),
    ),
  ];
}

function recentRows(ctx) {
  const txs = store.getTransactions().slice(0, 3);
  if (!txs.length) {
    return card(emptyState({ characterId: 'bori', text: '아직 기록이 없어. 첫 기록을 남겨볼까?', action: { label: '기록하기', href: '#/record', icon: 'plus' } }));
  }
  const rows = txs.map((t) => {
    const cat = t.categoryId ? store.getCategory(t.categoryId) : null;
    const catName = cat ? cat.name : (t.kind === 'income' ? '들어온 돈' : '쓴 돈');
    const title = t.memo || catName;
    const signed = t.kind === 'expense' ? -t.amount : t.amount;
    const row = h('button', { type: 'button', class: 'list-row', 'aria-label': `${formatDateKo(t.date)} ${title} ${formatSignedWon(signed)}, 고치기` },
      h('span', { class: 'list-row__icon', style: { background: cat ? cat.color : 'var(--line)' } }, icon(cat ? cat.icon : 'etc', 22)),
      h('span', { class: 'list-row__main' },
        h('span', { class: 'list-row__title' }, title),
        h('span', { class: 'list-row__sub ellipsis' }, t.memo ? `${formatDateKo(t.date)} · ${catName}` : formatDateKo(t.date))),
      t.sticker ? stickerImg(t.sticker, 30, { alt: '' }) : null,
      h('span', { class: ['list-row__end', t.kind === 'expense' ? 'expense' : 'income'] }, formatSignedWon(signed)),
    );
    row.addEventListener('click', () => ctx.navigate(`/record?id=${encodeURIComponent(t.id)}`));
    return row;
  });
  return card({ style: { paddingTop: '6px', paddingBottom: '6px' } }, h('div', { class: 'list' }, rows));
}

function backupBanner() {
  return card({ class: 'row', style: { background: '#F2EEFC', boxShadow: 'none', border: '2px solid #E2D8F7', gap: '12px', padding: '14px' } },
    h('img', { src: 'assets/img/gift.png', alt: '', width: 44, height: 44, style: { flex: 'none' } }),
    h('div', { class: 'grow' },
      h('p', { style: { fontFamily: 'var(--font-title)', fontSize: '18px' } }, '통장 백업해둘까?'),
      h('p', { class: 'small muted' }, '휴대폰이 바뀌어도 기록을 지킬 수 있어.')),
    (() => {
      const a = button('백업하기', { variant: 'ghost', size: 'sm', href: '#/settings', className: 'home-backup-btn' });
      Object.assign(a.style, { whiteSpace: 'nowrap', flex: 'none', background: '#fff' });
      return a;
    })(),
  );
}

export default {
  id: 'home',
  tab: 'home',
  render(root, ctx) {
    function draw() {
      const today = store.todayKey();
      const streak = store.getStreak();
      const balances = store.getBalances();
      let advice = '오늘도 와줬네! 통장 같이 볼까?';
      try { advice = store.getAdvice('home').text || advice; } catch { /* keep default */ }

      const recentHead = h('div', { class: 'row-between' },
        h('h2', { class: 'section-title' }, '최근 기록'),
        button('전체 보기', { variant: 'ghost', size: 'sm', href: '#/ledger', iconRight: 'chevron-right', className: 'home-all-btn' }));

      day = today;
      clear(root).append(...[
        header(streak),
        speech('mini', advice),
        balanceCard(balances),
        h('div', { class: 'grid-2', style: { alignItems: 'stretch' } }, pointsCard(balances.points), missionCard(today)),
        todayCard(ctx, today, streak),
        ...friendsRoom(today),
        recentHead,
        recentRows(ctx),
        needsBackup(today) ? backupBanner() : null,
      ].filter(Boolean));
    }

    // Redraw when the day changes while the app stays open (e.g. opened late at night).
    let day = '';
    draw();
    ctx.onStoreChange(draw);
    ctx.onDayChange(draw);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && store.todayKey() !== day) draw();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  },
};
