// store.js — the single source of app state (SPEC §4).
//
// Design:
// - All records are loaded into an in-memory cache (one Map per object store) on init().
// - Every action runs through a serial queue, so actions never interleave. An action validates
//   and computes a list of write ops from the cache, writes them in ONE IndexedDB transaction,
//   and only after `oncomplete` applies the same ops to the cache and notifies subscribers.
//   If the transaction fails, neither memory nor the database changes.
// - Balances, points, goal progress and streaks are derived from records, never stored.
// - Selectors are synchronous and return fresh copies.
// - Several tabs/windows (installed app + browser tab) share one database. Every write transaction
//   checks and bumps a revision counter (db.js writeOps): a tab whose cache is older than the disk
//   can never write. Before each action the store also compares the revision on disk and reloads its
//   cache if another tab wrote, and a BroadcastChannel tells the other tabs to refresh right away.

import {
  BADGES, BADGE_MAP, CATEGORY_COLORS, CHARACTERS, CHARACTER_MAP, DEFAULT_CATEGORIES, DEFAULT_MISSIONS,
  DEFAULT_NICKNAME, DEFAULT_SETTINGS, GOAL_IMAGE_MAP, LIMITS, MISSION_ICONS, PLACEHOLDER_STICKER,
  STICKER_MAP, characterImagePath, stickerImagePath,
} from './catalog.js';
import {
  addDays, addYears, computeStreak, isValidDateKey, isValidMonthKey, monthKey, monthRange, weekday,
  todayKey as dateTodayKey,
} from './dates.js';
import {
  DB_NAME, KEY_PATHS, STORE_NAMES, StaleRevisionError, openDB, readAllWithRev, readRev, writeOps,
} from './db.js';
import {
  autoSaveAmount, checkInvariants, computeBalances, exchangeWon, formatNumber, formatWon, isIntInRange, isValidAmount,
  minPointsForOneWon,
} from './money.js';
import {
  albumState, badgeProgress, buildAlbumModel, countedDays, defaultAlbumModel, glitterAlbum, isStreakBadge,
  newlyCompletedAlbums, newlyEarnedBadges, pickAward, resolveStickerKey, rewardStats,
} from './rewards.js';
import { getAdvice as adviceFor } from './advice.js';
import {
  buildBackup, decodeBackupBlobs, metaRecords, normalizeDecorationItem, normalizeGoalIcon, normalizeStickerRef,
  parseBackupInput, summarizeErrors, validateBackup,
} from './backup.js';

// ------------------------------------------------------------------ errors

export const ERROR_MESSAGES = Object.freeze({
  NOT_READY: '통장을 여는 중이야. 잠깐만 기다려줘.',
  DB_UNAVAILABLE: '이 브라우저에서는 통장을 저장할 수 없어. 비밀(시크릿) 모드라면 일반 모드로 열어줘.',
  DB_CLOSED: '앱이 업데이트됐어요. 다시 열어주세요',
  DB_OUTDATED: '더 새로운 미니 통장이 이미 열렸었어. 앱을 완전히 닫고 다시 열어줘.',
  DB_BLOCKED: '다른 창에 미니 통장이 열려 있어. 그 창을 닫고 다시 열어줘.',
  SAVE_FAILED: '저장하지 못했어. 잠깐 뒤에 다시 해볼래?',
  STORAGE_FULL: '휴대폰 저장 공간이 꽉 찼어. 사진이나 앱을 조금 정리하고 다시 해볼래?',
  CONFLICT: '이미 저장된 기록이 있어. 화면을 새로 열어볼래?',
  STALE: '다른 창에서 바뀐 내용이 있어서 새로 불러왔어. 확인하고 다시 해볼래?',
  NOT_FOUND: '기록을 찾을 수 없어. 이미 지워졌나 봐.',
  INVALID_INPUT: '입력한 내용을 다시 확인해줘.',
  INVALID_KIND: '들어온 돈인지 쓴 돈인지 골라줘.',
  INVALID_AMOUNT: '금액은 1원부터 1,000만 원까지 적을 수 있어.',
  INVALID_START_AMOUNT: '처음 가진 돈은 0원부터 1,000만 원까지 적을 수 있어.',
  INVALID_CATEGORY: '분류를 다시 골라줘.',
  INVALID_DATE: '날짜를 다시 골라줘.',
  FUTURE_DATE: '아직 오지 않은 날에는 적을 수 없어.',
  DATE_TOO_OLD: '2년보다 오래된 날에는 적을 수 없어.',
  INVALID_MEMO: '메모를 다시 적어줘.',
  MEMO_TOO_LONG: '메모는 100자까지 쓸 수 있어.',
  INVALID_STICKER: '스티커를 다시 골라줘.',
  INVALID_OPTION: '선택이 올바르지 않아. 다시 해볼래?',
  OVERSPEND: '쓸 수 있는 돈보다 많이 썼어. 어떻게 할까?',
  JAR_NOT_ENOUGH: '저금통에 있는 돈이 모자라.',
  NOT_ENOUGH_MONEY: '쓸 수 있는 돈이 모자라.',
  LINKED_READONLY: '이 기록은 메모랑 스티커만 바꿀 수 있어.',
  KIND_LOCKED: '들어온 돈/쓴 돈은 바꿀 수 없어. 지우고 새로 적어줘.',
  NOT_EDITABLE: '저금통 기록은 저금통에서 넣기/꺼내기로 바꿀 수 있어.',
  JAR_ALREADY_USED: '저금통에 넣었던 돈을 이미 꺼내 써서 지울 수 없어.',
  HAS_EXPENSE: '그날은 쓴 돈 기록이 있어.',
  NICKNAME_TOO_LONG: '이름은 10자까지 쓸 수 있어.',
  ALREADY_ONBOARDED: '이미 통장을 만들었어.',
  INVALID_SETTINGS: '설정 값이 올바르지 않아.',
  INVALID_RATE: '포인트 비율은 1부터 1000까지 정할 수 있어.',
  INVALID_AUTOSAVE: '자동 저금은 0%, 10%, 20% 중에서 골라줘.',
  INVALID_NAME: '이름을 다시 적어줘.',
  DUPLICATE_NAME: '같은 이름이 이미 있어.',
  CATEGORY_LIMIT: '분류는 30개까지 만들 수 있어.',
  BUILTIN_CATEGORY: '기본 분류는 숨길 수 없어. 이름만 바꿀 수 있어.',
  SYSTEM_CATEGORY: '이 분류는 바꿀 수 없어.',
  INVALID_COLOR: '색을 다시 골라줘.',
  INVALID_MISSION_POINTS: '미션 포인트는 0부터 100,000까지 정할 수 있어.',
  INVALID_DAYS: '요일을 다시 골라줘.',
  INVALID_CHALLENGE: '도전 시간은 1분부터 180분까지 정할 수 있어.',
  MISSION_LIMIT: '미션은 30개까지 만들 수 있어. 안 하는 미션을 지우면 새로 만들 수 있어.',
  MISSION_STORE_FULL: '미션을 너무 많이 만들었어. 지운 미션을 되살리거나 쉬고 있는 미션을 다시 써볼래?',
  MISSION_DELETED: '지운 미션이야. 미션 관리의 ‘지운 미션’에서 되살리면 다시 할 수 있어.',
  MISSION_NOT_DELETED: '이 미션은 지워지지 않았어. 미션 목록에 그대로 있어.',
  MISSION_INACTIVE: '지금 쉬고 있는 미션이야.',
  USE_TIMER: '도전 미션은 타이머로 해줘!',
  NOT_CHALLENGE: '타이머가 없는 미션이야.',
  DATE_NOT_ALLOWED: '미션은 오늘이나 어제 것만 체크할 수 있어.',
  ALREADY_DONE: '이미 한 미션이야! 정말 잘했어.',
  UNDO_TODAY_ONLY: '오늘이나 어제 한 미션만 되돌릴 수 있어.',
  POINTS_ALREADY_SPENT: '그 포인트는 벌써 돈으로 바꿔서 되돌릴 수 없어.',
  TIMER_RUNNING: '이미 진행 중인 도전이 있어.',
  NO_TIMER: '진행 중인 도전이 없어.',
  INVALID_ORDER: '순서를 다시 정해줘.',
  INVALID_POINTS: '바꿀 포인트를 다시 적어줘.',
  NOT_ENOUGH_POINTS: '포인트가 모자라.',
  TOO_FEW_POINTS: '포인트가 너무 적어서 돈으로 바꿀 수 없어.',
  EXCHANGE_TOO_BIG: '한 번에 1,000만 원까지만 바꿀 수 있어.',
  INVALID_GOAL_NAME: '목표 이름은 1~12자로 적어줘.',
  INVALID_PRICE: '목표 금액은 1원부터 1,000만 원까지 정할 수 있어.',
  INVALID_ICON: '그림을 다시 골라줘.',
  GOAL_LIMIT: '목표는 한 번에 3개까지 만들 수 있어.',
  GOAL_NOT_FOUND: '목표를 찾을 수 없어.',
  GOAL_CLOSED: '이미 끝난 목표야.',
  GOAL_NOT_READY: '아직 목표 금액을 다 모으지 못했어.',
  INVALID_IMAGE: '그림 파일을 다시 골라줘. (PNG, JPG, WEBP)',
  IMAGE_TOO_BIG: '그림이 너무 커. 2MB보다 작은 그림으로 해줘.',
  IMAGE_FAILED: '그림을 만드는 중에 문제가 생겼어. 다른 그림으로 해볼래?',
  STICKER_LIMIT: '내가 만든 스티커는 200개까지 만들 수 있어.',
  IMAGES_FULL: '그림을 너무 많이 저장했어. 안 쓰는 스티커나 그림을 조금 지우고 다시 해볼래?',
  INVALID_CHARACTER: '캐릭터를 찾을 수 없어.',
  INVALID_CHARACTER_NAME: '이름은 1~8자로 적어줘.',
  INVALID_MONTH: '달을 다시 골라줘.',
  FUTURE_MONTH: '아직 오지 않은 달이야.',
  DIARY_TOO_LONG: '한 줄 일기는 60자까지 쓸 수 있어.',
  TOO_MANY_DECORATIONS: '스티커는 한 페이지에 80개까지 붙일 수 있어.',
  INVALID_DECORATION: '꾸미기 정보가 올바르지 않아.',
  BACKUP_INVALID: '백업 파일에 문제가 있어서 불러오지 않았어. 지금 기록은 그대로야.',
});

export class StoreError extends Error {
  /** @param {string} code @param {string} [message] friendly Korean @param {object} [extra] extra fields */
  constructor(code, message, extra = {}) {
    super(message || ERROR_MESSAGES[code] || '앗, 문제가 생겼어. 다시 해볼래?');
    this.name = 'StoreError';
    this.code = code;
    for (const [k, v] of Object.entries(extra)) if (k !== 'code' && k !== 'message') this[k] = v;
  }
}

export const isStoreError = (e) => e instanceof StoreError;

function fail(code, extra, message) {
  throw new StoreError(code, message, extra);
}

function wrapDbError(err) {
  if (err instanceof StoreError) return err;
  const name = err && err.name;
  if (name === 'QuotaExceededError') return new StoreError('STORAGE_FULL', undefined, { cause: err });
  if (name === 'ConstraintError') return new StoreError('CONFLICT', undefined, { cause: err });
  if (name === 'InvalidStateError') return new StoreError('DB_CLOSED', undefined, { cause: err });
  return new StoreError('SAVE_FAILED', undefined, { cause: err });
}

