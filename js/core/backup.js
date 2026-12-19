// backup.js — backup file format, pure validation, and blob ⇄ data URL encoding (SPEC §5).
// No DOM: uses Blob, atob/btoa (available in browsers and Node ≥ 16).

import {
  BADGE_MAP, CATEGORY_ICONS, CHARACTER_MAP, DEFAULT_CATEGORIES, DEFAULT_NICKNAME, DEFAULT_SETTINGS,
  GOAL_IMAGE_MAP, LIMITS, MISSION_ICONS,
} from './catalog.js';
import { isValidDateKey, isValidMonthKey } from './dates.js';
import { checkInvariants, computeBalances, isIntInRange, isValidAmount } from './money.js';
import { defaultAlbumModel, isValidStickerKey } from './rewards.js';

export const BACKUP_APP = 'minitong';
export const BACKUP_SCHEMA = 1;
export const BACKUP_STORES = Object.freeze([
  'meta', 'transactions', 'categories', 'missions', 'missionLogs', 'exchanges', 'goals',
  'stickerAwards', 'customStickers', 'characters', 'badges', 'noSpendDays', 'months',
]);

export const TX_KINDS = Object.freeze(['income', 'expense', 'to_jar', 'from_jar']);
export const LINK_TYPES = Object.freeze(['exchange', 'goal_purchase', 'start', 'goal_move', 'cover']);
export const AWARD_SOURCES = Object.freeze(['mission', 'challenge', 'streak', 'goal', 'manual']);
const MAX_ERRORS = 30;
const COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const DATA_URL_RE = /^data:([a-z]+\/[a-z0-9.+-]+)(;base64)?,(.*)$/is;

// ------------------------------------------------------------------ blob ⇄ data URL

