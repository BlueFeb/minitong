// sw.js — offline app shell for 미니 통장. Owned by the shell agent.
// IMPORTANT: bump VERSION whenever ANY shell/screen/core/asset file changes, otherwise installed
// apps keep serving the old cached copy (cache-first). Add every new file to PRECACHE.

const VERSION = 'v1.1.1'; // = 'v' + APP_VERSION in js/ui/version.js
const SHELL_CACHE = `minitong-shell-${VERSION}`;
const FONT_CACHE = 'minitong-fonts-v1';
const KEEP = [SHELL_CACHE, FONT_CACHE];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Gowun+Dodum&family=Jua&display=swap';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  // bootstrap + shared UI
  './js/app.js',
  './js/ui/dom.js',
  './js/ui/router.js',
  './js/ui/components.js',
  './js/ui/sound.js',
  './js/ui/version.js',
  // core
  './js/core/db.js',
  './js/core/dates.js',
  './js/core/money.js',
  './js/core/catalog.js',
  './js/core/albums.js',
  './js/core/store.js',
  './js/core/rewards.js',
  './js/core/advice.js',
  './js/core/backup.js',
  './js/core/images.js',
  // screens
  './js/screens/onboarding.js',
  './js/screens/home.js',
  './js/screens/settings.js',
  './js/screens/characters.js',
  './js/screens/record.js',
  './js/screens/ledger.js',
  './js/screens/review.js',
  './js/screens/missions.js',
  './js/screens/exchange.js',
  './js/screens/savings.js',
  './js/screens/stickers.js',
  './js/screens/decorate.js',
  // icons
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  // images (characters, stickers, UI)
  './assets/img/bear.png',
  './assets/img/cake.png',
  './assets/img/cat.png',
  './assets/img/cloud.png',
  './assets/img/coin.png',
  './assets/img/cookie.png',
  './assets/img/crown.png',
  './assets/img/cupcake.png',
  './assets/img/dizzy.png',
  './assets/img/dog.png',
  './assets/img/donut.png',
  './assets/img/gem.png',
  './assets/img/gift.png',
  './assets/img/glowstar.png',
  './assets/img/hamster.png',
  './assets/img/heartribbon.png',
  './assets/img/icecream.png',
  './assets/img/lollipop.png',
  './assets/img/milk.png',
  './assets/img/moneybag.png',
  './assets/img/moon.png',
  './assets/img/moonface.png',
  './assets/img/mouse.png',
  './assets/img/pudding.png',
  './assets/img/rabbit.png',
  './assets/img/rainbow.png',
  './assets/img/ribbon.png',
  './assets/img/ring.png',
  './assets/img/sparkheart.png',
  './assets/img/sparkles.png',
  './assets/img/squirrel.png',
  './assets/img/star.png',
  './assets/img/sun.png',
  // sticker album images (assets/stickers) — generated from the directory listing, keep in sync
  './assets/stickers/accordion.png',
  './assets/stickers/airplane.png',
  './assets/stickers/ambulance.png',
  './assets/stickers/amphora.png',
  './assets/stickers/ant.png',
  './assets/stickers/apple.png',
  './assets/stickers/autumnbook.png',
  './assets/stickers/autumntree.png',
  './assets/stickers/avocado.png',
  './assets/stickers/babybottle.png',
  './assets/stickers/babychick.png',
  './assets/stickers/babydragon.png',
  './assets/stickers/backpack.png',
  './assets/stickers/badger.png',
  './assets/stickers/badminton.png',
  './assets/stickers/bagel.png',
  './assets/stickers/baguette.png',
  './assets/stickers/balletshoes.png',
  './assets/stickers/balloon.png',
  './assets/stickers/banana.png',
  './assets/stickers/banjo.png',
  './assets/stickers/baseball.png',
  './assets/stickers/basketball.png',
  './assets/stickers/bat.png',
  './assets/stickers/bathtub.png',
  './assets/stickers/beach.png',
  './assets/stickers/beans.png',
  './assets/stickers/beaver.png',
  './assets/stickers/bed.png',
  './assets/stickers/beetle.png',
  './assets/stickers/bellpepper.png',
  './assets/stickers/bento.png',
  './assets/stickers/bicycle.png',
  './assets/stickers/bigdrum.png',
  './assets/stickers/birthdaycake.png',
  './assets/stickers/blackbird.png',
  './assets/stickers/blackcat.png',
  './assets/stickers/blossom.png',
  './assets/stickers/blouse.png',
  './assets/stickers/blowfish.png',
  './assets/stickers/blueberries.png',
  './assets/stickers/bookmark.png',
  './assets/stickers/books.png',
  './assets/stickers/boomerang.png',
  './assets/stickers/boots.png',
  './assets/stickers/bouquet.png',
  './assets/stickers/bowling.png',
  './assets/stickers/bread.png',
  './assets/stickers/broccoli.png',
  './assets/stickers/bronzemedal.png',
  './assets/stickers/broom.png',
  './assets/stickers/brownmushroom.png',
  './assets/stickers/bubbles.png',
  './assets/stickers/bubbletea.png',
  './assets/stickers/bullettrain.png',
  './assets/stickers/bunny.png',
  './assets/stickers/burrito.png',
  './assets/stickers/bus.png',
  './assets/stickers/busstop.png',
  './assets/stickers/butter.png',
  './assets/stickers/butterfly.png',
  './assets/stickers/cabbage.png',
  './assets/stickers/cablecar.png',
  './assets/stickers/camel.png',
  './assets/stickers/camera.png',
  './assets/stickers/camping.png',
  './assets/stickers/candle.png',
  './assets/stickers/candy.png',
  './assets/stickers/canoe.png',
  './assets/stickers/cap.png',
  './assets/stickers/car.png',
  './assets/stickers/carousel.png',
  './assets/stickers/carrot.png',
  './assets/stickers/cart.png',
  './assets/stickers/castle.png',
  './assets/stickers/caterpillar.png',
  './assets/stickers/cheese.png',
  './assets/stickers/cherries.png',
  './assets/stickers/cherryblossom.png',
  './assets/stickers/chesspawn.png',
  './assets/stickers/chick.png',
  './assets/stickers/chicken.png',
  './assets/stickers/chocolate.png',
  './assets/stickers/chopsticks.png',
  './assets/stickers/circus.png',
  './assets/stickers/clover.png',
  './assets/stickers/clutch.png',
  './assets/stickers/coat.png',
  './assets/stickers/cocoa.png',
  './assets/stickers/coconut.png',
  './assets/stickers/comb.png',
  './assets/stickers/comet.png',
  './assets/stickers/compass.png',
  './assets/stickers/confetti.png',
  './assets/stickers/coral.png',
  './assets/stickers/corn.png',
  './assets/stickers/couch.png',
  './assets/stickers/cow.png',
  './assets/stickers/crab.png',
  './assets/stickers/crayon.png',
  './assets/stickers/cricket.png',
  './assets/stickers/crocodile.png',
  './assets/stickers/croissant.png',
  './assets/stickers/cruiseship.png',
  './assets/stickers/crystalball.png',
  './assets/stickers/cucumber.png',
  './assets/stickers/curling.png',
  './assets/stickers/curry.png',
  './assets/stickers/dango.png',
  './assets/stickers/deptstore.png',
  './assets/stickers/desert.png',
  './assets/stickers/deskbell.png',
  './assets/stickers/dice.png',
  './assets/stickers/dobok.png',
  './assets/stickers/dodo.png',
  './assets/stickers/dogbone.png',
  './assets/stickers/dolphin.png',
  './assets/stickers/donkey.png',
  './assets/stickers/dove.png',
  './assets/stickers/dragonface.png',
  './assets/stickers/dress.png',
  './assets/stickers/droplet.png',
  './assets/stickers/drum.png',
  './assets/stickers/drumstick.png',
  './assets/stickers/duck.png',
  './assets/stickers/dumpling.png',
  './assets/stickers/eagle.png',
  './assets/stickers/egg.png',
  './assets/stickers/eggplant.png',
  './assets/stickers/elephant.png',
  './assets/stickers/emptynest.png',
  './assets/stickers/ewe.png',
  './assets/stickers/expressbus.png',
  './assets/stickers/fallenleaf.png',
  './assets/stickers/familycar.png',
  './assets/stickers/feather.png',
  './assets/stickers/ferriswheel.png',
  './assets/stickers/fire.png',
  './assets/stickers/firecracker.png',
  './assets/stickers/firetruck.png',
  './assets/stickers/fireworks.png',
  './assets/stickers/firtree.png',
  './assets/stickers/fish.png',
  './assets/stickers/fishcake.png',
  './assets/stickers/fishingpole.png',
  './assets/stickers/flamingo.png',
  './assets/stickers/flask.png',
  './assets/stickers/flatbread.png',
  './assets/stickers/flatshoe.png',
  './assets/stickers/flipflops.png',
  './assets/stickers/flyingdisc.png',
  './assets/stickers/fondue.png',
  './assets/stickers/fortunecookie.png',
  './assets/stickers/fountain.png',
  './assets/stickers/fox.png',
  './assets/stickers/foxrain.png',
  './assets/stickers/friedegg.png',
  './assets/stickers/fries.png',
  './assets/stickers/frog.png',
  './assets/stickers/frontdoor.png',
  './assets/stickers/garlic.png',
  './assets/stickers/giraffe.png',
  './assets/stickers/glasses.png',
  './assets/stickers/globe.png',
  './assets/stickers/goalnet.png',
  './assets/stickers/goat.png',
  './assets/stickers/goggles.png',
  './assets/stickers/goldmedal.png',
  './assets/stickers/goose.png',
  './assets/stickers/gorilla.png',
  './assets/stickers/gradcap.png',
  './assets/stickers/grapes.png',
  './assets/stickers/greenapple.png',
  './assets/stickers/greenheart.png',
  './assets/stickers/guidedog.png',
  './assets/stickers/guitar.png',
  './assets/stickers/hamburger.png',
  './assets/stickers/handbag.png',
  './assets/stickers/handfan.png',
  './assets/stickers/hatchingchick.png',
  './assets/stickers/headphone.png',
  './assets/stickers/hearnoevil.png',
  './assets/stickers/heartspin.png',
  './assets/stickers/hedgehog.png',
  './assets/stickers/helicopter.png',
  './assets/stickers/herb.png',
  './assets/stickers/highheel.png',
  './assets/stickers/hikingboot.png',
  './assets/stickers/hippo.png',
  './assets/stickers/honeybee.png',
  './assets/stickers/honeypot.png',
  './assets/stickers/horse.png',
  './assets/stickers/hotday.png',
  './assets/stickers/hotdog.png',
  './assets/stickers/hourglass.png',
  './assets/stickers/housecat.png',
  './assets/stickers/hundred.png',
  './assets/stickers/hut.png',
  './assets/stickers/hyacinth.png',
  './assets/stickers/ice.png',
  './assets/stickers/icehockey.png',
  './assets/stickers/iceskate.png',
  './assets/stickers/island.png',
  './assets/stickers/jackolantern.png',
  './assets/stickers/jar.png',
  './assets/stickers/jeans.png',
  './assets/stickers/jellyfish.png',
  './assets/stickers/jeongol.png',
  './assets/stickers/jinglebell.png',
  './assets/stickers/joker.png',
  './assets/stickers/joystick.png',
  './assets/stickers/juicebox.png',
  './assets/stickers/kangaroo.png',
  './assets/stickers/kickscooter.png',
  './assets/stickers/kite.png',
  './assets/stickers/kiwi.png',
  './assets/stickers/koala.png',
  './assets/stickers/ladybug.png',
  './assets/stickers/lantern.png',
  './assets/stickers/lemon.png',
  './assets/stickers/leopard.png',
  './assets/stickers/lightbulb.png',
  './assets/stickers/lightning.png',
  './assets/stickers/lime.png',
  './assets/stickers/lion.png',
  './assets/stickers/lipstick.png',
  './assets/stickers/lizard.png',
  './assets/stickers/llama.png',
  './assets/stickers/lobster.png',
  './assets/stickers/locomotive.png',
  './assets/stickers/log.png',
  './assets/stickers/lotion.png',
  './assets/stickers/lotus.png',
  './assets/stickers/loveletter.png',
  './assets/stickers/luckypouch.png',
  './assets/stickers/luggage.png',
  './assets/stickers/magicwand.png',
  './assets/stickers/magnet.png',
  './assets/stickers/magnifier.png',
  './assets/stickers/mammoth.png',
  './assets/stickers/mango.png',
  './assets/stickers/maple.png',
  './assets/stickers/maracas.png',
  './assets/stickers/masks.png',
  './assets/stickers/megaphone.png',
  './assets/stickers/melon.png',
  './assets/stickers/memo.png',
  './assets/stickers/meteor.png',
  './assets/stickers/metro.png',
  './assets/stickers/microphone.png',
  './assets/stickers/microscope.png',
  './assets/stickers/milkyway.png',
  './assets/stickers/minimart.png',
  './assets/stickers/minitram.png',
  './assets/stickers/mirror.png',
  './assets/stickers/mirrorball.png',
  './assets/stickers/mittens.png',
  './assets/stickers/monkey.png',
  './assets/stickers/moonsmile.png',
  './assets/stickers/moonviewing.png',
  './assets/stickers/moose.png',
  './assets/stickers/motorway.png',
  './assets/stickers/mountainrail.png',
  './assets/stickers/moviecamera.png',
  './assets/stickers/mrsclaus.png',
  './assets/stickers/mtsunrise.png',
  './assets/stickers/mugunghwa.png',
  './assets/stickers/mushroom.png',
  './assets/stickers/musicnote.png',
  './assets/stickers/musicnotes.png',
  './assets/stickers/myhouse.png',
  './assets/stickers/nailpolish.png',
  './assets/stickers/nametag.png',
  './assets/stickers/nationalpark.png',
  './assets/stickers/necktie.png',
  './assets/stickers/nest.png',
  './assets/stickers/nestingdolls.png',
  './assets/stickers/newcalendar.png',
  './assets/stickers/newletter.png',
  './assets/stickers/newnote.png',
  './assets/stickers/nightbridge.png',
  './assets/stickers/notebook.png',
  './assets/stickers/octopus.png',
  './assets/stickers/oden.png',
  './assets/stickers/oldkey.png',
  './assets/stickers/openbook.png',
  './assets/stickers/orangeheart.png',
  './assets/stickers/orangutan.png',
  './assets/stickers/otter.png',
  './assets/stickers/owl.png',
  './assets/stickers/ox.png',
  './assets/stickers/oyster.png',
  './assets/stickers/paintbrush.png',
  './assets/stickers/painting.png',
  './assets/stickers/palette.png',
  './assets/stickers/pancakes.png',
  './assets/stickers/panda.png',
  './assets/stickers/paperclip.png',
  './assets/stickers/parachute.png',
  './assets/stickers/parcel.png',
  './assets/stickers/parrot.png',
  './assets/stickers/partypopper.png',
  './assets/stickers/pawprints.png',
  './assets/stickers/peach.png',
  './assets/stickers/peacock.png',
  './assets/stickers/peanuts.png',
  './assets/stickers/peapod.png',
  './assets/stickers/pear.png',
  './assets/stickers/pen.png',
  './assets/stickers/pencil.png',
  './assets/stickers/penguin.png',
  './assets/stickers/phoenix.png',
  './assets/stickers/piano.png',
  './assets/stickers/picnicbasket.png',
  './assets/stickers/pie.png',
  './assets/stickers/pig.png',
  './assets/stickers/pigface.png',
  './assets/stickers/pinata.png',
  './assets/stickers/pineapple.png',
  './assets/stickers/pingpong.png',
  './assets/stickers/pinkheart.png',
  './assets/stickers/pizza.png',
  './assets/stickers/planet.png',
  './assets/stickers/planner.png',
  './assets/stickers/plate.png',
  './assets/stickers/polarbear.png',
  './assets/stickers/policecar.png',
  './assets/stickers/poodle.png',
  './assets/stickers/poolball.png',
  './assets/stickers/popcorn.png',
  './assets/stickers/postbox.png',
  './assets/stickers/potato.png',
  './assets/stickers/pottedplant.png',
  './assets/stickers/pretzel.png',
  './assets/stickers/puppy.png',
  './assets/stickers/purpleheart.png',
  './assets/stickers/pushpin.png',
  './assets/stickers/puzzle.png',
  './assets/stickers/raccoon.png',
  './assets/stickers/racingcar.png',
  './assets/stickers/radio.png',
  './assets/stickers/railcar.png',
  './assets/stickers/rainumbrella.png',
  './assets/stickers/ram.png',
  './assets/stickers/recorder.png',
  './assets/stickers/redbird.png',
  './assets/stickers/redenvelope.png',
  './assets/stickers/redheart.png',
  './assets/stickers/redpepper.png',
  './assets/stickers/reindeer.png',
  './assets/stickers/rhino.png',
  './assets/stickers/rice.png',
  './assets/stickers/riceball.png',
  './assets/stickers/ricecracker.png',
  './assets/stickers/ricesheaf.png',
  './assets/stickers/ringbuoy.png',
  './assets/stickers/roastchestnut.png',
  './assets/stickers/robot.png',
  './assets/stickers/rocket.png',
  './assets/stickers/rollercoaster.png',
  './assets/stickers/rollerskate.png',
  './assets/stickers/rooster.png',
  './assets/stickers/rose.png',
  './assets/stickers/rosette.png',
  './assets/stickers/rugby.png',
  './assets/stickers/ruler.png',
  './assets/stickers/sailboat.png',
  './assets/stickers/salad.png',
  './assets/stickers/salt.png',
  './assets/stickers/sandal.png',
  './assets/stickers/sandbucket.png',
  './assets/stickers/sandwich.png',
  './assets/stickers/santa.png',
  './assets/stickers/satellite.png',
  './assets/stickers/sauropod.png',
  './assets/stickers/saxophone.png',
  './assets/stickers/scarf.png',
  './assets/stickers/school.png',
  './assets/stickers/scissors.png',
  './assets/stickers/scooter.png',
  './assets/stickers/scroll.png',
  './assets/stickers/seal.png',
  './assets/stickers/seashell.png',
  './assets/stickers/seedling.png',
  './assets/stickers/seenoevil.png',
  './assets/stickers/shamrock.png',
  './assets/stickers/shark.png',
  './assets/stickers/shavedice.png',
  './assets/stickers/sheetmusic.png',
  './assets/stickers/shoppingbags.png',
  './assets/stickers/shorts.png',
  './assets/stickers/shrimp.png',
  './assets/stickers/sikhye.png',
  './assets/stickers/silentnight.png',
  './assets/stickers/silvermedal.png',
  './assets/stickers/skateboard.png',
  './assets/stickers/skis.png',
  './assets/stickers/skunk.png',
  './assets/stickers/skyheart.png',
  './assets/stickers/sled.png',
  './assets/stickers/slide.png',
  './assets/stickers/sloth.png',
  './assets/stickers/smallplane.png',
  './assets/stickers/snail.png',
  './assets/stickers/snake.png',
  './assets/stickers/sneakers.png',
  './assets/stickers/snorkel.png',
  './assets/stickers/snowcloud.png',
  './assets/stickers/snowflake.png',
  './assets/stickers/snowman.png',
  './assets/stickers/snowmountain.png',
  './assets/stickers/soap.png',
  './assets/stickers/soccer.png',
  './assets/stickers/sodacup.png',
  './assets/stickers/softcone.png',
  './assets/stickers/spaghetti.png',
  './assets/stickers/sparkler.png',
  './assets/stickers/speaknoevil.png',
  './assets/stickers/speedboat.png',
  './assets/stickers/spoon.png',
  './assets/stickers/sportsday.png',
  './assets/stickers/sportshirt.png',
  './assets/stickers/springrain.png',
  './assets/stickers/springwind.png',
  './assets/stickers/squid.png',
  './assets/stickers/stadium.png',
  './assets/stickers/station.png',
  './assets/stickers/stethoscope.png',
  './assets/stickers/stew.png',
  './assets/stickers/stocking.png',
  './assets/stickers/stopwatch.png',
  './assets/stickers/strawberry.png',
  './assets/stickers/sunflower.png',
  './assets/stickers/sunglasses.png',
  './assets/stickers/sunhat.png',
  './assets/stickers/sunnycloud.png',
  './assets/stickers/sunrise.png',
  './assets/stickers/sunset.png',
  './assets/stickers/sushi.png',
  './assets/stickers/swan.png',
  './assets/stickers/sweetpotato.png',
  './assets/stickers/swimsuit.png',
  './assets/stickers/taco.png',
  './assets/stickers/tangerine.png',
  './assets/stickers/target.png',
  './assets/stickers/taxi.png',
  './assets/stickers/teacup.png',
  './assets/stickers/teapot.png',
  './assets/stickers/teddy.png',
  './assets/stickers/telephone.png',
  './assets/stickers/telescope.png',
  './assets/stickers/tennis.png',
  './assets/stickers/tent.png',
  './assets/stickers/testtube.png',
  './assets/stickers/thread.png',
  './assets/stickers/thundercloud.png',
  './assets/stickers/ticket.png',
  './assets/stickers/tickets.png',
  './assets/stickers/tiger.png',
  './assets/stickers/tigerface.png',
  './assets/stickers/tomato.png',
  './assets/stickers/toothbrush.png',
  './assets/stickers/tophat.png',
  './assets/stickers/tractor.png',
  './assets/stickers/trafficlight.png',
  './assets/stickers/train.png',
  './assets/stickers/trainseat.png',
  './assets/stickers/tram.png',
  './assets/stickers/trex.png',
  './assets/stickers/triruler.png',
  './assets/stickers/trophy.png',
  './assets/stickers/tropicalfish.png',
  './assets/stickers/truck.png',
  './assets/stickers/trumpet.png',
  './assets/stickers/tshirt.png',
  './assets/stickers/tteokguk.png',
  './assets/stickers/tulip.png',
  './assets/stickers/turkey.png',
  './assets/stickers/turtle.png',
  './assets/stickers/twohearts.png',
  './assets/stickers/typhoon.png',
  './assets/stickers/ufo.png',
  './assets/stickers/unicorn.png',
  './assets/stickers/videogame.png',
  './assets/stickers/violin.png',
  './assets/stickers/volcano.png',
  './assets/stickers/volleyball.png',
  './assets/stickers/waffle.png',
  './assets/stickers/watermelon.png',
  './assets/stickers/wave.png',
  './assets/stickers/whale.png',
  './assets/stickers/windchime.png',
  './assets/stickers/window.png',
  './assets/stickers/wing.png',
  './assets/stickers/wishtree.png',
  './assets/stickers/wolf.png',
  './assets/stickers/worldmap.png',
  './assets/stickers/xmashorn.png',
  './assets/stickers/xmastree.png',
  './assets/stickers/yakgwa.png',
  './assets/stickers/yarn.png',
  './assets/stickers/yellowheart.png',
  './assets/stickers/yoyo.png',
  './assets/stickers/zebra.png',
  // end of assets/stickers
];

