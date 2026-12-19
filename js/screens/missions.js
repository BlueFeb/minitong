// missions.js — 콩이의 미션 판 (screens-C).
// Today's missions (scheduled first, rest collapsed), done/undo, yesterday catch-up,
// the timed challenge (번개 목욕) with a live countdown, this week's stamps, and the
// mission management sheet (#/missions?manage=1 opens it directly).

import { h, clear, append, formatNumber, formatPoints, formatDateKo, weekdayKo } from '../ui/dom.js';
import {
  speech, card, pill, button, iconButton, progressBar, icon, emptyState, isStoreError,
} from '../ui/components.js';
import { play } from '../ui/sound.js';
import { store } from '../core/store.js';
import { addDays, weekRange, eachDay, dateKeyOfISO } from '../core/dates.js';
import { MISSION_ICONS, LIMITS } from '../core/catalog.js';

// ------------------------------------------------------------------ screen styles
// Static CSS for this screen only (no data inside). Injected once.
const STYLE_ID = 'screen-style-missions';
const CSS = `
.m-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.m-head .title { flex: 1; min-width: 0; }
.m-points { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 6px 14px; border-radius: 999px;
  background: #fff; box-shadow: var(--shadow-sm); color: var(--c-kong-text); text-decoration: none;
  font-family: var(--font-title); font-size: 18px; white-space: nowrap; }
.m-points img { width: 26px; height: 26px; }
.m-today { display: flex; flex-direction: column; gap: 10px; }
.m-today__row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.m-today__count { font-family: var(--font-title); font-size: 26px; color: var(--c-kong-text); white-space: nowrap; }
.m-today__count small { font-size: 18px; color: var(--text-soft); }
.m-list { display: flex; flex-direction: column; gap: 12px; list-style: none; }
.m-card { display: flex; flex-direction: column; gap: 12px; }
.m-card.is-done { background: #FFFDF2; box-shadow: inset 0 0 0 2px var(--c-kong-bg), var(--shadow-sm); }
.m-card__top { display: flex; align-items: center; gap: 12px; min-width: 0; }
.m-card__icon { width: 52px; height: 52px; border-radius: 18px; flex: none; display: inline-flex; align-items: center; justify-content: center;
  background: var(--c-kong-bg); color: var(--c-kong-text); }
.m-card.is-done .m-card__icon { background: #FFE58A; }
.m-card__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.m-card__name { font-family: var(--font-title); font-size: 19px; line-height: 1.3; }
.m-card__note { font-size: 15px; color: var(--text-soft); }
.m-card__meta { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
.m-card__actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.m-stamp { display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px 6px 10px; border-radius: 999px;
  border: 2.5px dashed #E0B43A; color: var(--c-kong-text); background: #FFF6CF;
  font-family: var(--font-title); font-size: 18px; transform: rotate(-4deg); }
.m-stamp .icon { background: #FFE58A; border-radius: 50%; padding: 3px; }
.m-pts { background: var(--c-kong-bg); color: var(--c-kong-text); }
.m-sched { background: #F3EEF7; color: var(--text-soft); }
.m-rest { border-radius: var(--r-lg); background: rgba(255,255,255,.6); border: 2px dashed var(--line-strong); }
.m-rest > summary { list-style: none; display: flex; align-items: center; gap: 8px; min-height: 52px; padding: 8px 16px; cursor: pointer;
  font-family: var(--font-title); font-size: 18px; border-radius: var(--r-lg); }
.m-rest > summary::-webkit-details-marker { display: none; }
.m-rest > summary .icon { transition: transform .2s ease; }
.m-rest[open] > summary .icon-chevron-down { transform: rotate(180deg); }
.m-rest__body { padding: 4px 12px 12px; }
.m-timer { background: linear-gradient(180deg, #FFF6CC 0%, #fff 70%); box-shadow: inset 0 0 0 3px #FFE58A, var(--shadow); }
.m-timer__num { font-family: var(--font-title); font-size: 60px; line-height: 1.05; text-align: center; font-variant-numeric: tabular-nums;
  color: var(--c-kong-text); letter-spacing: 1px; }
.m-timer__num.is-over { color: var(--expense); font-size: 48px; }
.m-timer__label { text-align: center; font-size: 16px; color: var(--text-soft); }
.m-timer .progress { height: 18px; background: #FFF1B8; }
.m-timer .progress__fill { background: linear-gradient(90deg, #FFD54F, #FFB74D); transition: width .9s linear; }
.m-timer.is-over .progress__fill { background: #FFB5C5; }
.m-timer__btns { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 10px; }
.m-timer__btns .btn { padding-left: 10px; padding-right: 10px; white-space: nowrap; }
.m-hint { font-size: 15px; color: var(--text-soft); }
.m-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; list-style: none; }
.m-day { display: flex; overflow: visible; flex-direction: column; align-items: center; gap: 4px; padding: 6px 0 4px; border-radius: 16px; position: relative; }
.m-day__wd { font-family: var(--font-title); font-size: 15px; color: var(--text-soft); }
.m-day__stamp { width: 38px; height: 38px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  border: 2px dashed var(--line-strong); background: #fff; }
.m-day__stamp img { width: 30px; height: 30px; }
.m-day.has-stamp .m-day__stamp { border: 0; background: #FFF1B8; box-shadow: inset 0 -3px 0 rgba(200, 150, 0, .12); }
.m-day.is-today { background: var(--c-kong-bg); }
.m-day.is-today .m-day__wd { color: var(--c-kong-text); }
.m-day.is-future .m-day__stamp { opacity: .45; }
.m-day__count { position: absolute; bottom: -2px; right: -3px; min-width: 22px; height: 22px; padding: 0 5px; border-radius: 11px;
  background: #FF8FAB; color: #3E2236; font-family: var(--font-title); font-size: 13px; line-height: 22px; text-align: center; }
.m-icons { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
.m-icon-opt { min-height: 48px; border-radius: 14px; border: 2px solid var(--line-strong); background: #fff; color: var(--text);
  display: inline-flex; align-items: center; justify-content: center; }
.m-icon-opt[aria-pressed="true"] { background: var(--c-kong-bg); border-color: #E0B43A; color: var(--c-kong-text); box-shadow: inset 0 0 0 1px #E0B43A; }
.m-days { display: flex; flex-wrap: wrap; gap: 6px; }
.m-days .chip { padding: 8px 12px; min-width: 44px; justify-content: center; }
.m-num-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.m-num-row .input { width: 120px; flex: none; text-align: right; font-family: var(--font-title); font-size: 20px; }
.m-row-actions { display: flex; align-items: center; gap: 6px; flex: none; }
.m-manage-row.is-inactive .list-row__title { color: var(--text-soft); }
.m-deleted > summary { color: var(--text-soft); }
.m-deleted .list-row__title { color: var(--text-soft); }
.m-delete-zone { display: flex; flex-direction: column; gap: 10px; }
.m-y-row { flex-wrap: wrap; row-gap: 8px; }
.m-y-row .list-row__main { min-width: 120px; }
.m-y-row .btn { white-space: nowrap; margin-left: auto; }
.m-y-row .m-row-actions { margin-left: auto; }
.m-y-row.is-done .list-row__icon { background: #FFE58A; color: var(--c-kong-text); }
`;
function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  document.head.append(h('style', { id: STYLE_ID }, CSS));
}

