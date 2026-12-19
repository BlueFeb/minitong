// catalog.js — fixed app data (SPEC §2). Pure data, safe to import anywhere.

export const IMG_DIR = 'assets/img/';
export const PLACEHOLDER_STICKER = 'assets/img/sparkles.png';

export const PALETTE = Object.freeze({
  bg: '#FFF8F1',
  text: '#5B4A6B',
  textSoft: '#76668A',
  income: '#237A5D',
  expense: '#A83A57', // ≥ 4.5:1 on white and every screen pastel (fixer-ui, review L8; SPEC had #C94F6D = 4.35:1)
  primary: '#FF8FAB',
  primaryText: '#3E2236',
  card: '#FFFFFF',
  border: '#F0E4EC',
});

const freezeAll = (arr) => Object.freeze(arr.map((o) => Object.freeze(o)));

export const CHARACTERS = freezeAll([
  { id: 'mini', name: '미니', animal: 'mouse', role: '대장 · 홈/조언/설정', color: '#FFB5C5', bg: '#FFD3DE', textColor: '#9E2F52' },
  { id: 'kong', name: '콩이', animal: 'dog', role: '미션', color: '#FFE58A', bg: '#FFF1B8', textColor: '#7A5300' },
  { id: 'moa', name: '모아', animal: 'bear', role: '환전소', color: '#FFCBA4', bg: '#FFE3CC', textColor: '#8A4B1F' },
  { id: 'dotori', name: '도토리', animal: 'squirrel', role: '저금통', color: '#A8E6CF', bg: '#D7F3E7', textColor: '#1F6B50' },
  { id: 'bori', name: '보리', animal: 'cat', role: '기록하기/기록장', color: '#A9D6F5', bg: '#DCEEFB', textColor: '#245E8C' },
  { id: 'mollang', name: '몰랑', animal: 'rabbit', role: '스티커북', color: '#CDB8F5', bg: '#E6DCFA', textColor: '#5B3FA0' },
  { id: 'chocho', name: '초초', animal: 'hamster', role: '돌아보기', color: '#F5C6E6', bg: '#FADCEF', textColor: '#8E3378' },
]);
export const CHARACTER_MAP = new Map(CHARACTERS.map((c) => [c.id, c]));
export const characterImagePath = (animal) => `${IMG_DIR}${animal}.png`;

export const STICKER_SETS = freezeAll([
  { key: 'dessert', name: '디저트' },
  { key: 'gem', name: '보석·리본' },
  { key: 'sky', name: '별·달·구름' },
]);

export const STICKERS = freezeAll([
  { key: 'cake', name: '딸기 케이크', set: 'dessert', rare: true },
  { key: 'lollipop', name: '막대사탕', set: 'dessert', rare: false },
  { key: 'icecream', name: '아이스크림', set: 'dessert', rare: false },
  { key: 'cupcake', name: '컵케이크', set: 'dessert', rare: false },
  { key: 'pudding', name: '푸딩', set: 'dessert', rare: false },
  { key: 'donut', name: '도넛', set: 'dessert', rare: false },
  { key: 'cookie', name: '쿠키', set: 'dessert', rare: false },
  { key: 'milk', name: '우유', set: 'dessert', rare: false },
  { key: 'gem', name: '다이아몬드', set: 'gem', rare: false },
  { key: 'ribbon', name: '리본', set: 'gem', rare: false },
  { key: 'crown', name: '왕관', set: 'gem', rare: true },
  { key: 'ring', name: '반지', set: 'gem', rare: false },
  { key: 'heartribbon', name: '리본 하트', set: 'gem', rare: false },
  { key: 'sparkheart', name: '반짝 하트', set: 'gem', rare: false },
  { key: 'sparkles', name: '반짝이', set: 'gem', rare: false },
  { key: 'gift', name: '선물 상자', set: 'gem', rare: false },
  { key: 'star', name: '노란 별', set: 'sky', rare: false },
  { key: 'glowstar', name: '빛나는 별', set: 'sky', rare: false },
  { key: 'moon', name: '초승달', set: 'sky', rare: false },
  { key: 'cloud', name: '뭉게구름', set: 'sky', rare: false },
  { key: 'rainbow', name: '무지개', set: 'sky', rare: true },
  { key: 'dizzy', name: '별똥별', set: 'sky', rare: false },
  { key: 'sun', name: '해님', set: 'sky', rare: false },
  { key: 'moonface', name: '잠자는 달', set: 'sky', rare: false },
]);
export const STICKER_MAP = new Map(STICKERS.map((s) => [s.key, s]));
export const stickerImagePath = (key) => `${IMG_DIR}${key}.png`;

