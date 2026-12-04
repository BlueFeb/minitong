// money.js — pure integer money/points math. Balances are always derived from history (SPEC §3).

import { LIMITS } from './catalog.js';

export const isSafeInt = (n) => Number.isSafeInteger(n);

/** Integer within [min, max]. */
export const isIntInRange = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;

/** A single won entry: integer 1 … 10,000,000. */
export const isValidAmount = (n) => isIntInRange(n, LIMITS.amountMin, LIMITS.amountMax);

/** '12,400원' style (no Intl dependency). Negative → '-1,500원'. */
export function formatWon(n) {
  return `${formatNumber(n)}원`;
}

export function formatNumber(n) {
  const neg = n < 0;
  const s = String(Math.abs(Math.trunc(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return neg ? `-${s}` : s;
}

/**
 * Derive all balances from records.
 * @param {Iterable} transactions all transaction records
 * @param {Iterable} missionLogs
 * @param {Iterable} exchanges
 * @returns {{ spendable, jarFree, jar, total, points, goalSaved: Map<string, number> }}
 *
 * jar sums every goal bucket (not only active goals): under the invariants, closed goals hold 0,
 * so this equals the SPEC definition while guaranteeing total = all money ever recorded.
 */
export function computeBalances(transactions, missionLogs = [], exchanges = []) {
  let income = 0, expense = 0, toJar = 0, fromJar = 0, jarFree = 0;
  const goalSaved = new Map();
  for (const t of transactions) {
    switch (t.kind) {
      case 'income': income += t.amount; break;
      case 'expense': expense += t.amount; break;
      case 'to_jar':
        toJar += t.amount;
        if (t.goalId == null) jarFree += t.amount;
        else goalSaved.set(t.goalId, (goalSaved.get(t.goalId) || 0) + t.amount);
        break;
      case 'from_jar':
        fromJar += t.amount;
        if (t.goalId == null) jarFree -= t.amount;
        else goalSaved.set(t.goalId, (goalSaved.get(t.goalId) || 0) - t.amount);
        break;
      default: break;
    }
  }
  const spendable = income - expense - toJar + fromJar;
  let goalsTotal = 0;
  for (const v of goalSaved.values()) goalsTotal += v;
  const jar = jarFree + goalsTotal;
  return { spendable, jarFree, jar, total: spendable + jar, points: computePoints(missionLogs, exchanges), goalSaved };
}

export function computePoints(missionLogs, exchanges) {
  let p = 0;
  for (const l of missionLogs) p += l.points;
  for (const e of exchanges) p -= e.points;
  return p;
}

/** Problems with SPEC §3 invariants (empty array = fine). Messages are Korean. */
export function checkInvariants(balances) {
  const problems = [];
  if (balances.jarFree < 0) problems.push('저금통 남는 칸 금액이 0보다 작아요');
  for (const [goalId, v] of balances.goalSaved) {
    if (v < 0) problems.push(`목표(${goalId}) 저금 금액이 0보다 작아요`);
  }
  if (balances.points < 0) problems.push('포인트가 0보다 작아요');
  return problems;
}

/** won = floor(points × wonPer / pointsPer). Integers only. */
export function exchangeWon(points, { pointsPer, wonPer }) {
  return Math.floor((points * wonPer) / pointsPer);
}

/** Auto-save part of an exchange: floor(won × percent / 100). */
export function autoSaveAmount(won, percent) {
  if (!percent) return 0;
  return Math.floor((won * percent) / 100);
}

/** Smallest number of points that yields at least 1 won. */
export function minPointsForOneWon({ pointsPer, wonPer }) {
  return Math.ceil(pointsPer / wonPer);
}
