// albums.js — sticker albums (SPEC-ALBUMS §A, §B). Pure data + tiny pure helpers; safe to import anywhere (Node too).
// Album a1 is built from catalog.js so the original 24 stickers stay byte-for-byte identical.
// New images: Microsoft Fluent Emoji 3D (MIT) — see docs/ALBUMS-CREDITS.md.
import { STICKERS, STICKER_SETS, stickerImagePath } from './catalog.js';

export const STICKER_DIR = 'assets/stickers/';
export const GLITTER_MAX_ROUND = 999;
export const ALBUM_STICKER_COUNT = 24;

/** Season windows as 'MM-DD' (inclusive, compared literally). xmas crosses the year end.
 *  Feb 29 is outside a window that ends on 02-28; a window ending on 02-29 ends on 02-28 in common years. */
export const SEASONS = Object.freeze({
  xmas: Object.freeze({ name: '크리스마스·겨울', from: '12-01', to: '01-06' }),
  newyear: Object.freeze({ name: '설날', from: '01-20', to: '02-28' }),
  spring: Object.freeze({ name: '봄꽃', from: '03-15', to: '04-30' }),
  summer: Object.freeze({ name: '여름 바다', from: '07-01', to: '08-31' }),
  autumn: Object.freeze({ name: '가을', from: '10-01', to: '11-15' }),
});

const S = (key, name, rare = false) => ({ key, name, rare, src: `${STICKER_DIR}${key}.png` });

function album(meta, sets) {
  const base = { id: meta.id, kind: meta.kind, no: meta.no ?? null, name: meta.name, season: meta.season ?? null, edition: meta.edition ?? null };
  return Object.freeze({
    ...base,
    sets: Object.freeze(sets.map(([name, stickers], i) => Object.freeze({
      id: `${meta.id}s${i + 1}`,
      name,
      stickers: Object.freeze(stickers.map((s) => Object.freeze(s))),
    }))),
  });
}

// a1 = the original catalog (same keys, names, rare flags, order and sets; images stay in assets/img/).
const A1 = Object.freeze({
  id: 'a1', kind: 'regular', no: 1, name: '달콤 반짝', season: null, edition: null,
  sets: Object.freeze(STICKER_SETS.map((set, i) => Object.freeze({
    id: `a1s${i + 1}`,
    legacyKey: set.key, // 'dessert' | 'gem' | 'sky' — the `set` field of catalog.js STICKERS
    name: set.name,
    stickers: Object.freeze(STICKERS.filter((s) => s.set === set.key)
      .map((s) => Object.freeze({ key: s.key, name: s.name, rare: s.rare, src: stickerImagePath(s.key) }))),
  }))),
});

