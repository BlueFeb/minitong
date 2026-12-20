// rewards.js — pure badge/sticker rules. store.js feeds it a snapshot and writes the
// result in the same transaction as the triggering action.
//
// 1.1.0 sticker albums (docs/SPEC-ALBUMS.md §B–§D): the album data lives in albums.js; everything
// about albums that depends on the child's stickers (complete / unlocked / current / seasonal edition)
// is DERIVED here from the owned sticker keys and never stored.

import * as DEFAULT_ALBUMS_MODULE from './albums.js';
import { BADGES, STICKERS, STICKER_SETS, STICKER_MAP, stickerImagePath } from './catalog.js';
import { computeStreak, isValidDateKey } from './dates.js';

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
  // Album badges are derived from the owned sticker keys (callers that pass no awards get 0).
  let albumDoneCount = 0, seasonDoneCount = 0;
  if (s.stickerAwards) {
    const owned = new Set();
    for (const a of s.stickerAwards) owned.add(a.key);
    const done = completedAlbumCounts(s.model || defaultAlbumModel(), owned);
    albumDoneCount = done.all;
    seasonDoneCount = done.seasonal;
  }
  return {
    recordCount,
    streakBest: streak.best,
    exchangeCount: [...s.exchanges].length,
    goalCount,
    goalDoneCount,
    missionCount,
    bathCount,
    reviewedCount,
    albumDoneCount,
    seasonDoneCount,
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
  album_1: (st) => st.albumDoneCount || 0,
  album_5: (st) => st.albumDoneCount || 0,
  season_1: (st) => st.seasonDoneCount || 0,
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
 * 1.0.x sticker draw over the first album only. Kept for reference/tests; since 1.1.0 the store uses
 * pickAward (albums decide, the challenge no longer forces the sky set).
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

// ================================================================== albums (1.1.0)
//
// A "model" is built once from an albums module ({ ALBUMS, SEASONS }) and cached. The store builds
// its model from the module given as `createStore({ albums })` (tests) or from js/core/albums.js.
//
// Album shape inside the model (internal; the store turns it into the public shape of getAlbums):
//   { id, kind: 'regular'|'seasonal'|'glitter', no|null, name, season|null, edition|null, glitterRound,
//     baseId|null, index, sets: [{ id, name, stickers: [{ key, name, rare, src, glitterRound }] }], keys, total }

export const GLITTER_ROUND_MAX = 999;
const GLITTER_RE = /^shine([1-9]\d{0,2})__([a-z][a-z0-9_]{1,31})$/;
const MD_RE = /^(\d{2})-(\d{2})$/;

const modelCache = new WeakMap();
let defaultModel = null;

/** The model of js/core/albums.js (built on first use). */
export function defaultAlbumModel() {
  if (!defaultModel) defaultModel = buildAlbumModel(DEFAULT_ALBUMS_MODULE);
  return defaultModel;
}

const freezeSticker = (s) => Object.freeze(s);

/**
 * Build (or get the cached) model of an albums module. Defensive: albums of an unknown kind are
 * ignored; regular albums are ordered by `no`, seasonal editions by `edition`.
 * @param {{ ALBUMS: object[], SEASONS: object }} mod
 */
export function buildAlbumModel(mod) {
  if (mod && modelCache.has(mod)) return modelCache.get(mod);
  const seasons = (mod && mod.SEASONS) || {};
  const regular = [];
  const seasonalAll = [];
  const index = new Map(); // key → { sticker, album, set }
  const byId = new Map();
  for (const a of (mod && mod.ALBUMS) || []) {
    if (!a || (a.kind !== 'regular' && a.kind !== 'seasonal')) continue;
    const sets = (a.sets || []).map((set) => Object.freeze({
      id: set.id,
      name: set.name,
      stickers: Object.freeze((set.stickers || []).map((st) => freezeSticker({
        key: st.key,
        name: st.name,
        rare: Boolean(st.rare),
        // The 24 stickers of 1.0.x keep their image path byte-for-byte.
        src: STICKER_MAP.has(st.key) ? stickerImagePath(st.key) : (st.src || `assets/stickers/${st.key}.png`),
        glitterRound: 0,
      }))),
    }));
    const album = {
      id: a.id,
      kind: a.kind,
      no: a.kind === 'regular' ? a.no : null,
      name: a.name,
      season: a.kind === 'seasonal' ? a.season : null,
      edition: a.kind === 'seasonal' ? a.edition : null,
      glitterRound: 0,
      baseId: null,
      index: 0,
      sets: Object.freeze(sets),
      keys: Object.freeze(sets.flatMap((set) => set.stickers.map((st) => st.key))),
    };
    album.total = album.keys.length;
    for (const set of sets) for (const st of set.stickers) if (!index.has(st.key)) index.set(st.key, { sticker: st, album, set });
    byId.set(album.id, album);
    (a.kind === 'regular' ? regular : seasonalAll).push(album);
  }
  regular.sort((x, y) => x.no - y.no);
  regular.forEach((a, i) => { a.index = i; Object.freeze(a); });
  const seasonIds = Object.keys(seasons);
  const seasonal = new Map(seasonIds.map((id) => [id, []]));
  for (const a of seasonalAll) {
    if (!seasonal.has(a.season)) continue; // edition of an unknown season: never active, never shown
    seasonal.get(a.season).push(a);
  }
  for (const eds of seasonal.values()) {
    eds.sort((x, y) => x.edition - y.edition);
    eds.forEach((a, i) => { a.index = i; Object.freeze(a); });
  }
  const regularKeys = new Set(regular.flatMap((a) => a.keys));
  const model = {
    seasons, seasonIds, regular, seasonal, byId, index, regularKeys,
    regularIndexOf: new Map(regular.map((a, i) => [a.id, i])),
    glitterCache: new Map(),
  };
  if (mod) modelCache.set(mod, model);
  return model;
}

/** Glitter album number k (0-based): round ⌊k/R⌋+1 over regular album k mod R. null past round 999. */
export function glitterAlbum(model, k) {
  const R = model.regular.length;
  if (!R || !Number.isSafeInteger(k) || k < 0) return null;
  const round = Math.floor(k / R) + 1;
  if (round > GLITTER_ROUND_MAX) return null;
  let album = model.glitterCache.get(k);
  if (album) return album;
  const base = model.regular[k % R];
  const sets = base.sets.map((set) => Object.freeze({
    id: `shine${round}_${set.id}`,
    name: set.name,
    stickers: Object.freeze(set.stickers.map((st) => freezeSticker({
      key: `shine${round}__${st.key}`, name: `반짝 ${st.name}`, rare: st.rare, src: st.src, glitterRound: round,
    }))),
  }));
  album = Object.freeze({
    id: `shine${round}_${base.id}`,
    kind: 'glitter',
    no: null,
    name: `반짝 ${round}판 · ${base.name}`,
    season: null,
    edition: null,
    glitterRound: round,
    baseId: base.id,
    index: k,
    sets: Object.freeze(sets),
    keys: Object.freeze(sets.flatMap((set) => set.stickers.map((st) => st.key))),
    total: base.total,
  });
  model.glitterCache.set(k, album);
  return album;
}

/** 'shine{r}__{baseKey}' → { round, baseKey, k } (k = glitter album number) or null. */
export function parseGlitterKey(key, model = defaultAlbumModel()) {
  if (typeof key !== 'string') return null;
  const m = GLITTER_RE.exec(key);
  if (!m || !model.regularKeys.has(m[2])) return null;
  const round = Number(m[1]);
  const base = model.index.get(m[2]);
  const k = (round - 1) * model.regular.length + model.regularIndexOf.get(base.album.id);
  return { round, baseKey: m[2], k };
}

/** True for any real sticker key, or a glitter key 'shine{r}__{regular key}' with 1 ≤ r ≤ 999. */
export function isValidStickerKey(key, model = defaultAlbumModel()) {
  if (typeof key !== 'string') return false;
  return model.index.has(key) || parseGlitterKey(key, model) !== null;
}

/** → { key, name, src, rare, albumId, setId, glitterRound } or null. */
export function resolveStickerKey(key, model = defaultAlbumModel()) {
  if (typeof key !== 'string') return null;
  const e = model.index.get(key);
  if (e) {
    return { key, name: e.sticker.name, src: e.sticker.src, rare: e.sticker.rare, albumId: e.album.id, setId: e.set.id, glitterRound: 0 };
  }
  const g = parseGlitterKey(key, model);
  if (!g) return null;
  const base = model.index.get(g.baseKey);
  return {
    key, name: `반짝 ${base.sticker.name}`, src: base.sticker.src, rare: base.sticker.rare,
    albumId: `shine${g.round}_${base.album.id}`, setId: `shine${g.round}_${base.set.id}`, glitterRound: g.round,
  };
}

/** The album a valid sticker key belongs to (glitter albums are generated), or null. */
export function albumOfKey(key, model = defaultAlbumModel()) {
  const e = model.index.get(key);
  if (e) return e.album;
  const g = parseGlitterKey(key, model);
  return g ? glitterAlbum(model, g.k) : null;
}

// ------------------------------------------------------------------ seasons

function mdOf(s) {
  return typeof s === 'string' && MD_RE.test(s) ? s : null;
}

/** Last valid date key on or before `${year}-${md}` (only '02-29' in a common year needs it). */
function dateOn(year, md) {
  let key = `${String(year).padStart(4, '0')}-${md}`;
  for (let i = 0; i < 3 && !isValidDateKey(key); i++) {
    const d = Number(key.slice(8, 10)) - 1;
    key = `${key.slice(0, 8)}${String(d).padStart(2, '0')}`;
  }
  return isValidDateKey(key) ? key : null;
}

/**
 * Where `dateKey` stands in a season's yearly window { from: 'MM-DD', to: 'MM-DD' } (inclusive).
 * A window with from > to crosses the year end (12-01 … 01-31). Feb 29 is compared as '02-29', so
 * it is inside a window only when the window covers it (a window ending '02-28' does not).
 * → { inSeason, endsOn: 'YYYY-MM-DD'|null } (endsOn = last day of the window that holds dateKey).
 */
export function seasonWindow(season, dateKey) {
  const from = season && mdOf(season.from);
  const to = season && mdOf(season.to);
  if (!from || !to || !isValidDateKey(dateKey)) return { inSeason: false, endsOn: null };
  const year = Number(dateKey.slice(0, 4));
  const md = dateKey.slice(5);
  if (from <= to) {
    return md >= from && md <= to ? { inSeason: true, endsOn: dateOn(year, to) } : { inSeason: false, endsOn: null };
  }
  if (md >= from) return { inSeason: true, endsOn: dateOn(year + 1, to) };
  if (md <= to) return { inSeason: true, endsOn: dateOn(year, to) };
  return { inSeason: false, endsOn: null };
}

// ------------------------------------------------------------------ derived album state

/** Owned keys → { counts: Map albumId → owned distinct, glitter: Map k → owned distinct }. */
function ownedCounts(model, owned) {
  const counts = new Map();
  const glitter = new Map();
  for (const key of owned) {
    const e = model.index.get(key);
    if (e) {
      counts.set(e.album.id, (counts.get(e.album.id) || 0) + 1);
      continue;
    }
    const g = parseGlitterKey(key, model);
    if (g) glitter.set(g.k, (glitter.get(g.k) || 0) + 1);
  }
  return { counts, glitter };
}

/** How many albums are complete (regular + seasonal + glitter) and how many of them are seasonal. */
export function completedAlbumCounts(model, owned) {
  const { counts, glitter } = ownedCounts(model, owned);
  let all = 0, seasonal = 0;
  for (const a of model.regular) if (a.total && counts.get(a.id) === a.total) all++;
  for (const eds of model.seasonal.values()) {
    for (const a of eds) {
      if (a.total && counts.get(a.id) === a.total) { all++; seasonal++; }
    }
  }
  for (const [k, n] of glitter) {
    const a = glitterAlbum(model, k);
    if (a && n === a.total) all++;
  }
  return { all, seasonal };
}

/**
 * Everything about albums that follows from the owned stickers on `todayKey` (SPEC-ALBUMS §C).
 * - Regular a(n), n ≥ 2, is unlocked iff a(n−1) is complete OR any sticker of a(n) is owned.
 * - Current = lowest unlocked incomplete regular album; when all regular albums are complete, the
 *   lowest incomplete glitter album (glitter k+1 unlocks when k is complete or one of its stickers is owned).
 * - Seasonal: editions unlock in order too; while the season's window holds `todayKey`, the active
 *   edition = lowest incomplete one (none when every edition is complete).
 * @param {object} model buildAlbumModel(...)
 * @param {Set<string>|Iterable<string>} owned distinct owned keys
 * @param {string} todayKey
 */
export function albumState(model, owned, todayKey) {
  const ownedSet = owned instanceof Set ? owned : new Set(owned);
  const { counts, glitter } = ownedCounts(model, ownedSet);
  const info = new Map(); // albumId → { album, count, complete, unlocked }

  let prevComplete = true;
  let current = null;
  let allRegularDone = model.regular.length > 0;
  for (const a of model.regular) {
    const count = counts.get(a.id) || 0;
    const complete = a.total > 0 && count === a.total;
    const unlocked = a.index === 0 || prevComplete || count > 0;
    info.set(a.id, { album: a, count, complete, unlocked });
    if (!complete) allRegularDone = false;
    if (!current && unlocked && !complete) current = a;
    prevComplete = complete;
  }

  // Glitter albums: their chain starts once every regular album is complete.
  const glitterInfo = new Map(); // k → { album, count, complete, unlocked }
  const glitterK = (k) => {
    if (glitterInfo.has(k)) return glitterInfo.get(k);
    const album = glitterAlbum(model, k);
    if (!album) return null;
    const count = glitter.get(k) || 0;
    const complete = count === album.total;
    // Completeness of k−1 needs only its own count (no recursion: k can be large via a backup).
    const prevComplete = k === 0 ? allRegularDone
      : (glitter.get(k - 1) || 0) === model.regular[(k - 1) % model.regular.length].total;
    const rec = { album, count, complete, unlocked: prevComplete || count > 0 };
    glitterInfo.set(k, rec);
    info.set(album.id, rec);
    return rec;
  };
  let currentGlitterK = null;
  if (allRegularDone) {
    let k = 0;
    for (;;) {
      const g = glitterK(k);
      if (!g) break; // past round 999
      if (!g.complete) { currentGlitterK = k; current = g.album; break; }
      k++;
    }
  }
  // Glitter albums with owned stickers are "open" even before their turn (e.g. from a backup).
  for (const k of [...glitter.keys()].sort((x, y) => x - y)) glitterK(k);

  const seasons = [];
  let activeSeasonal = null;
  let activeSeasonEndsOn = null;
  for (const id of model.seasonIds) {
    const eds = model.seasonal.get(id) || [];
    const win = seasonWindow(model.seasons[id], todayKey);
    let prev = true;
    let active = null;
    const editions = eds.map((a) => {
      const count = counts.get(a.id) || 0;
      const complete = a.total > 0 && count === a.total;
      const unlocked = a.index === 0 || prev || count > 0;
      const rec = { album: a, count, complete, unlocked };
      info.set(a.id, rec);
      if (!active && unlocked && !complete) active = a;
      prev = complete;
      return rec;
    });
    const s = { id, season: model.seasons[id], inSeason: win.inSeason, endsOn: win.endsOn, editions, active: win.inSeason ? active : null };
    seasons.push(s);
    if (s.active && !activeSeasonal) { activeSeasonal = s.active; activeSeasonEndsOn = win.endsOn; }
  }

  return {
    info, current, allRegularDone, currentGlitterK, glitterInfo, seasons, activeSeasonal, activeSeasonEndsOn,
    owned: ownedSet, glitterOwned: glitter,
  };
}

function albumCandidates(album, owned, rare) {
  const unowned = [];
  for (const set of album.sets) for (const st of set.stickers) if (!owned.has(st.key)) unowned.push(st);
  const same = unowned.filter((st) => st.rare === rare);
  return same.length ? same : unowned; // rare=false falls back to rare ones so an album can always be finished
}

function randomUnit(random) {
  const r = Number(random());
  return Number.isFinite(r) && r >= 0 ? Math.min(r, 0.9999999999) : 0;
}

/**
 * Choose the sticker key for one award (SPEC-ALBUMS §D).
 * 1. Candidate albums: the current regular (or glitter) album, plus the active seasonal edition if any.
 * 2. Both → one is chosen 50/50 (first random() < 0.5 → regular); if it has no candidate, the other.
 * 3. In an album: rare=false → unowned non-rare, else unowned rare; rare=true → unowned rare, else
 *    unowned non-rare (uniform, second random() draw).
 * 4. Nothing anywhere (cannot normally happen) → the next glitter album with an unowned sticker.
 * @param {{ owned: Set<string>, todayKey: string, random?: () => number, rare?: boolean, model?: object, state?: object }} o
 * @returns {string} sticker key
 */
export function pickAward({ owned, todayKey, random = Math.random, rare = false, model = defaultAlbumModel(), state = null }) {
  const own = owned instanceof Set ? owned : new Set(owned || []);
  const st = state || albumState(model, own, todayKey);
  const primary = st.current;
  const seasonal = st.activeSeasonal;
  let order;
  if (primary && seasonal) order = randomUnit(random) < 0.5 ? [primary, seasonal] : [seasonal, primary];
  else order = [primary, seasonal].filter(Boolean);
  for (const album of order) {
    const c = albumCandidates(album, own, Boolean(rare));
    if (c.length) return pickOne(c, random).key;
  }
  // 4. fallback: the next glitter album that still has an unowned sticker.
  for (let k = 0; ; k++) {
    const album = glitterAlbum(model, k);
    if (!album) break;
    const c = albumCandidates(album, own, Boolean(rare));
    if (c.length) return pickOne(c, random).key;
  }
  // Every glitter round up to 999 owned (unreachable): a duplicate from the first album.
  const first = model.regular[0];
  if (!first) throw new Error('no sticker albums');
  return pickOne(albumCandidates(first, new Set(), Boolean(rare)), random).key;
}

/**
 * Albums that `awardedKeys` completed: albums complete in `ownedAfter` that were not in `ownedBefore`.
 * → [{ id, name, kind }] in award order.
 */
export function newlyCompletedAlbums(model, awardedKeys, ownedBefore, ownedAfter) {
  const out = [];
  const seen = new Set();
  for (const key of awardedKeys) {
    if (ownedBefore.has(key)) continue;
    const album = albumOfKey(key, model);
    if (!album || seen.has(album.id)) continue;
    seen.add(album.id);
    if (album.keys.every((k) => ownedAfter.has(k))) out.push({ id: album.id, name: album.name, kind: album.kind });
  }
  return out;
}
