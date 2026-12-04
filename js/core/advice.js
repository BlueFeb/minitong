// advice.js — pure, deterministic-per-day advice lines from 미니 (SPEC §8).

import { addDays, dateKeyOfISO, daysBetween, isInLastDaysOfMonth, weekRange } from './dates.js';
import { formatWon } from './money.js';
import { missionStreak } from './rewards.js';

const CHARACTER = 'mini';

export const DEFAULT_LINES = Object.freeze([
  '오늘도 와줬네, {name}! 통장 같이 볼까?',
  '{name}, 오늘 하루는 어땠어? 쓴 돈 있으면 같이 적자!',
  '차곡차곡 기록하는 {name}, 정말 멋져!',
  '{name}의 통장은 내가 잘 지키고 있어!',
  '작은 돈도 모이면 큰 돈이 된대, {name}!',
  '미션 하고 포인트 모아볼까, {name}?',
  '{name}, 저금통에 도토리 하나 넣어볼까?',
  '반가워, {name}! 오늘도 같이 힘내자!',
]);

export const AFTER_RECORD_LINES = Object.freeze([
  '잘 적었어! 기록하는 습관 최고야',
  '꼼꼼하게 적었네! 정말 잘했어',
  '오늘 기록 완료! 내일도 같이 하자',
  '적어두니까 마음이 든든하지?',
]);

/** FNV-1a 32-bit hash → unsigned int. */
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function pick(lines, seed) {
  return lines[hashString(seed) % lines.length];
}

const fill = (line, name) => line.replace(/\{name\}/g, name);

/**
 * @param {object} snap snapshot built by store.js:
 *   { profile, settings, balances, transactions (income/expense records), noSpendDays (date keys),
 *     missionLogs, goals (active, with saved/progress/achieved), lastRecord: {tx, spendableBefore}|null,
 *     monthSummary (for 'review'), month }
 * @param {'home'|'afterRecord'|'review'} context
 * @param {string} today date key
 * @returns {{ characterId: 'mini', text: string, suggestions?: string[] }}
 */
export function getAdvice(snap, context, today) {
  const seed = `${today}|${context}`;
  const name = (snap.profile && snap.profile.nickname) || '통장 주인';
  if (context === 'afterRecord') return { characterId: CHARACTER, text: afterRecordText(snap, seed) };
  if (context === 'review') return reviewAdvice(snap);
  return { characterId: CHARACTER, text: homeText(snap, today, name, seed) };
}

function homeText(snap, today, name, seed) {
  const txs = snap.transactions || [];
  const goals = snap.goals || [];

  // 1. No records (money, no-spend or mission) in the last 3 days, and onboarded > 3 days ago
  const startKey = snap.profile && snap.profile.createdAt ? dateKeyOfISO(snap.profile.createdAt) : null;
  if (startKey && daysBetween(startKey, today) > 3) {
    const from = addDays(today, -2);
    const recent = txs.some((t) => (t.date >= from && t.date <= today) || (dateKeyOfISO(t.createdAt) || '') >= from)
      || (snap.noSpendDays || []).some((d) => d >= from && d <= today)
      || (snap.missionLogs || []).some((l) => l.date >= from && l.date <= today);
    if (!recent) return '보고 싶었어! 그동안 쓴 돈 같이 적어볼까?';
  }
  // 2. Mission streak ≥ 5 days
  const ms = missionStreak(snap.missionLogs || [], today);
  if (ms >= 5) return `${ms}일 연속 미션 성공! 진짜 멋지다`;
  // 3. A goal ≥ 80% (not achieved)
  if (goals.some((g) => !g.achieved && g.progress >= 0.8)) return '도토리가 거의 다 찼어! 조금만 더!';
  // 4. Goal achieved & not purchased
  if (goals.some((g) => g.achieved && !g.purchasedAt)) return '목표 금액을 다 모았어! 저금통에서 확인해봐';
  // 5. This week's snack share
  const { from, to } = weekRange(today);
  let weekExpense = 0, weekSnack = 0;
  for (const t of txs) {
    if (t.kind !== 'expense' || t.date < from || t.date > to) continue;
    weekExpense += t.amount;
    if (t.categoryId === 'snack') weekSnack += t.amount;
  }
  if (weekExpense >= 3000 && weekSnack * 2 > weekExpense) {
    return '이번 주는 간식에 절반 넘게 썼네! 다음 주엔 간식 예산을 정해볼까?';
  }
  // 6. Low / negative spendable
  const sp = snap.balances ? snap.balances.spendable : 0;
  if (sp < 0) return '쓴 돈이 조금 넘쳤어. 미션으로 채워볼까?';
  if (sp > 0 && sp < 1000) return '남은 돈이 조금이야. 꼭 필요한 것만 골라볼까?';
  // 7. Last 3 days of the month
  if (isInLastDaysOfMonth(today, 3)) return '이번 달 이야기 초초랑 같이 돌아볼까?';
  // 8. Default pool
  return fill(pick(DEFAULT_LINES, seed), name);
}

function afterRecordText(snap, seed) {
  const last = snap.lastRecord;
  if (last && last.tx) {
    const { tx, spendableBefore } = last;
    if (tx.kind === 'expense' && tx.categoryId === 'gift') return '친구를 생각하는 마음, 정말 예쁘다';
    if (tx.kind === 'expense' && spendableBefore > 0 && tx.amount * 2 >= spendableBefore) {
      return '큰 걸 샀구나! 이유를 메모해두면 나중에 도움이 돼';
    }
    if (tx.kind === 'income') return '돈이 들어왔다! 저금통에도 조금 넣어볼까?';
  }
  return pick(AFTER_RECORD_LINES, seed);
}

function reviewAdvice(snap) {
  const s = snap.monthSummary || { income: 0, expense: 0, net: 0, byCategory: [], missionCount: 0, recordDays: [] };
  let text;
  if (s.income === 0 && s.expense === 0) {
    text = s.missionCount > 0
      ? `이번 달 미션을 ${s.missionCount}번이나 했네! 다음 달엔 쓴 돈도 같이 적어보자`
      : '이번 달은 기록이 별로 없네. 다음 달엔 같이 적어보자!';
  } else if (s.net > 0) {
    text = `이번 달은 ${formatWon(s.net)} 남았어! 정말 잘했어`;
  } else if (s.net === 0) {
    text = '이번 달은 들어온 만큼 딱 맞게 썼네! 계획을 잘 세웠구나';
  } else {
    text = '이번 달은 들어온 돈보다 조금 더 썼어. 다음 달엔 같이 계획 세워볼까?';
  }

  const suggestions = [];
  const snack = s.byCategory.find((c) => c.categoryId === 'snack');
  if (snack && snack.ratio >= 0.4) suggestions.push('간식 예산 5,000원 정해보기');
  if (snap.settings && !snap.settings.autoSavePercent) suggestions.push('포인트 바꿀 때 10%는 저금통에 넣기');
  if (suggestions.length < 2 && !(snap.goals || []).length) suggestions.push('저금통 목표 하나 만들어보기');
  if (suggestions.length < 2 && s.missionCount < 10) suggestions.push('하루에 미션 하나씩 해보기');
  if (suggestions.length < 2 && (s.recordDays || []).length < 10) suggestions.push('쓴 날마다 바로 적어보기');
  return { characterId: CHARACTER, text, suggestions: suggestions.slice(0, 2) };
}