export const ALBUMS = Object.freeze([
  A1,
  album({ id: 'a2', kind: 'regular', no: 2, name: '동물 친구' }, [
    ['숲속 친구', [
      S('panda', '판다', true),
      S('koala', '코알라'),
      S('fox', '여우'),
      S('raccoon', '너구리'),
      S('sloth', '나무늘보'),
      S('badger', '오소리'),
      S('skunk', '스컹크'),
      S('wolf', '늑대'),
    ]],
    ['초원 친구', [
      S('lion', '사자', true),
      S('tigerface', '아기 호랑이'),
      S('giraffe', '기린'),
      S('zebra', '얼룩말'),
      S('elephant', '코끼리'),
      S('rhino', '코뿔소'),
      S('kangaroo', '캥거루'),
      S('camel', '낙타'),
    ]],
    ['농장 친구', [
      S('cow', '젖소'),
      S('pig', '아기 돼지'),
      S('chicken', '암탉'),
      S('chick', '병아리'),
      S('donkey', '당나귀'),
      S('llama', '라마', true),
      S('goose', '거위'),
      S('tractor', '트랙터'),
    ]],
  ]),
  album({ id: 'a3', kind: 'regular', no: 3, name: '바다 친구' }, [
    ['깊은 바다', [
      S('whale', '고래', true),
      S('dolphin', '돌고래'),
      S('shark', '상어'),
      S('octopus', '문어'),
      S('squid', '오징어'),
      S('jellyfish', '해파리'),
      S('blowfish', '복어'),
      S('coral', '산호'),
    ]],
    ['바닷가', [
      S('tropicalfish', '열대어'),
      S('fish', '물고기'),
      S('crab', '꽃게'),
      S('lobster', '바닷가재'),
      S('shrimp', '새우'),
      S('oyster', '진주조개', true),
      S('seashell', '소라'),
      S('turtle', '거북이'),
    ]],
    ['물가 친구', [
      S('seal', '물범'),
      S('otter', '수달'),
      S('frog', '개구리'),
      S('swan', '백조'),
      S('beaver', '비버'),
      S('duck', '청둥오리'),
      S('hippo', '하마'),
      S('lotus', '연꽃', true),
    ]],
  ]),
  album({ id: 'a4', kind: 'regular', no: 4, name: '귀염 친구' }, [
    ['반려동물', [
      S('poodle', '푸들', true),
      S('housecat', '고양이'),
      S('blackcat', '검은 고양이'),
      S('puppy', '강아지'),
      S('guidedog', '안내견'),
      S('bunny', '토끼'),
      S('pawprints', '발자국'),
      S('dogbone', '뼈다귀'),
    ]],
    ['정글 친구', [
      S('seenoevil', '눈 가린 원숭이'),
      S('hearnoevil', '귀 막은 원숭이'),
      S('speaknoevil', '입 막은 원숭이'),
      S('orangutan', '오랑우탄'),
      S('gorilla', '고릴라'),
      S('parrot', '앵무새', true),
      S('crocodile', '악어'),
      S('leopard', '표범'),
    ]],
    ['새 친구', [
      S('redbird', '빨간 새'),
      S('peacock', '공작', true),
      S('flamingo', '플라밍고'),
      S('eagle', '독수리'),
      S('dove', '비둘기'),
      S('feather', '깃털'),
      S('wing', '날개'),
      S('blackbird', '까마귀'),
    ]],
  ]),
  album({ id: 'a5', kind: 'regular', no: 5, name: '과일 바구니' }, [
    ['달콤 과일', [
      S('strawberry', '딸기', true),
      S('cherries', '체리'),
      S('peach', '복숭아'),
      S('grapes', '포도'),
      S('banana', '바나나'),
      S('pineapple', '파인애플'),
      S('mango', '망고'),
      S('blueberries', '블루베리'),
    ]],
    ['상큼 과일', [
      S('apple', '빨간 사과'),
      S('greenapple', '풋사과'),
      S('pear', '배'),
      S('lemon', '레몬'),
      S('lime', '라임'),
      S('kiwi', '키위', true),
      S('melon', '멜론'),
      S('avocado', '아보카도'),
    ]],
    ['채소밭', [
      S('carrot', '당근', true),
      S('corn', '옥수수'),
      S('broccoli', '브로콜리'),
      S('eggplant', '가지'),
      S('tomato', '토마토'),
      S('potato', '감자'),
      S('bellpepper', '피망'),
      S('peapod', '완두콩'),
    ]],
  ]),
  album({ id: 'a6', kind: 'regular', no: 6, name: '냠냠 식당' }, [
    ['빵집', [
      S('bread', '식빵'),
      S('croissant', '크루아상', true),
      S('baguette', '바게트'),
      S('pretzel', '프레첼'),
      S('bagel', '베이글'),
      S('waffle', '와플'),
      S('sandwich', '샌드위치'),
      S('flatbread', '납작빵'),
    ]],
    ['간식 가게', [
      S('hamburger', '햄버거', true),
      S('fries', '감자튀김'),
      S('pizza', '피자'),
      S('hotdog', '핫도그'),
      S('taco', '타코'),
      S('burrito', '부리토'),
      S('spaghetti', '스파게티'),
      S('fishcake', '어묵'),
    ]],
    ['든든 밥상', [
      S('riceball', '주먹밥'),
      S('sushi', '초밥', true),
      S('bento', '도시락'),
      S('curry', '카레라이스'),
      S('friedegg', '달걀 프라이'),
      S('stew', '보글 찌개'),
      S('rice', '쌀밥'),
      S('salad', '샐러드'),
    ]],
  ]),
  album({ id: 'a7', kind: 'regular', no: 7, name: '달콤 카페' }, [
    ['디저트', [
      S('birthdaycake', '생일 케이크', true),
      S('pie', '파이'),
      S('chocolate', '초콜릿'),
      S('candy', '사탕'),
      S('softcone', '소프트콘'),
      S('shavedice', '빙수'),
      S('pancakes', '팬케이크'),
      S('popcorn', '팝콘'),
    ]],
    ['음료', [
      S('bubbletea', '버블티', true),
      S('juicebox', '주스팩'),
      S('sodacup', '음료컵'),
      S('teapot', '찻주전자'),
      S('teacup', '찻잔'),
      S('coconut', '코코넛'),
      S('babybottle', '아기 젖병'),
      S('honeypot', '꿀단지'),
    ]],
    ['부엌', [
      S('plate', '접시'),
      S('spoon', '숟가락'),
      S('chopsticks', '젓가락'),
      S('jar', '유리병'),
      S('butter', '버터'),
      S('cheese', '치즈', true),
      S('egg', '달걀'),
      S('salt', '소금'),
    ]],
  ]),
  album({ id: 'a8', kind: 'regular', no: 8, name: '놀이 동산' }, [
    ['장난감', [
      S('teddy', '곰인형', true),
      S('puzzle', '퍼즐 조각'),
      S('dice', '주사위'),
      S('nestingdolls', '마트료시카'),
      S('pinata', '피냐타'),
      S('robot', '로봇'),
      S('videogame', '게임기'),
      S('bubbles', '비눗방울'),
    ]],
    ['놀이공원', [
      S('ferriswheel', '관람차', true),
      S('rollercoaster', '롤러코스터'),
      S('carousel', '회전목마'),
      S('circus', '서커스'),
      S('slide', '미끄럼틀'),
      S('tickets', '입장권'),
      S('fountain', '분수'),
      S('balloon', '풍선'),
    ]],
    ['놀이 시간', [
      S('masks', '연극 가면', true),
      S('flyingdisc', '원반'),
      S('poolball', '당구공'),
      S('joker', '조커 카드'),
      S('chesspawn', '체스 말'),
      S('boomerang', '부메랑'),
      S('joystick', '조이스틱'),
      S('rosette', '꽃 리본'),
    ]],
  ]),
  album({ id: 'a9', kind: 'regular', no: 9, name: '신나는 운동' }, [
    ['공놀이', [
      S('soccer', '축구공', true),
      S('baseball', '야구공'),
      S('basketball', '농구공'),
      S('volleyball', '배구공'),
      S('tennis', '테니스'),
      S('badminton', '배드민턴'),
      S('pingpong', '탁구'),
      S('rugby', '럭비공'),
    ]],
    ['운동회', [
      S('trophy', '트로피', true),
      S('goldmedal', '금메달'),
      S('silvermedal', '은메달'),
      S('bronzemedal', '동메달'),
      S('goalnet', '골대'),
      S('stopwatch', '스톱워치'),
      S('megaphone', '응원 메가폰'),
      S('sportshirt', '체육복'),
    ]],
    ['몸 튼튼', [
      S('bicycle', '자전거', true),
      S('skateboard', '스케이트보드'),
      S('rollerskate', '롤러스케이트'),
      S('kickscooter', '킥보드'),
      S('balletshoes', '발레 슈즈'),
      S('sneakers', '운동화'),
      S('dobok', '태권도복'),
      S('bowling', '볼링'),
    ]],
  ]),
  album({ id: 'a10', kind: 'regular', no: 10, name: '음악과 미술' }, [
    ['악기 연주', [
      S('guitar', '기타'),
      S('violin', '바이올린', true),
      S('piano', '피아노'),
      S('trumpet', '트럼펫'),
      S('saxophone', '색소폰'),
      S('drum', '작은북'),
      S('maracas', '마라카스'),
      S('recorder', '리코더'),
    ]],
    ['노래해요', [
      S('musicnote', '음표'),
      S('musicnotes', '음표 셋'),
      S('sheetmusic', '악보'),
      S('microphone', '마이크', true),
      S('headphone', '헤드폰'),
      S('radio', '라디오'),
      S('accordion', '아코디언'),
      S('banjo', '밴조'),
    ]],
    ['미술 시간', [
      S('palette', '팔레트', true),
      S('paintbrush', '붓'),
      S('crayon', '크레용'),
      S('painting', '풍경화'),
      S('yarn', '털실'),
      S('thread', '실패'),
      S('camera', '사진기'),
      S('moviecamera', '영화 카메라'),
    ]],
  ]),
  album({ id: 'a11', kind: 'regular', no: 11, name: '부릉부릉 탈것' }, [
    ['칙칙폭폭', [
      S('locomotive', '증기기관차', true),
      S('bullettrain', '고속 열차'),
      S('tram', '전차'),
      S('metro', '지하철'),
      S('minitram', '꼬마 전차'),
      S('mountainrail', '산악 열차'),
      S('cablecar', '케이블카'),
      S('train', '기차'),
    ]],
    ['자동차', [
      S('car', '자동차'),
      S('bus', '버스'),
      S('taxi', '택시'),
      S('firetruck', '소방차'),
      S('ambulance', '구급차'),
      S('policecar', '경찰차'),
      S('racingcar', '경주용 차', true),
      S('truck', '택배 트럭'),
    ]],
    ['하늘·바다', [
      S('airplane', '비행기'),
      S('helicopter', '헬리콥터', true),
      S('smallplane', '경비행기'),
      S('parachute', '낙하산'),
      S('cruiseship', '여객선'),
      S('speedboat', '스피드보트'),
      S('scooter', '스쿠터'),
      S('canoe', '카누'),
    ]],
  ]),
  album({ id: 'a12', kind: 'regular', no: 12, name: '학교 가는 길' }, [
    ['필통 속', [
      S('pencil', '연필', true),
      S('pen', '볼펜'),
      S('scissors', '가위'),
      S('ruler', '자'),
      S('triruler', '삼각자'),
      S('paperclip', '클립'),
      S('pushpin', '압핀'),
      S('memo', '메모'),
    ]],
    ['책가방', [
      S('backpack', '책가방', true),
      S('books', '책 더미'),
      S('openbook', '펼친 책'),
      S('notebook', '꾸민 공책'),
      S('school', '학교'),
      S('bookmark', '책갈피'),
      S('gradcap', '학사모'),
      S('nametag', '이름표'),
    ]],
    ['과학실', [
      S('microscope', '현미경', true),
      S('testtube', '시험관'),
      S('magnifier', '돋보기'),
      S('magnet', '자석'),
      S('globe', '지구본'),
      S('lightbulb', '전구'),
      S('flask', '플라스크'),
      S('stethoscope', '청진기'),
    ]],
  ]),
  album({ id: 'a13', kind: 'regular', no: 13, name: '꾸미기 옷장' }, [
    ['예쁜 옷', [
      S('dress', '원피스', true),
      S('tshirt', '티셔츠'),
      S('jeans', '청바지'),
      S('blouse', '블라우스'),
      S('sunhat', '꽃 모자'),
      S('cap', '야구 모자'),
      S('necktie', '넥타이'),
      S('glasses', '안경'),
    ]],
    ['신발·가방', [
      S('highheel', '구두'),
      S('flatshoe', '플랫슈즈'),
      S('sandal', '샌들'),
      S('boots', '부츠'),
      S('handbag', '핸드백', true),
      S('clutch', '클러치백'),
      S('shoppingbags', '쇼핑백'),
      S('hikingboot', '등산화'),
    ]],
    ['화장대', [
      S('lipstick', '립스틱'),
      S('nailpolish', '매니큐어'),
      S('mirror', '거울', true),
      S('lotion', '로션'),
      S('soap', '비누'),
      S('comb', '머리빗'),
      S('bathtub', '거품 목욕'),
      S('toothbrush', '칫솔'),
    ]],
  ]),
  album({ id: 'a14', kind: 'regular', no: 14, name: '꿈나라 마법' }, [
    ['신비한 친구', [
      S('unicorn', '유니콘', true),
      S('babydragon', '아기 용'),
      S('phoenix', '불사조'),
      S('trex', '티라노'),
      S('sauropod', '목긴 공룡'),
      S('mammoth', '매머드'),
      S('dodo', '도도새'),
      S('lizard', '도마뱀'),
    ]],
    ['마법 소품', [
      S('castle', '성', true),
      S('crystalball', '수정 구슬'),
      S('magicwand', '요술봉'),
      S('oldkey', '마법 열쇠'),
      S('tophat', '마술 모자'),
      S('scroll', '두루마리'),
      S('hourglass', '모래시계'),
      S('amphora', '요술 항아리'),
    ]],
    ['우주 여행', [
      S('rocket', '로켓'),
      S('ufo', '비행접시'),
      S('planet', '토성', true),
      S('comet', '혜성'),
      S('milkyway', '은하수'),
      S('satellite', '인공위성'),
      S('telescope', '망원경'),
      S('meteor', '유성'),
    ]],
  ]),
  album({ id: 'a15', kind: 'regular', no: 15, name: '우리 동네' }, [
    ['하트 모음', [
      S('pinkheart', '분홍 하트'),
      S('orangeheart', '주황 하트'),
      S('yellowheart', '노랑 하트'),
      S('greenheart', '초록 하트'),
      S('skyheart', '하늘 하트'),
      S('purpleheart', '보라 하트'),
      S('twohearts', '두 하트'),
      S('loveletter', '러브레터', true),
    ]],
    ['우리 동네', [
      S('myhouse', '우리 집', true),
      S('minimart', '편의점'),
      S('deptstore', '백화점'),
      S('postbox', '우체통'),
      S('busstop', '버스 정류장'),
      S('trafficlight', '신호등'),
      S('parcel', '택배 상자'),
      S('cart', '쇼핑 카트'),
    ]],
    ['여행 가요', [
      S('luggage', '여행 가방', true),
      S('worldmap', '세계 지도'),
      S('compass', '나침반'),
      S('camping', '캠핑'),
      S('volcano', '화산'),
      S('desert', '사막'),
      S('nationalpark', '국립공원'),
      S('sunset', '노을'),
    ]],
  ]),
  album({ id: 'xmas1', kind: 'seasonal', season: 'xmas', edition: 1, name: '크리스마스 1판' }, [
    ['산타 마을', [
      S('santa', '산타 할아버지', true),
      S('mrsclaus', '산타 할머니'),
      S('reindeer', '루돌프 사슴'),
      S('xmastree', '트리'),
      S('jinglebell', '징글벨'),
      S('stocking', '양말'),
      S('candle', '촛불'),
      S('sled', '썰매'),
    ]],
    ['눈 놀이', [
      S('snowman', '눈사람', true),
      S('snowflake', '눈송이'),
      S('iceskate', '스케이트'),
      S('skis', '스키'),
      S('snowcloud', '눈구름'),
      S('curling', '컬링'),
      S('icehockey', '아이스하키'),
      S('goggles', '스키 고글'),
    ]],
    ['포근한 겨울', [
      S('mittens', '털장갑'),
      S('scarf', '목도리'),
      S('coat', '코트'),
      S('cocoa', '코코아'),
      S('sweetpotato', '군고구마'),
      S('tangerine', '귤'),
      S('roastchestnut', '군밤'),
      S('polarbear', '북극곰', true),
    ]],
  ]),
  album({ id: 'xmas2', kind: 'seasonal', season: 'xmas', edition: 2, name: '크리스마스 2판' }, [
    ['겨울 숲', [
      S('penguin', '펭귄', true),
      S('moose', '큰뿔사슴'),
      S('turkey', '칠면조'),
      S('firtree', '전나무'),
      S('silentnight', '고요한 밤'),
      S('snowmountain', '눈 덮인 산'),
      S('ice', '얼음'),
      S('owl', '부엉이'),
    ]],
    ['포근한 집', [
      S('fire', '모닥불', true),
      S('couch', '소파'),
      S('bed', '침대'),
      S('window', '창문'),
      S('frontdoor', '현관문'),
      S('deskbell', '탁상 종'),
      S('telephone', '전화기'),
      S('xmashorn', '크리스마스 나팔'),
    ]],
    ['겨울 파티', [
      S('fondue', '퐁듀'),
      S('drumstick', '치킨'),
      S('oden', '어묵꼬치'),
      S('fortunecookie', '포춘 쿠키'),
      S('sparkler', '불꽃 막대'),
      S('partypopper', '파티 폭죽', true),
      S('confetti', '색종이 공'),
      S('mirrorball', '미러볼'),
    ]],
  ]),
  album({ id: 'newyear1', kind: 'seasonal', season: 'newyear', edition: 1, name: '설날 1판' }, [
    ['설날 음식', [
      S('tteokguk', '떡국', true),
      S('dumpling', '만두'),
      S('dango', '꼬치떡'),
      S('ricecracker', '쌀과자'),
      S('yakgwa', '약과'),
      S('jeongol', '전골'),
      S('peanuts', '땅콩'),
      S('sikhye', '식혜'),
    ]],
    ['설날 놀이', [
      S('kite', '연'),
      S('yoyo', '요요'),
      S('redenvelope', '세뱃돈 봉투', true),
      S('lantern', '빨간 등불'),
      S('firecracker', '폭죽'),
      S('fireworks', '불꽃놀이'),
      S('luckypouch', '복주머니'),
      S('bigdrum', '큰북'),
    ]],
    ['양띠 해', [
      S('ewe', '아기 양', true),
      S('ram', '숫양'),
      S('goat', '염소'),
      S('sunrise', '해돋이'),
      S('mtsunrise', '산 해돋이'),
      S('newcalendar', '새해 달력'),
      S('clover', '네잎클로버'),
      S('redheart', '빨간 하트'),
    ]],
  ]),
  album({ id: 'newyear2', kind: 'seasonal', season: 'newyear', edition: 2, name: '설날 2판' }, [
    ['띠 친구', [
      S('ox', '소'),
      S('tiger', '호랑이'),
      S('dragonface', '청룡', true),
      S('snake', '뱀'),
      S('horse', '말'),
      S('monkey', '원숭이'),
      S('rooster', '수탉'),
      S('pigface', '돼지'),
    ]],
    ['새해 소원', [
      S('wishtree', '소원 나무', true),
      S('newnote', '새 수첩'),
      S('newletter', '새해 편지'),
      S('hundred', '100점'),
      S('shamrock', '세잎클로버'),
      S('planner', '새해 계획표'),
      S('target', '새해 목표'),
      S('heartspin', '빙글빙글 하트'),
    ]],
    ['고향 가요', [
      S('hut', '초가집', true),
      S('railcar', '기차 칸'),
      S('station', '기차역'),
      S('ticket', '기차표'),
      S('trainseat', '기차 좌석'),
      S('expressbus', '고속버스'),
      S('motorway', '고속도로'),
      S('familycar', '우리 가족 차'),
    ]],
  ]),
  album({ id: 'spring1', kind: 'seasonal', season: 'spring', edition: 1, name: '봄꽃 1판' }, [
    ['봄꽃', [
      S('cherryblossom', '벚꽃', true),
      S('tulip', '튤립'),
      S('blossom', '봄꽃'),
      S('hyacinth', '히아신스'),
      S('rose', '장미'),
      S('bouquet', '꽃다발'),
      S('mugunghwa', '무궁화'),
      S('pottedplant', '화분'),
    ]],
    ['꽃밭 친구', [
      S('butterfly', '나비', true),
      S('honeybee', '꿀벌'),
      S('ladybug', '무당벌레'),
      S('snail', '달팽이'),
      S('caterpillar', '애벌레'),
      S('ant', '개미'),
      S('beetle', '딱정벌레'),
      S('babychick', '아기 새'),
    ]],
    ['봄 소풍', [
      S('seedling', '새싹'),
      S('picnicbasket', '소풍 바구니'),
      S('hatchingchick', '아기 병아리'),
      S('nest', '새알 둥지', true),
      S('herb', '풀잎'),
      S('mushroom', '빨간 버섯'),
      S('springrain', '봄비'),
      S('springwind', '봄바람'),
    ]],
  ]),
  album({ id: 'summer1', kind: 'seasonal', season: 'summer', edition: 1, name: '여름 바다 1판' }, [
    ['해변 놀이', [
      S('beach', '해변 파라솔', true),
      S('island', '무인도'),
      S('wave', '파도'),
      S('sailboat', '돛단배'),
      S('ringbuoy', '튜브'),
      S('snorkel', '물안경'),
      S('swimsuit', '수영복'),
      S('sandbucket', '모래 양동이'),
    ]],
    ['시원한 여름', [
      S('watermelon', '수박', true),
      S('sunflower', '해바라기'),
      S('handfan', '부채'),
      S('windchime', '풍경'),
      S('sunglasses', '선글라스'),
      S('shorts', '반바지'),
      S('flipflops', '조리'),
      S('fishingpole', '낚싯대'),
    ]],
    ['여름 날씨', [
      S('sunnycloud', '구름 속 해'),
      S('foxrain', '여우비', true),
      S('rainumbrella', '소나기 우산'),
      S('thundercloud', '천둥 구름'),
      S('lightning', '번개'),
      S('droplet', '물방울'),
      S('typhoon', '태풍'),
      S('hotday', '온도계'),
    ]],
  ]),
  album({ id: 'autumn1', kind: 'seasonal', season: 'autumn', edition: 1, name: '가을 1판' }, [
    ['단풍 숲', [
      S('maple', '단풍잎', true),
      S('fallenleaf', '낙엽'),
      S('brownmushroom', '갈색 버섯'),
      S('autumntree', '가을 나무'),
      S('cricket', '귀뚜라미'),
      S('hedgehog', '고슴도치'),
      S('log', '통나무'),
      S('emptynest', '빈 둥지'),
    ]],
    ['풍성한 가을', [
      S('moonviewing', '달맞이', true),
      S('ricesheaf', '벼 이삭'),
      S('moonsmile', '보름달님'),
      S('redpepper', '빨간 고추'),
      S('cabbage', '배추'),
      S('beans', '콩'),
      S('garlic', '마늘'),
      S('cucumber', '오이'),
    ]],
    ['가을 나들이', [
      S('jackolantern', '호박 등불', true),
      S('sportsday', '운동회 메달'),
      S('stadium', '운동장'),
      S('tent', '캠핑 텐트'),
      S('bat', '아기 박쥐'),
      S('broom', '마법 빗자루'),
      S('nightbridge', '밤 다리'),
      S('autumnbook', '가을 독서'),
    ]],
  ]),
]);