// ------------------------------------------------------------------ small helpers

const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const textLength = (s) => Array.from(s).length;
const EMPTY_REWARDS = () => ({ stickers: [], badges: [] });

export function newId() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** date desc, then createdAt desc, then id (deterministic for equal timestamps). */
const newestFirst = (a, b) => cmp(b.date, a.date) || cmp(b.createdAt, a.createdAt) || cmp(a.id, b.id);
const oldestFirst = (a, b) => cmp(a.createdAt, b.createdAt) || cmp(a.id, b.id);
const byOrder = (a, b) => (a.order - b.order) || cmp(a.createdAt || '', b.createdAt || '') || cmp(a.id, b.id);

const put = (store, value) => ({ store, type: 'put', value });
const add = (store, value) => ({ store, type: 'add', value });
const del = (store, key) => ({ store, type: 'delete', key });
const metaPut = (key, value) => put('meta', { key, value });

function emptyState() {
  return Object.fromEntries(STORE_NAMES.map((n) => [n, new Map()]));
}

function applyOps(state, ops) {
  for (const op of ops) {
    const map = state[op.store];
    if (op.type === 'put' || op.type === 'add') map.set(op.value[KEY_PATHS[op.store]], op.value);
    else if (op.type === 'delete') map.delete(op.key);
    else if (op.type === 'clear') map.clear();
  }
}

/**
 * A soft-deleted mission (`deletedAt` set). `deletedAt` alone decides: an older app version open in
 * another tab sees a deleted mission as a paused one and could switch it back on (active: true);
 * it still counts as deleted here.
 */
const isDeletedMission = (m) => Boolean(m && m.deletedAt);

function isBlob(v) {
  return typeof Blob !== 'undefined' && v instanceof Blob;
}

// ------------------------------------------------------------------ the store

class Store {
  #opts;
  #db = null;
  #s = emptyState();
  #ready = false;
  #closed = false;
  #initPromise = null;
  #queue = Promise.resolve();
  #subs = new Set();
  #dbSubs = new Set();
  #version = 0;
  #memo = { key: null };
  #albumMemo = { key: null, state: null, awardCounts: null };
  #model; // sticker album model (SPEC-ALBUMS): built from options.albums (tests) or js/core/albums.js
  #urls = new Map(); // cacheKey → { blob, url }
  #persisted = null;
  #lastRecord = null; // { tx, spendableBefore } for 'afterRecord' advice
  #rev = 0; // write revision of the data in the cache (see db.js writeOps)
  #channel = null; // BroadcastChannel to the other tabs (null if unavailable)
  #syncPending = null; // Promise of a queued refresh

  constructor(options = {}) {
    this.#opts = { dbName: DB_NAME, now: () => new Date(), random: Math.random, ...options };
    this.#model = options.albums ? buildAlbumModel(options.albums) : defaultAlbumModel();
    // Bind every method so screens can pass them around as callbacks.
    for (const name of Object.getOwnPropertyNames(Store.prototype)) {
      if (name !== 'constructor' && typeof this[name] === 'function') this[name] = this[name].bind(this);
    }
  }

  /** Replace injected clock/random (tests). */
  configure({ now, random } = {}) {
    if (typeof now === 'function') this.#opts.now = now;
    if (typeof random === 'function') this.#opts.random = random;
  }

  // ---------------------------------------------------------------- lifecycle / events

