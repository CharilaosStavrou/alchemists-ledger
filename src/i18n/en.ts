/**
 * Every word the player can read. To add Greek, copy this file to `el.ts`,
 * translate the values, and register it in `index.ts`. TypeScript will point
 * out anything that is missing. Uncial Antiqua has no Greek letters, so Greek will
 * also need a second typeface.
 */

import type { ExtraId, FirstPotionId, Grade, IngredientId, PotionId, TaughtId } from '../data/balance'
import type { DayPart } from '../sim/day'
import type { GrindWord } from '../sim/mortar'
import type { ProportionReason, PurityReason, StrengthReason } from '../sim/scoring'
import type { Weather } from '../sim/weather'
import type { Notice } from '../state/game'
import type { HintId } from '../state/guide'
import type { GlassId, PersonId, RankId, RewardId, ThingId } from '../data/trade'
import type { SpotId, StationId } from '../world/layout'
import type { LinesOf, VillagerId } from '../world/square/words'
import type { Edge } from '../world/square/walk'
import { clothes } from './clothes'
import { darkGlass, letters, manners, masterpieces, whims, wishes } from './letters'
import { rowan, tobias } from './east'
import { elsa, marta } from './village'

type PerPotion = Record<PotionId, string>
const same = (text: string): PerPotion => ({ feverDraught: text, fieldTonic: text, rustRemover: text, comfreyBalm: text, sleepCordial: text, ironGallInk: text })

/** "3 handfuls", "1 handful" */
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'] as const
/** Hours in words, to the half hour: "two hours", "an hour and a half", "three and a half hours". */
const hours = (n: number): string => {
  // To the half hour first: the difference of two clocks is never quite a round number.
  const near = Math.round(n * 2) / 2
  const [whole, half] = [Math.floor(near), near % 1 > 0]
  if (whole === 1) return half ? 'an hour and a half' : 'an hour'
  return `${NUMBERS[whole]}${half ? ' and a half' : ''} hours`
}
/** The clock in words, to the half hour: "half past nine in the morning", "noon". */
const oclock = (hour: number): string => {
  const at = (Math.round(hour * 2) / 2) % 24
  if (at === 0) return 'midnight'
  if (at === 12) return 'noon'
  const said = `${at % 1 ? 'half past ' : ''}${NUMBERS[Math.floor(at) % 12 || 12]}`
  return `${said} ${at < 4.5 || at >= 21.5 ? 'at night' : at < 12 ? 'in the morning' : at < 17.5 ? 'in the afternoon' : 'in the evening'}`
}
const upper = (s: string): string => s[0]!.toUpperCase() + s.slice(1)

const measureOf = {
  willowBark: (n: number) => count(n, 'handful', 'handfuls'),
  woodAsh: (n: number) => count(n, 'scoop', 'scoops'),
  vinegar: (n: number) => count(n, 'jug', 'jugs'),
  comfreyRoot: (n: number) => count(n, 'handful', 'handfuls'),
  chamomile: (n: number) => count(n, 'handful', 'handfuls'),
  oakGalls: (n: number) => count(n, 'handful', 'handfuls'),
  beeswax: (n: number) => count(n, 'cake', 'cakes'),
  valerian: (n: number) => count(n, 'root', 'roots'),
  honey: (n: number) => count(n, 'spoon', 'spoons'),
  ironVitriol: (n: number) => count(n, 'pinch', 'pinches'),
  gum: (n: number) => count(n, 'lump', 'lumps'),
} satisfies Record<IngredientId | ExtraId, (n: number) => string>

