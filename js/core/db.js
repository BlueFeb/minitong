// db.js — minimal promise wrapper around IndexedDB. No DOM access at import time:
// `indexedDB` is looked up when openDB() runs, so tests can install fake-indexeddb first.

export const DB_NAME = 'minitong';
// v2 adds the `sync` store (write revision, see writeOps). Bumping the version also closes the
// connection of any tab still running older code (versionchange → DB_CLOSED), so every writer
// left open uses the revision check.
export const DB_VERSION = 2;

/**
 * Internal object store holding `{ key: 'rev', value: n }`: a counter bumped inside EVERY readwrite
 * transaction. It is not user data: not in STORE_NAMES, not exported, not cleared by reset/import.
 */
export const SYNC_STORE = 'sync';
const REV_KEY = 'rev';

/** Object store definitions (SPEC §3). Order matters only for readability. */
export const STORE_DEFS = Object.freeze([
  { name: 'meta', keyPath: 'key' },
  { name: 'transactions', keyPath: 'id', indexes: [['date', 'date'], ['kind', 'kind']] },
  { name: 'categories', keyPath: 'id' },
  { name: 'missions', keyPath: 'id' },
  { name: 'missionLogs', keyPath: 'id', indexes: [['missionDate', ['missionId', 'date'], { unique: true }]] },
  { name: 'exchanges', keyPath: 'id' },
  { name: 'goals', keyPath: 'id' },
  { name: 'stickerAwards', keyPath: 'id' },
  { name: 'customStickers', keyPath: 'id' },
  { name: 'characters', keyPath: 'id' },
  { name: 'badges', keyPath: 'key' },
  { name: 'noSpendDays', keyPath: 'date' },
  { name: 'months', keyPath: 'month' },
]);
export const STORE_NAMES = Object.freeze(STORE_DEFS.map((d) => d.name));
export const KEY_PATHS = Object.freeze(Object.fromEntries(STORE_DEFS.map((d) => [d.name, d.keyPath])));

/** IDBRequest → Promise. */
export function requestToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function upgrade(db, oldVersion) {
  // Fall-through by design: each case brings the schema one version forward.
  switch (oldVersion) {
    case 0:
      for (const def of STORE_DEFS) {
        const os = db.createObjectStore(def.name, { keyPath: def.keyPath });
        for (const [name, keyPath, opts] of def.indexes || []) os.createIndex(name, keyPath, opts || {});
      }
    // falls through
    case 1:
      db.createObjectStore(SYNC_STORE, { keyPath: 'key' });
    // falls through
    default:
      break;
  }
}

/**
 * Open (and create/upgrade) the database.
 * @param {{ name?: string, onVersionChange?: () => void, onBlocked?: () => void }} opts
 * @returns {Promise<IDBDatabase>}
 */
export function openDB({ name = DB_NAME, onVersionChange, onBlocked } = {}) {
  return new Promise((resolve, reject) => {
    const idb = globalThis.indexedDB;
    if (!idb) {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    let req;
    try {
      req = idb.open(name, DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = (ev) => {
      try {
        upgrade(req.result, ev.oldVersion);
      } catch (err) {
        try { req.transaction.abort(); } catch { /* already aborting */ }
        reject(err);
      }
    };
    req.onblocked = () => { if (onBlocked) onBlocked(); };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        if (onVersionChange) onVersionChange();
      };
      resolve(db);
    };
  });
}

/**
 * Run one transaction. `body(tx, abortWith)` must issue its requests synchronously (never await a
 * non-IDB promise inside, or the transaction auto-commits); request callbacks may issue more.
 * `abortWith(err)` aborts the transaction and makes the promise reject with `err`.
 * Resolves with body's return value only after `oncomplete`; rejects with the transaction error on
 * abort. If body throws, the tx is aborted. Readwrite transactions ask for `durability: 'strict'`
 * (Chrome's default is now 'relaxed': `oncomplete` could fire before the data reached the disk).
 */
export function runTx(db, storeNames, mode, body) {
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = mode === 'readwrite'
        ? db.transaction(storeNames, mode, { durability: 'strict' })
        : db.transaction(storeNames, mode);
    } catch (err) {
      reject(err);
      return;
    }
    let result;
    let failed = false;
    const abortWith = (err) => {
      if (failed) return;
      failed = true;
      try { tx.abort(); } catch { /* already finished */ }
      reject(err);
    };
    tx.oncomplete = () => { if (!failed) resolve(result); };
    tx.onabort = () => {
      if (failed) return;
      failed = true;
      reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    };
    try {
      result = body(tx, abortWith);
    } catch (err) {
      abortWith(err);
    }
  });
}