// On a local dev server, prefer the network so edits show up immediately (cache = offline fallback).
const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);

// ---------------------------------------------------------------- install (review-albums)
// 1.1.0 precaches ~570 files. On a phone network a single failed request used to throw the whole
// update away (and the next attempt downloaded everything again, so a flaky connection might never
// finish). Now: a few requests at a time, each retried with backoff and a timeout, and pictures that
// an earlier, failed attempt of THIS version already stored are reused. Still all or nothing: the
// new version is complete before install succeeds, and only then can it activate.
const FETCH_CONCURRENCY = 6;          // about a browser's connections per host
const FETCH_RETRY_MS = [600, 2000, 5000]; // 1 try + 3 retries per file
const FETCH_TIMEOUT_MS = 20000;       // a stalled request is aborted and retried
const COMPLETE_MARK = './.sw-precache-complete'; // written last: this cache holds every PRECACHE file

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isPicture = (url) => /\.png$/.test(url);

async function fetchWithTimeout(request, ms) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
  try {
    return await fetch(request, ctrl ? { signal: ctrl.signal } : undefined);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function precacheOne(cache, url) {
  // Pictures never change under the same name; code is always fetched fresh for this version.
  if (isPicture(url) && await cache.match(url)) return;
  let lastErr = null;
  for (let attempt = 0; attempt <= FETCH_RETRY_MS.length; attempt++) {
    if (attempt) await sleep(FETCH_RETRY_MS[attempt - 1] * (0.75 + Math.random() * 0.5));
    try {
      const request = new Request(url, { cache: 'reload' });
      const res = await fetchWithTimeout(request, FETCH_TIMEOUT_MS);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await cache.put(request, res); // reads the whole body: a connection cut mid-way rejects here
      return;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('precache failed');
}

/** Every PRECACHE file into `cache`; → the URLs that still failed after their retries. */
async function precacheAll(cache) {
  const failed = [];
  let next = 0;
  const worker = async () => {
    while (next < PRECACHE.length) {
      const url = PRECACHE[next++];
      try { await precacheOne(cache, url); } catch (err) { failed.push(url); }
    }
  };
  await Promise.all(Array.from({ length: FETCH_CONCURRENCY }, worker));
  return failed;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // All or nothing: if ANY shell file cannot be fetched (after its retries), the install fails
    // and the current (complete) version keeps serving; the page asks for the update again later
    // (app.js: reg.update() whenever the app comes back to the screen).
    const existed = await caches.has(SHELL_CACHE);
    const cache = await caches.open(SHELL_CACHE);
    // A complete cache of this VERSION may be the one the running worker serves from: never touch it
    // on failure. A partial one (an earlier failed attempt) keeps only its pictures for the next try.
    const complete = existed && !!(await cache.match(COMPLETE_MARK));
    const failed = await precacheAll(cache);
    if (failed.length) {
      console.warn('[sw] precache failed, keeping the current version:', failed);
      if (!complete) {
        try {
          for (const req of await cache.keys()) if (!isPicture(req.url)) await cache.delete(req);
        } catch { /* best effort */ }
      }
      throw new Error(`precache failed: ${failed.join(', ')}`);
    }
    await cache.put(COMPLETE_MARK, new Response(VERSION));
    // Best effort: keep the Google Fonts stylesheet for offline use (font files are cached on demand).
    try {
      const fontCache = await caches.open(FONT_CACHE);
      const res = await fetchWithTimeout(new Request(FONT_CSS, { mode: 'cors', credentials: 'omit' }), 8000);
      if (res.ok) await fontCache.put(FONT_CSS, res);
    } catch { /* offline during install: fine */ }
    // No skipWaiting() here: the page shows "새 버전이 있어요" and asks us (SKIP_WAITING).
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Reached only after a complete install. Old caches go, then every open window is claimed; each
  // window reloads on 'controllerchange' (js/app.js), so no window mixes old and new code.
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n.startsWith('minitong-') && !KEEP.includes(n))
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

function isFontRequest(url) {
  return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
}

async function putIfOk(cacheName, request, response) {
  if (!response || !(response.ok || response.type === 'opaque')) return;
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
  } catch { /* quota or opaque issues: ignore */ }
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(FONT_CACHE);
  const cached = await cache.match(event.request, { ignoreVary: true });
  const network = fetch(event.request).then((res) => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(event.request, res.clone()).catch(() => {});
    return res;
  }).catch(() => null);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  if (res) return res;
  // Offline and never cached: an empty stylesheet keeps the console clean; system fonts are used.
  if (new URL(event.request.url).hostname === 'fonts.googleapis.com') {
    return new Response('', { status: 200, headers: { 'Content-Type': 'text/css' } });
  }
  return new Response('', { status: 504, statusText: 'offline' });
}

async function shellFallback(request) {
  if (request.mode === 'navigate') {
    const cache = await caches.open(SHELL_CACHE);
    return (await cache.match('./index.html')) || (await cache.match('./'));
  }
  return null;
}

async function cacheFirst(event) {
  const { request } = event;
  const cached = await caches.match(request, { ignoreSearch: request.mode === 'navigate' });
  if (cached) return cached;
  try {
    const res = await fetch(request);
    if (res && res.ok && res.type === 'basic') event.waitUntil(putIfOk(SHELL_CACHE, request, res.clone()));
    return res;
  } catch (err) {
    const fb = await shellFallback(request);
    if (fb) return fb;
    throw err;
  }
}

async function networkFirst(event) {
  const { request } = event;
  try {
    const res = await fetch(request);
    if (res && res.ok && res.type === 'basic') event.waitUntil(putIfOk(SHELL_CACHE, request, res.clone()));
    return res;
  } catch (err) {
    const cached = await caches.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (cached) return cached;
    const fb = await shellFallback(request);
    if (fb) return fb;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return; // never touch non-GET
  let url;
  try { url = new URL(request.url); } catch { return; }
  if (isFontRequest(url)) {
    event.respondWith(staleWhileRevalidate(event));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (request.headers.has('range')) return;
  event.respondWith(IS_LOCAL ? networkFirst(event) : cacheFirst(event));
});