// ------------------------------------------------------------------ helpers
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월 … 일
const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

function daysText(days) {
  if (!days || days.length === 0 || days.length === 7) return '매일';
  const s = [...days].sort((a, b) => a - b).join(',');
  if (s === '1,2,3,4,5') return '평일';
  if (s === '0,6') return '주말';
  return WEEK_ORDER.filter((d) => days.includes(d)).map((d) => DAY_NAMES[d]).join('·');
}

function mmss(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function durationKo(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r}초`;
  return r ? `${m}분 ${r}초` : `${m}분`;
}

function pointsLabel(points) {
  return points > 0 ? `+${formatNumber(points)}점` : '스티커 받기';
}

const isChallenge = (m) => m.challengeMinutes != null;

// ------------------------------------------------------------------ screen
export default {
  id: 'missions',
  tab: 'missions',
  render(root, ctx) {
    ensureStyle();

    const { celebrate } = ctx;
    const { choice } = ctx;

    let today = store.todayKey();
    let restOpen = false;
    let timerEls = null;   // live countdown nodes of the running challenge card
    let interval = null;
    let alive = true;

    const pointsNum = h('span', null, '');
    const pointsLink = h('a', { class: 'm-points', href: '#/exchange', 'aria-label': '' },
      h('img', { src: 'assets/img/star.png', alt: '', width: 26, height: 26 }), pointsNum);
    const sp = speech('kong', '');
    const body = h('div', { class: 'stack-lg' });

    root.append(
      h('div', { class: 'm-head' },
        h('h1', { class: 'title' }, '오늘의 미션'),
        pointsLink,
        iconButton('gear', { label: '미션 관리', onClick: () => openManage() }),
      ),
      sp,
      body,
    );

    // ---------------------------------------------------------------- actions
    // dateKey is passed only by the yesterday sheet. Without it the store dates the log at the moment
    // of the tap (never the day this screen was drawn: it may have been left open across midnight).
    async function complete(mission, dateKey) {
      const { rewards, log } = await store.completeMission(mission.id, dateKey);
      play('pop');
      await celebrate(rewards, { characterId: 'kong', title: log.date === store.todayKey() ? '미션 성공!' : '어제 미션도 체크!' });
    }

    async function undo(mission, log) {
      const lost = log.points > 0 ? `받은 ${formatPoints(log.points)}과 스티커 1장이 사라져.` : '받은 스티커 1장이 사라져.';
      const ok = await ctx.confirm({
        title: '체크를 되돌릴까?',
        message: `‘${mission.name}’ 체크를 지우면 ${lost}`,
        okLabel: '되돌리기', cancelLabel: '그냥 둘래', characterId: 'kong',
      });
      if (!ok) return;
      try {
        await store.undoMission(mission.id, log.date); // the log shown, not "today" as of the last draw
        ctx.toast('되돌렸어. 다 하면 다시 체크해줘!');
      } catch (err) {
        if (!isStoreError(err) || err.code !== 'POINTS_ALREADY_SPENT') throw err;
        await choice({
          title: '이건 되돌릴 수 없어',
          message: '이 미션으로 받은 포인트는 벌써 돈으로 바꿨어. 괜찮아, 그대로 두자!',
          choices: [{ label: '알겠어', value: true, variant: 'primary' }],
          characterId: 'kong',
        });
      }
    }

    async function startChallenge(mission) {
      await store.startChallenge(mission.id);
      play('pop');
      ctx.toast(`시작! ${mission.challengeMinutes}분 안에 끝내보자!`, { type: 'success' });
    }

    async function finishChallenge(mission) {
      const res = await store.finishChallenge();
      if (res.success) {
        ctx.toast(`${durationKo(res.elapsedSec)} 만에 성공했어!`, { type: 'success' });
        await celebrate(res.rewards, { characterId: 'kong', title: `${mission.name} 성공!` });
        return;
      }
      if (res.reason === 'timeout') {
        await choice({
          title: '아깝다! 조금 늦었어',
          message: `이번엔 ${durationKo(res.elapsedSec)} 걸렸어. ${durationKo(res.limitSec)} 안에 하는 거였는데, 끝까지 한 건 정말 잘했어! 다음엔 더 빨리 할 수 있을 거야.`,
          choices: [{ label: '다음에 또 할래!', value: true, variant: 'primary' }],
          characterId: 'kong',
        });
      } else if (res.reason === 'already_done') {
        ctx.toast('오늘은 벌써 성공했어! 내일 또 해보자.');
      } else if (res.reason === 'clock') {
        ctx.toast('휴대폰 시계가 바뀌어서 시간을 잴 수 없었어. 다시 도전해볼래?');
      } else {
        ctx.toast('도전을 끝냈어.');
      }
    }

    async function quitChallenge() {
      const ok = await ctx.confirm({
        title: '도전을 그만둘까?',
        message: '지금까지 잰 시간은 사라져. 언제든 다시 시작할 수 있어.',
        okLabel: '그만두기', cancelLabel: '계속 할래', danger: true, characterId: 'kong',
      });
      if (!ok) return;
      await store.cancelChallenge();
      ctx.toast('괜찮아, 다음에 또 도전하자!');
    }

    // ---------------------------------------------------------------- cards
    function metaPills(mission, scheduled) {
      return h('div', { class: 'm-card__meta' },
        pill(pointsLabel(mission.points), '#FFF1B8', { icon: mission.points > 0 ? 'star' : 'sparkle', textColor: '#7A5300' }),
        isChallenge(mission) ? pill(`${mission.challengeMinutes}분 도전`, '#FFF1F5', { icon: 'timer' }) : null,
        !scheduled ? pill(daysText(mission.days), '#F3EEF7') : null,
      );
    }

    function cardTop(mission, scheduled, done) {
      const top = h('div', { class: 'm-card__top' },
        h('span', { class: 'm-card__icon' }, icon(mission.icon, 28)),
        h('div', { class: 'm-card__main' },
          h('h3', { class: 'm-card__name' }, mission.name),
          mission.note ? h('p', { class: 'm-card__note' }, mission.note) : null,
          metaPills(mission, scheduled),
        ),
      );
      if (done) top.querySelector('.m-card__icon').replaceChildren(icon('check', 30, { strokeWidth: 3 }));
      return top;
    }

    function doneRow(mission, log, extraText) {
      return h('div', { class: 'm-card__actions' },
        h('span', { class: 'm-stamp' }, icon('check', 18, { strokeWidth: 3 }), extraText || '했어!'),
        button('되돌리기', { variant: 'ghost', size: 'sm', icon: 'refresh', ariaLabel: `${mission.name} 되돌리기`, onClick: () => undo(mission, log) }),
      );
    }

    function normalCard({ mission, log, scheduled }) {
      const done = !!log;
      // card() wraps `class` in an array itself, so it must be a string here (an array became "m-card,is-done").
      return card({ class: done ? 'm-card is-done' : 'm-card', dataset: { mission: mission.id } },
        cardTop(mission, scheduled, done),
        done
          ? doneRow(mission, log)
          : button('다 했어요!', { variant: 'primary', block: true, icon: 'check', className: 'm-do', onClick: () => complete(mission) }),
      );
    }

    function challengeCard({ mission, log, scheduled }, timer) {
      const running = timer && timer.missionId === mission.id;
      if (log) {
        return card({ class: 'm-card is-done', dataset: { mission: mission.id } },
          cardTop(mission, scheduled, true),
          log.elapsedSec != null ? h('p', { class: 'm-hint' }, `${durationKo(log.elapsedSec)} 만에 성공! 번개처럼 빨랐어.`) : null,
          doneRow(mission, log, '성공!'),
        );
      }
      if (!running) {
        const other = timer && timer.missionId !== mission.id;
        return card({ class: 'm-card', dataset: { mission: mission.id } },
          cardTop(mission, scheduled, false),
          h('p', { class: 'm-hint' }, `시작을 누르고 ${mission.challengeMinutes}분 안에 끝내면 성공이야!`),
          button('시작!', { variant: 'primary', block: true, icon: 'timer', className: 'm-start', disabled: !!other, onClick: () => startChallenge(mission) }),
          other ? h('p', { class: 'm-hint center' }, '지금 다른 도전을 하고 있어.') : null,
        );
      }
      // running
      const num = h('p', { class: 'm-timer__num', role: 'timer', 'aria-live': 'off' }, '');
      const label = h('p', { class: 'm-timer__label' }, '');
      const bar = progressBar(0, { label: '지난 시간' });
      const el = card({ class: 'm-card m-timer', dataset: { mission: mission.id } },
        cardTop(mission, scheduled, false),
        num, bar, label,
        h('div', { class: 'm-timer__btns' },
          button('다 끝났어!', { variant: 'primary', size: 'lg', icon: 'check', className: 'm-finish', onClick: () => finishChallenge(mission) }),
          button('그만두기', { variant: 'ghost', size: 'lg', className: 'm-quit', onClick: quitChallenge }),
        ),
      );
      timerEls = { el, num, label, bar, missionId: mission.id };
      return el;
    }

    function missionCard(item, timer) {
      return isChallenge(item.mission) ? challengeCard(item, timer) : normalCard(item);
    }

    // ---------------------------------------------------------------- week stamps
    function weekCard() {
      const { from, to } = weekRange(today);
      const counts = new Map();
      for (const l of store.getMissionLogs({ from, to })) counts.set(l.date, (counts.get(l.date) || 0) + 1);
      const total = [...counts.values()].reduce((a, b) => a + b, 0);
      const days = eachDay(from, to);
      return card({ class: 'stack' },
        h('div', { class: 'row-between' },
          h('h2', { class: 'card__title' }, icon('star', 22), '이번 주 도장'),
          pill(`${formatNumber(total)}개`, '#FFF1B8', { textColor: '#7A5300' }),
        ),
        h('ol', { class: 'm-week', 'aria-label': '이번 주 미션 도장' },
          days.map((d) => {
            const c = counts.get(d) || 0;
            return h('li', {
              class: ['m-day', c ? 'has-stamp' : '', d === today ? 'is-today' : '', d > today ? 'is-future' : ''],
              'aria-label': `${weekdayKo(d)}요일 ${c ? `미션 ${c}개` : '도장 없음'}${d === today ? ' (오늘)' : ''}`,
            },
              h('span', { class: 'm-day__wd', 'aria-hidden': 'true' }, weekdayKo(d)),
              h('span', { class: 'm-day__stamp', 'aria-hidden': 'true' },
                c ? h('img', { src: 'assets/img/star.png', alt: '', width: 30, height: 30 }) : null),
              c > 1 ? h('span', { class: 'm-day__count', 'aria-hidden': 'true' }, `×${c}`) : null,
            );
          }),
        ),
      );
    }

    // ---------------------------------------------------------------- draw
    function speechText(scheduled, timer) {
      if (timer) {
        const m = store.getMission(timer.missionId);
        return `${m ? m.name : '도전'} 중! 시계는 내가 볼게. 힘내, 멍!`;
      }
      const total = scheduled.length;
      const done = scheduled.filter((x) => x.log).length;
      if (total === 0) return '오늘은 정해진 미션이 없어. 쉬는 미션을 해봐도 좋아!';
      if (done === total) return '오늘 미션 다 했다! 정말 최고야, 멍!';
      if (done > 0) return `벌써 ${done}개 했네! 남은 것도 같이 해볼까?`;
      return '오늘 미션 같이 해볼까? 하나씩 해보자!';
    }

    function draw() {
      if (!alive) return;
      today = store.todayKey();
      timerEls = null;
      const { points } = store.getBalances();
      pointsNum.textContent = formatPoints(points);
      pointsLink.setAttribute('aria-label', `내 포인트 ${formatPoints(points)}, 환전소로 가기`);

      const timer = store.getActiveTimer();
      const items = store.getMissionsForDate(today);
      // A timer whose mission is not listed (deleted: only possible through an older app version in
      // another tab) still gets its card, so it can be finished or stopped instead of blocking new ones.
      if (timer && !items.some((x) => x.mission.id === timer.missionId)) {
        const tm = store.getMission(timer.missionId);
        if (tm && isChallenge(tm)) items.push({ mission: tm, log: null, scheduled: false });
      }
      // A running challenge always shows at the top of today's list.
      const isMain = (x) => x.scheduled || !!x.log || (timer && timer.missionId === x.mission.id);
      const main = items.filter(isMain);
      const rest = items.filter((x) => !isMain(x));
      const scheduled = items.filter((x) => x.scheduled);
      sp.setText(speechText(scheduled, timer));

      const doneCount = scheduled.filter((x) => x.log).length;
      const nodes = [];

      if (!items.length) {
        nodes.push(card(emptyState({
          characterId: 'kong', text: '아직 미션이 없어. 나랑 같이 미션을 만들어볼까?',
          action: { label: '미션 만들기', icon: 'plus', onClick: () => openEditor(null) },
        })));
      } else {
        nodes.push(card({ class: 'm-today' },
          h('div', { class: 'm-today__row' },
            h('h2', { class: 'card__title' }, icon('calendar', 22), formatDateKo(today)),
            h('span', { class: 'm-today__count' }, String(doneCount), h('small', null, ` / ${scheduled.length}`)),
          ),
          progressBar(scheduled.length ? doneCount / scheduled.length : 0, { label: '오늘 미션 진행도', color: '#FFD54F' }),
        ));
        if (main.length) {
          nodes.push(h('ul', { class: 'm-list', 'aria-label': '오늘 할 미션' },
            main.map((x) => h('li', null, missionCard(x, timer)))));
        }
        if (rest.length) {
          const det = h('details', { class: 'm-rest', open: restOpen || !main.length },
            h('summary', null, icon('moon', 20), h('span', { class: 'grow' }, `오늘은 쉬는 미션 (${rest.length})`), icon('chevron-down', 20)),
            h('div', { class: 'm-rest__body stack' },
              h('p', { class: 'm-hint' }, '오늘 정해진 날은 아니지만, 해도 포인트를 받을 수 있어!'),
              h('ul', { class: 'm-list' }, rest.map((x) => h('li', null, missionCard(x, timer))))),
          );
          det.addEventListener('toggle', () => { restOpen = det.open; });
          nodes.push(det);
        }
      }

      // Yesterday catch-up / undo (1.1.0): shown while yesterday has a mission still to check (challenges
      // included: catch-up = success) or a done one (so 되돌리기 stays reachable).
      if (yesterdayItems(addDays(today, -1)).length) {
        nodes.push(button('어제 한 미션 체크하기', { variant: 'ghost', icon: 'calendar', block: true, className: 'm-yesterday', onClick: openYesterday }));
      }

      nodes.push(weekCard());
      clear(body).append(...nodes);
      syncTimer();
    }

    // ---------------------------------------------------------------- countdown
    function tick() {
      if (!alive) return;
      const t = store.getActiveTimer();
      if (!t || !timerEls || timerEls.missionId !== t.missionId) {
        // Timer state changed under us (another tab, cleared mission) → rebuild.
        if (!!t !== !!timerEls) draw();
        return;
      }
      const remaining = t.limitSec - t.elapsedSec;
      const over = remaining < 0;
      timerEls.el.classList.toggle('is-over', over);
      timerEls.num.classList.toggle('is-over', over);
      timerEls.num.textContent = over ? `+${mmss(-remaining)}` : mmss(remaining);
      timerEls.label.textContent = over
        ? '시간이 지났어도 괜찮아. 끝나면 꼭 눌러줘!'
        : `남은 시간 · ${durationKo(t.elapsedSec)} 지났어`;
      timerEls.bar.setValue(t.limitSec ? t.elapsedSec / t.limitSec : 0);
    }

    function syncTimer() {
      const running = !!store.getActiveTimer();
      if (running && !interval) interval = setInterval(tick, 1000);
      if (!running && interval) { clearInterval(interval); interval = null; }
      if (running) tick();
    }

    function onVisible() {
      if (document.visibilityState !== 'visible') return;
      if (store.todayKey() !== today) draw(); // a new day began while the app slept
      else tick();
    }
    document.addEventListener('visibilitychange', onVisible);

    // ---------------------------------------------------------------- yesterday sheet
    // Rows: active missions (challenges too) not done yesterday, and every mission done yesterday
    // (a paused one with a log included; deleted ones are left out by getMissionsForDate).
    function yesterdayItems(yKey) {
      return store.getMissionsForDate(yKey).filter((x) => x.log || x.mission.active);
    }

    function yesterdayRow({ mission, log }, yKey) {
      const sub = [pointsLabel(mission.points), isChallenge(mission) ? `${mission.challengeMinutes}분 도전` : null].filter(Boolean).join(' · ');
      const actions = log
        ? h('div', { class: 'm-row-actions' },
          pill(isChallenge(mission) ? '성공!' : '했어!', '#FFF1B8', { icon: 'check', textColor: '#7A5300' }),
          button('되돌리기', {
            variant: 'ghost', size: 'sm', icon: 'refresh', className: 'm-y-undo', ariaLabel: `어제 ${mission.name} 되돌리기`,
            onClick: () => undo(mission, log),
          }))
        : button(isChallenge(mission) ? `${mission.challengeMinutes}분 안에 했어!` : '했어!', {
          variant: 'primary', size: 'sm', icon: isChallenge(mission) ? 'timer' : 'check', className: 'm-y-do',
          ariaLabel: isChallenge(mission) ? `어제 ${mission.name} ${mission.challengeMinutes}분 안에 했어` : `어제 ${mission.name} 했어`,
          onClick: () => complete(mission, yKey),
        });
      return h('li', { class: ['list-row', 'm-y-row', log ? 'is-done' : ''], dataset: { mission: mission.id } },
        h('span', { class: 'list-row__icon' }, icon(log ? 'check' : mission.icon, 22)),
        h('div', { class: 'list-row__main' },
          h('span', { class: 'list-row__title' }, mission.name),
          h('span', { class: 'list-row__sub' }, sub)),
        actions,
      );
    }

    function openYesterday() {
      const yKey = addDays(store.todayKey(), -1); // the day of the tap, not of the last draw
      const list = h('ul', { class: 'list' });
      const empty = h('p', { class: 'm-hint', hidden: true }, '어제 할 수 있는 미션이 없어.');
      const drawList = () => {
        const items = yesterdayItems(yKey);
        empty.hidden = items.length > 0;
        append(clear(list), ...items.map((x) => yesterdayRow(x, yKey)));
      };
      drawList();
      const off = ctx.onStoreChange(drawList);
      // Left open across midnight, "yesterday" is another day: close instead of offering the day before.
      let offDay = () => {};
      const api = ctx.sheet({
        title: '어제 한 미션 체크하기',
        onClose: () => { off(); offDay(); },
        content: h('div', { class: 'stack' },
          h('p', { class: 'muted' }, `${formatDateKo(yKey)}에 했는데 깜빡한 미션이 있으면 체크해줘. 어제 것까지만 할 수 있어!`),
          h('p', { class: 'm-hint' }, '도전 미션은 정한 시간 안에 끝냈을 때만 체크해줘. 잘못 눌렀으면 되돌리기를 누르면 돼.'),
          list, empty),
      });
      if (typeof ctx.onDayChange === 'function') {
        offDay = ctx.onDayChange(() => { if (api && typeof api.close === 'function') api.close(); });
      }
    }

    // ---------------------------------------------------------------- manage sheet
    function deletedRow(m, onRestored) {
      const day = dateKeyOfISO(m.deletedAt); // 'YYYY-MM-DD' or null
      const sub = day ? `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일에 지웠어` : pointsLabel(m.points);
      return h('li', { class: ['list-row', 'm-manage-row', 'm-deleted-row'], dataset: { mission: m.id } },
        h('span', { class: 'list-row__icon' }, icon(m.icon, 22)),
        h('div', { class: 'list-row__main' },
          h('span', { class: 'list-row__title' }, m.name),
          h('span', { class: 'list-row__sub' }, sub)),
        h('div', { class: 'm-row-actions' },
          button('되살리기', {
            variant: 'soft', size: 'sm', icon: 'refresh', className: 'm-restore', ariaLabel: `${m.name} 되살리기`,
            onClick: async () => {
              await store.restoreMission(m.id);
              ctx.toast(`‘${m.name}’ 미션을 되살렸어! 쉬는 미션에 있어.`, { type: 'success' });
              if (onRestored) onRestored(m.id);
            },
          }),
        ),
      );
    }

    function openManage() {
      const list = h('ul', { class: 'list' });
      let deletedOpen = false;
      const deletedTitle = h('span', { class: 'grow' }, '');
      const deletedList = h('ul', { class: 'list' });
      const deletedBox = h('details', { class: 'm-rest m-deleted' },
        h('summary', null, icon('trash', 20), deletedTitle, icon('chevron-down', 20)),
        h('div', { class: 'm-rest__body stack-sm' },
          h('p', { class: 'm-hint' }, '되살린 미션은 ‘쉬고 있는 미션’으로 돌아가. 했던 기록은 그대로 있어.'),
          deletedList),
      );
      deletedBox.addEventListener('toggle', () => { deletedOpen = deletedBox.open; });
      // After 되살리기 / 미션 지우기 the button that had focus is gone (the lists redraw): keep focus in
      // this sheet instead of losing it to <body> (screen readers would jump to the page start).
      const focusIn = (el) => { if (el && el.isConnected) { try { el.focus({ preventScroll: true }); } catch { /* ignore */ } } };
      const afterDelete = () => focusIn(deletedBox.querySelector('summary'));
      const afterRestore = (id) => {
        if (!deletedBox.hidden) { focusIn(deletedBox.querySelector('summary')); return; }
        const row = [...list.querySelectorAll('.m-manage-row')].find((r) => r.dataset.mission === id);
        focusIn(row && (row.querySelector('.m-reactivate') || row.querySelector('button')));
      };
      const drawDeleted = () => {
        const deleted = store.getDeletedMissions();
        deletedBox.hidden = deleted.length === 0;
        deletedBox.open = deletedOpen && deleted.length > 0;
        deletedTitle.textContent = `지운 미션 (${formatNumber(deleted.length)})`;
        append(clear(deletedList), ...deleted.map((m) => deletedRow(m, afterRestore)));
      };
      const drawList = () => {
        const all = store.getMissions({ includeInactive: true });
        const active = all.filter((m) => m.active);
        const inactive = all.filter((m) => !m.active);
        const row = (m) => {
          const sub = [daysText(m.days), pointsLabel(m.points), isChallenge(m) ? `${m.challengeMinutes}분 도전` : null].filter(Boolean).join(' · ');
          return h('li', { class: ['list-row', 'm-manage-row', m.active ? '' : 'is-inactive'], dataset: { mission: m.id } },
            h('span', { class: 'list-row__icon' }, icon(m.icon, 22)),
            h('div', { class: 'list-row__main' },
              h('span', { class: 'list-row__title' }, m.name),
              h('span', { class: 'list-row__sub' }, m.active ? sub : `쉬는 중 · ${sub}`)),
            h('div', { class: 'm-row-actions' },
              m.active ? null : button('다시 하기', {
                variant: 'soft', size: 'sm', className: 'm-reactivate',
                onClick: async () => { await store.setMissionActive(m.id, true); ctx.toast(`‘${m.name}’ 미션을 다시 시작해!`, { type: 'success' }); },
              }),
              iconButton('edit', { label: `${m.name} 고치기`, variant: 'tint', onClick: () => openEditor(m, { onDeleted: afterDelete }) }),
            ),
          );
        };
        append(clear(list),
          ...active.map(row),
          inactive.length ? h('li', { class: 'list-row' }, h('span', { class: 'muted small' }, '쉬고 있는 미션')) : null,
          ...inactive.map(row),
        );
        drawDeleted();
      };
      drawList();
      const off = ctx.onStoreChange(drawList);
      ctx.sheet({
        title: '미션 관리',
        onClose: () => off(),
        content: h('div', { class: 'stack' },
          button('새 미션 만들기', { variant: 'primary', icon: 'plus', block: true, className: 'm-new', onClick: () => openEditor(null) }),
          list,
          h('p', { class: 'm-hint' }, `미션은 ${LIMITS.missionNameMax}글자까지 이름을 지을 수 있어. 안 하는 미션은 ‘쉬게 하기’로 숨기거나, 고치기에서 지울 수 있어.`),
          deletedBox,
        ),
      });
    }

    function openEditor(mission, { onDeleted = null } = {}) {
      const isNew = !mission;
      const m = mission || { name: '', note: null, icon: 'star', points: 100, days: [], challengeMinutes: null, active: true };
      let iconSel = m.icon;
      let days = [...m.days];
      let challengeOn = m.challengeMinutes != null;

      const nameIn = h('input', { class: 'input', id: 'm-name', type: 'text', maxlength: LIMITS.missionNameMax, value: m.name, placeholder: '예) 방 정리하기', autocomplete: 'off' });
      const nameCount = h('span', { class: 'counter' });
      const nameErr = h('p', { class: 'field__error', 'aria-live': 'polite' });
      const updateCount = () => {
        const n = [...nameIn.value].length;
        nameCount.textContent = `${n}/${LIMITS.missionNameMax}`;
        nameCount.classList.toggle('is-over', n > LIMITS.missionNameMax);
      };
      nameIn.addEventListener('input', () => { updateCount(); nameErr.textContent = ''; });
      updateCount();

      const noteIn = h('input', { class: 'input', id: 'm-note', type: 'text', maxlength: LIMITS.missionNoteMax, value: m.note || '', placeholder: '예) 책상 위까지 깨끗하게', autocomplete: 'off' });

      const iconBtns = MISSION_ICONS.map((name) => {
        const b = h('button', { type: 'button', class: 'm-icon-opt', 'aria-pressed': String(name === iconSel), 'aria-label': `그림 ${name}`, dataset: { icon: name } }, icon(name, 24));
        b.addEventListener('click', () => {
          iconSel = name;
          iconBtns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.icon === name)));
        });
        return b;
      });

      const digitsOnly = (input, maxLen) => input.addEventListener('input', () => {
        const v = input.value.replace(/[^0-9]/g, '').slice(0, maxLen);
        if (v !== input.value) input.value = v;
      });
      const ptsIn = h('input', { class: 'input', id: 'm-points', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', value: String(m.points), autocomplete: 'off' });
      digitsOnly(ptsIn, 6);
      const ptsErr = h('p', { class: 'field__error', 'aria-live': 'polite' });
      ptsIn.addEventListener('input', () => { ptsErr.textContent = ''; });
      const quickPts = [0, 100, 300, 500].map((v) => {
        const b = h('button', { type: 'button', class: 'chip' }, `${formatNumber(v)}점`);
        b.addEventListener('click', () => { ptsIn.value = String(v); ptsErr.textContent = ''; });
        return b;
      });

      const everyChip = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false' }, '매일');
      const dayChips = WEEK_ORDER.map((d) => h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', 'aria-label': `${DAY_NAMES[d]}요일`, dataset: { day: d } }, DAY_NAMES[d]));
      const paintDays = () => {
        everyChip.setAttribute('aria-pressed', String(days.length === 0));
        dayChips.forEach((c) => c.setAttribute('aria-pressed', String(days.includes(Number(c.dataset.day)))));
      };
      everyChip.addEventListener('click', () => { days = []; paintDays(); });
      dayChips.forEach((c) => c.addEventListener('click', () => {
        const d = Number(c.dataset.day);
        days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d];
        if (days.length === 7) days = []; // every day → 매일
        paintDays();
      }));
      paintDays();

      const minIn = h('input', { class: 'input', id: 'm-minutes', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', value: String(m.challengeMinutes ?? 25), autocomplete: 'off' });
      digitsOnly(minIn, 3);
      const minErr = h('p', { class: 'field__error', 'aria-live': 'polite' });
      minIn.addEventListener('input', () => { minErr.textContent = ''; });
      const minWrap = h('div', { class: 'field', hidden: !challengeOn },
        h('label', { class: 'field__label', for: 'm-minutes' }, '몇 분 안에 끝낼까?'),
        h('div', { class: 'm-num-row' }, minIn, h('span', null, '분 안에')),
        h('p', { class: 'field__hint' }, `시작을 누르고 시간 안에 끝내면 성공이야 (1~${LIMITS.challengeMinutesMax}분).`),
        minErr,
      );
      const chToggle = h('input', { type: 'checkbox', role: 'switch', checked: challengeOn });
      chToggle.addEventListener('change', () => { challengeOn = chToggle.checked; minWrap.hidden = !challengeOn; });

      const field = (label, forId, ...kids) => h('div', { class: 'field' }, h(forId ? 'label' : 'p', { class: 'field__label', for: forId || null }, label), ...kids);

      ctx.sheet({
        title: isNew ? '새 미션 만들기' : '미션 고치기',
        content: (s) => {
          const save = async () => {
            const name = nameIn.value.trim();
            let bad = null;
            if (!name) { nameErr.textContent = '미션 이름을 적어줘!'; bad = bad || nameIn; }
            else if ([...name].length > LIMITS.missionNameMax) { nameErr.textContent = `이름은 ${LIMITS.missionNameMax}글자까지야.`; bad = bad || nameIn; }
            const points = ptsIn.value === '' ? 0 : Number(ptsIn.value);
            if (!Number.isSafeInteger(points) || points < 0 || points > LIMITS.missionPointsMax) {
              ptsErr.textContent = `포인트는 0부터 ${formatNumber(LIMITS.missionPointsMax)}점까지 정할 수 있어.`; bad = bad || ptsIn;
            }
            let challengeMinutes = null;
            if (challengeOn) {
              challengeMinutes = Number(minIn.value);
              if (!Number.isSafeInteger(challengeMinutes) || challengeMinutes < LIMITS.challengeMinutesMin || challengeMinutes > LIMITS.challengeMinutesMax) {
                minErr.textContent = `1분에서 ${LIMITS.challengeMinutesMax}분 사이로 정해줘.`; bad = bad || minIn;
              }
            }
            if (bad) { bad.focus(); return; }
            const data = { name, note: noteIn.value.trim() || null, icon: iconSel, points, days, challengeMinutes };
            if (isNew) await store.addMission(data);
            else await store.updateMission(mission.id, data);
            s.close();
            ctx.toast(isNew ? `‘${name}’ 미션을 만들었어!` : '미션을 고쳤어!', { type: 'success' });
          };
          const rest = async () => {
            const timer = store.getActiveTimer();
            const running = timer && timer.missionId === mission.id;
            const ok = await ctx.confirm({
              title: '이 미션을 쉬게 할까?',
              message: `‘${mission.name}’ 미션이 오늘 목록에서 빠져. 했던 기록은 그대로 남고, 언제든 다시 할 수 있어.${running ? ' 지금 하던 도전도 멈춰.' : ''}`,
              okLabel: '쉬게 하기', danger: true, characterId: 'kong',
            });
            if (!ok) return;
            await store.setMissionActive(mission.id, false);
            s.close();
            ctx.toast('미션을 쉬게 했어.');
          };
          // Soft delete: the mission's logs, points, stickers and badges all stay (store.deleteMission).
          const remove = async () => {
            const timer = store.getActiveTimer();
            const running = timer && timer.missionId === mission.id;
            const ok = await ctx.confirm({
              title: `‘${mission.name}’ 미션을 지울까?`,
              message: `지금까지 받은 포인트랑 스티커, 기록은 그대로 남아. 지운 미션은 아래 ‘지운 미션’에서 되살릴 수 있어.${running ? ' 지금 하던 도전은 멈춰.' : ''}`,
              okLabel: '지우기', cancelLabel: '그냥 둘래', danger: true, characterId: 'kong',
            });
            if (!ok) return;
            await store.deleteMission(mission.id);
            s.close();
            if (onDeleted) onDeleted();
            ctx.toast(`‘${mission.name}’ 미션을 지웠어.`);
          };
          return h('div', { class: 'stack-lg' },
            field('미션 이름', 'm-name', nameIn, h('div', { class: 'row-between' }, nameErr, nameCount)),
            field('그림 고르기', null, h('div', { class: 'm-icons', role: 'group', 'aria-label': '미션 그림' }, iconBtns)),
            field('받을 포인트', 'm-points',
              h('div', { class: 'm-num-row' }, ptsIn, h('span', null, '점')),
              h('div', { class: 'chips chips--wrap' }, quickPts), ptsErr),
            field('하는 날', null,
              h('div', { class: 'm-days', role: 'group', 'aria-label': '하는 날' }, everyChip, dayChips),
              h('p', { class: 'field__hint' }, '정한 날이 아니어도 ‘쉬는 미션’에서 할 수 있어.')),
            h('div', { class: 'stack-sm' },
              h('label', { class: 'switch' }, h('span', { class: 'field__label' }, '시간 재기 도전 미션'), chToggle, h('span', { class: 'switch__track' })),
              minWrap),
            field('메모 (안 써도 돼)', 'm-note', noteIn),
            button(isNew ? '만들기' : '저장하기', { variant: 'primary', size: 'lg', block: true, icon: 'check', className: 'm-save', onClick: save }),
            !isNew && mission.active ? button('이 미션 쉬게 하기', { variant: 'danger', block: true, icon: 'moon', className: 'm-deactivate', onClick: rest }) : null,
            !isNew ? h('div', { class: 'm-delete-zone' },
              h('hr', { class: 'divider' }),
              button('미션 지우기', { variant: 'danger', block: true, icon: 'trash', className: 'm-delete', onClick: remove }),
            ) : null,
          );
        },
      });
    }

    // ---------------------------------------------------------------- go
    draw();
    ctx.onStoreChange(draw);
    ctx.onDayChange(draw); // a new day began while the screen stayed open

    let openTimer = null;
    if (ctx.params && ctx.params.get('manage') === '1') {
      openTimer = setTimeout(() => {
        if (!alive) return;
        // Drop ?manage=1 from the URL so a reload or forward navigation doesn't open it again (review L12).
        try { history.replaceState(history.state, '', location.pathname + location.search + '#/missions'); } catch { /* ignore */ }
        openManage();
      }, 0);
    }

    return () => {
      alive = false;
      if (interval) clearInterval(interval);
      interval = null;
      clearTimeout(openTimer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  },
};
