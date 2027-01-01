// Whole places to race through. Looks only: the course and the physics are the same in all of them.
'use strict';

// A prop is a list of parts: shape, colour, place, size, turn; all for a prop of size 1 standing at 0.
const PROPS = {
  // playground
  swings: [
    ...[-1, 1].flatMap(s => [['rod', 0xd0262e, [s * .9, .6, .25], [.06, 1.35, .06], [-.38, 0, 0]], ['rod', 0xd0262e, [s * .9, .6, -.25], [.06, 1.35, .06], [.38, 0, 0]]]),
    ['rod', 0xd0262e, [0, 1.22, 0], [.07, 1.9, .07], [0, 0, Math.PI / 2]],
    ...[-.4, .4].flatMap(x => [['rod', 0x333740, [x, .82, 0], [.02, .8, .02]], ['box', 0x2f8fe0, [x, .42, 0], [.36, .07, .2]]]),
  ],
  seesaw: [['cone', 0x2f8fe0, [0, .22, 0], [.3, .45, .3]], ['box', 0xffd23f, [0, .5, 0], [2.1, .09, .3], [0, 0, .22]], ['ball', 0xd0262e, [-.85, .55, 0], .17], ['ball', 0x3fae5a, [.85, .92, 0], .17]],
  blocks: [['box', 0xd0262e, [-.4, .33, 0], .65], ['box', 0x2f8fe0, [.35, .33, .1], .65, [0, .35, 0]], ['box', 0xffd23f, [0, .98, .05], .62, [0, .7, 0]]],
  oak: [['rod', 0x8a5a34, [0, .5, 0], [.14, 1, .14]], ['ball', 0x3fae5a, [0, 1.3, 0], .6], ['ball', 0x58c26a, [.35, 1.05, .15], .36], ['ball', 0x58c26a, [-.35, 1.1, -.1], .4]],
  // roller coaster
  wheel: [
    ['loop', 0xf4f7fb, [0, 1.3, 0], 1.05], ['loop', 0xff5c8a, [0, 1.3, .12], .75],
    ...[0, 1, 2].map(k => ['rod', 0xf4f7fb, [0, 1.3, 0], [.03, 2.1, .03], [0, 0, k * Math.PI / 3]]),
    ...Array.from({ length: 6 }, (_, k) => ['box', [0xffd23f, 0x4cc38a, 0x4cc3e0][k % 3], [Math.sin(k * 1.047) * 1.05, 1.3 - Math.cos(k * 1.047) * 1.05, 0], [.28, .24, .28]]),
    ...[-1, 1].map(s => ['rod', 0x9aa0ab, [s * .35, .65, .1], [.07, 1.45, .07], [0, 0, s * .5]]),
  ],
  tent: [['rod', 0xf4f7fb, [0, .35, 0], [.75, .7, .75]], ['cone', 0xd0262e, [0, 1.05, 0], [.95, .75, .95]], ['rod', 0x333740, [0, 1.6, 0], [.03, .45, .03]], ['box', 0xffd23f, [.2, 1.75, 0], [.4, .2, .03]]],
  balloons: [...[[0, 1.6, 0, 0xd0262e], [.4, 1.3, .1, 0xffd23f], [-.4, 1.35, -.1, 0x2f8fe0]].flatMap(([x, y, z, c]) => [['ball', c, [x, y, z], [.34, .42, .34]], ['rod', 0xeeeeee, [x / 2, y / 2, z / 2], [.012, y, .012], [z * .6, 0, -x * .6]]])],
  // snow
  pine: [['rod', 0x8a5a34, [0, .25, 0], [.13, .5, .13]], ['cone', 0x2d7a55, [0, .8, 0], [.75, .8, .75]], ['cone', 0x2d7a55, [0, 1.25, 0], [.58, .7, .58]], ['cone', 0xf4f9ff, [0, 1.65, 0], [.36, .55, .36]]],
  snowman: [['ball', 0xf4f9ff, [0, .5, 0], .55], ['ball', 0xf4f9ff, [0, 1.2, 0], .38], ['ball', 0xf4f9ff, [0, 1.72, 0], .27], ['cone', 0xff7b1c, [0, 1.72, .36], [.07, .3, .07], [Math.PI / 2, 0, 0]],
    ...[-1, 1].map(s => ['ball', 0x14161c, [s * .1, 1.82, .23], .04]), ['rod', 0x222428, [0, 2.02, 0], [.2, .3, .2]], ['rod', 0x222428, [0, 1.9, 0], [.32, .04, .32]]],
  igloo: [['dome', 0xeaf4ff, [0, 0, 0], 1.1], ['dome', 0x2b3a55, [0, 0, 1], .38], ['loop', 0xbcd6ee, [0, 0, 1.08], .42]],
  // candy
  lolly: [['rod', 0xffffff, [0, .65, 0], [.08, 1.3, .08]], ['ball', 0xff4f9d, [0, 1.6, 0], [.65, .65, .22]], ['loop', 0xffffff, [0, 1.6, .2], .38], ['loop', 0xffffff, [0, 1.6, .22], .16]],
  gumdrop: [['dome', 0x9b6bff, [0, 0, 0], .75], ['dome', 0x4cc38a, [.85, 0, .3], .45], ['dome', 0xffd23f, [-.75, 0, .35], .38]],
  cane: [...Array.from({ length: 8 }, (_, k) => ['rod', k % 2 ? 0xffffff : 0xd0262e, [0, .1 + k * .2, 0], [.15, .2, .15]]), ...Array.from({ length: 5 }, (_, k) => ['ball', k % 2 ? 0xffffff : 0xd0262e, [.35 - Math.cos(k * .785) * .35, 1.6 + Math.sin(k * .785) * .35, 0], .16])],
  donut: [['loop', 0xd99a55, [0, .9, 0], .65], ['loop', 0xff7ab8, [0, .9, .14], .65], ['ball', 0xffffff, [0, 1.55, .28], .07], ['ball', 0xffd23f, [.5, 1.3, .28], .07], ['ball', 0x4cc3e0, [-.55, 1.15, .28], .07]],
};

const WORLDS = [
  { id: 'water', name: 'Water Park', wins: 0 },
  { id: 'play', name: 'Playground', wins: 0, floor: { pattern: 'stripes', colors: [0xd0262e, 0xff5a4f, 0xffd23f] }, ground: 0xe2c48a, hills: 0x6fae5c, pool: 0xe2c48a, props: ['swings', 'seesaw', 'blocks', 'oak'] },
  { id: 'coaster', name: 'Roller Coaster', wins: 0, floor: { pattern: 'planks', colors: [0xb07a45, 0x8a5a30, 0x5e3a1e] }, ground: 0x5fae52, hills: 0x47804a, pool: 0x2b2f3a, rails: true, props: ['wheel', 'tent', 'balloons', 'oak'] },
  { id: 'snow', name: 'Snow Run', wins: 2, floor: { pattern: 'ice', colors: [0xbfe6fa, 0x8fcbee, 0xffffff] }, ground: 0xeef5fc, hills: 0xd5e6f5, pool: 0xf4f9ff, props: ['pine', 'snowman', 'igloo', 'pine'] },
  { id: 'candy', name: 'Candy Land', wins: 5, floor: { pattern: 'swirl', colors: [0xff8fc0, 0xffffff, 0x8b4a2b] }, ground: 0x8b5a3c, hills: 0xff9db5, pool: 0xff7ab8, props: ['lolly', 'gumdrop', 'cane', 'donut'] },
];