export const en = {
  title: "The Alchemist's Ledger",
  titleLines: ['The', "Alchemist's", 'Ledger'],
  language: 'en',

  menu: {
    newGame: 'New game',
    continue: 'Continue',
    settings: 'Settings',
    loading: 'Lighting the candles',
    loadingSquare: 'The mist lifts from the square',
    confirmTitle: 'Start a new Ledger?',
    confirmText: 'Your saved game will be written over. This cannot be undone.',
    confirmYes: 'Start again',
    confirmNo: 'Keep my game',
    failed: 'The workshop could not be loaded. Check your connection, then reload the page. Your saved game is safe.',
    noWebgl: 'This game needs 3D graphics (WebGL 2), and this browser has them turned off or does not support them. Try another browser, or turn on hardware acceleration in the settings.',
  },

  intro: {
    lines: [
      'The old alchemist has gone travelling. They left you the workshop, the key, and this Ledger.',
      'The villagers will write to you with their troubles. Brew with care: heat, time, grind and measure decide everything.',
      'Three letters are already waiting on the desk.',
    ],
    next: 'Turn the page',
    begin: 'Begin',
    skip: 'Skip',
  },

  ingredients: {
    willowBark: { name: 'Willow bark', about: 'Dry strips, bitter to the tongue.', measure: measureOf.willowBark },
    woodAsh: { name: 'Wood ash', about: 'Grey ash with lumps of charcoal.', measure: measureOf.woodAsh },
    vinegar: { name: 'Vinegar', about: 'Sour and brown, full of sediment.', measure: measureOf.vinegar },
    comfreyRoot: { name: 'Comfrey root', about: 'Black outside, white and slippery within.', measure: measureOf.comfreyRoot },
    chamomile: { name: 'Chamomile', about: 'Small dry flowers that smell of apples.', measure: measureOf.chamomile },
    oakGalls: { name: 'Oak galls', about: 'Hard little balls. No two baskets are equally strong.', measure: measureOf.oakGalls },
    beeswax: { name: 'Beeswax', about: 'Yellow cakes, with a smell of summer.', measure: measureOf.beeswax },
    valerian: { name: 'Valerian', about: 'A root that only cats find lovely.', measure: measureOf.valerian },
    honey: { name: 'Honey', about: 'From the hives behind the inn.', measure: measureOf.honey },
    ironVitriol: { name: 'Iron vitriol', about: 'Green crystals. They turn galls black.', measure: measureOf.ironVitriol },
    gum: { name: 'Cherry gum', about: 'Clear lumps. They make ink hold on to the page.', measure: measureOf.gum },
  } satisfies Record<IngredientId | ExtraId, { name: string; about: string; measure: (n: number) => string }>,

  water: (n: number) => count(n, 'ladle', 'ladles') + ' of water',

  potions: {
    feverDraught: {
      name: 'Fever Draught',
      use: 'Cools a hot forehead by morning.',
      steps: [
        'Grind the bark fine, like flour. Stop before it turns to dust.',
        'Build a good fire, then take wood away as it warms.',
        'Hold a gentle simmer. If it boils, it spoils.',
      ],
      ready: 'Ready when it is the colour of dark honey.',
      short: ['Grind it fine', 'Gentle simmer', 'Never let it boil'],
    },
    fieldTonic: {
      name: 'Field Tonic',
      use: 'Feeds tired soil and pale crops.',
      steps: [
        'Crush the ash only a little. Leave it coarse, like gravel.',
        'Feed the fire well. This one wants a strong, rolling boil.',
        'Keep it boiling. Leave the bellows alone once it does, or it scorches.',
      ],
      ready: 'Ready when it is the green of an old bottle.',
      short: ['Crush it coarse', 'Strong rolling boil', 'Do not scorch it'],
    },
    rustRemover: {
      name: 'Rust Remover',
      use: 'Lifts rust from iron without harming it.',
      steps: [
        'Do not grind anything. Pour the vinegar into the alembic.',
        'Warm it with a strong flame, then turn the flame low.',
        'Let it fall drop by drop, and pour cold water over the copper head. A running stream carries the dirt over.',
      ],
      ready: 'Stop when the flask is about two thirds full. The dregs come last.',
      short: ['Drop by drop', 'Cool the copper', 'Stop before the dregs'],
    },
    comfreyBalm: {
      name: 'Comfrey Balm',
      use: 'Mends cracked hands and sore knees.',
      steps: [
        'Crush the root coarse, and draw it out in hot water, well below the boil.',
        'Drop in the wax and let it melt. Do not hurry it: too hot, and both are spoiled.',
        'Then let it cool over a last small log, and stir while it sets. Left in peace, or cooled too fast, it turns grainy.',
      ],
      ready: 'Ready when it is pale, smooth and firm. If there are lumps in it, warm it up and begin again with the stirring.',
      short: ['Melt it gently', 'Cool it slowly', 'Stir while it sets'],
    },
    sleepCordial: {
      name: 'Sleep Cordial',
      use: 'A quiet night, and no dreams about work.',
      steps: [
        'Leave the flowers whole. Add the valerian and the honey, and put the lid on.',
        'Keep it hot, but below a simmer. The scent is what brings sleep, and it leaves with the steam. Boiling ruins it.',
        'Let it stand in the settling jar until it is clear. Then pour off the clear part, slowly, and more slowly toward the end.',
      ],
      ready: 'Ready when it is as clear and golden as late sun.',
      short: ['Lid on, below a simmer', 'Let it settle', 'Pour off the clear part'],
    },
    ironGallInk: {
      name: 'Iron Gall Ink',
      use: 'Black, and it outlives whoever writes with it.',
      steps: [
        'Crush the galls to the size of peas, and draw them out at a good simmer.',
        'Then add iron, a pinch at a time, and wait until each one has turned the colour. How many it takes, only your eyes can tell.',
        'Stop at deep black. More iron makes it brown and harsh. A lump of gum holds it together.',
      ],
      ready: 'Ready when it is as black as a cellar at night.',
      short: ['Simmer the galls', 'Iron, pinch by pinch', 'Stop at deep black'],
    },
  } satisfies Record<PotionId, { name: string; use: string; steps: string[]; ready: string; short: string[] }>,

  requests: {
    feverDraught: {
      from: 'Marta',
      role: 'innkeeper',
      letter:
        'A carter came in last night, shaking and hot as an oven. He sleeps by my kitchen fire now. The old alchemist used to make a Fever Draught from willow bark. Could you? He has a long road home and three children at the end of it.',
    },
    fieldTonic: {
      from: 'Elsa',
      role: 'herbalist',
      letter:
        'My herb beds have gone pale. The soil is tired, and so am I. A Field Tonic boiled from good wood ash would wake them up before the frost. Send me a flask and I will save you the first sage of spring.',
    },
    rustRemover: {
      from: 'Bram',
      role: 'blacksmith',
      letter:
        'The roof leaked on my best tools. They are red with rust and I am red with shame. I need Rust Remover, the clean kind, distilled slow from vinegar. Cloudy stuff only makes it worse. I will owe you one.',
    },
  } satisfies Record<FirstPotionId, { from: string; role: string; letter: string }>,

  replies: {
    feverDraught: {
      poor: 'He drank it, made a face, and is still burning. I do not think it did much. Would you try once more?',
      fair: 'The fever came down a little. He managed some soup. It will do, and thank you.',
      good: 'He slept through the night and asked for breakfast. That is a good sign in any man.',
      fine: 'By morning his forehead was cool. He is packing his cart and whistling. The whole inn thanks you.',
      masterful: 'I have never seen a fever leave so fast. He kissed my hand, the cook and the horse. You have a gift.',
    },
    fieldTonic: {
      poor: 'I gave it to one corner first, luckily. Nothing woke up. Could you boil me another?',
      fair: 'A little green is showing at the edges. Not a miracle, but the beds are breathing again.',
      good: 'The thyme stood up straight in two days. Good, honest tonic.',
      fine: 'You should see the beds. Even the parsley looks proud of itself. Thank you.',
      masterful: 'Everything is growing at once. I had to tell the mint to calm down. This is wonderful work.',
    },
    rustRemover: {
      poor: 'It left brown streaks and the rust is laughing at me. Can you make a cleaner one?',
      fair: 'Took some scrubbing, but the rust came off. My arms ache. My tools live.',
      good: 'The hammer heads are clean. I can read my own mark on them again.',
      fine: 'Wiped it on, wiped it off, and there was bright iron. Clear as spring water, that stuff.',
      masterful: 'I could shave in the shine on this anvil. I will not, but I could. Best I have ever used.',
    },
  } satisfies Record<FirstPotionId, Record<Grade, string>>,

  replyExtra: 'You did not have to send another. It went on the good shelf, next to the first.',
  replyFulfilled: 'Request fulfilled',
  replyOpen: 'The request is still open. You can brew it again.',
  replyClose: 'Put the letter away',

  grades: { poor: 'Poor', fair: 'Fair', good: 'Good', fine: 'Fine', masterful: 'Masterful' } satisfies Record<Grade, string>,

  stations: {
    desk: { name: 'Desk', prompt: 'Read the Ledger' },
    shelf: { name: 'Ingredient shelf', prompt: 'Choose an ingredient' },
    mortar: { name: 'Mortar', prompt: 'Use the mortar' },
    cauldron: { name: 'Cauldron', prompt: 'Tend the cauldron' },
    alembic: { name: 'Alembic', prompt: 'Use the alembic' },
    bottling: { name: 'Bottling table', prompt: 'Bottle a brew' },
    delivery: { name: 'Delivery box', prompt: 'Send a potion' },
    fireside: { name: 'Stool by the fire', prompt: 'Sit by the fire' },
    table: { name: 'Table at the inn', prompt: 'Sit down at the table' },
    pegs: { name: 'Pegs by the door', prompt: 'Change clothes' },
  } satisfies Record<StationId, { name: string; prompt: string }>,

  /** The door, from inside and from outside, and the people. */
  spots: {
    door: 'Go outside',
    home: 'Go inside',
    bram: 'Talk to Bram',
    elsa: 'Talk to Elsa',
    marta: 'Talk to Marta',
    tobias: 'Talk to Tobias',
    rowan: 'Talk to Rowan',
  } satisfies Record<SpotId, string>,

  notices: {
    brewLeft: 'You lifted the pot off the fire and turned the flame down. Your brew waits for you, just as you left it.',
    brewBack: 'Your brew is just as you left it. The fire and the flame are on again.',
    doorStuck: 'The door sticks a little. Give it a moment, and try again.',
    oneMore: 'It lies in the strongbox. One more bottle, and the boy can take them.',
    twoMore: 'It lies in the strongbox. Two more bottles, and the boy can take them.',
    bramMore: 'Bram has put it on his shelf, right at the front. He is counting on the rest.',
    elsaMore: 'Elsa has stood it among the herbs, so that it has company until the rest comes.',
    tobiasMore: 'Tobias has set it down very carefully. He is standing beside it, with both hands round it, in case it falls.',
    rowanMore: 'Rowan has put it with the buttons, by size. She is waiting for the rest.',
    martaMore: 'Marta has put it behind the bar, where nobody drinks it by mistake. She is looking forward to the rest.',
    chapel: 'The chapel sends its thanks. Tonight somebody will sleep better, and will not know why.',
    workWaits: 'It lies on the table of the judges, under a cloth. They have promised not to look before everything is there.',
    ready: 'You have learned enough for the next rank. In the morning the village will ask you for a masterpiece.',
    gifts: clothes.gifts,
    clothesStuck: clothes.stuck,
  } satisfies Record<Notice, string>,
  /** Said at the door while something is brewing. */
  brewAtDoor: 'You can go. Nothing burns while you are out: your brew will wait for you.',

  /** Where the way ends. */
  edges: {
    paving: 'The square is getting new stones. The paviours will be back when the inn runs dry.',
    cloth: 'Rowan\'s cloth hangs across the street, and it is still wet. Whoever walks through it goes home blue.',
    wool: 'The vat, the wool, and a hurdle against the goats. There is no way through here.',
    wood: 'Wood for the furnace, stacked up to Elsa\'s wall. It will be gone in a week, and then there will be more.',
    gate: 'The road goes down into the valley. The gate is shut, so that the sheep stay there.',
    cart: 'A hay cart lost its wheel in the lane. Nobody gets past it today.',
    wall: 'Behind the wall it goes down steeply. The village below looks small from here.',
  } satisfies Record<Edge, string>,

  talk: {
    next: 'Go on',
    end: 'Farewell',
    leave: 'Leave',
    counter: { bram: 'See the counter', elsa: 'Look at the table', marta: 'Honey and wax', tobias: 'Look at the glass', rowan: 'Try something on' } satisfies Record<VillagerId, string>,
    give: 'Give the bottle',
    back: 'Back to the talk',
  },

  clothes,
  darkGlass,

  /** What Bram says, and when, is decided in src/world/square/bram/words.ts. */
  bram: {
    first: 'So you are the new alchemist. I am Bram. If it is iron, I made it. If it squeaks, I made it long ago.',
    firstMore: 'The old one used to come out of that door with mushrooms in his hat. You look more careful. Or you have no hat for it.',

    dawn: 'Up before the cock? Good. That bird is overpaid.',
    dawnKnee: 'Morning. The iron is still asleep, and so is my left knee.',
    day: 'Mind the sparks. They like new clothes.',
    daySpot: 'Good day to you. Stand right there. It is the one spot where nothing falls down.',
    evening: 'Sit, if you like. The bench holds two, as long as neither of us breathes in.',
    eveningPeace: 'I hit things all day, and in the evening I am a peaceful man. That is the whole secret.',
    dusk: 'Soon I let the boards down. Iron does not run away, but spoons do.',
    duskSpoons: 'Late for a walk. The only ones out now are cats, thieves and alchemists.',

    rain: 'Rain on a hot anvil. Best music there is, and nobody passes a hat round.',
    rainRoof: 'The roof is holding. I looked at it sternly this morning.',
    storm: 'I am not going out in that with a hammer in my hand. I know what the sky thinks of iron.',
    stormHammer: 'Hear that? Somebody up there strikes harder than I do. Poor rhythm, though.',
    wind: 'This wind blows my fire for nothing. I only wish it would ask from which side.',
    mist: 'Thick enough to put a shoe on it. Something came through before. A cart, or a very large sheep.',
    cloudy: 'Grey sky, good light. In the sun I cannot tell if the iron is hot or only proud.',
    clear: 'Fine weather, they tell me. I hear a lot about it, in here.',
    wet: 'Careful on the wet stones. Brother Aldous went past this morning, faster than he meant to.',

    rustWaits: 'My good tools are still red with rust. I told them that help is coming. They do not believe me.',
    rustPatience: 'Vinegar and patience, that is what takes off rust, they say. I have vinegar.',
    rustCarried: 'Is that bottle for me? Then give it here. It saves the boy a walk, and he has already complained about the stones.',
    rustPoor: 'That first bottle took off the rust, the handle, and a bit of the bench. Try again. I have more bench.',
    rustFair: 'Your Rust Remover did the work, and my arms did the rest. Between us we are one good bottle.',
    rustGood: 'The hammers are clean. I read my own mark on them and thought: who was that careful young man?',
    rustFine: 'Clear as spring water, that bottle of yours. I nearly drank to your health. Then I read the label.',
    rustMasterful: 'I can see my face in the anvil now. After fifty years, that came as a shock.',
    rustHidden: 'I hid the last drops of your bottle behind the horseshoes. Do not tell Tobias. He would polish his windows with it.',

    fever: "Marta's carter was here for a new linchpin. He whistles again. He was easier to bear with the fever, but well done.",
    tonic: "Elsa's beds are so green now that she borrowed my big shears. Your doing, I hear.",
    allDone: 'Three letters, and three people who sleep better. The old one needed a week and a nap for that.',
    paving: "They have been laying those stones since spring. The stones are ready. The men are at Marta's.",
    cart: 'That cart in the lane? The wheel is there, the tyre is not, and the farmer is in no hurry. The cow sees it differently.',
    roof: 'I mend everything in this village except my own roof. Ask anybody. Ask my tools.',
    well: 'Good water in that well. It has taken three of my buckets, and never said thank you.',
    cat: 'Is that your cat? It came in once and sat down on the warm anvil, like a duke. I worked on the floor that day.',
    luck: 'A horseshoe over the door brings luck. The other way up, it lets the luck out again. I sell both kinds.',
    bell: 'When the bell rings six, I put the hammer down. The church calls it prayer. I call it supper.',

    counter: 'I have put something on the counter that you could use. Look at it by daylight. I sell nothing that I would not lift myself.',
    counterWaits: 'It is still lying there, the thing on the counter. I have dusted it. I do not dust for everybody.',
    hat: 'So that is the hat. Now you look like somebody who gives the wrong advice on purpose. It suits you.',
    hatBrim: 'A Journeyman, then. In my day we got a kick and a sausage. The hat is better. The sausage was good, though.',

    bye: 'Off with you now. The iron gets cold when I talk.',
    byeNews: 'Come by again. Bring news, or at least a bucket of water.',
    byeEvening: 'Good night, then. Mind the step at your door. I did not make it.',
    byeStorm: 'If you must go, run between the drops. It works for thin people.',
  } satisfies Record<LinesOf<'bram'>, string>,
  elsa,
  marta,
  tobias,
  rowan,

  hints: {
    readRequests: same('Three letters are waiting on the desk. Go and read them.'),
    takeIngredient: {
      feverDraught: 'Marta needs a Fever Draught. Take 3 handfuls of willow bark from the shelf.',
      fieldTonic: 'Elsa needs a Field Tonic. Take 4 scoops of wood ash from the shelf.',
      rustRemover: 'Bram needs Rust Remover. Take 4 jugs of vinegar from the shelf.',
      comfreyBalm: 'Take 3 handfuls of comfrey root from the shelf.',
      sleepCordial: 'Take 3 handfuls of chamomile from the shelf.',
      ironGallInk: 'Take 3 handfuls of oak galls from the shelf.',
    },
    goGrind: {
      feverDraught: 'Whole bark gives up its goodness slowly. Grind it at the mortar first.',
      fieldTonic: 'Crush the lumps in the mortar, just a little.',
      rustRemover: 'Vinegar needs no grinding.',
      comfreyBalm: 'Crush the root in the mortar, but leave it coarse.',
      sleepCordial: 'Leave the flowers whole. They go straight into the cauldron.',
      ironGallInk: 'Crush the galls in the mortar, to the size of peas.',
    },
    keepGrinding: {
      feverDraught: 'Keep the pestle turning until the bark looks like flour.',
      fieldTonic: 'A few turns are enough. Leave it coarse.',
      rustRemover: 'Vinegar needs no grinding.',
      comfreyBalm: 'A few turns are enough. Leave it coarse.',
      sleepCordial: 'Flowers want to stay whole. Scoop them out.',
      ironGallInk: 'Keep going, until the pieces are as small as peas. Not to flour.',
    },
    groundEnough: same('That looks right. Scoop it out before it goes further.'),
    groundTooFine: same('That is very fine now. It will cloud the brew. You can still use it, or start with fresh.'),
    goCauldron: same('Take it to the cauldron over the hearth.'),
    addWater: { feverDraught: 'Add water: 4 ladles for 3 handfuls of bark.', fieldTonic: 'Add water: 3 ladles for 4 scoops of ash.', rustRemover: 'Add water.', comfreyBalm: 'Add water: 4 ladles for 3 handfuls of root.', sleepCordial: 'Add water: 4 ladles for 3 handfuls of flowers.', ironGallInk: 'Add water: 3 ladles for 3 handfuls of galls.' },
    lightFire: {
      feverDraught: 'Put logs on the fire. Three or four will warm it quickly.',
      fieldTonic: 'Put plenty of logs on the fire. This one has to boil.',
      rustRemover: 'Put logs on the fire.',
      comfreyBalm: 'Put two or three logs on the fire. It wants to be hot, and never to boil.',
      sleepCordial: 'Two logs are enough. Below a simmer, and it must not climb higher.',
      ironGallInk: 'Put three or four logs on the fire. Galls like a good simmer.',
    },
    tendPot: {
      feverDraught: 'Heat arrives late and leaves late. Take wood away before it boils, and hold a simmer.',
      fieldTonic: 'Keep it at a strong boil. Add a log when it slows down.',
      rustRemover: 'Watch the pot.',
      comfreyBalm: 'Hold this heat until the root has given everything and the wax has melted.',
      sleepCordial: 'Hold this heat, with the lid on. The thermometer tells you more than your eyes.',
      ironGallInk: 'Let it simmer until it is as brown as strong ale. Then the iron.',
    },
    potTooHot: {
      feverDraught: 'Too hot, it is spoiling! Take wood away, or add a ladle of cold water.',
      fieldTonic: 'Too fierce, it is scorching! Take a log away.',
      rustRemover: 'Too hot! Take wood away.',
      comfreyBalm: 'Too hot for wax and root! Take wood away.',
      sleepCordial: 'Too hot, the flowers are cooking! Take wood away, or add a ladle of cold water.',
      ironGallInk: 'Too fierce! Take a log away.',
    },
    potReady: same('The colour is right. Ladle it out before it turns bitter.'),
    potSpoiled: same('It has gone dark and bitter. Empty the pot and start again, or bottle it and see.'),
    goAlembic: same('Vinegar goes straight into the alembic, on the bench to the right of the hearth.'),
    stillWater: same('Add 1 ladle of water, so the still does not run dry.'),
    lightFlame: same('Light the flame. Start strong to warm it, then turn it down.'),
    tendStill: same('Drop by drop is perfect. Cold water over the copper head makes more drops of the steam. When it slows down again, pour once more.'),
    stillTooFast: same('It is running too fast and carrying dirt with it. Turn the flame down.'),
    stillReady: same('The flask is full enough. Collect it before the dregs come over.'),
    stillSpoiled: same('Too much dirt has come over. Empty the still and start again, with a lower flame.'),
    wrongVessel: {
      feverDraught: 'Bark gives little in an alembic. It wants the cauldron.',
      fieldTonic: 'Ash gives nothing in an alembic. It wants the cauldron.',
      rustRemover: 'A pot cannot clean vinegar. It wants the alembic.',
      comfreyBalm: 'Root gives nothing in an alembic. It wants the cauldron.',
      sleepCordial: 'Flowers do not belong in an alembic. They want the cauldron, and a lid.',
      ironGallInk: 'Galls give nothing in an alembic. They want the cauldron.',
    },
    addWax: same('Now the wax: 2 cakes for each bottle.'),
    meltWax: same('Wax melts slowly. Hold the heat until none of it swims on top.'),
    letItCool: same('Everything is drawn out and melted. Take wood away until one small log is left, and let it cool.'),
    stirNow: same('It begins to set. Stir, and do not stop until it is firm.'),
    tooFast: same('It cools too fast, and that makes grains. Put a log on, and keep stirring.'),
    balmReady: same('Smooth and firm. Ladle it out.'),
    addHerbs: same('Add 1 root of valerian and 2 spoons of honey for each bottle.'),
    lidOn: same('Put the lid on, or the scent leaves with the steam.'),
    cordialReady: same('The flowers have given all they have. Ladle it out, and carry it to the settling jar.'),
    toTheJar: same('It is cloudy with petals and dust. Pour it into the settling jar on the bottling table.'),
    letItSettle: same('Let it stand until it is clear above the sediment. You can do something else meanwhile.'),
    pourOff: same('Clear. Hold to tilt the jar, slowly, and stop before the sediment comes.'),
    addIron: same('Brown as ale. Now the iron: one pinch, and wait until it has turned the colour.'),
    waitForIron: same('Wait. The last pinch is still at work.'),
    inkReady: same('As black as it gets. Not one pinch more. If the gum is in it, ladle it out.'),
    addGum: same('A lump of gum for each bottle, or it runs off the page.'),
    tooMuchIron: same('That was too much iron, it is turning brown. More galls would have helped. Bottle it and see, or begin again.'),
    goBottle: same('Carry it to the bottling table, under the shelves of glass flasks.'),
    goDeliver: same('Put the bottle in the delivery box by the door.'),
    readOrders: same('New letters have come. They are on the desk.'),
    restForLetters: same('Everything is answered. New letters come in the morning. Until then, there is a stool by the fire.'),
  } satisfies Record<HintId, PerPotion>,

  day: { dawn: 'Dawn', day: 'Day', evening: 'Evening', dusk: 'Dusk', night: 'Night' } satisfies Record<DayPart, string>,
  sky: { clear: 'clear sky', cloudy: 'clouds', mist: 'mist', wind: 'strong wind', rain: 'rain', storm: 'a thunderstorm' } satisfies Record<Weather, string>,
  clock: (part: string, sky: string) => `${part}, ${sky}`,

  /** How long a brew takes on the clock, before and after. */
  time: {
    /** On the recipe, at the shelf before he begins, and with an order. */
    takes: (n: number) => `Takes about ${hours(n)}.`,
    until: (n: number, hour: number) => `About ${hours(n)}, until about ${oclock(hour)}.`,
    order: (one: number, n: number, batch: number) => (n === 1 ? `about ${hours(one)} of work` : `about ${hours(batch)} as one batch, ${hours(one * n)} one by one`),
    /** Only said when it matters: the wish of whoever ordered it, and the working day of Bram. */
    right: (who: string) => `Just the hour that ${who} asked for.`,
    bram: 'Bram will have put the hammer down.',
    /** When the bottle is filled. */
    gone: (n: number) => `${upper(hours(n))} have gone by.`,
    now: (hour: number) => `It is about ${oclock(hour)}.`,
    letters: 'A new morning has brought new letters.',
    waits: 'Your other brew has waited for you, just as it was.',
  },

  batch: {
    howMany: 'How many bottles?',
    of: (n: number) => (n === 1 ? 'one bottle' : `${NUMBERS[n]} bottles`),
    fills: (n: number) => `for ${NUMBERS[n]} bottles`,
    alike: (n: number) => `${upper(NUMBERS[n]!)} bottles, and one as good as the other.`,
    /** On the page of the recipe, once he may. */
    larger: {
      feverDraught: 'For two or three bottles at once, take more of everything alike. A full pot warms slowly and cools slowly, wants more wood, and its bottom spoils before the glass shows it.',
      fieldTonic: 'For two or three bottles at once, take more of everything alike. A full pot takes long to boil, wants more wood, and its bottom scorches before the glass shows it.',
      rustRemover: 'For two or three bottles at once, take more of everything alike. A full still wants a lower flame, and spits when it is hurried.',
      comfreyBalm: 'For two or three bottles at once, take more of everything alike. A full pot cools slowly, which is good, and is heavy to stir, which is not.',
      sleepCordial: 'For two or three bottles at once, take more of everything alike. A full pot goes on warming under its lid, and a full jar takes longer to clear.',
      ironGallInk: 'For two or three bottles at once, take more of everything alike, and give the iron more time to find its way.',
    } satisfies PerPotion,
    longer: (two: number, three: number) => `Two take about ${hours(two)}, three about ${hours(three)}.`,
  },

  hud: {
    openLedger: 'Ledger',
    openSettings: 'Settings',
    lookHint: 'Click the room to look around with the mouse. Move with W A S D or the arrows.',
    touchHint: 'Left thumb to walk. Drag on the right to look around.',
    handLabel: 'In your hands',
    use: 'Use',
    saveFailed: 'This browser is not letting the game save. You can still play, but progress will be lost when you close the page.',
  },

  hand: {
    ingredient: (measure: string, name: string) => `${measure} of ${name.toLowerCase()}`,
    ground: { whole: 'whole', coarse: 'coarse', medium: 'half ground', fine: 'finely ground', dust: 'ground to dust' } satisfies Record<GrindWord, string>,
    brew: (potion: string) => `A warm brew of ${potion}`,
    bottle: (potion: string, grade: string, n: number) => `${n > 1 ? `${n} bottles of ` : ''}${potion}, ${grade.toLowerCase()}`,
  },

  station: {
    back: 'Step back',
    recipe: 'From the Ledger',
    handsFull: 'Your hands are full.',
    putBack: 'Put it back',
    pourAway: 'Pour it away',

    shelf: {
      measures: 'How much?',
      less: 'Less',
      more: 'More',
      take: (what: string) => `Take ${what}`,
      /** What stands in a jar that he has filled himself, and in the three that never get empty. */
      there: (measure: string) => `${measure} left`,
      plenty: 'as much as I like',
    },

    mortar: {
      empty: 'The mortar is empty. Bring something from the shelf.',
      liquid: 'Vinegar is a liquid. There is nothing to grind.',
      pour: 'Tip it in',
      grind: 'Hold to grind',
      howTo: 'Hold the button, or drag the pestle around the bowl.',
      scoop: 'Scoop it out',
      grains: { whole: 'Whole', coarse: 'Coarse', medium: 'Medium', fine: 'Fine', dust: 'Dust' } satisfies Record<GrindWord, string>,
      grainLabel: 'How fine it is',
      lens: (side: 'before' | 'right' | 'past') => `Through the lens: ${{ before: 'not fine enough yet', right: 'just right', past: 'finer than it should be' }[side]}`,
    },

    cauldron: {
      water: 'Add water',
      charge: 'Tip in',
      addLog: 'Add log',
      removeLog: 'Remove log',
      bellows: 'Bellows',
      logs: 'Wood on the fire',
      take: 'Ladle out',
      empty: 'Empty pot',
      contents: (measure: string, name: string, water: string) => `${measure} of ${name.toLowerCase()}, ${water}`,
      onlyWater: (water: string) => water,
      waterMore: (n: number) => `Add ${n} ladles`,
      emptyPot: 'The pot is empty.',
      dry: 'Dry logs',
      damper: 'Damper',
      damp: 'The wood is damp from the rain. It catches slowly and smokes. Set logs by the hearth to dry.',
      dampNow: 'Damp wood on the fire. The bellows help it to catch.',
      drying: 'The logs by the hearth are still drying. A strong fire dries them faster.',
      dried: 'The logs by the hearth are dry. They go on the fire first.',
      windy: 'The wind pulls the fire up and down. Half-close the damper to steady it.',
      chain: 'The wind pulls at the fire. The chain beside the pot steadies it.',
      steadied: 'The damper is half closed. The wind hardly moves the fire now.',
      stir: 'Hold to stir',
      lidOn: 'Lid on',
      lidOff: 'Lift the lid',
      iron: (n: number) => (n === 1 ? 'A pinch of iron' : `${n} pinches of iron`),
      add: (what: string) => `Add ${what}`,
      with: (list: readonly string[]) => `, with ${list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]}`,
      /** What is missing, and who has it. */
      out: (what: string, who: string) => `There is no ${what.toLowerCase()} left in the house. ${who} sells it.`,
      covered: 'Under the lid',
    },

    alembic: {
      water: 'Add water',
      charge: 'Pour in',
      raise: 'Flame up',
      lower: 'Flame down',
      take: 'Collect flask',
      empty: 'Empty still',
      emptyStill: 'The still is empty.',
      cool: 'Cool the head',
    },

    thermometer: {
      label: 'Thermometer',
      pot: { cold: 'Cold', warm: 'Warm', simmer: 'Simmer', boil: 'Boil', fierce: 'Scorch' },
      still: { cold: 'Cold', warm: 'Warm', simmer: 'Dripping', boil: 'Running', fierce: 'Rushing' },
    },
    colour: { now: 'Now', wanted: 'Ready' },

    bottling: {
      empty: 'Nothing to bottle yet. Bring a brew from the cauldron or the alembic.',
      pour: 'Hold to pour',
      already: 'This one is corked and labelled. It is ready for the delivery box.',
      /** The settling jar. */
      toJar: 'Into the settling jar',
      cloudy: 'It is cloudy. In the settling jar it would get clear.',
      settling: 'It is settling. The clear part grows from the top.',
      settled: 'Clear above, sediment below.',
      tilt: 'Hold to tilt the jar',
      takeClear: 'Take the clear part',
      emptyJar: 'Pour the jar away',
      jar: 'The settling jar',
      which: 'Which bottle',
      plain: 'Plain bottles',
      free: 'free',
      left: (n: number) => (n === 1 ? 'one left' : `${n} left`),
      wantsDark: 'Somebody has asked for dark glass for this.',
      into: { plain: 'The plain bottles cost nothing.', clearGlass: 'Clear glass: every bottle pays a little more.', darkGlass: 'Dark glass: it pays where it has to stand in the light.' },
    },

    fireside: {
      invites: 'The fire is warm. Sit for a while, and let the hours go by.',
      embers: 'The embers are still warm. Sit for a while, and let the hours go by.',
      outside: 'Marta has wiped a place for you. Sit for a while, and let the square go by.',
      late: 'The day is nearly over. It is good to sit here all the same.',
      morning: 'Rest until morning',
      evening: 'Rest until evening',
      dusk: 'Rest until dusk',
      night: 'Rest until night',
      resting: 'The hours go by.',
      brewing: 'Something is still brewing. Finish it before you rest.',
      up: 'Get up',
    },

    delivery: {
      /** Once the letters come every morning. */
      forWho: (who: string) => `For ${who}`,
      forWork: 'For the masterpiece',
      forChapel: 'For the chapel',
      asked: (who: string, what: string, least: number, there: number) => `${who} asked for ${what}, ${least} or better.${there > 0 ? ` ${there === 1 ? 'One is' : 'Two are'} in the box already.` : ''}`,
      tooWeak: (who: string, least: number, quality: number) => `${who} asked for ${least} or better. This one is ${quality}.`,
      nobody: (potion: string) => `Nobody has asked for ${potion} today.`,
      chapel: 'The chapel takes it for those who cannot pay.',
      poor: 'It would help nobody. The shelf is a good place to pour it away.',
      work: (least: number) => `The judges are waiting for this one. They want ${least} or better.`,
      empty: 'Bring a bottled potion here, and it will find its way.',
      send: (name: string) => `Send it to ${name}`,
      wants: (from: string, potion: string) => `${from} asked for ${potion}.`,
    },
  },

  result: {
    title: (grade: string, potion: string) => `${grade} ${potion}`,
    outOf: 'out of 100',
    strength: 'Strength',
    purity: 'Purity',
    proportions: 'Proportions',
    keep: (n: number) => (n === 1 ? 'Keep the bottle' : 'Keep the bottles'),
    pourAway: 'Pour it away',
    best: 'Your best so far.',
    went: 'What went well',
    change: 'What to change',
    wrong: 'What went wrong',
    last: 'What the last points are missing',
    perfect: 'Nothing to change. Write this one down.',
  },

  notes: {
    strength: {
      right: () => 'It is strong. You gave it the time and heat it needed.',
      short: (i: IngredientId, weak: boolean) => `${weak ? 'It is weak.' : 'It could be stronger.'} ${i === 'vinegar' ? 'You stopped early. Let more of it drip over.' : i === 'chamomile' ? 'Give the flowers more time under the lid.' : 'Leave it on the fire a little longer, until the colour is full.'}`,
      cool: (i: IngredientId) => (i === 'woodAsh' ? 'It is weak. The pot never truly boiled, and ash needs a strong boil. Use more wood.' : 'It is weak. The pot stayed too cool. Use more wood, and hold it hotter.'),
      coarse: (i: IngredientId) => (i === 'woodAsh' ? 'It is weak. The lumps were whole. Crush them a little first.' : i === 'willowBark' ? 'It is weak. The pieces were too big. Grind the bark finer, like flour.' : i === 'oakGalls' ? 'It is weak. The galls were too big. Crush them to the size of peas.' : 'It is weak. The root was whole. Crush it a little first.'),
      vessel: (i: IngredientId) => (i === 'woodAsh' ? 'It is almost plain water. Ash does not rise with the steam. Boil it in the cauldron.' : i === 'willowBark' ? 'It is weak. Little of the bark rises with the steam. Simmer it in the cauldron.' : 'It is almost plain water. This belongs in the cauldron.'),
      solid: (_: IngredientId, weak: boolean) => (weak ? 'Most of the wax never melted. Hold the heat longer, until none of it swims on top.' : 'Some of the wax never melted. Hold the heat a little longer.'),
      scent: (_: IngredientId, weak: boolean) => (weak ? 'The scent has gone up the chimney. Put the lid on, and leave it on.' : 'Some of the scent got away. Put the lid on sooner.'),
      left: () => 'A good part of it is still in the jar. Pour off more of the clear part.',
      pale: (_: IngredientId, weak: boolean) => (weak ? 'It is pale. It wants more iron, pinch by pinch, until it is black.' : 'It could be blacker. One more pinch of iron, and patience.'),
    } as Record<StrengthReason, (i: IngredientId, weak: boolean) => string>,
    purity: {
      right: () => 'It is clean and clear.',
      hot: (i: IngredientId, bad: boolean) => (i === 'woodAsh' ? `${bad ? 'It scorched.' : 'It scorched a little.'} The boil was too fierce. Go easy on the bellows.` : `${bad ? 'It got too hot and spoiled.' : 'It got a little too hot.'} Take wood away earlier, because the pot keeps warming for a while.`),
      cloudy: (i: IngredientId, bad: boolean) => `${bad ? 'It is cloudy with dust.' : 'It is a little cloudy.'} ${i === 'woodAsh' ? 'The ash was too fine. Crush it less, and leave it coarse.' : i === 'chamomile' ? 'The flowers were ground, and such dust never sinks. Leave them whole.' : 'Stop grinding a little sooner.'}`,
      long: (_: IngredientId, bad: boolean) => (bad ? 'It turned bitter. It sat on the fire too long. Take it off once the colour is right.' : 'It is a little bitter. Take it off sooner, as soon as the colour is right.'),
      slow: (i: IngredientId, bad: boolean) => `It is ${bad ? 'bitter' : 'a little bitter'}, because it took so long to get strong. ${i === 'woodAsh' ? 'Bring it to the boil faster, with more wood.' : i === 'willowBark' ? 'Grind the bark finer, and heat it faster.' : 'Heat it faster in the beginning.'}`,
      rushed: (_: IngredientId, bad: boolean) => (bad ? 'It is dirty. The still ran too fast. Turn the flame down until it falls drop by drop.' : 'It is not quite clean. For a while it ran too fast. Drop by drop is fast enough.'),
      dregs: (_: IngredientId, bad: boolean) => (bad ? 'The dregs came over at the end. Collect the flask sooner.' : 'A few dregs came over at the end. Collect the flask a little sooner.'),
      vessel: () => 'All the sediment is still in it. A pot cannot clean vinegar. Use the alembic.',
      lumpy: (_: IngredientId, bad: boolean) => (bad ? 'It is full of grains. Stir while it sets, and let it cool slowly.' : 'There are a few grains in it. Stir steadily while it sets, with a small fire below.'),
      runny: (_: IngredientId, bad: boolean) => (bad ? 'It was still liquid, and went grainy in the bottle. Stir it until it is firm, and only then ladle it out.' : 'The last of it set in the bottle, unstirred. Wait until it is quite firm.'),
      froth: () => 'It is full of air. As long as it is hot and thin, leave the stick alone.',
      unsettled: () => 'Petals and dust float in it. Let it stand in the settling jar, and pour off the clear part.',
      stirredUp: (_: IngredientId, bad: boolean) => (bad ? 'The sediment came along. Wait until it is clear, and pour much more slowly.' : 'A little sediment came along. Let it stand longer, and pour more slowly toward the end.'),
      harsh: (_: IngredientId, bad: boolean) => (bad ? 'Far too much iron. It is brown, and it would eat the page. Stop as soon as it is black.' : 'A pinch of iron too many. It leans toward brown. Wait longer before you add the next.'),
      clots: (_: IngredientId, bad: boolean) => (bad ? 'It has clotted. The iron went in all at once. One pinch, and wait.' : 'There are small clots in it. Wait until each pinch has done its work.'),
    } as Record<PurityReason, (i: IngredientId, bad: boolean) => string>,
    proportions: {
      right: () => 'You measured well.',
      thin: (recipe: string) => `Too much water. The Ledger says ${recipe}.`,
      thick: (recipe: string) => `Too little water. The Ledger says ${recipe}.`,
      little: (recipe: string, of: string) => `Too little ${of}. The Ledger says ${recipe}.`,
      much: (recipe: string, of: string) => `Too much ${of}. The Ledger says ${recipe}.`,
    } as Record<ProportionReason, (recipe: string, of: string) => string>,
    /** For a part that is good, and not yet perfect. */
    nearly: {
      strength: {
        right: () => '',
        short: (i: IngredientId) => (i === 'vinegar' ? 'A few drops more, and it would be as strong as it gets.' : 'A few breaths longer, and it would be as strong as it gets.'),
        cool: () => 'A little more heat would have drawn out the rest.',
        coarse: () => 'A little finer, and it would have given up the rest.',
        vessel: () => 'It belongs in another vessel.',
        solid: () => 'The last crumbs of wax had not melted yet.',
        scent: () => 'A breath of the scent got away. The lid can go on from the beginning.',
        left: () => 'A few good drops stayed in the jar.',
        pale: () => 'It could be a shade blacker still.',
      } as Record<StrengthReason, (i: IngredientId) => string>,
      purity: {
        right: () => '',
        hot: () => 'For a moment it was a little too hot.',
        cloudy: () => 'There is a breath of dust in it. A turn or two less with the pestle.',
        long: () => 'A trace of bitterness. Take it off the moment it is strong.',
        slow: (i: IngredientId) => `A trace of bitterness. ${i === 'woodAsh' ? 'Bring it to the boil faster.' : 'Heat it faster, and then simmer it gently.'}`,
        rushed: () => 'For a moment it ran a little too fast.',
        dregs: () => 'The last few drops were too many.',
        vessel: () => 'It belongs in another vessel.',
        lumpy: () => 'Here and there a grain. It cooled a breath too fast, or the stick stood still.',
        runny: () => 'It was not quite firm yet when you ladled it out.',
        froth: () => 'There are bubbles in it. Begin to stir only when it sets.',
        unsettled: () => 'It could be clearer.',
        stirredUp: () => 'A thread of sediment came along. Pour more slowly toward the end.',
        harsh: () => 'The last pinch of iron was half a pinch too many.',
        clots: () => 'The iron went in a little too quickly.',
      } as Record<PurityReason, (i: IngredientId) => string>,
      proportions: {
        right: () => '',
        thin: (recipe: string) => `A little less water. The Ledger says ${recipe}.`,
        thick: (recipe: string) => `A little more water. The Ledger says ${recipe}.`,
        little: (recipe: string, of: string) => `A little more ${of}. The Ledger says ${recipe}.`,
        much: (recipe: string, of: string) => `A little less ${of}. The Ledger says ${recipe}.`,
      } as Record<ProportionReason, (recipe: string, of: string) => string>,
    },
  },

  ledger: {
    label: 'The Ledger',
    recipes: 'Recipes',
    requests: 'Requests',
    notes: 'Notes',
    purse: 'Purse',
    rank: 'Rank',
    close: 'Close the Ledger',
    of: (measure: string, name: string) => `${measure} of ${name.toLowerCase()}`,
    recipeMix: (measure: string, name: string, water: string, extras: readonly string[] = []) => `${measure} of ${name.toLowerCase()} to ${water}${extras.length > 0 ? `, with ${extras.length > 1 ? `${extras.slice(0, -1).join(', ')} and ${extras.at(-1)}` : extras[0]}` : ''}`,
    /** Below the page of a recipe that Elsa has taught. */
    learned: 'I learned this from Elsa.',
    /** Iron stands in no recipe as a number. */
    byEye: 'iron by eye',
    house: (n: number) => (n === 0 ? 'There is not enough of everything in the house.' : `In the house there is enough for ${NUMBERS[Math.min(n, 12)]} ${n === 1 ? 'bottle' : 'bottles'}.`),
    open: 'Waiting',
    fulfilled: 'Fulfilled',
    signed: (from: string, role: string) => `${from}, ${role}`,
    wants: (potion: string) => `Wants: ${potion}`,
    best: 'Best so far',
    neverBrewed: 'Not brewed yet.',
    brewed: (n: number) => (n === 1 ? 'Brewed once' : `Brewed ${n} times`),
    notesIntro: 'My own notes. The best I have managed, and room to do better.',
    previous: 'Previous page',
    next: 'Next page',
  },

  letters,
  manners,
  masterpieces,
  whims,
  wishes,

  people: {
    marta: { name: 'Marta', role: 'innkeeper' },
    elsa: { name: 'Elsa', role: 'herbalist' },
    bram: { name: 'Bram', role: 'blacksmith' },
    tobias: { name: 'Tobias', role: 'glassblower' },
    rowan: { name: 'Rowan', role: 'tailor' },
    aldous: { name: 'Brother Aldous', role: 'librarian' },
    lord: { name: 'Lord Percival', role: 'of Highmoor' },
  } satisfies Record<PersonId, { name: string; role: string }>,

  orders: {
    /** "Fever Draught", "2 bottles of Fever Draught" */
    what: (n: number, potion: string) => (n === 1 ? potion : `${n} bottles of ${potion}`),
    least: (least: number) => `${least} or better`,
    due: (days: number) => (days === 1 ? 'by tonight' : days === 2 ? 'by tomorrow' : `within ${days} days`),
    late: (days: number) => (days === 1 ? 'a day late' : `${days} days late`),
    dark: 'in dark glass, which pays more',
    price: (pennies: number, n: number) => (n === 1 ? `${pennies} pennies, more for fine work` : `${pennies} pennies each, more for fine work`),
    inBox: (there: number, wants: number) => `${there} of ${wants} in the strongbox`,
    choose: 'Do this one next',
    chosen: 'On my bench',
    decline: 'Write that I cannot',
    declineSure: 'Really? Then I write it',
    none: 'No letter is waiting.',
    morning: 'New ones come in the morning. The stool by the fire is a good place to wait for them.',
    /** Said at the shelf about the order on his bench. */
    bench: (who: string, what: string, least: number) => `For ${who}: ${what}, ${least} or better.`,
    work: 'A masterpiece',
    workBench: (what: string, least: number) => `For the masterpiece: ${what}, ${least} or better.`,
    workLeast: (least: number) => `each ${least} or better`,
    workTime: 'whenever you are ready',
    accepted: 'accepted',
    waits: 'with the judges',
    missing: 'still to come',
  },

  /** The bill below a letter of thanks. */
  bill: {
    pennies: (n: number) => (n === 1 ? '1 penny' : `${n} pennies`),
    silver: (n: number) => (n === 1 ? '1 silver penny' : `${n} silver pennies`),
    bottles: (n: number) => (n === 1 ? 'One bottle' : n === 2 ? 'Two bottles' : 'Three bottles'),
    better: 'For fine work',
    wish: 'At the right hour',
    glass: 'For the glass',
    late: 'Late',
    total: 'In all',
    quality: (list: readonly number[]) => `${list.join(' and ')} out of 100`,
    enclosed: (n: number) => (n === 1 ? 'A silver penny lies in the letter.' : `${n} silver pennies lie in the letter.`),
  },

  judges: {
    title: 'The judges have spoken',
    passed: 'accepted',
    again: 'once more',
  },

  purse: {
    title: 'My purse',
    intro: 'Silver pennies. They are small, and they add up.',
    empty: 'Nothing yet. The first letters will change that.',
    came: 'What came and went',
    owned: 'From the counters of Bram and Tobias',
    /** What was bought by the handful, and what was learned. */
    learned: (potion: string) => `Learned from Elsa: ${potion}`,
    house: 'In the house',
    ownedNone: 'Nothing yet. He sells by daylight, while he works.',
    more: (thing: string, price: number) => `Next on his counter: ${thing}, for ${price} pennies.`,
    all: 'Everything he had on the counter now stands in my workshop.',
    first: (potion: string) => `Thanks for the first ${potion}`,
  },

  ranks: { apprentice: 'Apprentice', journeyman: 'Journeyman', adept: 'Adept', master: 'Master', grand: 'Grand Alchemist' } satisfies Record<RankId, string>,

  rank: {
    level: (n: number) => `Level ${n}`,
    points: (now: number, next: number) => `${now} of ${next} points`,
    how: 'Every bottle that I deliver teaches me as much as it is good. A perfect one teaches more, and so does a storm. A new recipe teaches most of all.',
    next: 'What comes next',
    toNext: (points: number, level: number) => `${points} more points to level ${level}.`,
    asks: (rank: string) => `I have learned enough for a ${rank}. Before that, the village wants to see a masterpiece. The letter is with the others.`,
    soon: (rank: string) => `I have learned enough for a ${rank}. In the morning the village will ask for a masterpiece.`,
    top: 'There is no higher rank. There is only the next bottle.',
    so: 'So far',
    /** What stands on the page before it comes, and after it has come. */
    coming: {
      tobias: 'Then the glassblower will have heard of me.',
      rowan: 'Then the tailor will have heard of me.',
      hat: 'With the next rank comes a hat. Rowan has already taken my measure, twice.',
      aldous: 'Then the library will have heard of me.',
      larger: 'Then people will trust me with larger orders.',
      lord: 'Then it will be known as far as Highmoor.',
      apron: 'With the next rank come a better apron and gloves. Rowan and Bram are fighting over the leather.',
      robe: 'With the next rank comes a robe. Rowan will not say what colour. She only looked at me, for a long time.',
    } satisfies Record<RewardId, string>,
    came: {
      tobias: 'Tobias, the glassblower, writes to me.',
      rowan: 'Rowan, the tailor, writes to me.',
      hat: 'I wear the hat of a Journeyman.',
      aldous: 'Brother Aldous writes to me.',
      larger: 'I am trusted with larger orders.',
      lord: 'Lord Percival writes to me. Nobody could prevent it.',
      apron: "I wear the apron and the gloves of an Adept.",
      robe: 'I wear the robe of a Master.',
    } satisfies Record<RewardId, string>,
  },

  /** The words over a step up. */
  rise: {
    tobias: 'Tobias, the glassblower, has heard of you. He will write.',
    rowan: 'Rowan, the tailor, has heard of you. There will be a letter.',
    hat: 'Rowan has sewn you a hat. It fits.',
    aldous: 'Brother Aldous has looked you up and found nothing bad. He will write.',
    larger: 'People trust you with larger orders now.',
    lord: 'Your name has reached Highmoor. It was only a matter of time.',
    apron: 'Rowan has sewn you an apron of chestnut hide, and gloves with a yellow border.',
    robe: 'Rowan has sewn you a robe. Deep green, with a border of small alembics. She counted them twice.',
    plain: ['Your hands know a little more than yesterday.', 'The fire answers you sooner. Or you ask it better.', 'You have stopped counting the ladles. They are right all the same.', 'The old alchemist would nod, and say nothing, and nod again.'],
    go: 'Go on',
  } satisfies Record<RewardId, string> & { plain: string[]; go: string },

  counter: {
    title: { bram: 'On the counter of Bram', elsa: 'On the table of Elsa', marta: 'By the door of the inn', tobias: 'On the shelves of Tobias', rowan: 'In the shop of Rowan' } satisfies Record<VillagerId, string>,
    purse: 'In my purse',
    buy: (price: number) => `Buy for ${price}`,
    learn: (price: number) => `Learn it for ${price}`,
    owned: 'Yours',
    /** What is sold by the handful: enough for one bottle, and how much of it stands on the shelf at home. */
    portion: (measure: string) => `${measure}, enough for one bottle.`,
    iron: (measure: string) => `${measure}, more than one bottle needs. How many it takes, the colour tells you.`,
    home: (n: number) => (n === 0 ? 'None at home.' : n === 1 ? 'At home: enough for one.' : `At home: enough for ${NUMBERS[Math.min(n, 12)]}.`),
    lessons: {
      comfreyBalm: { about: 'A balm for hard-working hands. Two things that do not like each other have to be talked into one.', sold: 'There. Now you know as much as my grandmother, and I have put in what you need for the first pot. Do not stop stirring.' },
      sleepCordial: { about: 'Quiet nights in a bottle. It wants a lid, a little patience, and a steady hand at the end.', sold: 'Here, with everything for the first one. Keep the lid on. And never brew it when you are tired yourself, I once woke up on Thursday.' },
      ironGallInk: { about: 'What Brother Aldous has none left of. Galls from the oak, and iron, until it is black.', sold: 'Take these, they are the best of the autumn. Add the iron slowly and look at it. It tells you when to stop, but only once.' },
    } satisfies Record<TaughtId, { about: string; sold: string }>,
    thanks: {
      elsa: ['Good choice. That one was talkative.', 'Wrap it in something dry. No, not in that.', 'I counted one more in. It wanted to come.', 'It likes you. It rustled.'],
      marta: ['The bees send their love. They did not, but I do.', 'Lick the spoon, nobody is looking. I am looking. Lick it.', 'There, and a little on top. I cannot count when it is honey.', 'It keeps for years. At my table it never had the chance.'],
    },
    empty: 'The counter is empty. You have bought me out.',
    /** What each thing is, and in plain words what changes. `sold` is what he says when it is bought, and `mine` stands in the purse book. */
    things: {
      mortar: { name: 'Heavy mortar', short: 'a heavy mortar', about: 'Grinds in half the time, and slows down once the grain is right.', sold: 'It falls by its own weight. You only have to be there. Mind your toes.' },
      rack: { name: 'Drying rack', short: 'a drying rack', about: 'Dry logs in any weather. The fire does at once what you ask of it, and gusts pull at it less.', sold: 'The boy will nail it up beside your hearth. If it hangs crooked, it was the boy.' },
      marks: { name: 'Second hand', short: 'a second hand', about: 'A pointer for both thermometers. It shows the heat of five seconds from now.', sold: 'It tells you what will happen soon. I wish I had one for my sister.' },
      bellows: { name: 'Great bellows', short: 'great bellows', about: 'One push does the work of three, and the pot is hot sooner.', sold: 'They breathe deeper than I do. Do not point them at the cat.' },
      coil: { name: 'Long coil', short: 'a long coil', about: 'The still may run nearly twice as fast, and stays clean.', sold: 'Eleven turns, and I counted every one of them aloud. My neighbours can confirm it.' },
      cauldron: { name: 'Thick cauldron', short: 'a thick cauldron', about: 'Holds its heat. Take the wood away, and it simmers on.', sold: 'It took two men and a horse to lift it. The horse did not help much.' },
      lens: { name: 'Lens for the mortar', short: 'a lens', about: 'Shows exactly how fine the grind is, and where the best begins and ends. The grinding is still up to you.', sold: 'Do not leave it in the sun. I did. Once. The table forgave me, mostly.' },
      tall: { name: 'Tall settling jar', short: 'a tall settling jar', about: 'As long as an arm. What sinks lies deeper, so you can pour faster, and nearly to the last drop.', sold: 'It is all one piece, from here to here! I carried it over myself, and only met one door.' },
      head: { name: 'Glass head for the still', short: 'a glass head', about: 'You see the first drops as they come. The bad last part comes later, and brings less dirt with it.', sold: 'I blew it in one breath. Then I sat down for a while. Look, you can see right through it, both ways!' },
    } satisfies Record<ThingId, { name: string; short: string; about: string; sold: string }>,
    /** Better bottles, used up one by one. */
    glass: {
      clearGlass: { name: 'Clear bottles', about: 'Clear as water. People see what they get, and pay a little more for every bottle.' },
      darkGlass: { name: 'Dark bottles', about: 'Blue, and nearly black. For those who write that it has to stand in the light: they pay much more. The others do not mind.' },
    } satisfies Record<GlassId, { name: string; about: string }>,
    bottles: (count: number, there: number) => `${NUMBERS[count]!.replace(/^./, (c) => c.toUpperCase())} in the basket. ${there === 0 ? 'None at home.' : there === 1 ? 'One at home.' : `${there} at home.`}`,
    breaks: ['Careful, careful, careful. Good. I always say it three times.', 'I packed them in straw. The straw is from Marta. So it smells of soup.', 'If one of them hums, that is normal. If it stops humming, call me.', 'These did not fall down once! Well, one did. It bounced. I cannot explain it.'],
  },

  closing: {
    /** The first line looks out of the window: by day, and when it is dark. */
    light: 'Smoke stands over the chimneys in the village.',
    dark: 'The lamps are going out in the village, one by one.',
    lines: ['A carter is on his way home. The herb beds are green. A hammer rings clean on the anvil.', 'The fire is warm, and the Ledger has room for more. In the morning there will be new letters.'],
    keep: 'Keep brewing',
  },

  settings: {
    title: 'Settings',
    quality: 'Graphics',
    qualities: { auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High' },
    qualityNote: 'Automatic lowers the detail by itself if the game runs slowly.',
    sensitivity: 'Camera speed',
    textSize: 'Text size',
    textSizes: { small: 'Small', normal: 'Normal', large: 'Large', huge: 'Largest' },
    reducedMotion: 'Reduce motion',
    reducedMotionNote: 'Calmer camera, no page turning, and no lightning flashes.',
    flashes: 'Lightning flashes',
    flashesNote: 'Off keeps the storm and its thunder, without the light. Reduce motion turns them off too.',
    sound: 'Sound',
    volumes: { volume: 'Everything', music: 'Music', effects: 'Workshop and village', weather: 'Weather' },
    on: 'On',
    off: 'Off',
    controls: 'Controls',
    controlList: [
      ['W A S D or arrows', 'Walk'],
      ['Mouse', 'Look around (click the room first, or drag)'],
      ['E', 'Use what is in front of you'],
      ['Tab', 'Open the Ledger'],
      ['Esc', 'Step back or close'],
    ],
    credits: 'Credits',
    creditLines: [
      'Designed by Harris Stavrou.',
      'These are game recipes. They are not real medical advice.',
      'Typeface: Uncial Antiqua by Astigmatic (Brian J. Bonislawsky), under the SIL Open Font License. The numerals are adapted from it.',
      'Textures and props from Poly Haven, clothes and skin from the MakeHuman community, movement by Quaternius. All of them CC0.',
      'The workshop, the square, Bram, Elsa, Marta, Tobias, Rowan, everything one can wear, the Ledger, the fire and the drawings were made for this game.',
    ],
    toTitle: 'Save and return to the title',
    close: 'Done',
  },
}

export type Strings = typeof en
