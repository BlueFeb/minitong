// dates.js — local-time date keys ('YYYY-MM-DD') and month keys ('YYYY-MM').
// Never uses toISOString() for date keys (that would be UTC and wrong in Korea in the morning).
// All arithmetic goes through `new Date(y, m - 1, d)` (local calendar), so it is DST-safe.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

const pad2 = (n) => String(n).padStart(2, '0');

/** Date → 'YYYY-MM-DD' in local time. */
export function toDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Today's local date key. `now` may be a Date or omitted. */
export function todayKey(now = new Date()) {
  return toDateKey(now);
}

/** True for a real calendar date 'YYYY-MM-DD' (rejects 2026-02-30 etc.). */
export function isValidDateKey(key) {
  if (typeof key !== 'string') return false;
  const m = DATE_RE.exec(key);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (y < 1900 || y > 9999 || mo < 1 || mo > 12 || d < 1) return false;
  return d <= daysInMonth(y, mo);
}

/** 'YYYY-MM-DD' → Date at local midnight. Throws on invalid key. */
export function parseDateKey(key) {
  if (!isValidDateKey(key)) throw new RangeError(`invalid date key: ${key}`);
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function daysInMonth(year, month1to12) {
  return new Date(year, month1to12, 0).getDate();
}

/** Add (or subtract) whole calendar days. */
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return toDateKey(new Date(y, m - 1, d + n));
}

/** Add calendar years (Feb 29 rolls over to Mar 1 like Date does). */
export function addYears(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return toDateKey(new Date(y + n, m - 1, d));
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(key) {
  return parseDateKey(key).getDay();
}

/** Whole days from a to b (b − a). Uses UTC of the calendar parts, so DST never matters. */
export function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/** Lexicographic order of keys is chronological order. */
export function compareKeys(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isFuture(key, today) {
  return key > today;
}

/** Date key or Date → 'YYYY-MM'. */
export function monthKey(dateOrKey = new Date()) {
  if (typeof dateOrKey === 'string') return dateOrKey.slice(0, 7);
  return `${dateOrKey.getFullYear()}-${pad2(dateOrKey.getMonth() + 1)}`;
}

export function isValidMonthKey(key) {
  if (typeof key !== 'string') return false;
  const m = MONTH_RE.exec(key);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]);
  return y >= 1900 && y <= 9999 && mo >= 1 && mo <= 12;
}

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return monthKey(d);
}

/** { from, to, days } — inclusive first/last date keys of a month and its day count. */
export function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  const days = daysInMonth(y, m);
  return { from: `${month}-01`, to: `${month}-${pad2(days)}`, days };
}

/** Monday–Sunday week containing `key`: { from (Mon), to (Sun) }. */
export function weekRange(key) {
  const wd = weekday(key); // 0 Sun
  const offset = wd === 0 ? -6 : 1 - wd;
  const from = addDays(key, offset);
  return { from, to: addDays(from, 6) };
}

/** List of date keys from..to inclusive. */
export function eachDay(from, to) {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

/** True if `key` is within the last `n` days of its month (n = 3 → 29,30,31 of a 31-day month). */
export function isInLastDaysOfMonth(key, n) {
  const { to } = monthRange(monthKey(key));
  return daysBetween(key, to) < n;
}

/** Local date key of an ISO timestamp (createdAt). Returns null for invalid input. */
export function dateKeyOfISO(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : toDateKey(d);
}

/**
 * Streak over a set of "counted" date keys.
 * current = consecutive counted days ending today; if today is not counted, ending yesterday.
 * best = longest run ever (never smaller than current).
 */
export function computeStreak(days, today) {
  const set = days instanceof Set ? days : new Set(days);
  const recordedToday = set.has(today);
  let current = 0;
  let k = recordedToday ? today : addDays(today, -1);
  while (set.has(k)) {
    current++;
    k = addDays(k, -1);
  }
  let best = 0;
  let run = 0;
  let prev = null;
  for (const day of [...set].filter((d) => d <= today).sort()) {
    run = prev !== null && daysBetween(prev, day) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = day;
  }
  return { current, best: Math.max(best, current), recordedToday };
}