/** Blob → 'data:<type>;base64,…' (no FileReader needed). */
export async function blobToDataURL(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(bin)}`;
}

/** 'data:…' → Blob. Throws on malformed input. */
export function dataURLToBlob(url) {
  const m = DATA_URL_RE.exec(url);
  if (!m) throw new Error('잘못된 그림 데이터예요');
  const type = m[1].toLowerCase();
  let bytes;
  if (m[2]) {
    const bin = atob(m[3]);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } else {
    bytes = new TextEncoder().encode(decodeURIComponent(m[3]));
  }
  return new Blob([bytes], { type });
}

/** Approximate decoded size of a data URL in bytes (for limit checks without decoding). */
function dataURLSize(m) {
  if (!m[2]) return m[3].length;
  const b64 = m[3].replace(/=+$/, '');
  return Math.floor((b64.length * 3) / 4);
}

// ------------------------------------------------------------------ export

/**
 * Build the backup object (blobs encoded as data URLs).
 * A picture whose blob cannot be read (Chrome can lose an IndexedDB blob's backing file:
 * NotReadableError/NotFoundError) is left out instead of failing the whole backup:
 * - a custom sticker is dropped, and every reference to it in the file is cleaned up exactly like
 *   deleteCustomSticker does (transaction sticker → null, decoration item removed, goal icon → moneybag);
 * - a character keeps its custom name; without a name the record is dropped.
 * Each skipped picture is pushed to `skipped` as { store, id }.
 * @param {Record<string, object[]>} raw records per store (blobs as Blob)
 * @param {string} exportedAt
 * @param {{ skipped?: Array<{ store: string, id: string }> }} [opts]
 */
export async function buildBackup(raw, exportedAt, { skipped = [] } = {}) {
  const data = {};
  for (const name of BACKUP_STORES) data[name] = (raw[name] || []).map((r) => ({ ...r }));
  const encode = async (rec) => {
    try {
      return await blobToDataURL(rec.blob);
    } catch {
      return null;
    }
  };
  const lostStickers = new Set();
  for (const rec of data.customStickers) {
    if (!rec.blob) continue;
    rec.blob = await encode(rec);
    if (!rec.blob) { lostStickers.add(rec.id); skipped.push({ store: 'customStickers', id: rec.id }); }
  }
  if (lostStickers.size) {
    const isLost = (r) => r && r.type === 'custom' && lostStickers.has(r.id);
    data.customStickers = data.customStickers.filter((r) => !lostStickers.has(r.id));
    data.transactions = data.transactions.map((t) => (isLost(t.sticker) ? { ...t, sticker: null } : t));
    data.months = data.months.map((m) => (Array.isArray(m.decoration) && m.decoration.some((d) => isLost(d && d.ref))
      ? { ...m, decoration: m.decoration.filter((d) => !isLost(d && d.ref)) } : m));
    data.goals = data.goals.map((g) => (isLost(g.icon) ? { ...g, icon: { type: 'image', key: 'moneybag' } } : g));
  }
  for (const rec of data.characters) {
    if (!rec.blob) continue;
    rec.blob = await encode(rec);
    if (!rec.blob) { rec.blob = null; skipped.push({ store: 'characters', id: rec.id }); }
  }
  data.characters = data.characters.filter((r) => r.blob || r.name);
  return { app: BACKUP_APP, schema: BACKUP_SCHEMA, exportedAt, data };
}

// ------------------------------------------------------------------ import: parse

/**
 * Read a File/Blob/string/object into a parsed object. Never throws.
 * @returns {Promise<{ ok: boolean, errors: string[], obj?: object }>}
 */
export async function parseBackupInput(input) {
  const tooBig = `백업 파일이 너무 커요 (${Math.round(LIMITS.backupBytesMax / 1048576)}MB까지).`;
  try {
    if (input == null) return fail('백업 파일을 골라줘.');
    let text;
    if (typeof input === 'string') {
      text = input;
    } else if (typeof input.text === 'function') { // File / Blob
      if (input.size > LIMITS.backupBytesMax) return fail(tooBig);
      text = await input.text();
    } else if (isObj(input)) {
      return { ok: true, errors: [], obj: input }; // already parsed
    } else {
      return fail('백업 파일을 골라줘.');
    }
    if (text.length > LIMITS.backupBytesMax) return fail(tooBig);
    try {
      return { ok: true, errors: [], obj: JSON.parse(text) };
    } catch {
      return fail('백업 파일을 읽을 수 없어요. 미니 통장에서 만든 파일이 맞는지 확인해줘.');
    }
  } catch {
    return fail('백업 파일을 읽는 중에 문제가 생겼어요.');
  }
}

const fail = (msg) => ({ ok: false, errors: [msg] });

// ------------------------------------------------------------------ import: validate

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isISO = (v) => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));
const isNonEmptyId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 100;
/** Text length in code points: the same unit the store uses (an emoji counts as 1). */
const textLength = (s) => Array.from(s).length;

/**
 * Shape check for a StickerRef: { type: 'catalog', key } | { type: 'custom', id }. Returns normalized or null.
 * Catalog keys: any album sticker or glitter key (`isValidStickerKey`, 1.1.0); `model` = album model (tests).
 */
export function normalizeStickerRef(ref, model = defaultAlbumModel()) {
  if (!isObj(ref)) return null;
  if (ref.type === 'catalog' && isValidStickerKey(ref.key, model)) return { type: 'catalog', key: ref.key };
  if (ref.type === 'custom' && isNonEmptyId(ref.id)) return { type: 'custom', id: ref.id };
  return null;
}

/** Goal icon: StickerRef or { type: 'image', key: 'moneybag'|'coin' }. */
export function normalizeGoalIcon(icon, model = defaultAlbumModel()) {
  if (isObj(icon) && icon.type === 'image' && GOAL_IMAGE_MAP.has(icon.key)) return { type: 'image', key: icon.key };
  return normalizeStickerRef(icon, model);
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Decoration item → normalized (numbers clamped into range) or null if unusable. */
export function normalizeDecorationItem(item, model = defaultAlbumModel()) {
  if (!isObj(item)) return null;
  const ref = normalizeStickerRef(item.ref, model);
  if (!ref) return null;
  const nums = ['x', 'y', 'scale', 'rot'].map((k) => item[k]);
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  return {
    ref,
    x: clamp(item.x, 0, 1),
    y: clamp(item.y, 0, 1),
    scale: clamp(item.scale, 0.3, 3),
    rot: clamp(item.rot, -180, 180),
  };
}

class Checker {
  constructor() { this.errors = []; }
  err(path, msg) { if (this.errors.length < MAX_ERRORS) this.errors.push(`${path}: ${msg}`); }
  // Each helper returns the (normalized) value; on problems it records an error and returns the fallback.
  id(path, v) { if (!isNonEmptyId(v)) this.err(path, '아이디가 올바르지 않아요'); return v; }
  str(path, v, { min = 0, max, def }) {
    if (v === undefined && def !== undefined) return def;
    if (typeof v !== 'string') { this.err(path, '글자가 올바르지 않아요'); return def ?? ''; }
    const n = textLength(v);
    if (n < min || n > max) { this.err(path, '글자가 올바르지 않아요'); return def ?? ''; }
    return v;
  }
  int(path, v, min, max, def) {
    if (v === undefined && def !== undefined) return def;
    if (!isIntInRange(v, min, max)) { this.err(path, '숫자가 올바르지 않아요'); return def ?? min; }
    return v;
  }
  bool(path, v, def) {
    if (v === undefined) return def;
    if (typeof v !== 'boolean') { this.err(path, '참/거짓 값이 아니에요'); return def; }
    return v;
  }
  date(path, v) { if (!isValidDateKey(v)) this.err(path, '날짜가 올바르지 않아요'); return v; }
  iso(path, v, def) {
    if (v === undefined && def !== undefined) return def;
    if (!isISO(v)) { this.err(path, '시간 값이 올바르지 않아요'); return def ?? null; }
    return v;
  }
  isoOrNull(path, v) { return v == null ? null : this.iso(path, v); }
  oneOf(path, v, list) { if (!list.includes(v)) this.err(path, '알 수 없는 값이에요'); return v; }
  dataURL(path, v) {
    const m = typeof v === 'string' ? DATA_URL_RE.exec(v) : null;
    if (!m || !m[2] || !LIMITS.imageTypes.includes(m[1].toLowerCase())) { this.err(path, '그림 데이터가 올바르지 않아요'); return null; }
    if (dataURLSize(m) > LIMITS.imageBytesMax) { this.err(path, '그림이 너무 커요'); return null; }
    return v;
  }
  unique(path, seen, key) {
    if (seen.has(key)) this.err(path, '같은 아이디가 두 번 있어요');
    seen.add(key);
  }
}

const RECORD_KEY = { badges: 'key', noSpendDays: 'date', months: 'month' };

function arrayOf(c, data, name) {
  const v = data[name];
  if (v === undefined) return [];
  if (!Array.isArray(v)) { c.err(name, '목록이 아니에요'); return []; }
  return v;
}

function eachRecord(c, data, name, fn) {
  const out = [];
  const seen = new Set();
  arrayOf(c, data, name).forEach((r, i) => {
    const path = `${name}[${i}]`;
    if (!isObj(r)) { c.err(path, '기록 형식이 아니에요'); return; }
    const rec = fn(r, path);
    if (rec) {
      c.unique(path, seen, rec[RECORD_KEY[name] || 'id']);
      out.push(rec);
    }
  });
  return out;
}

function normalizeMeta(c, data, exportedAt) {
  const raw = new Map();
  for (const r of arrayOf(c, data, 'meta')) if (isObj(r) && typeof r.key === 'string') raw.set(r.key, r.value);

  const p = isObj(raw.get('profile')) ? raw.get('profile') : {};
  const profile = {
    nickname: c.str('meta.profile.nickname', p.nickname, { min: 1, max: LIMITS.storedNameMax, def: DEFAULT_NICKNAME }),
    onboarded: c.bool('meta.profile.onboarded', p.onboarded, true),
    createdAt: c.iso('meta.profile.createdAt', p.createdAt, isISO(exportedAt) ? exportedAt : new Date(0).toISOString()),
  };
  const s = isObj(raw.get('settings')) ? raw.get('settings') : {};
  const settings = {
    pointsPer: c.int('meta.settings.pointsPer', s.pointsPer, LIMITS.rateMin, LIMITS.rateMax, DEFAULT_SETTINGS.pointsPer),
    wonPer: c.int('meta.settings.wonPer', s.wonPer, LIMITS.rateMin, LIMITS.rateMax, DEFAULT_SETTINGS.wonPer),
    autoSavePercent: s.autoSavePercent === undefined ? DEFAULT_SETTINGS.autoSavePercent
      : c.oneOf('meta.settings.autoSavePercent', s.autoSavePercent, LIMITS.autoSavePercents),
    sound: c.bool('meta.settings.sound', s.sound, DEFAULT_SETTINGS.sound),
  };
  const t = raw.get('activeTimer');
  let activeTimer = null;
  if (isObj(t) && isNonEmptyId(t.missionId) && Number.isSafeInteger(t.startedAt) && t.startedAt >= 0) {
    activeTimer = { missionId: t.missionId, startedAt: t.startedAt };
  }
  const lastBackupAt = c.isoOrNull('meta.lastBackupAt', raw.get('lastBackupAt'));
  const el = Array.isArray(raw.get('errorLog')) ? raw.get('errorLog') : [];
  const errorLog = el.filter((e) => isObj(e) && isISO(e.at) && typeof e.message === 'string')
    .slice(-LIMITS.errorLogMax).map((e) => ({ at: e.at, message: e.message.slice(0, 500) }));
  return { profile, settings, activeTimer, lastBackupAt, errorLog };
}

/** Meta object → meta store records. */
export function metaRecords(meta) {
  return [
    { key: 'profile', value: meta.profile },
    { key: 'settings', value: meta.settings },
    { key: 'activeTimer', value: meta.activeTimer },
    { key: 'lastBackupAt', value: meta.lastBackupAt },
    { key: 'errorLog', value: meta.errorLog },
    { key: 'schema', value: BACKUP_SCHEMA },
  ];
}

/**
 * Validate and normalize a parsed backup object. Pure: no I/O, no Date.now().
 * Sticker keys (awards, transaction stickers, decorations, goal icons) are checked with
 * `isValidStickerKey` against `model` (default: js/core/albums.js).
 * @returns {{ ok: boolean, errors: string[], data: object|null }} data: records per store
 *   (blobs still as data URLs; unknown fields dropped; defaults filled).
 */
export function validateBackup(obj, { model = defaultAlbumModel() } = {}) {
  const c = new Checker();
  if (!isObj(obj) || obj.app !== BACKUP_APP) {
    return { ok: false, errors: ['미니 통장 백업 파일이 아니에요.'], data: null };
  }
  if (!Number.isSafeInteger(obj.schema) || obj.schema < 1 || obj.schema > BACKUP_SCHEMA) {
    return { ok: false, errors: ['이 앱보다 새 버전에서 만든 백업이라 불러올 수 없어요.'], data: null };
  }
  if (!isObj(obj.data)) return { ok: false, errors: ['백업 파일 안에 데이터가 없어요.'], data: null };
  const d = obj.data;
  const meta = normalizeMeta(c, d, obj.exportedAt);

  // categories (+ make sure every built-in exists)
  const categories = eachRecord(c, d, 'categories', (r, p) => ({
    id: c.id(`${p}.id`, r.id),
    kind: c.oneOf(`${p}.kind`, r.kind, ['income', 'expense']),
    name: c.str(`${p}.name`, r.name, { min: 1, max: LIMITS.storedNameMax }),
    color: COLOR_RE.test(r.color) ? r.color : '#E8DDE6',
    icon: CATEGORY_ICONS.includes(r.icon) ? r.icon : 'etc',
    order: Number.isSafeInteger(r.order) ? r.order : 0,
    builtin: c.bool(`${p}.builtin`, r.builtin, false),
    system: c.bool(`${p}.system`, r.system, false),
    archived: c.bool(`${p}.archived`, r.archived, false),
  }));
  const catById = new Map(categories.map((x) => [x.id, x]));
  for (const def of DEFAULT_CATEGORIES) {
    const have = catById.get(def.id);
    if (!have) { const rec = { ...def }; categories.push(rec); catById.set(def.id, rec); }
    else if (have.kind !== def.kind) c.err(`categories(${def.id})`, '기본 분류 종류가 달라요');
  }

  const missions = eachRecord(c, d, 'missions', (r, p) => {
    const rec = {
      id: c.id(`${p}.id`, r.id),
      name: c.str(`${p}.name`, r.name, { min: 1, max: LIMITS.storedNameMax }),
      note: r.note == null ? null : c.str(`${p}.note`, r.note, { max: LIMITS.missionNoteMax }),
      icon: MISSION_ICONS.includes(r.icon) ? r.icon : 'star',
      points: c.int(`${p}.points`, r.points, 0, LIMITS.missionPointsMax),
      days: normalizeDays(c, `${p}.days`, r.days),
      challengeMinutes: r.challengeMinutes == null ? null
        : c.int(`${p}.challengeMinutes`, r.challengeMinutes, LIMITS.challengeMinutesMin, LIMITS.challengeMinutesMax),
      active: c.bool(`${p}.active`, r.active, true),
      order: Number.isSafeInteger(r.order) ? r.order : 0,
      createdAt: c.iso(`${p}.createdAt`, r.createdAt),
    };
    // Soft-deleted mission (v1.0.3+). The field is written only when set, so a backup without it
    // (older versions, or a mission that was never deleted) gives exactly the same record as before.
    // A deleted mission is always paused: repair rather than reject, the meaning is unambiguous.
    const deletedAt = c.isoOrNull(`${p}.deletedAt`, r.deletedAt);
    if (deletedAt) {
      rec.active = false;
      rec.deletedAt = deletedAt;
    }
    return rec;
  });
  const missionIds = new Set(missions.map((m) => m.id));
  const deletedMissionIds = new Set(missions.filter((m) => m.deletedAt).map((m) => m.id));

  const goals = eachRecord(c, d, 'goals', (r, p) => {
    const icon = normalizeGoalIcon(r.icon, model);
    if (!icon) c.err(`${p}.icon`, '아이콘이 올바르지 않아요');
    return {
      id: c.id(`${p}.id`, r.id),
      name: c.str(`${p}.name`, r.name, { min: 1, max: LIMITS.storedNameMax }),
      price: isValidAmount(r.price) ? r.price : (c.err(`${p}.price`, '목표 금액이 올바르지 않아요'), 1),
      icon: icon || { type: 'image', key: 'moneybag' },
      dueDate: r.dueDate == null ? null : c.date(`${p}.dueDate`, r.dueDate),
      createdAt: c.iso(`${p}.createdAt`, r.createdAt),
      achievedAt: c.isoOrNull(`${p}.achievedAt`, r.achievedAt),
      purchasedAt: c.isoOrNull(`${p}.purchasedAt`, r.purchasedAt),
      archived: c.bool(`${p}.archived`, r.archived, false),
      deletedAt: c.isoOrNull(`${p}.deletedAt`, r.deletedAt),
    };
  });
  // A deleted or purchased goal is always closed (the store relies on it: hidden goals must not
  // count toward the 3-goal limit). Repair rather than reject: the meaning is unambiguous.
  for (const g of goals) if (g.deletedAt || g.purchasedAt) g.archived = true;
  if (goals.filter((g) => !g.archived).length > LIMITS.activeGoalsMax) {
    c.err('goals', `진행 중인 목표가 ${LIMITS.activeGoalsMax}개보다 많아요`);
  }
  const goalIds = new Set(goals.map((g) => g.id));

  const stickerAwards = eachRecord(c, d, 'stickerAwards', (r, p) => ({
    id: c.id(`${p}.id`, r.id),
    key: isValidStickerKey(r.key, model) ? r.key : (c.err(`${p}.key`, '알 수 없는 스티커예요'), r.key),
    source: c.oneOf(`${p}.source`, r.source, AWARD_SOURCES),
    createdAt: c.iso(`${p}.createdAt`, r.createdAt),
  }));
  const awardIds = new Set(stickerAwards.map((a) => a.id));

  const transactions = eachRecord(c, d, 'transactions', (r, p) => {
    const kind = c.oneOf(`${p}.kind`, r.kind, TX_KINDS);
    const isJar = kind === 'to_jar' || kind === 'from_jar';
    let categoryId = null;
    let goalId = null;
    if (isJar) {
      if (r.categoryId != null) c.err(`${p}.categoryId`, '저금통 기록에는 분류가 없어야 해요');
      if (r.goalId != null) {
        goalId = r.goalId;
        if (!goalIds.has(goalId)) c.err(`${p}.goalId`, '없는 목표를 가리키고 있어요');
      }
    } else {
      categoryId = r.categoryId;
      const cat = catById.get(categoryId);
      if (!cat) c.err(`${p}.categoryId`, '없는 분류를 가리키고 있어요');
      else if (cat.kind !== kind) c.err(`${p}.categoryId`, '분류 종류가 맞지 않아요');
      if (r.goalId != null) c.err(`${p}.goalId`, '돈 기록에는 목표가 없어야 해요');
    }
    let link = null;
    if (r.link != null) {
      if (!isObj(r.link) || !LINK_TYPES.includes(r.link.type)) c.err(`${p}.link`, '연결 정보가 올바르지 않아요');
      else link = { type: r.link.type, refId: typeof r.link.refId === 'string' ? r.link.refId : null };
    }
    const createdAt = c.iso(`${p}.createdAt`, r.createdAt);
    return {
      id: c.id(`${p}.id`, r.id),
      kind,
      amount: isValidAmount(r.amount) ? r.amount : (c.err(`${p}.amount`, '금액이 올바르지 않아요'), 0),
      categoryId,
      goalId,
      date: c.date(`${p}.date`, r.date),
      memo: c.str(`${p}.memo`, r.memo, { max: LIMITS.memoMax, def: '' }),
      sticker: r.sticker == null ? null : normalizeStickerRef(r.sticker, model),
      link,
      createdAt,
      updatedAt: r.updatedAt === undefined ? createdAt : c.iso(`${p}.updatedAt`, r.updatedAt),
    };
  });
  const txById = new Map(transactions.map((t) => [t.id, t]));

  const exchanges = eachRecord(c, d, 'exchanges', (r, p) => {
    const tx = txById.get(r.txId);
    if (!tx || tx.kind !== 'income') c.err(`${p}.txId`, '환전 기록과 연결된 돈 기록이 없어요');
    return {
      id: c.id(`${p}.id`, r.id),
      points: c.int(`${p}.points`, r.points, 1, Number.MAX_SAFE_INTEGER),
      won: isValidAmount(r.won) ? r.won : (c.err(`${p}.won`, '금액이 올바르지 않아요'), 1),
      date: c.date(`${p}.date`, r.date),
      txId: r.txId,
      createdAt: c.iso(`${p}.createdAt`, r.createdAt),
    };
  });
  const exchangeIds = new Set(exchanges.map((e) => e.id));
  transactions.forEach((t, i) => {
    if (t.link && t.link.type === 'exchange' && !exchangeIds.has(t.link.refId)) {
      c.err(`transactions[${i}].link`, '없는 환전 기록을 가리키고 있어요');
    }
  });

  const logKeys = new Set();
  const usedAwards = new Set();
  const missionLogs = eachRecord(c, d, 'missionLogs', (r, p) => {
    if (!missionIds.has(r.missionId)) c.err(`${p}.missionId`, '없는 미션을 가리키고 있어요');
    const date = c.date(`${p}.date`, r.date);
    const k = `${r.missionId}|${date}`;
    if (logKeys.has(k)) c.err(p, '같은 날 같은 미션이 두 번 있어요');
    logKeys.add(k);
    let stickerAwardId = null;
    if (r.stickerAwardId != null) {
      if (!awardIds.has(r.stickerAwardId)) c.err(`${p}.stickerAwardId`, '없는 스티커를 가리키고 있어요');
      // Undoing one log deletes its award: a shared award would leave the other log dangling.
      else if (usedAwards.has(r.stickerAwardId)) c.err(`${p}.stickerAwardId`, '다른 미션 기록과 같은 스티커를 가리키고 있어요');
      usedAwards.add(r.stickerAwardId);
      stickerAwardId = r.stickerAwardId;
    }
    return {
      id: c.id(`${p}.id`, r.id),
      missionId: r.missionId,
      date,
      points: c.int(`${p}.points`, r.points, 0, LIMITS.missionPointsMax),
      stickerAwardId,
      elapsedSec: r.elapsedSec == null ? null : c.int(`${p}.elapsedSec`, r.elapsedSec, 0, Number.MAX_SAFE_INTEGER),
      createdAt: c.iso(`${p}.createdAt`, r.createdAt),
    };
  });

  const customStickers = eachRecord(c, d, 'customStickers', (r, p) => ({
    id: c.id(`${p}.id`, r.id),
    blob: c.dataURL(`${p}.blob`, r.blob),
    createdAt: c.iso(`${p}.createdAt`, r.createdAt),
  }));
  if (customStickers.length > LIMITS.customStickersMax) c.err('customStickers', '내가 만든 스티커가 너무 많아요');

  const characters = eachRecord(c, d, 'characters', (r, p) => {
    if (!CHARACTER_MAP.has(r.id)) c.err(`${p}.id`, '알 수 없는 캐릭터예요');
    return {
      id: r.id,
      name: r.name == null ? null : c.str(`${p}.name`, r.name, { min: 1, max: LIMITS.characterNameMax }),
      blob: r.blob == null ? null : c.dataURL(`${p}.blob`, r.blob),
      updatedAt: c.iso(`${p}.updatedAt`, r.updatedAt),
    };
  });

  const badges = eachRecord(c, d, 'badges', (r, p) => {
    if (!BADGE_MAP.has(r.key)) c.err(`${p}.key`, '알 수 없는 배지예요');
    return { key: r.key, earnedAt: c.iso(`${p}.earnedAt`, r.earnedAt) };
  });

  // A "no spend" mark on a day that has an expense contradicts the records (the store removes the
  // mark when an expense is written). The expense is the truth: drop the mark, keep the file importable.
  const expenseDays = new Set(transactions.filter((t) => t.kind === 'expense').map((t) => t.date));
  const noSpendDays = eachRecord(c, d, 'noSpendDays', (r, p) => ({
    date: c.date(`${p}.date`, r.date),
    createdAt: c.iso(`${p}.createdAt`, r.createdAt),
  })).filter((r) => !expenseDays.has(r.date));

  const months = eachRecord(c, d, 'months', (r, p) => {
    if (!isValidMonthKey(r.month)) c.err(`${p}.month`, '달 값이 올바르지 않아요');
    let decoration = [];
    if (r.decoration !== undefined) {
      if (!Array.isArray(r.decoration) || r.decoration.length > LIMITS.decorationMax) c.err(`${p}.decoration`, '꾸미기 정보가 올바르지 않아요');
      else decoration = r.decoration.map((item) => normalizeDecorationItem(item, model)).filter(Boolean);
    }
    return {
      month: r.month,
      diary: c.str(`${p}.diary`, r.diary, { max: LIMITS.diaryMax, def: '' }),
      decoration,
      reviewedAt: c.isoOrNull(`${p}.reviewedAt`, r.reviewedAt),
    };
  });

  if (meta.activeTimer && (!missionIds.has(meta.activeTimer.missionId) || deletedMissionIds.has(meta.activeTimer.missionId))) {
    meta.activeTimer = null; // deleteMission clears its timer; a file that still has one is repaired the same way
  }

  // Derived invariants (only meaningful if the records themselves are fine)
  if (c.errors.length === 0) {
    const problems = checkInvariants(computeBalances(transactions, missionLogs, exchanges));
    for (const msg of problems) c.err('잔액', msg);
  }

  const ok = c.errors.length === 0;
  return {
    ok,
    errors: c.errors,
    data: ok ? {
      meta: metaRecords(meta), transactions, categories, missions, missionLogs, exchanges, goals,
      stickerAwards, customStickers, characters, badges, noSpendDays, months,
    } : null,
  };
}

function normalizeDays(c, path, days) {
  if (days === undefined) return [];
  if (!Array.isArray(days) || !days.every((x) => isIntInRange(x, 0, 6)) || new Set(days).size !== days.length) {
    c.err(path, '요일 값이 올바르지 않아요');
    return [];
  }
  return [...days].sort((a, b) => a - b);
}

/** Replace data URLs by Blobs (validated data only). Throws if a data URL cannot be decoded. */
export function decodeBackupBlobs(data) {
  const fix = (r) => (r.blob ? { ...r, blob: dataURLToBlob(r.blob) } : r);
  return { ...data, customStickers: data.customStickers.map(fix), characters: data.characters.map(fix) };
}

/** Human-readable one-line summary of validation errors (Korean). */
export function summarizeErrors(errors) {
  if (!errors.length) return '';
  const head = errors.slice(0, 3).join(' / ');
  return errors.length > 3 ? `${head} 외 ${errors.length - 3}개` : head;
}