  init() {
    if (!this.#initPromise) {
      this.#initPromise = this.#doInit().catch((err) => {
        this.#initPromise = null;
        throw err;
      });
    }
    return this.#initPromise;
  }

  async #doInit() {
    let db;
    try {
      db = await openDB({
        name: this.#opts.dbName,
        onVersionChange: () => {
          this.#closed = true;
          this.#db = null;
          this.#dbEvent('versionchange', ERROR_MESSAGES.DB_CLOSED);
        },
        onBlocked: () => this.#dbEvent('blocked', ERROR_MESSAGES.DB_BLOCKED),
      });
    } catch (err) {
      // VersionError: the database was already upgraded by newer code (stale code in this tab).
      if (err && err.name === 'VersionError') throw new StoreError('DB_OUTDATED', undefined, { cause: err });
      throw new StoreError('DB_UNAVAILABLE', undefined, { cause: err });
    }
    try {
      let { all, rev } = await readAllWithRev(db);
      if (!all.meta.some((r) => r.key === 'schema')) {
        try {
          await writeOps(db, this.#seedOps(), { expectRev: rev });
        } catch (err) {
          if (!(err instanceof StaleRevisionError)) throw err; // another tab seeded at the same moment
        }
        ({ all, rev } = await readAllWithRev(db));
      }
      this.#db = db;
      this.#closed = false;
      this.#loadAll(all, rev);
      this.#openChannel();
    } catch (err) {
      try { db.close(); } catch { /* ignore */ }
      throw new StoreError('DB_UNAVAILABLE', undefined, { cause: err });
    }
    this.#persisted = await this.#requestPersist();
    this.#ready = true;
    // Data written by older versions from a stale tab can break SPEC §3 invariants. Nothing is
    // changed automatically, but the problem is recorded so it can be found in the error log.
    const problems = checkInvariants(this.#balances());
    if (problems.length) this.logError(`invariants: ${problems.join(' / ')}`);
  }

  async #requestPersist() {
    try {
      const st = globalThis.navigator && globalThis.navigator.storage;
      if (!st || typeof st.persist !== 'function') return null;
      if (typeof st.persisted === 'function' && (await st.persisted())) return true;
      return Boolean(await st.persist());
    } catch {
      return null;
    }
  }

  #openChannel() {
    if (this.#channel || typeof globalThis.BroadcastChannel !== 'function') return;
    try {
      const ch = new globalThis.BroadcastChannel(`minitong:${this.#opts.dbName}`);
      ch.onmessage = (ev) => {
        const msg = ev && ev.data;
        if (msg && msg.type === 'commit' && msg.rev !== this.#rev) this.#scheduleSync();
      };
      if (typeof ch.unref === 'function') ch.unref(); // Node: never keep the process alive
      this.#channel = ch;
    } catch {
      this.#channel = null;
    }
  }

  #broadcast(action) {
    if (!this.#channel) return;
    try { this.#channel.postMessage({ type: 'commit', rev: this.#rev, action: action || null }); } catch { /* ignore */ }
  }

  /** Close the DB connection (tests). The store can be init()ed again afterwards. */
  close() {
    if (this.#channel) {
      try { this.#channel.close(); } catch { /* ignore */ }
      this.#channel = null;
    }
    if (this.#db) this.#db.close();
    this.#db = null;
    this.#ready = false;
    this.#initPromise = null;
    this.#revokeAllUrls();
  }

  subscribe(fn) {
    this.#subs.add(fn);
    return () => this.#subs.delete(fn);
  }

  /** System events: fn({ type: 'versionchange'|'blocked', message }). Returns unsubscribe. */
  onDbEvent(fn) {
    this.#dbSubs.add(fn);
    return () => this.#dbSubs.delete(fn);
  }

  #dbEvent(type, message) {
    for (const fn of this.#dbSubs) {
      try { fn({ type, message }); } catch (err) { console.error(err); }
    }
  }

  #emit(action, extra) {
    for (const fn of this.#subs) {
      try { fn({ action, ...extra }); } catch (err) { console.error('[store] subscriber failed', err); }
    }
  }

  todayKey() {
    return dateTodayKey(this.#now());
  }

  isReady() {
    return this.#ready && !this.#closed;
  }

  // ---------------------------------------------------------------- plumbing

  #now() {
    const d = this.#opts.now();
    return d instanceof Date ? d : new Date(d);
  }

  #nowISO() {
    return this.#now().toISOString();
  }

  /**
   * Serialize actions: each runs alone, in call order. Before it runs, the revision on disk is
   * compared with the cache. If another tab wrote in the meantime, the cache is reloaded and the
   * action is refused with STALE: the child decided on data that was not current, so the screen
   * redraws with the real data first and nothing is written. Actions that do not depend on what the
   * screen showed (export, markBackedUp, import, reset, logError) pass `refreshOk` and simply run on
   * the fresh data.
   */
  #run(fn, { refreshOk = false } = {}) {
    const p = this.#queue.then(async () => {
      if (this.#closed) fail('DB_CLOSED');
      if (!this.#ready || !this.#db) fail('NOT_READY');
      const reloaded = await this.#syncIfStale(refreshOk ? 'foreign' : 'conflict');
      if (reloaded && !refreshOk) fail('STALE');
      return fn();
    });
    this.#queue = p.catch(() => {});
    return p;
  }

  /** Reload the cache when the revision on disk differs. Runs inside the queue. → true if reloaded */
  async #syncIfStale(cause) {
    let rev;
    try {
      rev = await readRev(this.#db);
    } catch (err) {
      throw wrapDbError(err);
    }
    if (rev === this.#rev) return false;
    await this.#reloadFromDisk(cause);
    return true;
  }

  async #reloadFromDisk(cause) {
    let snap;
    try {
      snap = await readAllWithRev(this.#db);
    } catch (err) {
      throw wrapDbError(err);
    }
    const lastId = this.#lastRecord && this.#lastRecord.tx.id;
    this.#loadAll(snap.all, snap.rev); // also revokes old object URLs before anyone redraws
    if (lastId && !this.#s.transactions.has(lastId)) this.#lastRecord = null;
    this.#emit('reload', { cause });
  }

  /** Queue a cache refresh (another tab wrote). Resolves true if reloaded; never rejects. */
  #scheduleSync() {
    if (this.#syncPending) return this.#syncPending;
    const p = this.#queue.then(async () => {
      this.#syncPending = null;
      if (this.#closed || !this.#ready || !this.#db) return false;
      return this.#syncIfStale('foreign');
    }).catch(() => false);
    this.#syncPending = p;
    this.#queue = p;
    return p;
  }

  /**
   * Re-read the data if another tab changed it (app.js calls this on visibilitychange/pageshow).
   * Resolves true if the cache was reloaded (subscribers then got { action: 'reload' }). Never rejects.
   */
  syncFromDisk() {
    if (this.#closed || !this.#ready || !this.#db) return Promise.resolve(false);
    return this.#scheduleSync();
  }

  /**
   * Write ops in ONE transaction; on success apply to the cache and emit.
   * The transaction is refused (STALE) if another tab wrote since this cache was loaded: then the
   * cache is reloaded from disk, subscribers get { action: 'reload', cause: 'conflict' }, and the
   * action throws StoreError('STALE') — nothing from the stale view is written.
   * `beforeEmit` runs after the cache update and before subscribers are told (e.g. revoke URLs).
   */
  async #commit(ops, action, { constraintCode, beforeEmit } = {}) {
    let rev;
    try {
      rev = await writeOps(this.#db, ops, { expectRev: this.#rev });
    } catch (err) {
      if (err instanceof StaleRevisionError) {
        try { await this.#reloadFromDisk('conflict'); } catch { /* the next action re-checks the revision */ }
        throw new StoreError('STALE', undefined, { cause: err });
      }
      if (constraintCode && err && err.name === 'ConstraintError') throw new StoreError(constraintCode, undefined, { cause: err });
      throw wrapDbError(err);
    }
    this.#rev = rev;
    applyOps(this.#s, ops);
    this.#version++;
    if (beforeEmit) beforeEmit();
    this.#broadcast(action);
    if (action) this.#emit(action);
  }

  #loadAll(all, rev = 0) {
    const s = emptyState();
    for (const name of STORE_NAMES) {
      for (const rec of all[name] || []) s[name].set(rec[KEY_PATHS[name]], rec);
    }
    this.#s = s;
    this.#rev = rev;
    this.#version++;
    this.#revokeAllUrls();
  }

  /** A view of the state with `ops` applied (copy-on-write per touched store). */
  #project(ops) {
    const view = { ...this.#s };
    for (const name of new Set(ops.map((o) => o.store))) view[name] = new Map(this.#s[name]);
    applyOps(view, ops);
    return view;
  }

  #seedOps() {
    const at = this.#nowISO();
    return [
      ...DEFAULT_CATEGORIES.map((c) => put('categories', { ...c })),
      ...DEFAULT_MISSIONS.map((m) => put('missions', { ...m, days: [...m.days], createdAt: at })),
      ...metaRecords({
        profile: { nickname: DEFAULT_NICKNAME, onboarded: false, createdAt: at },
        settings: { ...DEFAULT_SETTINGS },
        activeTimer: null,
        lastBackupAt: null,
        errorLog: [],
      }).map((r) => put('meta', r)),
    ];
  }

  #meta(key) {
    const rec = this.#s.meta.get(key);
    return rec ? rec.value : undefined;
  }

  /** Memoized derived data, recomputed when records or the date change. */
  #derived() {
    const today = this.todayKey();
    const key = `${this.#version}|${today}`;
    if (this.#memo.key === key) return this.#memo;
    const txs = [...this.#s.transactions.values()];
    const logs = [...this.#s.missionLogs.values()];
    const balances = computeBalances(txs, logs, this.#s.exchanges.values());
    const logIndex = new Map(logs.map((l) => [`${l.missionId}|${l.date}`, l]));
    const streak = computeStreak(countedDays(txs, logs, this.#s.noSpendDays.values()), today);
    this.#memo = { key, today, balances, txSorted: txs.sort(newestFirst), logIndex, streak };
    return this.#memo;
  }

  #balances() {
    return this.#derived().balances;
  }

  /**
   * Memoized album state (SPEC-ALBUMS §C) for the current cache revision and day: derived from the
   * owned sticker keys, never stored. Also the award count per key (for `count` fields).
   */
  #albums() {
    const today = this.todayKey();
    const key = `${this.#version}|${today}`;
    if (this.#albumMemo.key === key) return this.#albumMemo;
    const awardCounts = new Map(); // key → { count, firstAt }
    for (const a of this.#s.stickerAwards.values()) {
      const cur = awardCounts.get(a.key);
      if (!cur) awardCounts.set(a.key, { count: 1, firstAt: a.createdAt });
      else {
        cur.count++;
        if (a.createdAt < cur.firstAt) cur.firstAt = a.createdAt;
      }
    }
    const state = albumState(this.#model, new Set(awardCounts.keys()), today);
    this.#albumMemo = { key, state, awardCounts };
    return this.#albumMemo;
  }

  #goalSaved(goalId) {
    return this.#balances().goalSaved.get(goalId) || 0;
  }

  // ---------------------------------------------------------------- object URLs

  #urlFor(cacheKey, blob) {
    if (!blob) return null;
    const cur = this.#urls.get(cacheKey);
    if (cur && cur.blob === blob) return cur.url;
    if (cur) this.#revokeUrl(cacheKey);
    const U = globalThis.URL;
    if (!U || typeof U.createObjectURL !== 'function') return null;
    try {
      const url = U.createObjectURL(blob);
      this.#urls.set(cacheKey, { blob, url });
      return url;
    } catch {
      return null;
    }
  }

  #revokeUrl(cacheKey) {
    const cur = this.#urls.get(cacheKey);
    if (!cur) return;
    this.#urls.delete(cacheKey);
    try { globalThis.URL.revokeObjectURL(cur.url); } catch { /* ignore */ }
  }

  #revokeAllUrls() {
    for (const k of [...this.#urls.keys()]) this.#revokeUrl(k);
  }

  // ---------------------------------------------------------------- validation helpers

  #checkDate(date) {
    if (!isValidDateKey(date)) fail('INVALID_DATE');
    const today = this.todayKey();
    if (date > today) fail('FUTURE_DATE');
    if (date < addYears(today, -2)) fail('DATE_TOO_OLD');
    return date;
  }

  #checkMemo(memo) {
    if (memo == null) return '';
    if (typeof memo !== 'string') fail('INVALID_MEMO');
    const m = memo.trim();
    if (textLength(m) > LIMITS.memoMax) fail('MEMO_TOO_LONG');
    return m;
  }

  #checkStickerRef(ref) {
    if (ref == null) return null;
    const n = normalizeStickerRef(ref, this.#model);
    if (!n) fail('INVALID_STICKER');
    if (n.type === 'custom' && !this.#s.customStickers.has(n.id)) fail('INVALID_STICKER');
    return n;
  }

  #checkName(value, max, code, { allowEmpty = false } = {}) {
    if (typeof value !== 'string') fail(code);
    const v = value.trim();
    const len = textLength(v);
    if ((!allowEmpty && len < 1) || len > max) fail(code);
    return v;
  }

  #checkImageBlob(blob) {
    if (!isBlob(blob) || blob.size === 0) fail('INVALID_IMAGE');
    if (!LIMITS.imageTypes.includes(blob.type)) fail('INVALID_IMAGE');
    if (blob.size > LIMITS.imageBytesMax) fail('IMAGE_TOO_BIG');
    return blob;
  }

  /**
   * All custom pictures together must stay under LIMITS.imagesTotalBytesMax, so that a backup file
   * of a legal state always stays under the import limit. `replacing` = cache key of the picture
   * being replaced ('char:<id>'), whose old size does not count.
   */
  #checkImageTotal(addBytes, replacing = null) {
    let total = addBytes;
    for (const c of this.#s.customStickers.values()) if (isBlob(c.blob)) total += c.blob.size;
    for (const c of this.#s.characters.values()) {
      if (isBlob(c.blob) && `char:${c.id}` !== replacing) total += c.blob.size;
    }
    if (total > LIMITS.imagesTotalBytesMax) fail('IMAGES_FULL');
  }

  #category(id) {
    return this.#s.categories.get(id) || null;
  }

  #mission(id) {
    const m = this.#s.missions.get(id);
    if (!m) fail('NOT_FOUND', undefined, '미션을 찾을 수 없어.');
    return m;
  }

  /** A mission that is not deleted (soft delete: `deletedAt` set). */
  #liveMission(id) {
    const m = this.#mission(id);
    if (isDeletedMission(m)) fail('MISSION_DELETED');
    return m;
  }

  /** Missions in use (active + paused), i.e. not deleted. */
  #liveMissionCount() {
    let n = 0;
    for (const m of this.#s.missions.values()) if (!isDeletedMission(m)) n++;
    return n;
  }

  #activeGoal(id) {
    const g = this.#s.goals.get(id);
    if (!g || g.deletedAt) fail('GOAL_NOT_FOUND');
    if (g.archived || g.purchasedAt) fail('GOAL_CLOSED');
    return g;
  }

  #activeGoalCount() {
    let n = 0;
    for (const g of this.#s.goals.values()) if (!g.archived) n++;
    return n;
  }

  #ownedKeys(awards = this.#s.stickerAwards) {
    return new Set([...awards.values()].map((a) => a.key));
  }

  /**
   * New sticker award record + celebration info. `owned` is updated in place.
   * The key comes from the albums (SPEC-ALBUMS §D): current regular/glitter album and the active
   * seasonal edition on today's date, 50/50.
   */
  #newAward(source, owned, { rare = false } = {}) {
    const key = pickAward({ owned, todayKey: this.todayKey(), random: this.#opts.random, rare, model: this.#model });
    owned.add(key);
    const rec = { id: newId(), key, source, createdAt: this.#nowISO() };
    const s = resolveStickerKey(key, this.#model);
    return { rec, info: { key, name: s.name, rare: s.rare } };
  }

  /** Badge statistics of a state view (records + owned stickers for the album badges). */
  #stats(view) {
    return rewardStats({
      transactions: view.transactions.values(),
      missionLogs: view.missionLogs.values(),
      exchanges: view.exchanges.values(),
      goals: view.goals.values(),
      noSpendDays: view.noSpendDays.values(),
      months: view.months.values(),
      stickerAwards: view.stickerAwards.values(),
      model: this.#model,
    }, this.todayKey());
  }

  /**
   * Evaluate badges on the state after `ops`, append badge (and streak-bonus sticker) writes to ops,
   * and return the rewards object for the UI.
   */
  #finalizeRewards(ops, { stickers = [], points } = {}) {
    let view = this.#project(ops);
    const at = this.#nowISO();
    const badges = [];
    const allStickers = [...stickers];
    let bonusGiven = false;
    // Pass 2 only runs after a streak bonus sticker: it may complete an album (album badges).
    for (let pass = 0; pass < 2; pass++) {
      const newKeys = newlyEarnedBadges(this.#stats(view), new Set(view.badges.keys()));
      for (const key of newKeys) {
        ops.push(put('badges', { key, earnedAt: at }));
        badges.push({ key, name: BADGE_MAP.get(key).name });
      }
      if (bonusGiven || !newKeys.some(isStreakBadge)) break;
      bonusGiven = true;
      // streak_30 brings a rare sticker; the other streak badges a normal one (one bonus per action).
      const { rec, info } = this.#newAward('streak', this.#ownedKeys(view.stickerAwards), { rare: newKeys.includes('streak_30') });
      ops.push(put('stickerAwards', rec));
      allStickers.push(info);
      view = this.#project(ops);
    }
    const rewards = { stickers: allStickers, badges };
    if (points) rewards.points = points;
    if (allStickers.length) {
      const albums = newlyCompletedAlbums(this.#model, allStickers.map((x) => x.key), this.#ownedKeys(),
        this.#ownedKeys(view.stickerAwards));
      if (albums.length) rewards.albums = albums;
    }
    return rewards;
  }

  /**
   * Overspend rule shared by add/update. `before`/`after` are spendable values.
   * Pushes a cover from_jar into ops when mode is 'cover'.
   */
  #handleOverspend(before, after, mode, refId, ops) {
    if (!['ask', 'record', 'cover'].includes(mode)) fail('INVALID_OPTION');
    if (after >= 0 || after >= before) return;
    const shortfall = Math.min(before - after, -after);
    const jarFree = this.#balances().jarFree;
    if (mode === 'ask') {
      fail('OVERSPEND', { shortfall, jarFree, spendable: before },
        `쓸 수 있는 돈보다 ${formatWon(shortfall)} 많아. 어떻게 할까?`);
    }
    if (mode === 'cover') {
      if (jarFree < shortfall) fail('JAR_NOT_ENOUGH', { shortfall, jarFree });
      ops.push(put('transactions', this.#jarTx('from_jar', shortfall, null, { type: 'cover', refId })));
    }
  }

  #jarTx(kind, amount, goalId, link) {
    const at = this.#nowISO();
    return {
      id: newId(), kind, amount, categoryId: null, goalId: goalId ?? null, date: this.todayKey(), memo: '',
      sticker: null, link: link ?? null, createdAt: at, updatedAt: at,
    };
  }

  /** Delete the no-spend mark of `date` (an expense now exists there). */
  #clearNoSpend(date, ops) {
    if (this.#s.noSpendDays.has(date)) ops.push(del('noSpendDays', date));
  }

  #txEffect(tx) {
    if (tx.kind === 'income') return tx.amount;
    if (tx.kind === 'expense') return -tx.amount;
    return 0;
  }

  // ---------------------------------------------------------------- selectors

  getProfile() {
    const p = this.#meta('profile') || {};
    return { nickname: p.nickname || DEFAULT_NICKNAME, onboarded: Boolean(p.onboarded), createdAt: p.createdAt || null };
  }

  getSettings() {
    return { ...DEFAULT_SETTINGS, ...(this.#meta('settings') || {}) };
  }

  getBalances() {
    const { spendable, jarFree, jar, total, points } = this.#balances();
    return { spendable, jarFree, jar, total, points };
  }

  getTransactions({ from, to, kinds = ['income', 'expense'], categoryId } = {}) {
    const kindSet = new Set(typeof kinds === 'string' ? [kinds] : kinds);
    return this.#derived().txSorted
      .filter((t) => kindSet.has(t.kind)
        && (!from || t.date >= from) && (!to || t.date <= to)
        && (categoryId == null || t.categoryId === categoryId))
      .map(clone);
  }

  getTransaction(id) {
    return clone(this.#s.transactions.get(id)) ?? null;
  }

  getCategories(kind, { includeSystem = false, includeArchived = false } = {}) {
    return [...this.#s.categories.values()]
      .filter((c) => (!kind || c.kind === kind) && (includeSystem || !c.system) && (includeArchived || !c.archived))
      .sort(byOrder)
      .map(clone);
  }

  getCategory(id) {
    return clone(this.#s.categories.get(id)) ?? null;
  }

  getMissions({ includeInactive = false, includeDeleted = false } = {}) {
    return [...this.#s.missions.values()]
      .filter((m) => (includeDeleted || !isDeletedMission(m)) && (includeInactive || (m.active && !isDeletedMission(m))))
      .sort(byOrder)
      .map(clone);
  }

  /** Any mission by id, deleted ones included (they carry `deletedAt`), so history can show names. */
  getMission(id) {
    return clone(this.#s.missions.get(id)) ?? null;
  }

  /** Deleted missions, the most recently deleted first. */
  getDeletedMissions() {
    return [...this.#s.missions.values()]
      .filter(isDeletedMission)
      .sort((a, b) => cmp(b.deletedAt, a.deletedAt) || byOrder(a, b))
      .map(clone);
  }

  getMissionsForDate(dateKey, { includeDeleted = false } = {}) {
    const { logIndex } = this.#derived();
    const wd = isValidDateKey(dateKey) ? weekday(dateKey) : -1;
    return [...this.#s.missions.values()]
      .filter((m) => includeDeleted || !isDeletedMission(m))
      .sort(byOrder)
      .map((m) => ({ m, log: logIndex.get(`${m.id}|${dateKey}`) || null }))
      .filter(({ m, log }) => (m.active && !isDeletedMission(m)) || log)
      .map(({ m, log }) => ({
        mission: clone(m),
        log: clone(log),
        scheduled: m.days.length === 0 || m.days.includes(wd),
      }));
  }

  getMissionLogs({ from, to } = {}) {
    return [...this.#s.missionLogs.values()]
      .filter((l) => (!from || l.date >= from) && (!to || l.date <= to))
      .sort(newestFirst)
      .map(clone);
  }

  getMissionCount() {
    return this.#s.missionLogs.size;
  }

  getExchanges() {
    return [...this.#s.exchanges.values()].sort(newestFirst).map(clone);
  }

  #goalView(g) {
    const saved = this.#goalSaved(g.id);
    const status = g.deletedAt ? 'deleted' : g.purchasedAt ? 'purchased' : 'active';
    return {
      ...clone(g),
      saved,
      progress: g.price > 0 ? Math.min(1, saved / g.price) : 0,
      achieved: saved >= g.price,
      status,
    };
  }

  getGoals({ includeDone = false } = {}) {
    return [...this.#s.goals.values()]
      .filter((g) => !g.deletedAt && (includeDone || !g.archived))
      .sort(oldestFirst)
      .map((g) => this.#goalView(g));
  }

  getGoal(id) {
    const g = this.#s.goals.get(id);
    return g ? this.#goalView(g) : null;
  }

  /** One public sticker entry of the catalog / owned list. */
  #stickerEntry(st, album, set, awardCounts) {
    const legacy = STICKER_MAP.get(st.key);
    const a = awardCounts.get(st.key);
    return {
      key: st.key,
      name: st.name,
      set: legacy ? legacy.set : set.id, // the 24 stickers of 1.0.x keep their set key
      rare: st.rare,
      src: st.src,
      albumId: album.id,
      glitterRound: st.glitterRound || 0,
      owned: Boolean(a),
      count: a ? a.count : 0,
      firstAt: a ? a.firstAt : null,
    };
  }

  /** Every album sticker (regular, seasonal) plus owned glitter stickers, in album order. */
  #catalogEntries() {
    const { awardCounts, state } = this.#albums();
    const out = [];
    const addAlbum = (album, onlyOwned) => {
      for (const set of album.sets) {
        for (const st of set.stickers) {
          if (onlyOwned && !awardCounts.has(st.key)) continue;
          out.push(this.#stickerEntry(st, album, set, awardCounts));
        }
      }
    };
    for (const a of this.#model.regular) addAlbum(a, false);
    for (const id of this.#model.seasonIds) for (const a of this.#model.seasonal.get(id) || []) addAlbum(a, false);
    for (const k of [...state.glitterOwned.keys()].sort((x, y) => x - y)) {
      const a = glitterAlbum(this.#model, k);
      if (a) addAlbum(a, true);
    }
    return out;
  }

  /**
   * Owned album stickers: `[{ key, name, set, rare, count, firstAt, albumId, glitterRound, src }]` in album
   * order (regular, seasonal, glitter). Keys unknown to this version are left out.
   */
  getOwnedStickers() {
    return this.#catalogEntries().filter((e) => e.owned).map(({ owned, ...rest }) => rest);
  }

  /** All regular + seasonal stickers and owned glitter ones: `{ key, name, set, rare, owned, count, albumId, glitterRound, src }`. */
  getStickerCatalog() {
    return this.#catalogEntries().map(({ firstAt, ...rest }) => rest);
  }

  /** Public album view (SPEC-ALBUMS §E). */
  #albumView(album, rec, status, { window = null, lockHint = null } = {}) {
    const { awardCounts } = this.#albums();
    return {
      id: album.id,
      kind: album.kind,
      no: album.no ?? null,
      name: album.name,
      season: album.season ?? null,
      edition: album.edition ?? null,
      glitterRound: album.glitterRound || 0,
      status,
      ownedCount: rec ? rec.count : 0,
      total: album.total,
      window,
      lockHint,
      sets: album.sets.map((set) => ({
        id: set.id,
        name: set.name,
        stickers: set.stickers.map((st) => {
          const a = awardCounts.get(st.key);
          return { key: st.key, name: st.name, rare: st.rare, src: st.src, owned: Boolean(a), count: a ? a.count : 0, glitterRound: st.glitterRound || 0 };
        }),
      })),
    };
  }

  #seasonalView(album, season) {
    const { state } = this.#albums();
    const rec = state.info.get(album.id);
    const win = { from: season.season.from, to: season.season.to, endsOn: season.inSeason ? season.endsOn : null };
    let status;
    let lockHint = null;
    if (rec.complete) status = 'done';
    else if (season.active === album) status = 'current';
    else if (!season.inSeason) {
      status = 'offseason';
      const [m, d] = String(season.season.from).split('-').map(Number);
      lockHint = `${m}월 ${d}일부터 다시 모을 수 있어`;
    } else if (rec.unlocked) status = 'open';
    else { status = 'locked'; lockHint = '앞 판을 다 모으면 열려'; }
    return this.#albumView(album, rec, status, { window: win, lockHint });
  }

  #regularView(album) {
    const { state } = this.#albums();
    const rec = state.info.get(album.id);
    let status;
    let lockHint = null;
    if (rec.complete) status = 'done';
    else if (state.current === album) status = 'current';
    else if (rec.unlocked) status = 'open';
    else {
      status = 'locked';
      lockHint = `${this.#model.regular[album.index - 1].no}판을 다 모으면 열려`;
    }
    return this.#albumView(album, rec, status, { lockHint });
  }

  /** Glitter album k (0-based) with its derived status (also for albums nobody has started). */
  #glitterView(k) {
    const { state } = this.#albums();
    const album = glitterAlbum(this.#model, k);
    if (!album) return null;
    const R = this.#model.regular.length;
    const rec = state.glitterInfo.get(k) || {
      album, count: 0, complete: false,
      unlocked: k === 0 ? state.allRegularDone : Boolean(state.glitterInfo.get(k - 1) && state.glitterInfo.get(k - 1).complete),
    };
    let status;
    let lockHint = null;
    if (rec.complete) status = 'done';
    else if (state.current === album) status = 'current';
    else if (rec.unlocked) status = 'open';
    else {
      status = 'locked';
      lockHint = k === 0 ? `${this.#model.regular[R - 1].no}판까지 다 모으면 열려` : '앞의 반짝 판을 다 모으면 열려';
    }
    return this.#albumView(album, rec, status, { lockHint });
  }

  /**
   * Albums in display order (SPEC-ALBUMS §E): the seasonal edition(s) of seasons in their window first
   * (the active one, or the newest one 'done' when the season is finished), regular a1…, unlocked
   * glitter albums plus the next locked one as a teaser, then the other seasonal editions that have
   * any owned sticker.
   */
  getAlbums() {
    const { state } = this.#albums();
    const out = [];
    const shown = new Set();
    for (const season of state.seasons) {
      if (!season.inSeason || !season.editions.length) continue;
      const album = season.active || season.editions[season.editions.length - 1].album;
      out.push(this.#seasonalView(album, season));
      shown.add(album.id);
    }
    for (const a of this.#model.regular) out.push(this.#regularView(a));
    const glitterKs = [...state.glitterInfo.entries()].filter(([, r]) => r.unlocked).map(([k]) => k);
    let teaser = 0; // the lowest glitter album that is not unlocked yet
    while (state.glitterInfo.has(teaser) && state.glitterInfo.get(teaser).unlocked) teaser++;
    glitterKs.push(teaser);
    for (const k of glitterKs.sort((x, y) => x - y)) {
      const v = this.#glitterView(k);
      if (v) out.push(v);
    }
    for (const season of state.seasons) {
      for (const rec of season.editions) {
        if (shown.has(rec.album.id) || rec.count === 0) continue;
        out.push(this.#seasonalView(rec.album, season));
      }
    }
    return out;
  }

  /** `{ regular, seasonal }`: the album stickers go to now (glitter once every regular album is done) and the active seasonal edition or null. */
  getCurrentAlbums() {
    const { state } = this.#albums();
    let regular = null;
    if (state.current) {
      regular = state.current.kind === 'glitter' ? this.#glitterView(state.current.index) : this.#regularView(state.current);
    }
    let seasonal = null;
    if (state.activeSeasonal) {
      const season = state.seasons.find((x) => x.active === state.activeSeasonal);
      seasonal = this.#seasonalView(state.activeSeasonal, season);
    }
    return { regular, seasonal };
  }

  getCustomStickers() {
    return [...this.#s.customStickers.values()]
      .sort(oldestFirst)
      .map((c) => ({ id: c.id, url: this.#urlFor(`custom:${c.id}`, c.blob), createdAt: c.createdAt }));
  }

  getBadges() {
    const progress = badgeProgress(this.#stats(this.#s));
    return BADGES.map((b) => {
      const rec = this.#s.badges.get(b.key);
      return {
        key: b.key, name: b.name, description: b.description,
        earned: Boolean(rec), earnedAt: rec ? rec.earnedAt : null,
        progress: { value: rec ? b.target : progress[b.key].value, target: b.target },
      };
    });
  }

  getStreak() {
    return { ...this.#derived().streak };
  }

  getCharacter(id) {
    const def = CHARACTER_MAP.get(id) || CHARACTER_MAP.get('mini');
    const o = this.#s.characters.get(def.id);
    const customUrl = o && o.blob ? this.#urlFor(`char:${def.id}`, o.blob) : null;
    return {
      id: def.id,
      name: (o && o.name) || def.name,
      defaultName: def.name,
      animal: def.animal,
      imageUrl: customUrl || characterImagePath(def.animal),
      defaultImageUrl: characterImagePath(def.animal),
      isCustom: Boolean(customUrl),
      hasCustomName: Boolean(o && o.name),
      color: def.color,
      bg: def.bg,
      textColor: def.textColor,
      role: def.role,
    };
  }

  getCharacters() {
    return CHARACTERS.map((c) => this.getCharacter(c.id));
  }

  getMonth(month) {
    const m = this.#s.months.get(month);
    return m ? clone(m) : { month, diary: '', decoration: [], reviewedAt: null };
  }

  getMonthSummary(month) {
    const { from, to } = isValidMonthKey(month) ? monthRange(month) : { from: '', to: '' };
    let income = 0, expense = 0;
    const byCat = new Map();
    const recordDays = new Set();
    for (const t of this.#s.transactions.values()) {
      if (t.date < from || t.date > to) continue;
      if (t.kind === 'income') income += t.amount;
      else if (t.kind === 'expense') {
        expense += t.amount;
        byCat.set(t.categoryId, (byCat.get(t.categoryId) || 0) + t.amount);
      } else continue;
      recordDays.add(t.date);
    }
    for (const d of this.#s.noSpendDays.keys()) if (d >= from && d <= to) recordDays.add(d);
    const missionDays = new Set();
    let missionCount = 0;
    for (const l of this.#s.missionLogs.values()) {
      if (l.date < from || l.date > to) continue;
      missionCount++;
      missionDays.add(l.date);
    }
    const byCategory = [...byCat.entries()].map(([categoryId, amount]) => {
      const c = this.#s.categories.get(categoryId);
      return { categoryId, name: c ? c.name : '기타', color: c ? c.color : '#E8DDE6', amount, ratio: expense ? amount / expense : 0 };
    }).sort((a, b) => b.amount - a.amount);
    return {
      month, income, expense, net: income - expense, byCategory, missionCount,
      missionDays: [...missionDays].sort(), recordDays: [...recordDays].sort(),
    };
  }

  getActiveTimer() {
    const t = this.#meta('activeTimer');
    if (!t) return null;
    const m = this.#s.missions.get(t.missionId);
    const elapsedSec = Math.max(0, Math.floor((this.#now().getTime() - t.startedAt) / 1000));
    return {
      missionId: t.missionId,
      startedAt: t.startedAt,
      elapsedSec,
      limitSec: m && m.challengeMinutes ? m.challengeMinutes * 60 : 0,
    };
  }

  getAdvice(context = 'home', { month } = {}) {
    const today = this.todayKey();
    const ctx = ['home', 'afterRecord', 'review'].includes(context) ? context : 'home';
    const m = month && isValidMonthKey(month) ? month : monthKey(today);
    const snap = {
      profile: this.getProfile(),
      settings: this.getSettings(),
      balances: this.getBalances(),
      transactions: [...this.#s.transactions.values()].filter((t) => t.kind === 'income' || t.kind === 'expense'),
      noSpendDays: [...this.#s.noSpendDays.keys()],
      missionLogs: [...this.#s.missionLogs.values()],
      goals: this.getGoals(),
      lastRecord: this.#lastRecord,
      month: m,
      monthSummary: ctx === 'review' ? this.getMonthSummary(m) : null,
    };
    return adviceFor(snap, ctx, today);
  }

  getLastBackupAt() {
    return this.#meta('lastBackupAt') ?? null;
  }

  getStorageStatus() {
    return { persisted: this.#persisted };
  }

  getErrorLog() {
    return clone(this.#meta('errorLog') || []);
  }

  /** Exchange rate helpers for the exchange screen. */
  previewExchange(points) {
    const settings = this.getSettings();
    const ok = Number.isSafeInteger(points) && points > 0;
    const won = ok ? exchangeWon(points, settings) : 0;
    return { won, autoSaved: autoSaveAmount(won, settings.autoSavePercent), minPoints: minPointsForOneWon(settings) };
  }

  /**
   * StickerRef → { url, name, glitterRound }. Album keys use their image (a glitter key: the base
   * sticker's image, `glitterRound` ≥ 1 tells the UI which frame to draw); unknown → placeholder.
   */
  resolveSticker(ref) {
    if (ref && ref.type === 'catalog') {
      const r = resolveStickerKey(ref.key, this.#model);
      if (r) return { url: r.src, name: r.name, glitterRound: r.glitterRound };
    }
    if (ref && ref.type === 'image' && GOAL_IMAGE_MAP.has(ref.key)) {
      return { url: stickerImagePath(ref.key), name: GOAL_IMAGE_MAP.get(ref.key).name, glitterRound: 0 };
    }
    if (ref && ref.type === 'custom') {
      const c = this.#s.customStickers.get(ref.id);
      const url = c ? this.#urlFor(`custom:${c.id}`, c.blob) : null;
      if (url) return { url, name: '내가 만든 스티커', glitterRound: 0 };
    }
    return { url: PLACEHOLDER_STICKER, name: '스티커', glitterRound: 0 };
  }

  // ---------------------------------------------------------------- actions: profile & settings

  completeOnboarding({ nickname = '', startAmount = 0 } = {}) {
    return this.#run(async () => {
      if (this.getProfile().onboarded) fail('ALREADY_ONBOARDED');
      const name = this.#nickname(nickname);
      if (!isIntInRange(startAmount, 0, LIMITS.startMax)) fail('INVALID_START_AMOUNT');
      const at = this.#nowISO();
      const ops = [];
      if (startAmount > 0) {
        ops.push(put('transactions', {
          id: newId(), kind: 'income', amount: startAmount, categoryId: 'start', goalId: null, date: this.todayKey(),
          memo: '', sticker: null, link: { type: 'start', refId: null }, createdAt: at, updatedAt: at,
        }));
      }
      ops.push(metaPut('profile', { ...this.getProfile(), nickname: name, onboarded: true, createdAt: at }));
      await this.#commit(ops, 'completeOnboarding');
      return { profile: this.getProfile() };
    });
  }

  #nickname(nickname) {
    if (nickname == null) return DEFAULT_NICKNAME;
    if (typeof nickname !== 'string') fail('INVALID_NAME');
    const v = nickname.trim();
    if (!v) return DEFAULT_NICKNAME;
    if (textLength(v) > LIMITS.nicknameMax) fail('NICKNAME_TOO_LONG');
    return v;
  }

  updateProfile({ nickname } = {}) {
    return this.#run(async () => {
      const profile = { ...this.getProfile(), nickname: this.#nickname(nickname) };
      await this.#commit([metaPut('profile', profile)], 'updateProfile');
      return { profile: this.getProfile() };
    });
  }

  updateSettings(partial = {}) {
    return this.#run(async () => {
      if (!partial || typeof partial !== 'object') fail('INVALID_SETTINGS');
      const next = this.getSettings();
      for (const [k, v] of Object.entries(partial)) {
        if (k === 'pointsPer' || k === 'wonPer') {
          if (!isIntInRange(v, LIMITS.rateMin, LIMITS.rateMax)) fail('INVALID_RATE');
        } else if (k === 'autoSavePercent') {
          if (!LIMITS.autoSavePercents.includes(v)) fail('INVALID_AUTOSAVE');
        } else if (k === 'sound') {
          if (typeof v !== 'boolean') fail('INVALID_SETTINGS');
        } else {
          fail('INVALID_SETTINGS');
        }
        next[k] = v;
      }
      await this.#commit([metaPut('settings', next)], 'updateSettings');
      return { settings: this.getSettings() };
    });
  }

  // ---------------------------------------------------------------- actions: categories

  addCategory({ kind, name, color } = {}) {
    return this.#run(async () => {
      if (kind !== 'income' && kind !== 'expense') fail('INVALID_KIND');
      const n = this.#checkName(name, LIMITS.categoryNameMax, 'INVALID_NAME', {});
      if (!CATEGORY_COLORS.includes(color)) fail('INVALID_COLOR');
      const same = [...this.#s.categories.values()].filter((c) => c.kind === kind);
      if (same.filter((c) => !c.system).length >= LIMITS.categoriesPerKindMax) fail('CATEGORY_LIMIT');
      if (same.some((c) => !c.archived && c.name === n)) fail('DUPLICATE_NAME');
      const order = Math.max(-1, ...same.filter((c) => !c.system).map((c) => c.order)) + 1;
      const cat = { id: newId(), kind, name: n, color, icon: 'etc', order, builtin: false, system: false, archived: false };
      await this.#commit([put('categories', cat)], 'addCategory');
      return { category: clone(cat) };
    });
  }

  updateCategory(id, patch = {}) {
    return this.#run(async () => {
      const cur = this.#category(id);
      if (!cur) fail('NOT_FOUND');
      if (cur.system) fail('SYSTEM_CATEGORY');
      const next = { ...cur };
      if (patch.name !== undefined) {
        next.name = this.#checkName(patch.name, LIMITS.categoryNameMax, 'INVALID_NAME');
        const dup = [...this.#s.categories.values()].some((c) => c.id !== id && c.kind === cur.kind && !c.archived && c.name === next.name);
        if (dup) fail('DUPLICATE_NAME');
      }
      if (patch.color !== undefined) {
        if (!CATEGORY_COLORS.includes(patch.color)) fail('INVALID_COLOR');
        next.color = patch.color;
      }
      await this.#commit([put('categories', next)], 'updateCategory');
      return { category: clone(next) };
    });
  }

  setCategoryArchived(id, archived) {
    return this.#run(async () => {
      const cur = this.#category(id);
      if (!cur) fail('NOT_FOUND');
      if (cur.system) fail('SYSTEM_CATEGORY');
      if (cur.builtin) fail('BUILTIN_CATEGORY');
      if (typeof archived !== 'boolean') fail('INVALID_OPTION');
      const next = { ...cur, archived };
      await this.#commit([put('categories', next)], 'setCategoryArchived');
      return { category: clone(next) };
    });
  }

  // ---------------------------------------------------------------- actions: transactions

  addTransaction({ kind, amount, categoryId, date, memo = '', sticker = null, overspend = 'ask' } = {}) {
    return this.#run(async () => {
      if (kind !== 'income' && kind !== 'expense') fail('INVALID_KIND');
      if (!isValidAmount(amount)) fail('INVALID_AMOUNT');
      const cat = this.#category(categoryId);
      if (!cat || cat.kind !== kind || cat.system || cat.archived) fail('INVALID_CATEGORY');
      const d = this.#checkDate(date ?? this.todayKey());
      const m = this.#checkMemo(memo);
      const st = this.#checkStickerRef(sticker);
      const at = this.#nowISO();
      const tx = {
        id: newId(), kind, amount, categoryId, goalId: null, date: d, memo: m, sticker: st, link: null,
        createdAt: at, updatedAt: at,
      };
      const before = this.#balances().spendable;
      const ops = [put('transactions', tx)];
      if (kind === 'expense') {
        this.#handleOverspend(before, before - amount, overspend, tx.id, ops);
        this.#clearNoSpend(d, ops);
      }
      const rewards = this.#finalizeRewards(ops);
      await this.#commit(ops, 'addTransaction');
      this.#lastRecord = { tx: clone(tx), spendableBefore: before };
      return { tx: clone(tx), rewards };
    });
  }

  updateTransaction(id, patch = {}) {
    return this.#run(async () => {
      const old = this.#s.transactions.get(id);
      if (!old) fail('NOT_FOUND');
      if (old.kind !== 'income' && old.kind !== 'expense') fail('NOT_EDITABLE');
      if (!patch || typeof patch !== 'object') fail('INVALID_INPUT');
      if (patch.kind !== undefined && patch.kind !== old.kind) fail('KIND_LOCKED');
      const next = { ...old };
      const changes = (k) => patch[k] !== undefined && patch[k] !== old[k];
      if (old.link && ['amount', 'categoryId', 'date'].some(changes)) fail('LINKED_READONLY');

      if (changes('amount')) {
        if (!isValidAmount(patch.amount)) fail('INVALID_AMOUNT');
        next.amount = patch.amount;
      }
      if (changes('categoryId')) {
        const cat = this.#category(patch.categoryId);
        if (!cat || cat.kind !== old.kind || cat.system || cat.archived) fail('INVALID_CATEGORY');
        next.categoryId = patch.categoryId;
      }
      if (changes('date')) next.date = this.#checkDate(patch.date);
      if (patch.memo !== undefined) next.memo = this.#checkMemo(patch.memo);
      if (patch.sticker !== undefined) next.sticker = this.#checkStickerRef(patch.sticker);
      next.updatedAt = this.#nowISO();

      const ops = [put('transactions', next)];
      const before = this.#balances().spendable;
      const after = before - this.#txEffect(old) + this.#txEffect(next);
      this.#handleOverspend(before, after, patch.overspend ?? 'ask', id, ops);
      if (next.kind === 'expense') this.#clearNoSpend(next.date, ops);
      await this.#commit(ops, 'updateTransaction');
      return { tx: clone(next) };
    });
  }

  deleteTransaction(id) {
    return this.#run(async () => {
      const tx = this.#s.transactions.get(id);
      if (!tx) fail('NOT_FOUND');
      if (tx.kind === 'to_jar' || tx.kind === 'from_jar') fail('NOT_EDITABLE');
      const all = [...this.#s.transactions.values()];
      const removeTx = new Set([id]);
      const ops = [];
      const link = tx.link;

      if (link && link.type === 'exchange') {
        const ex = this.#s.exchanges.get(link.refId);
        if (ex) ops.push(del('exchanges', ex.id));
        for (const t of all) if (t.link && t.link.type === 'exchange' && t.link.refId === link.refId) removeTx.add(t.id);
      } else if (link && link.type === 'goal_purchase') {
        const goal = this.#s.goals.get(link.refId);
        for (const t of all) if (t.link && t.link.type === 'goal_purchase' && t.link.refId === link.refId) removeTx.add(t.id);
        if (goal && goal.purchasedAt) {
          if (this.#activeGoalCount() >= LIMITS.activeGoalsMax) {
            fail('GOAL_LIMIT', undefined, '목표가 이미 3개라서 이 기록을 지울 수 없어. 목표 하나를 먼저 정리해줘.');
          }
          ops.push(put('goals', { ...goal, purchasedAt: null, archived: false }));
        }
      } else if (tx.kind === 'expense') {
        for (const t of all) if (t.link && t.link.type === 'cover' && t.link.refId === id) removeTx.add(t.id);
      }
      for (const tid of removeTx) ops.push(del('transactions', tid));

      // Removing a to_jar must never drive a jar bucket below zero.
      const view = this.#project(ops);
      const b = computeBalances(view.transactions.values(), view.missionLogs.values(), view.exchanges.values());
      if (b.jarFree < 0 || [...b.goalSaved.values()].some((v) => v < 0)) fail('JAR_ALREADY_USED');

      await this.#commit(ops, 'deleteTransaction');
      return { removedIds: [...removeTx] };
    });
  }

  setNoSpend(dateKey, on) {
    return this.#run(async () => {
      const d = this.#checkDate(dateKey);
      if (typeof on !== 'boolean') fail('INVALID_OPTION');
      const has = this.#s.noSpendDays.has(d);
      if (!on) {
        if (has) await this.#commit([del('noSpendDays', d)], 'setNoSpend');
        return { rewards: EMPTY_REWARDS() };
      }
      if (has) return { rewards: EMPTY_REWARDS() };
      for (const t of this.#s.transactions.values()) if (t.kind === 'expense' && t.date === d) fail('HAS_EXPENSE');
      const ops = [put('noSpendDays', { date: d, createdAt: this.#nowISO() })];
      const rewards = this.#finalizeRewards(ops);
      await this.#commit(ops, 'setNoSpend');
      return { rewards };
    });
  }

  // ---------------------------------------------------------------- actions: missions

  #missionFields(data, base) {
    const out = { ...base };
    if (data.name !== undefined || !base) out.name = this.#checkName(data.name, LIMITS.missionNameMax, 'INVALID_NAME');
    if (data.note !== undefined) {
      const empty = data.note == null || (typeof data.note === 'string' && !data.note.trim());
      out.note = empty ? null : this.#checkName(data.note, LIMITS.missionNoteMax, 'INVALID_NAME');
    }
    if (data.icon !== undefined) {
      if (!MISSION_ICONS.includes(data.icon)) fail('INVALID_ICON');
      out.icon = data.icon;
    }
    if (data.points !== undefined || !base) {
      if (!isIntInRange(data.points, 0, LIMITS.missionPointsMax)) fail('INVALID_MISSION_POINTS');
      out.points = data.points;
    }
    if (data.days !== undefined) {
      const ds = data.days;
      if (!Array.isArray(ds) || !ds.every((x) => isIntInRange(x, 0, 6)) || new Set(ds).size !== ds.length) fail('INVALID_DAYS');
      out.days = [...ds].sort((a, b) => a - b);
    }
    if (data.challengeMinutes !== undefined) {
      const cm = data.challengeMinutes;
      if (cm !== null && !isIntInRange(cm, LIMITS.challengeMinutesMin, LIMITS.challengeMinutesMax)) fail('INVALID_CHALLENGE');
      out.challengeMinutes = cm;
    }
    return out;
  }

  addMission(data = {}) {
    return this.#run(async () => {
      if (this.#liveMissionCount() >= LIMITS.missionsMax) fail('MISSION_LIMIT');
      if (this.#s.missions.size >= LIMITS.missionsStoredMax) fail('MISSION_STORE_FULL');
      const f = this.#missionFields({ ...data, points: data.points ?? 0 }, null);
      const order = Math.max(-1, ...[...this.#s.missions.values()].map((m) => m.order)) + 1;
      const mission = {
        id: newId(), name: f.name, note: f.note ?? null, icon: f.icon ?? 'star', points: f.points,
        days: f.days ?? [], challengeMinutes: f.challengeMinutes ?? null, active: true, order, createdAt: this.#nowISO(),
      };
      await this.#commit([put('missions', mission)], 'addMission');
      return { mission: clone(mission) };
    });
  }

  updateMission(id, patch = {}) {
    return this.#run(async () => {
      const cur = this.#liveMission(id);
      const next = this.#missionFields(patch || {}, cur);
      const timer = this.#meta('activeTimer');
      if (timer && timer.missionId === id && next.challengeMinutes !== cur.challengeMinutes) fail('TIMER_RUNNING');
      await this.#commit([put('missions', next)], 'updateMission');
      return { mission: clone(next) };
    });
  }

  setMissionActive(id, active) {
    return this.#run(async () => {
      const cur = this.#liveMission(id);
      if (typeof active !== 'boolean') fail('INVALID_OPTION');
      const next = { ...cur, active };
      const ops = [put('missions', next)];
      const timer = this.#meta('activeTimer');
      if (!active && timer && timer.missionId === id) ops.push(metaPut('activeTimer', null));
      await this.#commit(ops, 'setMissionActive');
      return { mission: clone(next) };
    });
  }

  reorderMissions(ids) {
    return this.#run(async () => {
      if (!Array.isArray(ids) || new Set(ids).size !== ids.length || !ids.every((id) => this.#s.missions.has(id))) {
        fail('INVALID_ORDER');
      }
      if (ids.some((id) => isDeletedMission(this.#s.missions.get(id)))) fail('MISSION_DELETED');
      const listed = new Set(ids);
      // Deleted missions are left untouched (restoreMission puts a mission back at the end).
      const rest = [...this.#s.missions.values()].filter((m) => !listed.has(m.id) && !isDeletedMission(m))
        .sort(byOrder).map((m) => m.id);
      const ops = [...ids, ...rest].map((id, i) => put('missions', { ...this.#s.missions.get(id), order: i }));
      await this.#commit(ops, 'reorderMissions');
    });
  }

  /**
   * Today (dateKey omitted) or yesterday. A challenge mission can only be caught up for yesterday
   * (catch-up = success: points, a 'challenge' sticker, elapsedSec null); today it needs the timer.
   */
  completeMission(missionId, dateKey) {
    return this.#run(async () => {
      const mission = this.#liveMission(missionId);
      if (!mission.active) fail('MISSION_INACTIVE');
      const today = this.todayKey();
      const yesterday = addDays(today, -1);
      const date = dateKey ?? today;
      const challenge = mission.challengeMinutes != null;
      if (challenge && date !== yesterday) {
        if (date === today) fail('USE_TIMER');
        fail('DATE_NOT_ALLOWED');
      }
      if (date !== today && date !== yesterday) fail('DATE_NOT_ALLOWED');
      if (this.#derived().logIndex.has(`${missionId}|${date}`)) fail('ALREADY_DONE');

      const { rec, info } = this.#newAward(challenge ? 'challenge' : 'mission', this.#ownedKeys());
      const log = {
        id: newId(), missionId, date, points: mission.points, stickerAwardId: rec.id, elapsedSec: null,
        createdAt: this.#nowISO(),
      };
      const ops = [put('stickerAwards', rec), add('missionLogs', log)];
      const rewards = this.#finalizeRewards(ops, { stickers: [info], points: mission.points });
      await this.#commit(ops, 'completeMission', { constraintCode: 'ALREADY_DONE' });
      return { log: clone(log), rewards };
    });
  }

  /** Today or yesterday (local keys at call time); older → UNDO_TODAY_ONLY. */
  undoMission(missionId, dateKey) {
    return this.#run(async () => {
      // A deleted mission's logs are history: restore the mission first to undo one.
      if (isDeletedMission(this.#s.missions.get(missionId))) fail('MISSION_DELETED');
      const today = this.todayKey();
      const date = dateKey ?? today;
      if (date !== today && date !== addDays(today, -1)) fail('UNDO_TODAY_ONLY');
      const log = this.#derived().logIndex.get(`${missionId}|${date}`);
      if (!log) fail('NOT_FOUND', undefined, '아직 하지 않은 미션이야.');
      if (this.#balances().points - log.points < 0) fail('POINTS_ALREADY_SPENT');
      const ops = [del('missionLogs', log.id)];
      if (log.stickerAwardId && this.#s.stickerAwards.has(log.stickerAwardId)) ops.push(del('stickerAwards', log.stickerAwardId));
      await this.#commit(ops, 'undoMission');
      return { log: clone(log) };
    });
  }

  startChallenge(missionId) {
    return this.#run(async () => {
      const mission = this.#liveMission(missionId);
      if (!mission.active) fail('MISSION_INACTIVE');
      if (mission.challengeMinutes == null) fail('NOT_CHALLENGE');
      if (this.#meta('activeTimer')) fail('TIMER_RUNNING');
      if (this.#derived().logIndex.has(`${missionId}|${this.todayKey()}`)) fail('ALREADY_DONE');
      await this.#commit([metaPut('activeTimer', { missionId, startedAt: this.#now().getTime() })], 'startChallenge');
      return { timer: this.getActiveTimer() };
    });
  }

  finishChallenge() {
    return this.#run(async () => {
      const timer = this.#meta('activeTimer');
      if (!timer) fail('NO_TIMER');
      const mission = this.#s.missions.get(timer.missionId);
      const elapsedMs = this.#now().getTime() - timer.startedAt;
      const elapsedSec = Math.max(0, Math.floor(elapsedMs / 1000));
      const limitSec = mission && mission.challengeMinutes ? mission.challengeMinutes * 60 : 0;
      const today = this.todayKey();
      const ops = [metaPut('activeTimer', null)];
      let reason = null;
      // deleteMission clears the timer of its mission; a timer left on a deleted mission (only possible
      // through an older app version in another tab) earns nothing.
      if (!mission || !limitSec || isDeletedMission(mission)) reason = 'missing';
      else if (this.#derived().logIndex.has(`${mission.id}|${today}`)) reason = 'already_done';
      // The device clock went back after the start: the real duration is unknown, so no reward.
      else if (elapsedMs < 0) reason = 'clock';
      else if (elapsedSec > limitSec) reason = 'timeout';

      if (reason) {
        await this.#commit(ops, 'finishChallenge');
        return { success: false, reason, elapsedSec, limitSec, log: null, rewards: EMPTY_REWARDS() };
      }
      const { rec, info } = this.#newAward('challenge', this.#ownedKeys());
      const log = {
        id: newId(), missionId: mission.id, date: today, points: mission.points, stickerAwardId: rec.id, elapsedSec,
        createdAt: this.#nowISO(),
      };
      ops.push(put('stickerAwards', rec), add('missionLogs', log));
      const rewards = this.#finalizeRewards(ops, { stickers: [info], points: mission.points });
      await this.#commit(ops, 'finishChallenge', { constraintCode: 'ALREADY_DONE' });
      return { success: true, reason: null, elapsedSec, limitSec, log: clone(log), rewards };
    });
  }

  /**
   * Soft delete: the record stays (its logs, points, stickers and badges keep pointing to it) with
   * `deletedAt` and `active: false`, so an older app version simply shows it as a paused mission.
   * Its running challenge timer is cleared in the same transaction.
   */
  deleteMission(id) {
    return this.#run(async () => {
      const cur = this.#liveMission(id);
      const next = { ...cur, active: false, deletedAt: this.#nowISO() };
      const ops = [put('missions', next)];
      const timer = this.#meta('activeTimer');
      if (timer && timer.missionId === id) ops.push(metaPut('activeTimer', null));
      await this.#commit(ops, 'deleteMission');
      return { mission: clone(next) };
    });
  }

  /** Undo deleteMission. The mission comes back paused (`active: false`) at the end of the list. */
  restoreMission(id) {
    return this.#run(async () => {
      const cur = this.#mission(id);
      if (!isDeletedMission(cur)) fail('MISSION_NOT_DELETED');
      if (this.#liveMissionCount() >= LIMITS.missionsMax) fail('MISSION_LIMIT');
      const { deletedAt, ...rest } = cur; // drop the field: the record looks like it never was deleted
      let order = -1;
      for (const m of this.#s.missions.values()) if (!isDeletedMission(m) && m.order > order) order = m.order;
      const next = { ...rest, active: false, order: Math.max(order + 1, 0) };
      const ops = [put('missions', next)];
      // It comes back paused, and a paused mission never has a running timer (setMissionActive(false)
      // clears it too). A timer can only be left on a deleted mission by an older app version in
      // another tab; finishing it would otherwise reward a paused mission.
      const timer = this.#meta('activeTimer');
      if (timer && timer.missionId === id) ops.push(metaPut('activeTimer', null));
      await this.#commit(ops, 'restoreMission');
      return { mission: clone(next) };
    });
  }

  cancelChallenge() {
    return this.#run(async () => {
      if (!this.#meta('activeTimer')) return;
      await this.#commit([metaPut('activeTimer', null)], 'cancelChallenge');
    });
  }

  // ---------------------------------------------------------------- actions: exchange

  exchangePoints(points) {
    return this.#run(async () => {
      if (!Number.isSafeInteger(points) || points < 1) fail('INVALID_POINTS');
      const available = this.#balances().points;
      if (points > available) fail('NOT_ENOUGH_POINTS', { available });
      const settings = this.getSettings();
      const won = exchangeWon(points, settings);
      if (won < 1) {
        const minPoints = minPointsForOneWon(settings);
        fail('TOO_FEW_POINTS', { minPoints }, `${formatNumber(minPoints)}점부터 돈으로 바꿀 수 있어.`);
      }
      if (won > LIMITS.amountMax) fail('EXCHANGE_TOO_BIG');
      const at = this.#nowISO();
      const today = this.todayKey();
      const exId = newId();
      const tx = {
        id: newId(), kind: 'income', amount: won, categoryId: 'exchange', goalId: null, date: today, memo: '',
        sticker: null, link: { type: 'exchange', refId: exId }, createdAt: at, updatedAt: at,
      };
      const exchange = { id: exId, points, won, date: today, txId: tx.id, createdAt: at };
      const ops = [put('exchanges', exchange), put('transactions', tx)];
      const autoSaved = autoSaveAmount(won, settings.autoSavePercent);
      if (autoSaved >= 1) ops.push(put('transactions', this.#jarTx('to_jar', autoSaved, null, { type: 'exchange', refId: exId })));
      const rewards = this.#finalizeRewards(ops);
      await this.#commit(ops, 'exchangePoints');
      return { exchange: clone(exchange), tx: clone(tx), won, autoSaved: autoSaved >= 1 ? autoSaved : 0, rewards };
    });
  }

  // ---------------------------------------------------------------- actions: goals & jar

  #goalIcon(icon) {
    const n = normalizeGoalIcon(icon, this.#model);
    if (!n) fail('INVALID_ICON');
    if (n.type === 'custom' && !this.#s.customStickers.has(n.id)) fail('INVALID_ICON');
    return n;
  }

  #goalDue(dueDate) {
    if (dueDate == null || dueDate === '') return null;
    if (!isValidDateKey(dueDate)) fail('INVALID_DATE');
    return dueDate;
  }

  /**
   * If `goal` just reached its price, mark achievedAt and (see below) add a rare sticker.
   * → { goal, achieved: newly reached?, stickers }.
   * Anti-farming: the rare sticker comes only for goals of at least LIMITS.goalRareMinPrice won, and at
   * most one goal sticker per day (otherwise "goal of 1원 → put 1원 → delete → repeat" farms them).
   */
  #maybeAchieve(goal, savedAfter, ops) {
    if (goal.achievedAt || savedAfter < goal.price) return { goal, achieved: false, stickers: [] };
    const achieved = { ...goal, achievedAt: this.#nowISO() };
    ops.push(put('goals', achieved));
    if (goal.price < LIMITS.goalRareMinPrice || this.#goalStickerToday()) return { goal: achieved, achieved: true, stickers: [] };
    const { rec, info } = this.#newAward('goal', this.#ownedKeys(), { rare: true });
    ops.push(put('stickerAwards', rec));
    return { goal: achieved, achieved: true, stickers: [info] };
  }

  #goalStickerToday() {
    const today = this.todayKey();
    for (const a of this.#s.stickerAwards.values()) {
      if (a.source === 'goal' && dateTodayKey(new Date(a.createdAt)) === today) return true;
    }
    return false;
  }

  addGoal({ name, price, icon = { type: 'image', key: 'moneybag' }, dueDate = null } = {}) {
    return this.#run(async () => {
      const n = this.#checkName(name, LIMITS.goalNameMax, 'INVALID_GOAL_NAME');
      if (!isIntInRange(price, 1, LIMITS.goalPriceMax)) fail('INVALID_PRICE');
      const ic = this.#goalIcon(icon);
      const due = this.#goalDue(dueDate);
      if (this.#activeGoalCount() >= LIMITS.activeGoalsMax) fail('GOAL_LIMIT');
      const goal = {
        id: newId(), name: n, price, icon: ic, dueDate: due, createdAt: this.#nowISO(), achievedAt: null,
        purchasedAt: null, archived: false, deletedAt: null,
      };
      const ops = [put('goals', goal)];
      const rewards = this.#finalizeRewards(ops);
      await this.#commit(ops, 'addGoal');
      return { goal: this.getGoal(goal.id), rewards };
    });
  }

  updateGoal(id, patch = {}) {
    return this.#run(async () => {
      const cur = this.#activeGoal(id);
      const next = { ...cur };
      if (patch.name !== undefined) next.name = this.#checkName(patch.name, LIMITS.goalNameMax, 'INVALID_GOAL_NAME');
      if (patch.price !== undefined) {
        if (!isIntInRange(patch.price, 1, LIMITS.goalPriceMax)) fail('INVALID_PRICE');
        next.price = patch.price;
      }
      if (patch.icon !== undefined) next.icon = this.#goalIcon(patch.icon);
      if (patch.dueDate !== undefined) next.dueDate = this.#goalDue(patch.dueDate);
      const ops = [put('goals', next)];
      const { stickers } = this.#maybeAchieve(next, this.#goalSaved(id), ops);
      const rewards = this.#finalizeRewards(ops, { stickers });
      await this.#commit(ops, 'updateGoal');
      return { goal: this.getGoal(id), rewards };
    });
  }

  deleteGoal(id) {
    return this.#run(async () => {
      const goal = this.#activeGoal(id);
      const saved = this.#goalSaved(id);
      const at = this.#nowISO();
      const ops = [put('goals', { ...goal, archived: true, deletedAt: at })];
      if (saved > 0) {
        const link = { type: 'goal_move', refId: id };
        ops.push(put('transactions', this.#jarTx('from_jar', saved, id, link)));
        ops.push(put('transactions', this.#jarTx('to_jar', saved, null, { ...link })));
      }
      await this.#commit(ops, 'deleteGoal');
      return { returned: saved };
    });
  }

  moveToJar(amount, goalId = null) {
    return this.#run(async () => {
      if (!isValidAmount(amount)) fail('INVALID_AMOUNT');
      const goal = goalId == null ? null : this.#activeGoal(goalId);
      const spendable = this.#balances().spendable;
      if (amount > spendable) fail('NOT_ENOUGH_MONEY', { spendable: Math.max(0, spendable) });
      const tx = this.#jarTx('to_jar', amount, goalId, null);
      const ops = [put('transactions', tx)];
      let stickers = [];
      let achieved = false;
      if (goal) {
        const r = this.#maybeAchieve(goal, this.#goalSaved(goal.id) + amount, ops);
        stickers = r.stickers;
        achieved = r.achieved;
      }
      const rewards = this.#finalizeRewards(ops, { stickers });
      await this.#commit(ops, 'moveToJar');
      return { tx: clone(tx), achieved, rewards };
    });
  }

  moveFromJar(amount, goalId = null) {
    return this.#run(async () => {
      if (!isValidAmount(amount)) fail('INVALID_AMOUNT');
      if (goalId != null) this.#activeGoal(goalId);
      const have = goalId == null ? this.#balances().jarFree : this.#goalSaved(goalId);
      if (amount > have) fail('JAR_NOT_ENOUGH', { available: have });
      const tx = this.#jarTx('from_jar', amount, goalId, null);
      await this.#commit([put('transactions', tx)], 'moveFromJar');
      return { tx: clone(tx) };
    });
  }

  purchaseGoal(goalId) {
    return this.#run(async () => {
      const goal = this.#activeGoal(goalId);
      const saved = this.#goalSaved(goalId);
      if (saved < goal.price) fail('GOAL_NOT_READY', { saved, price: goal.price });
      const at = this.#nowISO();
      const today = this.todayKey();
      const link = { type: 'goal_purchase', refId: goalId };
      const fromJar = this.#jarTx('from_jar', saved, goalId, { ...link });
      const expense = {
        id: newId(), kind: 'expense', amount: goal.price, categoryId: 'goal_buy', goalId: null, date: today,
        memo: goal.name, sticker: null, link: { ...link }, createdAt: at, updatedAt: at,
      };
      const leftover = saved - goal.price;
      const ops = [put('transactions', fromJar), put('transactions', expense)];
      if (leftover > 0) ops.push(put('transactions', this.#jarTx('to_jar', leftover, null, { ...link })));
      const done = { ...goal, achievedAt: goal.achievedAt || at, purchasedAt: at, archived: true };
      ops.push(put('goals', done));
      this.#clearNoSpend(today, ops);
      const rewards = this.#finalizeRewards(ops);
      await this.#commit(ops, 'purchaseGoal');
      return { goal: this.getGoal(goalId), tx: clone(expense), leftover, rewards };
    });
  }

  // ---------------------------------------------------------------- actions: images

  addCustomSticker(blob) {
    return this.#run(async () => {
      this.#checkImageBlob(blob);
      if (this.#s.customStickers.size >= LIMITS.customStickersMax) fail('STICKER_LIMIT');
      this.#checkImageTotal(blob.size);
      const rec = { id: newId(), blob, createdAt: this.#nowISO() };
      await this.#commit([put('customStickers', rec)], 'addCustomSticker');
      const stored = this.#s.customStickers.get(rec.id);
      return { sticker: { id: rec.id, url: this.#urlFor(`custom:${rec.id}`, stored.blob), createdAt: rec.createdAt } };
    });
  }

  deleteCustomSticker(id) {
    return this.#run(async () => {
      if (!this.#s.customStickers.has(id)) fail('NOT_FOUND');
      const isRef = (r) => r && r.type === 'custom' && r.id === id;
      const at = this.#nowISO();
      const ops = [del('customStickers', id)];
      for (const t of this.#s.transactions.values()) {
        if (isRef(t.sticker)) ops.push(put('transactions', { ...t, sticker: null, updatedAt: at }));
      }
      for (const m of this.#s.months.values()) {
        if (m.decoration.some((d) => isRef(d.ref))) {
          ops.push(put('months', { ...m, decoration: m.decoration.filter((d) => !isRef(d.ref)) }));
        }
      }
      for (const g of this.#s.goals.values()) {
        if (isRef(g.icon)) ops.push(put('goals', { ...g, icon: { type: 'image', key: 'moneybag' } }));
      }
      await this.#commit(ops, 'deleteCustomSticker', { beforeEmit: () => this.#revokeUrl(`custom:${id}`) });
    });
  }

  setCharacter(id, { name, blob } = {}) {
    return this.#run(async () => {
      if (!CHARACTER_MAP.has(id)) fail('INVALID_CHARACTER');
      const cur = this.#s.characters.get(id) || { id, name: null, blob: null, updatedAt: null };
      const next = { ...cur, updatedAt: this.#nowISO() };
      if (name !== undefined) {
        next.name = name === null ? null : this.#checkName(name, LIMITS.characterNameMax, 'INVALID_CHARACTER_NAME');
      }
      if (blob !== undefined) {
        next.blob = blob === null ? null : this.#checkImageBlob(blob);
        if (next.blob) this.#checkImageTotal(next.blob.size, `char:${id}`);
      }
      const op = next.name == null && next.blob == null ? del('characters', id) : put('characters', next);
      // Revoke the old picture's URL BEFORE subscribers redraw (they get a fresh URL for the new one).
      await this.#commit([op], 'setCharacter', { beforeEmit: () => { if (blob !== undefined) this.#revokeUrl(`char:${id}`); } });
      return { character: this.getCharacter(id) };
    });
  }

  resetCharacter(id) {
    return this.#run(async () => {
      if (!CHARACTER_MAP.has(id)) fail('INVALID_CHARACTER');
      if (this.#s.characters.has(id)) {
        await this.#commit([del('characters', id)], 'resetCharacter', { beforeEmit: () => this.#revokeUrl(`char:${id}`) });
      }
      this.#revokeUrl(`char:${id}`);
      return { character: this.getCharacter(id) };
    });
  }

  // ---------------------------------------------------------------- actions: months

  #checkMonth(month) {
    if (!isValidMonthKey(month)) fail('INVALID_MONTH');
    if (month > monthKey(this.todayKey())) fail('FUTURE_MONTH');
    return month;
  }

  saveMonth(month, { diary, decoration } = {}) {
    return this.#run(async () => {
      this.#checkMonth(month);
      const next = this.getMonth(month);
      if (diary !== undefined) {
        if (typeof diary !== 'string') fail('DIARY_TOO_LONG');
        const d = diary.trim();
        if (textLength(d) > LIMITS.diaryMax) fail('DIARY_TOO_LONG');
        next.diary = d;
      }
      if (decoration !== undefined) {
        if (!Array.isArray(decoration)) fail('INVALID_DECORATION');
        if (decoration.length > LIMITS.decorationMax) fail('TOO_MANY_DECORATIONS');
        next.decoration = decoration.map((item) => normalizeDecorationItem(item, this.#model) || fail('INVALID_DECORATION'));
      }
      await this.#commit([put('months', next)], 'saveMonth');
      return { month: this.getMonth(month) };
    });
  }

  markReviewed(month) {
    return this.#run(async () => {
      this.#checkMonth(month);
      const cur = this.getMonth(month);
      const ops = [];
      if (!cur.reviewedAt) ops.push(put('months', { ...cur, reviewedAt: this.#nowISO() }));
      const rewards = this.#finalizeRewards(ops);
      if (ops.length) await this.#commit(ops, 'markReviewed');
      return { month: this.getMonth(month), rewards };
    });
  }

  // ---------------------------------------------------------------- actions: backup / reset / log

  /**
   * Build the backup file. → { blob, filename, exportedAt, skippedImages: [{ store, id }] }.
   * Resilient by design (a backup matters most when storage is in trouble):
   * - a picture whose stored blob cannot be read is left out (and listed in skippedImages) instead of
   *   failing the whole export; references to a dropped sticker are cleaned in the file;
   * - `markBackedUp: true` (default) records lastBackupAt AFTER the file was built, best effort: if
   *   that write fails (e.g. the device is full) the file is still returned. The settings screen passes
   *   false and calls markBackedUp() only after it handed the file to the browser.
   */
  exportBackup({ markBackedUp = true } = {}) {
    return this.#run(async () => {
      const exportedAt = this.#nowISO();
      const raw = {};
      for (const name of STORE_NAMES) {
        const kp = KEY_PATHS[name]; // stable order → identical files for identical data
        raw[name] = [...this.#s[name].values()].sort((x, y) => cmp(x[kp], y[kp]));
      }
      // The file itself is the backup, so it records its own time as lastBackupAt.
      raw.meta = raw.meta.map((r) => (r.key === 'lastBackupAt' ? { key: r.key, value: exportedAt } : r));
      const skippedImages = [];
      const obj = await buildBackup(raw, exportedAt, { skipped: skippedImages });
      const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
      if (skippedImages.length) this.#logLater(`export: ${skippedImages.length} unreadable picture(s) skipped`);
      if (markBackedUp) {
        try {
          await this.#commit([metaPut('lastBackupAt', exportedAt)], 'exportBackup');
        } catch (err) {
          console.warn('[store] could not record lastBackupAt', err);
        }
      }
      return { blob, filename: `minitong-backup-${this.todayKey()}.json`, exportedAt, skippedImages };
    }, { refreshOk: true });
  }

  /** Record that a backup made at `at` (ISO, default now) was handed to the user. → { lastBackupAt } */
  markBackedUp(at) {
    return this.#run(async () => {
      const when = at === undefined ? this.#nowISO() : at;
      if (typeof when !== 'string' || Number.isNaN(Date.parse(when))) fail('INVALID_INPUT');
      const cur = this.getLastBackupAt();
      if (cur !== when) await this.#commit([metaPut('lastBackupAt', when)], 'markBackedUp');
      return { lastBackupAt: this.getLastBackupAt() };
    }, { refreshOk: true });
  }

  importBackup(fileOrText) {
    return this.#run(async () => {
      const parsed = await parseBackupInput(fileOrText);
      if (!parsed.ok) fail('BACKUP_INVALID', { errors: parsed.errors }, `${parsed.errors[0]} 지금 기록은 그대로야.`);
      const v = validateBackup(parsed.obj, { model: this.#model });
      if (!v.ok) {
        fail('BACKUP_INVALID', { errors: v.errors }, `${ERROR_MESSAGES.BACKUP_INVALID} (${summarizeErrors(v.errors)})`);
      }
      let data;
      try {
        data = decodeBackupBlobs(v.data);
      } catch (err) {
        fail('BACKUP_INVALID', { errors: [String(err && err.message)] });
      }
      const ops = STORE_NAMES.map((name) => ({ store: name, type: 'clear' }));
      const counts = {};
      for (const name of STORE_NAMES) {
        counts[name] = data[name].length;
        for (const rec of data[name]) ops.push(put(name, rec));
      }
      await this.#commit(ops, 'importBackup', { beforeEmit: () => { this.#revokeAllUrls(); this.#lastRecord = null; } });
      return { counts };
    }, { refreshOk: true });
  }

  resetAll() {
    return this.#run(async () => {
      const ops = [...STORE_NAMES.map((name) => ({ store: name, type: 'clear' })), ...this.#seedOps()];
      await this.#commit(ops, 'resetAll', { beforeEmit: () => { this.#revokeAllUrls(); this.#lastRecord = null; } });
    }, { refreshOk: true });
  }

  /** logError once the current action has finished (it is queued behind it). */
  #logLater(message) {
    Promise.resolve().then(() => this.logError(message));
  }

  /** Append to meta.errorLog (max 20). Never throws, never emits a change. */
  logError(message) {
    try {
      const entry = { at: this.#nowISO(), message: String(message ?? '').slice(0, 500) };
      if (!this.isReady()) return Promise.resolve();
      return this.#run(async () => {
        const log = [...(this.#meta('errorLog') || []), entry].slice(-LIMITS.errorLogMax);
        await this.#commit([metaPut('errorLog', log)], null);
      }, { refreshOk: true }).catch(() => {});
    } catch {
      return Promise.resolve();
    }
  }
}

/** Create an independent store (tests): `createStore({ dbName, now: () => Date, random: () => number })`. */
export function createStore(options) {
  return new Store(options);
}

/** The app-wide singleton. */
export const store = createStore();

export { dateTodayKey as todayKey };