export const ALBUM_MAP = new Map(ALBUMS.map((a) => [a.id, a]));
export const REGULAR_ALBUMS = Object.freeze(ALBUMS.filter((a) => a.kind === 'regular').sort((a, b) => a.no - b.no));
export const SEASONAL_ALBUMS = Object.freeze(ALBUMS.filter((a) => a.kind === 'seasonal'));
/** Glitter rounds walk the regular albums in this order: round 1 a1..a15, round 2 a1..a15, … */
export const GLITTER_BASE_ORDER = Object.freeze(REGULAR_ALBUMS.map((a) => a.id));

/** key → { sticker, albumId, setId } for every real (non-glitter) sticker. */
export const STICKER_INDEX = new Map();
for (const a of ALBUMS) {
  for (const set of a.sets) {
    for (const sticker of set.stickers) {
      if (STICKER_INDEX.has(sticker.key)) throw new Error(`duplicate sticker key ${sticker.key}`);
      STICKER_INDEX.set(sticker.key, Object.freeze({ sticker, albumId: a.id, setId: set.id }));
    }
  }
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const monthDay = (dateKey) => {
  const m = typeof dateKey === 'string' ? DATE_KEY_RE.exec(dateKey) : null;
  if (!m) return null;
  return `${m[2]}-${m[3]}`;
};

/** True if 'YYYY-MM-DD' falls inside the season's window (inclusive; handles the year-crossing xmas window). */
export function inSeason(seasonId, dateKey) {
  const s = Object.hasOwn(SEASONS, seasonId) ? SEASONS[seasonId] : null;
  const md = monthDay(dateKey);
  if (!s || !md) return false;
  return s.from <= s.to ? md >= s.from && md <= s.to : md >= s.from || md <= s.to;
}

const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Last day ('YYYY-MM-DD') of the season window that contains dateKey, or null when dateKey is out of season. */
export function seasonEndDate(seasonId, dateKey) {
  if (!inSeason(seasonId, dateKey)) return null;
  const s = SEASONS[seasonId];
  let year = Number(dateKey.slice(0, 4));
  if (s.from > s.to && monthDay(dateKey) >= s.from) year += 1;
  const to = s.to === '02-29' && !isLeap(year) ? '02-28' : s.to;
  return `${String(year).padStart(4, '0')}-${to}`;
}

/** Seasonal albums of a season, by edition (1, 2, …). Unknown season → []. */
export function seasonalEditions(seasonId) {
  return SEASONAL_ALBUMS.filter((a) => a.season === seasonId).sort((a, b) => a.edition - b.edition);
}

// ---- glitter (반짝) albums: derived, no new images (§B) ----
const GLITTER_KEY_RE = /^shine([1-9]\d{0,2})__([a-z][a-z0-9_]{1,31})$/;
const GLITTER_ALBUM_RE = /^shine([1-9]\d{0,2})_(a[1-9]\d?)$/;
const validRound = (r) => Number.isInteger(r) && r >= 1 && r <= GLITTER_MAX_ROUND;

export const glitterKey = (round, baseKey) => `shine${round}__${baseKey}`;
export const glitterAlbumId = (round, baseAlbumId) => `shine${round}_${baseAlbumId}`;

/** 'shine3__panda' → { round: 3, baseKey: 'panda', base: STICKER_INDEX entry } ; anything else → null. */
export function parseGlitterKey(key) {
  const m = typeof key === 'string' ? GLITTER_KEY_RE.exec(key) : null;
  if (!m) return null;
  const round = Number(m[1]);
  const base = STICKER_INDEX.get(m[2]);
  if (!validRound(round) || !base || ALBUM_MAP.get(base.albumId).kind !== 'regular') return null;
  return { round, baseKey: m[2], base };
}

/** 'shine2_a7' → { round: 2, baseAlbumId: 'a7' } ; anything else → null. */
export function parseGlitterAlbumId(id) {
  const m = typeof id === 'string' ? GLITTER_ALBUM_RE.exec(id) : null;
  if (!m) return null;
  const round = Number(m[1]);
  const base = ALBUM_MAP.get(m[2]);
  return validRound(round) && base && base.kind === 'regular' ? { round, baseAlbumId: base.id } : null;
}

const glitterCache = new Map();
/** The virtual glitter album for (round, regular base album), frozen; null for invalid input. */
export function glitterAlbum(round, baseAlbumId) {
  const base = ALBUM_MAP.get(baseAlbumId);
  if (!validRound(round) || !base || base.kind !== 'regular') return null;
  const id = glitterAlbumId(round, baseAlbumId);
  let a = glitterCache.get(id);
  if (!a) {
    a = Object.freeze({
      id, kind: 'glitter', no: null, name: `반짝 ${round}판 · ${base.name}`, season: null, edition: null,
      glitterRound: round, baseAlbumId,
      sets: Object.freeze(base.sets.map((set, i) => Object.freeze({
        id: `${id}s${i + 1}`,
        name: set.name,
        stickers: Object.freeze(set.stickers.map((s) => Object.freeze({
          key: glitterKey(round, s.key), name: `반짝 ${s.name}`, rare: s.rare, src: s.src, baseKey: s.key, glitterRound: round,
        }))),
      }))),
    });
    glitterCache.set(id, a);
  }
  return a;
}

/** k-th glitter album in unlock order (k = 0 → shine1_a1, k = 15 → shine2_a1, …); null past round 999. */
export function glitterAlbumAt(k) {
  if (!Number.isInteger(k) || k < 0) return null;
  const n = GLITTER_BASE_ORDER.length;
  return glitterAlbum(Math.floor(k / n) + 1, GLITTER_BASE_ORDER[k % n]);
}

/** True for any real sticker key, or shine{r}__{regularKey} with integer 1 ≤ r ≤ 999. */
export function isValidStickerKey(key) {
  return typeof key === 'string' && (STICKER_INDEX.has(key) || parseGlitterKey(key) !== null);
}

/** key → { key, name, src, rare, albumId, setId, glitterRound } (glitterRound 0 for real stickers; glitter keys add baseKey) or null. */
export function resolveStickerKey(key) {
  if (typeof key !== 'string') return null;
  const hit = STICKER_INDEX.get(key);
  if (hit) {
    const { sticker: s } = hit;
    return { key: s.key, name: s.name, src: s.src, rare: s.rare, albumId: hit.albumId, setId: hit.setId, glitterRound: 0 };
  }
  const g = parseGlitterKey(key);
  if (!g) return null;
  const { sticker: s, albumId, setId } = g.base;
  return {
    key, name: `반짝 ${s.name}`, src: s.src, rare: s.rare,
    albumId: glitterAlbumId(g.round, albumId), setId: `shine${g.round}_${setId}`, glitterRound: g.round, baseKey: s.key,
  };
}
