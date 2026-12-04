// rewards.js — pure badge/sticker rules. store.js feeds it a snapshot and writes the
// result in the same transaction as the triggering action.

import { BADGES, STICKERS, STICKER_SETS } from './catalog.js';
import { computeStreak } from './dates.js';

/** Date keys that count for the streak: income/expense tx days, mission-log days, no-spend days. */
export function countedDays(transactions, missionLogs, noSpendDays) {
  const days = new Set();
  for (const t of transactions) if (t.kind === 'income' || t.kind === 'expense') days.add(t.date);
  for (const l of missionLogs) days.add(l.date);
  for (const n of noSpendDays) days.add(n.date);
  return days;
}

/** Consecutive days with at least one mission log (ending today, or yesterday if none today). */
export function missionStreak(missionLogs, today) {
  return computeStreak(new Set([...missionLogs].map((l) => l.date)), today).current;
}

/**
 * Numbers that badge conditions look at.
 * @param {{transactions, missionLogs, exchanges, goals, noSpendDays, months}} s iterables of records (iterators OK)
 */
export function rewardStats(s, today) {
  // Materialize once: callers may pass one-shot iterators (Map#values()).
  const transactions = [...s.transactions];
  const missionLogs = [...s.missionLogs];
  let recordCount = 0;
  for (const t of transactions) {
    if ((t.kind === 'income' || t.kind === 'expense') && !t.link) recordCount++;
  }
  let missionCount = 0, bathCount = 0;
  for (const l of missionLogs) {
    missionCount++;
    if (l.missionId === 'bath') bathCount++;
  }
  let goalCount = 0, goalDoneCount = 0;
  for (const g of s.goals) {
    goalCount++;
    if (g.achievedAt) goalDoneCount++;
  }
  let reviewedCount = 0;
  for (const m of s.months) if (m.reviewedAt) reviewedCount++;
  const streak = computeStreak(countedDays(transactions, missionLogs, s.noSpendDays), today);
  return {
    recordCount,
    streakBest: streak.best,
    exchangeCount: [...s.exchanges].length,
    goalCount,
    goalDoneCount,
    missionCount,
    bathCount,
    reviewedCount,
  };
}

const BADGE_VALUE = {
  first_record: (st) => st.recordCount,
  streak_3: (st) => st.streakBest,
  streak_7: (st) => st.streakBest,
  streak_14: (st) => st.streakBest,
  streak_30: (st) => st.streakBest,
  first_exchange: (st) => st.exchangeCount,
  first_goal: (st) => st.goalCount,
  goal_done: (st) => st.goalDoneCount,
  mission_10: (st) => st.missionCount,
  mission_50: (st) => st.missionCount,
  mission_100: (st) => st.missionCount,
  bath_5: (st) => st.bathCount,
  review_done: (st) => st.reviewedCount,
};

/** key → { value (capped at target), target, met } */
export function badgeProgress(stats) {
  const out = {};
  for (const b of BADGES) {
    const raw = BADGE_VALUE[b.key](stats);
    out[b.key] = { value: Math.min(raw, b.target), target: b.target, met: raw >= b.target };
  }
  return out;
}

/** Badge keys whose condition holds now but are not earned yet (catalog order). Badges are never revoked. */
export function newlyEarnedBadges(stats, earnedKeys) {
  const earned = earnedKeys instanceof Set ? earnedKeys : new Set(earnedKeys);
  const progress = badgeProgress(stats);
  return BADGES.filter((b) => progress[b.key].met && !earned.has(b.key)).map((b) => b.key);
}

export const isStreakBadge = (key) => key.startsWith('streak_');

function pickOne(arr, random) {
  let r = Number(random());
  if (!Number.isFinite(r) || r < 0) r = 0;
  const i = Math.min(arr.length - 1, Math.floor(r * arr.length));
  return arr[i];
}

/**
 * Choose a sticker key.
 * - rare=false, set=null (mission reward): a set is chosen uniformly among the sets that still have
 *   unowned non-rare stickers (all sets once everything is owned), then an unowned non-rare one in it.
 * - set given (e.g. 'sky' for challenges): non-rare in that set, unowned preferred.
 * - rare=true (goal reward): rare sticker, unowned preferred.
 * @param {{ owned: Set<string>, random?: () => number, set?: string|null, rare?: boolean }} opts
 */
export function pickSticker({ owned, random = Math.random, set = null, rare = false }) {
  const pool = STICKERS.filter((s) => s.rare === rare && (!set || s.set === set));
  const unowned = pool.filter((s) => !owned.has(s.key));
  if (rare || set) return pickOne(unowned.length ? unowned : pool, random).key;
  const setKeys = STICKER_SETS.map((s) => s.key);
  const setsWithNew = setKeys.filter((k) => unowned.some((s) => s.set === k));
  const chosenSet = pickOne(setsWithNew.length ? setsWithNew : setKeys, random);
  const candidates = (setsWithNew.length ? unowned : pool).filter((s) => s.set === chosenSet);
  return pickOne(candidates, random).key;
}