/** Non-sticker images usable as a goal icon: { type: 'image', key }. */
export const GOAL_IMAGES = freezeAll([
  { key: 'moneybag', name: '돈 주머니' },
  { key: 'coin', name: '동전' },
]);
export const GOAL_IMAGE_MAP = new Map(GOAL_IMAGES.map((g) => [g.key, g]));

export const CATEGORY_ICONS = Object.freeze(['snack', 'stationery', 'toy', 'gift', 'etc', 'allowance', 'exchange', 'start', 'goal']);

/** Colors a user may pick for a custom category. */
export const CATEGORY_COLORS = Object.freeze([
  '#FFB5C5', '#A9D6F5', '#CDB8F5', '#FFCBA4', '#A8E6CF', '#FFE58A', '#F5C6E6', '#E8DDE6',
]);

export const DEFAULT_CATEGORIES = freezeAll([
  { id: 'snack', kind: 'expense', name: '간식·음료', color: '#FFB5C5', icon: 'snack', order: 0, builtin: true, system: false, archived: false },
  { id: 'stationery', kind: 'expense', name: '문구·학용품', color: '#A9D6F5', icon: 'stationery', order: 1, builtin: true, system: false, archived: false },
  { id: 'toy', kind: 'expense', name: '장난감·꾸미기·스티커', color: '#CDB8F5', icon: 'toy', order: 2, builtin: true, system: false, archived: false },
  { id: 'gift', kind: 'expense', name: '친구·가족 선물', color: '#FFCBA4', icon: 'gift', order: 3, builtin: true, system: false, archived: false },
  { id: 'etc_out', kind: 'expense', name: '기타', color: '#E8DDE6', icon: 'etc', order: 4, builtin: true, system: false, archived: false },
  { id: 'goal_buy', kind: 'expense', name: '저금통 목표', color: '#A8E6CF', icon: 'goal', order: 99, builtin: true, system: true, archived: false },
  { id: 'allowance', kind: 'income', name: '용돈·받은 돈', color: '#A8E6CF', icon: 'allowance', order: 0, builtin: true, system: false, archived: false },
  { id: 'etc_in', kind: 'income', name: '기타', color: '#E8DDE6', icon: 'etc', order: 1, builtin: true, system: false, archived: false },
  { id: 'exchange', kind: 'income', name: '포인트 환전', color: '#FFE58A', icon: 'exchange', order: 98, builtin: true, system: true, archived: false },
  { id: 'start', kind: 'income', name: '처음 가진 돈', color: '#FFD3DE', icon: 'start', order: 99, builtin: true, system: true, archived: false },
]);

export const MISSION_ICONS = Object.freeze([
  'homework', 'book', 'bath', 'star', 'timer', 'check', 'gift', 'snack', 'stationery', 'toy', 'etc', 'calendar',
]);

/** Seeded missions (createdAt filled in at seed time). */
export const DEFAULT_MISSIONS = freezeAll([
  { id: 'homework', name: '학교 숙제 끝내기', note: null, icon: 'homework', points: 300, days: [], challengeMinutes: null, active: true, order: 0 },
  { id: 'workbook', name: '문제집·학습지 풀기', note: null, icon: 'book', points: 300, days: [], challengeMinutes: null, active: true, order: 1 },
  { id: 'bath', name: '번개 목욕', note: '목욕하고 머리 말리기', icon: 'bath', points: 0, days: [], challengeMinutes: 25, active: true, order: 2 },
]);