/** Read every store fully in one readonly transaction → { [storeName]: records[] }. */
export function readAll(db, storeNames = STORE_NAMES) {
  const out = {};
  return runTx(db, storeNames, 'readonly', (tx) => {
    for (const name of storeNames) {
      const req = tx.objectStore(name).getAll();
      req.onsuccess = () => { out[name] = req.result; };
    }
    return out;
  });
}

const revOf = (rec) => (rec && Number.isSafeInteger(rec.value) ? rec.value : 0);

/** Every store plus the write revision, from ONE readonly snapshot → { all, rev }. */
export async function readAllWithRev(db) {
  const all = await readAll(db, [...STORE_NAMES, SYNC_STORE]);
  const rev = revOf((all[SYNC_STORE] || []).find((r) => r.key === REV_KEY));
  delete all[SYNC_STORE];
  return { all, rev };
}

/** Current write revision on disk (0 if never written). */
export function readRev(db) {
  let rev = 0;
  return runTx(db, [SYNC_STORE], 'readonly', (tx) => {
    const req = tx.objectStore(SYNC_STORE).get(REV_KEY);
    req.onsuccess = () => { rev = revOf(req.result); };
  }).then(() => rev);
}

/** Error thrown by writeOps when the revision on disk is not the expected one (another tab wrote). */
export class StaleRevisionError extends Error {
  constructor(expected, found) {
    super(`stale write: expected revision ${expected}, found ${found}`);
    this.name = 'StaleRevisionError';
    this.expected = expected;
    this.found = found;
  }
}

/**
 * Apply write operations in ONE readwrite transaction.
 * op: { store, type: 'put', value } | { store, type: 'add', value } | { store, type: 'delete', key } | { store, type: 'clear' }
 *
 * With `{ expectRev }` the transaction first reads the stored revision. If it differs, the
 * transaction is aborted before anything is written and the promise rejects with
 * StaleRevisionError. Otherwise the ops are applied and the revision becomes expectRev + 1, all
 * in the same transaction (only IDB requests are used, so it cannot auto-commit in between).
 * Resolves with the new revision (or undefined without expectRev).
 */
export function writeOps(db, ops, { expectRev } = {}) {
  const checked = Number.isSafeInteger(expectRev);
  const names = [...new Set(ops.map((o) => o.store))];
  if (names.length === 0 && !checked) return Promise.resolve();
  if (checked) names.push(SYNC_STORE);
  const issue = (tx) => {
    for (const op of ops) {
      const os = tx.objectStore(op.store);
      if (op.type === 'put') os.put(op.value);
      else if (op.type === 'add') os.add(op.value);
      else if (op.type === 'delete') os.delete(op.key);
      else if (op.type === 'clear') os.clear();
      else throw new Error(`unknown op ${op.type}`);
    }
  };
  return runTx(db, names, 'readwrite', (tx, abortWith) => {
    if (!checked) {
      issue(tx);
      return undefined;
    }
    const sync = tx.objectStore(SYNC_STORE);
    const req = sync.get(REV_KEY);
    req.onsuccess = () => {
      const found = revOf(req.result);
      if (found !== expectRev) {
        abortWith(new StaleRevisionError(expectRev, found));
        return;
      }
      try {
        issue(tx);
        sync.put({ key: REV_KEY, value: expectRev + 1 });
      } catch (err) {
        abortWith(err);
      }
    };
    return expectRev + 1;
  });
}

/** Delete a whole database (tests / emergency). */
export function deleteDB(name = DB_NAME) {
  return new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}