/** Badge definitions. `target` is used for progress display ("2/5"). */
export const BADGES = freezeAll([
  { key: 'first_record', name: '첫 기록', description: '처음으로 용돈을 기록했어요', target: 1 },
  { key: 'streak_3', name: '3일 연속', description: '3일 연속으로 기록했어요', target: 3 },
  { key: 'streak_7', name: '7일 연속', description: '7일 연속으로 기록했어요', target: 7 },
  { key: 'streak_14', name: '14일 연속', description: '14일 연속으로 기록했어요', target: 14 },
  { key: 'streak_30', name: '30일 연속', description: '30일 연속으로 기록했어요', target: 30 },
  { key: 'first_exchange', name: '첫 환전', description: '처음으로 포인트를 돈으로 바꿨어요', target: 1 },
  { key: 'first_goal', name: '첫 목표', description: '저금통 목표를 처음 만들었어요', target: 1 },
  { key: 'goal_done', name: '목표 달성', description: '저금통 목표 금액을 다 모았어요', target: 1 },
  { key: 'mission_10', name: '미션 10번', description: '미션을 10번 해냈어요', target: 10 },
  { key: 'mission_50', name: '미션 50번', description: '미션을 50번 해냈어요', target: 50 },
  { key: 'mission_100', name: '미션 100번', description: '미션을 100번 해냈어요', target: 100 },
  { key: 'bath_5', name: '번개 목욕 5번', description: '번개 목욕을 5번 성공했어요', target: 5 },
  { key: 'review_done', name: '한 달 돌아보기', description: '한 달 돌아보기를 끝냈어요', target: 1 },
  // 1.1.0 sticker albums (derived from owned stickers; any album kind counts for album_1/album_5)
  { key: 'album_1', name: '첫 판 완성', description: '스티커 판 하나를 다 모았어요', target: 1 },
  { key: 'album_5', name: '다섯 판 완성', description: '스티커 판 다섯 개를 다 모았어요', target: 5 },
  { key: 'season_1', name: '계절 판 완성', description: '계절 스티커 판을 다 모았어요', target: 1 },
]);
export const BADGE_MAP = new Map(BADGES.map((b) => [b.key, b]));

export const DEFAULT_NICKNAME = '통장 주인';

export const DEFAULT_SETTINGS = Object.freeze({ pointsPer: 1, wonPer: 1, autoSavePercent: 0, sound: true });

export const LIMITS = Object.freeze({
  amountMin: 1,
  amountMax: 10_000_000,
  startMax: 10_000_000,
  nicknameMax: 10,
  memoMax: 100,
  categoryNameMax: 10,
  storedNameMax: 30, // lenient limit for names coming from seeds/backups
  categoriesPerKindMax: 30,
  missionNameMax: 16,
  missionNoteMax: 30,
  missionPointsMax: 100_000,
  missionsMax: 30, // missions in use (active + paused); deleted ones do not count
  missionsStoredMax: 200, // every stored mission record, deleted ones included
  challengeMinutesMin: 1,
  challengeMinutesMax: 180,
  goalNameMax: 12,
  goalPriceMax: 10_000_000,
  activeGoalsMax: 3,
  customStickersMax: 200,
  imageBytesMax: 2 * 1024 * 1024,
  imageTypes: Object.freeze(['image/png', 'image/webp', 'image/jpeg']),
  // All custom pictures (stickers + characters) together. Keeps every legal state's backup file
  // (base64 = 4/3 of this, plus the records) under backupBytesMax, so the app can always read its own file.
  imagesTotalBytesMax: 64 * 1024 * 1024,
  characterNameMax: 8,
  diaryMax: 60,
  decorationMax: 80,
  rateMin: 1,
  rateMax: 1000,
  autoSavePercents: Object.freeze([0, 10, 20]),
  errorLogMax: 20,
  backupBytesMax: 120 * 1024 * 1024, // ≥ imagesTotalBytesMax × 4/3 (≈ 85 MB) + room for the records
  goalRareMinPrice: 1000, // a goal must cost at least this much to earn a rare sticker (anti-farming)
});
