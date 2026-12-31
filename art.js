'use strict';
// ANSI pixel art for LORD Revival.
// Sprites are grids of palette letters, drawn as the LEFT half (rows of equal length)
// and mirrored. Two pixel rows become one text row using half-block characters,
// so a 16x12 sprite takes 16 columns x 6 text rows.
//
// Palette: every letter is a base colour. render() adds light from the top-left (lit and shaded edges) and
// then quantizes to the xterm 256 colours. Set LORD_COLORS=16 for plain 16-colour output.
//   . transparent  k black  d dark gray  w gray  W white  r/R red  g/G green  y brown  Y gold  b/B blue
//   m purple  M pink  c/C cyan  s tan skin  S light skin  h brown hair  n dark brown  l parchment  o orange
const RGB = {
  k: [21, 21, 31], d: [90, 95, 116], w: [167, 172, 188], W: [236, 238, 245],
  r: [168, 50, 44], R: [229, 87, 75], g: [46, 139, 77], G: [98, 210, 127],
  y: [160, 113, 47], Y: [242, 201, 76], b: [58, 88, 181], B: [110, 155, 242],
  m: [138, 69, 166], M: [220, 120, 216], c: [31, 157, 176], C: [106, 223, 242],
  s: [198, 142, 98], S: [241, 201, 161], h: [106, 68, 36], n: [74, 47, 27], l: [216, 180, 124], o: [236, 138, 47],
};
const X16 = [[0, 0, 0], [205, 49, 49], [13, 188, 121], [229, 229, 16], [36, 114, 200], [188, 63, 188], [17, 168, 205], [229, 229, 229],
  [102, 102, 102], [241, 76, 76], [35, 209, 139], [245, 245, 67], [59, 142, 234], [214, 112, 214], [41, 184, 219], [255, 255, 255]];
const SIXTEEN = process.env.LORD_COLORS === '16';
const CUBE = [0, 95, 135, 175, 215, 255];
const x256 = n => (n < 232 ? [CUBE[Math.floor((n - 16) / 36)], CUBE[Math.floor((n - 16) / 6) % 6], CUBE[(n - 16) % 6]] : [8 + (n - 232) * 10, 8 + (n - 232) * 10, 8 + (n - 232) * 10]);
const PAL256 = []; for (let i = 16; i < 256; i++) PAL256[i] = x256(i);
const dist = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
const memo = new Map();
function code(rgb) { // nearest palette index for an rgb triple
  const key = rgb.join(',');
  if (memo.has(key)) return memo.get(key);
  let best = 0, bd = Infinity;
  const lo = SIXTEEN ? 0 : 16, hi = SIXTEEN ? 16 : 256;
  for (let i = lo; i < hi; i++) { const d = dist(rgb, SIXTEEN ? X16[i] : PAL256[i]); if (d < bd) { bd = d; best = i; } }
  memo.set(key, best);
  return best;
}
const fg = i => (SIXTEEN ? (i < 8 ? 30 + i : 90 + i - 8) : `38;5;${i}`);
const bg = i => (SIXTEEN ? (i < 8 ? 40 + i : 100 + i - 8) : `48;5;${i}`);
const shade = (c, f) => (f > 1 ? c.map(v => Math.round(v + (255 - v) * (f - 1))) : c.map(v => Math.round(v * f)));

// Light model, applied per pixel: a hard bright rim on the top-left, a deep contour on the
// shadow side (that dark edge is what makes a blob read as a creature), plus a slight
// top-to-bottom falloff so flat interiors still have volume.
function lit(c, at, x, y, H) {
  const up = at(x, y - 1) === '.', lf = at(x - 1, y) === '.';
  const dn = at(x, y + 1) === '.', rt = at(x + 1, y) === '.';
  let f;
  if (up && lf) f = 1.44;            // top-left corner
  else if (up || lf) f = 1.24;       // lit edge
  else if (dn && rt) f = 0.50;       // deep contour
  else if (dn || rt) f = 0.70;       // shadow edge
  else f = 1;                        // interior
  if (f === 1) f -= 0.07 * (y / H);
  return shade(c, f);
}

function render(half, opt) {
  const g = (opt && opt.full) ? half.slice() : half.map(r => r + [...r].reverse().join(''));
  const H = g.length, Wd = g[0].length;
  for (const r of g) if (r.length !== Wd) throw new Error('uneven sprite rows');
  const at = (x, y) => (x < 0 || y < 0 || x >= Wd || y >= H ? '.' : g[y][x]);
  const col = (x, y) => { // palette index of one pixel, or -1 when transparent
    const ch = at(x, y);
    if (ch === '.') return -1;
    let c = RGB[ch];
    if (!c) throw new Error('unknown palette letter ' + ch);
    if (ch !== 'k') c = lit(c, at, x, y, H);
    return code(c);
  };
  const out = [];
  for (let y = 0; y < H; y += 2) {
    let s = '', cur = '';
    for (let x = 0; x < Wd; x++) {
      const t = col(x, y), b = col(x, y + 1);
      let sgr, ch;
      if (t < 0 && b < 0) { sgr = '0'; ch = ' '; }
      else if (t === b) { sgr = '0;' + fg(t); ch = '\u2588'; }
      else if (b < 0) { sgr = '0;' + fg(t); ch = '\u2580'; }
      else if (t < 0) { sgr = '0;' + fg(b); ch = '\u2584'; }
      else { sgr = '0;' + fg(t) + ';' + bg(b); ch = '\u2580'; }
      if (sgr !== cur) { s += '\x1b[' + sgr + 'm'; cur = sgr; }
      s += ch;
    }
    out.push(s + '\x1b[0m');
  }
  out.w = Wd;
  out.src = half;              // the authored half-rows, so a graphical client can redraw the pixels
  out.full = !!(opt && opt.full);
  return out;
}

const recolor = (rows, m) => rows.map(r => [...r].map(c => m[c] || c).join(''));
const widen = (rows, n) => rows.map(r => r[0].repeat(n) + r);

// Humanoids come from templates: H hat/hair, F face, E eyes, B beard, C clothes, A accent.
// style: round (default), broad, narrow, long, wild, tophat, helm.
// 16 rows, head 7 and body 8, shoulders one row wider than the head: at 12 rows every
// figure was a head sitting on a bag, and an equal-width head and body reads as a blob.
const STYLES = {
  round: ['...HHHHH', '..HHHHHH', '.HHFFFFF', '..HFEFFF', '..HFFFFF', '..HFFFFd', '...FFFFF', '....FFFF', '.CCCCCCC', 'CCCCCCCC', 'CCC.CCCC', 'CCC.CCCC', 'CCC.AAAA', '.CC.CCCC', '...CCCCC', '...ddddd'],
  broad: ['...HHHHH', '..HHHHHH', '.HHFFFFF', '.HHFFEFF', '.HHFFFFF', '.HHFFFFd', '..HFFFFF', '...FFFFF', 'CCCCCCCC', 'CCCCCCCC', 'CCC.CCCC', 'CCC.CCCC', 'CCC.AAAA', '.CC.CCCC', '...CCCCC', '...ddddd'],
  narrow: ['....HHHH', '...HHHHH', '..HHFFFF', '...HFEFF', '...HFFFF', '....HFFd', '....FFFF', '.....FFF', '..CCCCCC', '.CCCCCCC', '.CC.CCCC', '.CC.CCCC', '.CC.AAAA', '..C.CCCC', '....CCCC', '....dddd'],
  long: ['...HHHHH', '..HHHHHH', '.HHHFFFF', '.HHHFEFF', '.HHHFFFF', '.HHHFFFd', '.HH.FFFF', '.HH..FFF', '.HHCCCCC', '.HHCCCCC', 'CCC.CCCC', 'CCC.CCCC', 'CCC.AAAA', '.CC.CCCC', '...CCCCC', '...ddddd'],
  wild: ['HHHHHHHH', 'HHHHHHHH', 'HHHFFFFF', 'HHHFFEFF', '.HHFFFFF', '..HFFFFd', '...FFFFF', '....FFFF', '..CCCCCC', '.CCCCCCC', 'CCC.CCCC', 'CCC.CCCC', 'CCC.AAAA', '.CC.CCCC', '...CCCCC', '...ddddd'],
  tophat: ['....HHHH', '..HHHHHH', '...FFFFF', '...FFEFF', '...FFFFF', '...FFFFd', '....FFFF', '.....FFF', '..CCCCCC', '.CCCCCCC', 'CCC.CCCC', 'CCC.CCCC', 'CCC.AAAA', '.CC.CCCC', '...CCCCC', '...ddddd'],
  helm: ['..HHHHHH', '..HHHHHH', '..HEEEEE', '..HFFFFF', '..HFFFFF', '..HFFFFd', '...FFFFF', '....FFFF', '.CCCCCCC', 'CCCCCCCC', 'CCC.CCCC', 'CCC.CCCC', 'CCC.AAAA', '.CC.CCCC', '...CCCCC', '...ddddd'],
};
function person(o) {
  const { H, F = 'S', E = 'k', B, C = 'b', A = 'Y', bald, ears, tusks, horns, style = 'round' } = o;
  let t = STYLES[style].slice();
  if (bald) {
    // no hair: the skull takes the top rows and the eyes move up to row 3
    t = ['...FFFFF', '..FFFFFF', '..FFFFFF', '..FFFEFF', '..FFFFFF', '..FFFFFd', '...FFFFF', '....FFFF', ...t.slice(8)];
  } else if (horns) { t[0] = 'W...HHHH'; t[1] = 'WW.HHHHH'; }
  if (ears) t[4] = t[4].replace(/^\./, 'F');        // a nub of face colour at each temple
  if (tusks) t[5] = t[5].replace(/d/, 'W');         // one white tusk beside the mouth
  if (B) { t[6] = t[6].replace(/F/g, 'B'); t[7] = t[7].replace(/F/g, 'B'); }  // beard hangs from the chin
  const m = { H, F, E, B, C, A };
  return t.map(r => [...r].map(ch => m[ch] || ch).join(''));
}

// ---- hand-drawn creatures -----------------------------------------------------
const RAT = [
  '..MMMwww', '.MMMMwww', '.MMMwwww', '..wwwwww', '.wwwwkww', '.wwwwwww',
  '.wwwwwwy', '..wwwwWW', '...wwwwy', '....wwww', '..wwwwww', '.wwWWwww',
  'wwWWWwww', 'ww.wwwww', '........', '........',
];
const SPIDER = [
  'd....d..', '.d..d...', '..d.d...',
  '..dddd..', '.ddddddd',
  'd.dRRRdd', '.ddddddd', 'd.dddddd',
  '.ddddRdd', 'd.dddRdd',
  '..dddddd', '...dddd.',
  '..d.d.d.', '.d..d..d', 'd...d...', '........',
];
const WOLF = [
  '.....w..', '....www.', '....www.', '...wwwww', '..wwwwww', '..wkwwww',
  '..wwwwww', '..wwwwww', '...wwwww', '...wwwww', '....wwww', '....kkkk',
  '..Wwwwww', '.wwwwwww', '.ww..www', '.kk..kk.',
];
const WRAITH = [
  '....bbbb', '...bbbbb', '..bbbbbb',
  '..bkkkkb', '..bkkCkb', '.bbkkkkb',
  '.bbbbbbb', 'bbbbBbbb', 'bbbbbbbb',
  '.bbbbbbb', '..bbbbbb', '...bbbb.',
  '..b.b.b.', '.b..b..b', '........', '........',
];
const WYVERN = [   // bat wings spread wide, long neck, small head, barbed tail
  'g.....GG', 'gg...GGG', 'gyg..GRG', 'gyyg.GGG', 'gyyyggGG', 'gyyyyGGY',
  '.gyyyGGY', '.g.ygGGY', '..g.gGGY', '.....GGG', '.....gGG', '......gg',
  '.......g', '.......y', '........', '........',
];
const DRAKE = [
  '.......m', 'M.....mm', '.M...mmm', '..Mmmmmm', '..mmRmmm', '..mmmmmm',
  '..mmWmmd',
  '...mmmmm', '..mmmmmm', '.mMmmmmm',
  'mmm.mmmm', 'mmd.mmmm', 'mm..mmmm', '....mmmm', '....dddd', '........',
];
const DRAGON = [   // the boss: 24x14, horns, fire breath, wings, yellow belly plates
  'R....W......', 'RR....W.RRRR', 'RrR....WRRRR', 'RrrR...RRYRR', 'RrrrR..RRRRR',
  'RrrrrRRRWdYY', '.RrrrrRRRRYy', '.RrrrrrRRYYY', '..RrrrrRRYYY', '..RrrrrRRYYY',
  '...RrrrRRYYY', '....RrrRRYYY', '....RRRRR.Y.', '....WWWWW.W.',
];

// ---- the humanoid monsters, each with its own silhouette ------------------------
const GOBLIN = [
  '....yyyy', '...yyyyy', '..yyGGGG', '.yyGGGGG', 'yyGGGGkG', 'y.GGGGGG',
  '.GGGGGgY', '..GGGGkk',
  '...GGGGG', '..yyyyyy', '.yGGGGGG',
  'GGG.GGGG', 'GGG.GGGG', 'GGG.GGGG', '.yy.yyyy', '....dd..',
];
const ORC = [
  '.g......', '.gg.....', '.gggggg.', 'gggggggg', 'ggggrggg', 
  'gggggggg', 'gggggggg', 'gggggggg', 'gWkkkkkg', 'ggkkkkgg', 
  '..gggg..', '.gggggg.', 'nggggggn', 'nggggggn', '..g..g..', 
  '..n..n..'
];
const TROLL = [
  '........', '.gggggg.', 'gggggggg', 'gggggggg', 'gggkgggg', 
  'gggggggg', '..dddd..', '..dddd..', '.gggggg.', 'ggWkkWgg', 
  'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', '.gg..gg.', 
  '.dd..dd.'
];
const OGRE = [
  'W...MMMM', 'WW..MMMM', '.WW.MMMM', '..mMMMMM', '..mMkMMM', '..mMMMMM',
  '...mMMM.', '....mMM.',
  '..yyyyyy', '.yyyyyyy',
  'MMn.nnnn', 'MMn.nnnn', 'MM..nnnn', '....nnnn', '....yyyy', '....dd..',
];
const GIANT = [
  '........', '..gggg..', '..gkggg.', '..gggg..', '.gggggg.', 'gggggggg',
  'gggggggg', 'gggggggg', 'gggggggg', 'gggggggg', '.gggggg.', '.gggggg.',
  '.gg..gg.', '.gg..gg.', '.dd..dd.', '.dd..dd.',
];
const KNIGHT = [
  '......rr', '.....rrr', '...wwwww', '..wwwwww', '..wwwwww', '..wwkkww',
  '..wwwwww', '..wwwwww', '.wwwwwww', '.wwwwwww', '.wwwwwww', '.wwwwwww',
  '..wwwwww', '.....ww.', '.....dd.', '.....dd.',
];

// ---- the bestiary, in forest order (level 1..12) --------------------------------
const MONART = [RAT, SPIDER, GOBLIN, WOLF, ORC, TROLL, WRAITH, OGRE, GIANT, WYVERN, KNIGHT, DRAKE].map(render);

// ---- the people of the town ------------------------------------------------------
// Hand-drawn like the forest cast: the shared person() template reads as a palette swap
// once a player has seen two of them, so every shopkeeper gets its own silhouette.
const HEALER = [
  '....dddd', '...ddddd', '..dddddd', 'ddddssss', 'ddddskks', 
  'dd..ssss', 'dd...ssr', '.....sss', '..gggggg', '..ggWWWW', 
  '..ggWWGY', '..gggggg'
];
const SMITH = [
  '..ssssss', '..ssssss', '..ssssss', '..skssss', '..ssssss', 
  '..sssssr', '..nnnnnn', '...nnnnn', '..llllll', '.llnnnnn', 
  '.nnnnnnn', '.nnnwwww'
];
const ARMORER = [
  '....rrrr', '...rwwww', '..wwwwww', '..wkkkkk', '..wWWWWw', 
  '..wwwwww', '...wwwww', '....wwww', '..wwwwww', '.wwwwwww', 
  '.wwYYYYw', '.wwwwwww'
];
const BANKER = [      // black top hat, pale face, blue coat, a heavy gold chain
  '....kkkk', '....kkkk', '..kkkkkk', '...sssss', '...sksss', '...sssss',
  '...ssssr', '....ssss', '..bbbbbb', '.bbbbbbb', '.bbbYYYY', '.bbbbbbb',
];
const VIOLET = [
  '....YYYY', '...YYYYY', 'yyyyyyyy', 'rr..ssss', 'rr.sksss', 
  'rrr.ssss', 'rr...ssr', '.....sss', '..MMMMMM', '.MMMMMMM', 
  '.MMMGGGg', '..MMMMMM'
];
const MASTER = [
  '..ssssss', '..ssssss', '..ssssss', '..skssss', '..ssssss', 
  '..sssssr', '..WWWWWW', '...WWWWW', '..rrrrrr', '.rrrrrrr', 
  '.rrrrYYY', '.rrrrrrr'
];
const RIVAL = [       // a wandering hero: blond hair, blue eyes, blue tunic, gold belt
  '....YYYY', '...YYYYY', '..YYYYYY', '..Ysssss', '..YsBsss', '..Ysssss',
  '...ssssr', '....ssss', '..bbbbbb', '.bbbbbbb', '.bbbwwWw', '.bbbbbbb',
];
const NPC = {
  healer: HEALER, smith: SMITH, armorer: ARMORER, banker: BANKER,
  violet: VIOLET, master: MASTER, rival: RIVAL,
};
const NPCART = {};
for (const k of Object.keys(NPC)) NPCART[k] = render(NPC[k]);
const DRAGONART = render(DRAGON);

// ---- forest events ---------------------------------------------------------------
const FAIRY = [
  'Y....Y..', '.cc..YYY', 'cCCc.YMM', 'cCCCcYdM', '.cCCccWW', '..cCCcMM',
  '...ccMMM', '....MMMM', '...MMMMM', '......W.', '.Y....W.', '.....Y..',
];
const PURSE = [
  '.y.y.yyy', '.yyyyyyy', '..dddddd', '..yyyyyy', '.yyyyyyy', '.yyYyyyy',
  'yyyYyyyy', 'yyyyyyyy', 'yyyyyyyy', '.yyyyyyy', 'YY.YYyyy', 'YYYYYYYY',
];
const SNARE = [
  'W.......', 'wW......', 'wwW.....', 'dwwW....', '.dwwW...', '..dwwW..',
  '...dwwW.', '....dwwW', '.....dww', 'yyyyyyyy', 'yYyyyYyy', 'nnnnnnnn',
];
const EVENTART = {
  fairy: render(FAIRY),
  hermit: render(person({ style: 'narrow', H: 'w', F: 's', E: 'd', B: 'W', C: 'y', A: 'd' })),
  purse: render(PURSE),
  snare: render(SNARE),
};

// ---- more creatures ---------------------------------------------------------------
const SKELETON = [
  '....wwww', '...wWWWW', '...wWkkW', '...wWkkW', '....wWWW', '....wkWk',
  '..wwwwWd', '..wdwdwd', '..wwwwWd', '.w..wdwd', '.w...ww.', 'ww..ww..',
];
const BAT = [
  'd.....d.', 'dd...ddd', 'dmd..dRd', 'dmmd.ddd', 'dmmmdddW', 'dmmmmddd',
  '.dmmmmdd', '.dmdmmdd', '..d.dmdd', '......dd', '.......d', '........',
];
const SNAKE = [
  '......gg', '.....gYg', '.....ggg', '....gGGg', '...gGGgG', '...gGgGg',
  '....gGGg', '.....gGg', '....gGGg', '..gggGGg', '.gGGggGG', '.ggggggg',
];
const BEAR = [
  '..yy....', '.yYyyyyy', '.yyyyyyy', '.yyddyyy', '.yyyyyyy', '..yyyYYd',
  '..yyyyyy', '.yyyyyyy', 'yyyyyyyy', 'yyyyyyyy', 'yy.yyyyy', 'ww.ww.ww',
];
const TREE = [
  '...GGGGG', '..GGgGGG', '.GGGgGGg', '.GGGGGGG', '..GGyyyy', '..yyYyyy',
  '..yyyyyy', '..yyyddd', 'y.yyyyyy', 'yyyyyyyy', '.y.yyyyy', 'yy.yyy.y',
];
const ELEMENTAL = [   // X body, x shade, Z eyes: recoloured per element
  '....xxxx', '...xXXXX', '..xXXXXX', '..xXZXXX', '..xXXXXX', '...xXXXX',
  '.xxXXXXX', 'xXXXXxXX', 'xXXxXXXX', '.xXXXxXX', '..xXXXXx', '...xxXXX',
];
const DEMON = [
  'm....W..', 'mm...rRr', 'mMm..rYr', 'mMMm.rrr', 'mMMmrrWr', '.mMMrrrr',
  '.mMrrRrr', '..mrrrRr', '...rrRRr', '....rrrr', '....rrr.', '....ddd.',
];
const BUFFALO = [
  'W.......', 'WW.yyyyy', '.Wyyyyyy', '..yydyyy', '..yyyyyy', '..yyYYYY',
  '..ydYdYd', 'yyyyyyyy', 'yyydyyyd', 'yyyyyyyy', 'yy.yy.yy', 'dd.dd.dd',
];
// The humanoid monsters get hand-drawn silhouettes too: the shared person() template reads
// as a palette swap with a letterbox mouth, which is not good enough for a named monster.
const ZOMBIE = [
  '...ggggg', '..gggggg', '.ggggggg', '.ggggggg', '.ggdkdgg', '.ggggggg',
  '.ggggrrr', '..gggggg', '....gggg', '..hhhhhh', '.hhhhhhh', 'hhh.hhhh',
  'hh..h.hh', '.hh.hhhh', '...ggggg', '...nnnnn',
];
const GHOUL = [
  '........', '...ggggg', '..gGGGGG', '.gGGGGRG', '.gGGGGGG', '..gGGrrr',
  '...ggggg', '.....ggg', '..gggggg', '.ggggggg', 'ggg.gggg', 'ggg.gdgg',
  'ggg.gdgg', 'ggg.gggg', 'Wgg..ggg', 'W....ddd',
];
const VAMPIRE = [
  '...kkkkk', '..kkkkkk', '.kkkWWWW', '.kkWWWWW', '.kkWWWRW', '.kkWWWWW',
  '..kkWrrr', '...kkkkk', '..kkkkkk', 'kkkkkkkk', 'kkkkdddW', 'kkkkdddW',
  'kkkkdddW', 'kkkkdddW', 'kkkkkkkk', 'kkkkkkkk',
];
const NECRO = [
  '.......m', '......mm', '....mmmm', '..mmmmmm', '.mmmmmmm', 'mmkkkkkk',
  'mmkkkGkk', 'mmkkkkkk', '.mmkkkkk', '..mmmmmm', '.mmmmmmm', 'mmmmmmWW',
  'mmmmmmWW', 'mmmmmmmm', '.m.m.m.m', '.m.m.m.m',
];
const MAGE = [
  '.......b', '.......b', '......bb', '.....bbb', '....bbbb', 'bbbbbbbb',
  '..sSSSSS', '..sSSSSS', '..sSSkSS', '...WWWWW', '...WWWWW', '..bbbbbb',
  '.bbbbbbb', '.bbbbbbY', '.bbbbbbb', '.bbbbbbb',
];
const DRUID = [
  '.W...W..', '.WW.WW..', '..gggggg', '.ggsssss', '.ggsskss', '.ggsssss',
  '.ggssssd', '.gggWWWW', '.ggWWWWW', '..ggWWWW', '.gggggYY', 'ggg.gggg',
  'ggg.gggg', 'ggg.gggg', '..gggggg', '..nnnnnn',
];
const HAG = [
  '.w....w.', '.ww..www', '.wwwwwww', 'wwGGGGGG', 'wwGGGRGG', '..wGGGGG',
  '.wGGGGGS', '..wGGGrr', '...ggggg', '..nnnnnn', '.nnnnnnn', 'nnnnnnnn',
  'nnnnnnnn', '.nnnnnnn', '.nnn.nnn', '.nn...nn',
];
const ELEM = m => render(recolor(ELEMENTAL, m));
const P = o => render(person(o));
const SPRITE = {
  rat: MONART[0], spider: MONART[1], goblin: MONART[2], wolf: MONART[3], orc: MONART[4], troll: MONART[5],
  wraith: MONART[6], ogre: MONART[7], giant: MONART[8], wyvern: MONART[9], knight: MONART[10], drake: MONART[11],
  fairy: EVENTART.fairy, hermit: EVENTART.hermit,
  skeleton: render(SKELETON), bat: render(BAT), snake: render(SNAKE), tree: render(TREE), demon: render(DEMON), buffalo: render(BUFFALO),
  bear: render(BEAR), polar: render(recolor(BEAR, { y: 'W', Y: 'w' })),
  water: ELEM({ X: 'B', x: 'b', Z: 'C' }), fire: ELEM({ X: 'R', x: 'r', Z: 'Y' }), steam: ELEM({ X: 'W', x: 'w', Z: 'C' }),
  earth: ELEM({ X: 'y', x: 'd', Z: 'Y' }), frost: ELEM({ X: 'C', x: 'c', Z: 'W' }),
  tiger: render(recolor(WOLF, { w: 'y', W: 'Y' })), panther: render(recolor(WOLF, { w: 'd', W: 'w' })),
  hellhound: render(recolor(WOLF, { w: 'r', W: 'R' })), banshee: render(recolor(WRAITH, { d: 'w', b: 'W' })),
  zombie: render(ZOMBIE), ghoul: render(GHOUL),
  vampire: render(VAMPIRE), necro: render(NECRO),
  mage: render(MAGE), druid: render(DRUID),
  hag: render(HAG), thief: P({ H: 'd', F: 's', E: 'd', C: 'd', A: 'y' }),
  ranger: P({ H: 'g', F: 's', E: 'd', C: 'y', A: 'd' }), amazon: P({ style: 'long', H: 'R', F: 's', E: 'd', C: 'y', A: 'W' }),
  lizard: P({ bald: true, F: 'G', E: 'R', C: 'g', A: 'y' }), nymph: P({ style: 'long', H: 'C', F: 'S', E: 'B', C: 'B', A: 'C' }),
  winter: P({ style: 'narrow', H: 'W', F: 'C', E: 'B', B: 'W', C: 'C', A: 'W' }), doppel: P({ H: 'w', F: 'w', E: 'R', C: 'w', A: 'd' }),
};

// Name -> sprite rules, first match wins. Anything unmatched gets the sprite of its level.
const BYNAME = [
  [/spider/i, 'spider'], [/\bbat/i, 'bat'], [/skeleton/i, 'skeleton'], [/zombie/i, 'zombie'], [/ghoul/i, 'ghoul'],
  [/hell ?hound/i, 'hellhound'], [/dragon(?![- ]?(watch|slay|tame|lover))|drake|wyvern/i, 'drake'],
  [/demon|devil|\bimp\b/i, 'demon'], [/banshee/i, 'banshee'],
  [/flame|flaming/i, 'fire'], [/water elemental|water sprite/i, 'water'], [/steam|stormcloud/i, 'steam'],
  [/frost|frigid/i, 'frost'], [/earth elemental|mud man/i, 'earth'],
  [/necromanc/i, 'necro'], [/druid/i, 'druid'], [/troll/i, 'troll'], [/ogre|owlbear|ettin(?! mage)/i, 'ogre'],
  [/wood golem|reed golem|diseased ent|\bent\b|sapling|twig|\btree\b/i, 'tree'],
  [/giant|golem|mammoth|statue/i, 'giant'],
  [/wizard|sorcer|illusionist|archmagus|\bmage\b|elementalist/i, 'mage'],
  [/goblin|gnome|brownie|coblynau|halfling|shaman/i, 'goblin'], [/\borc\b|barbarian|warrior/i, 'orc'],
  [/amazon/i, 'amazon'], [/vampire/i, 'vampire'],
  [/ghost|spectre|spirit|wraith|shadow|darkness|coffin|oarsman|undead|death/i, 'wraith'],
  [/thief|cutthroat|spy\b|vigilante|marksman/i, 'thief'], [/ranger|woodsman|hunter/i, 'ranger'],
  [/hermit/i, 'hermit'], [/\bhag\b/i, 'hag'], [/old man winter/i, 'winter'], [/doppl/i, 'doppel'],
  [/lizard man/i, 'lizard'], [/lizard|alligator|\basp\b|snake|serpent/i, 'snake'],
  [/nymph|lady of the lake/i, 'nymph'], [/fairy|faerie|sprite|pixie/i, 'fairy'],
  [/polar|albino/i, 'polar'], [/\bbear\b/i, 'bear'], [/black tiger|panther/i, 'panther'],
  [/tiger|lion|\bcat\b|bobcat|kitten/i, 'tiger'], [/wolf|hound|chihuahua|\bdog\b|lemur/i, 'wolf'],
  [/buffalo|horse/i, 'buffalo'], [/\brat\b|mouse|marmoset|hamster|hampster|rabbit|bunny|squirrel|piggy|ferret/i, 'rat'],
  [/bogey/i, 'ghoul'], [/o'lantern/i, 'fire'], [/heart of stone/i, 'giant'], [/\bbees\b/i, 'bat'], [/griffon/i, 'wyvern'],
  [/father time/i, 'winter'], [/dagger|sword|blade/i, 'wraith'],
  [/knight|soldier|guard|mercenary|archer|footman|centurion|pawn/i, 'knight'],
];

// ---- sprites for the extra forest events ------------------------------------------
const WELL = [
  '.......y', '......yy', '.....yyy', '...yyyyy', 'yyyyyyyy', 
  'w..yy..w', 'w..YY..w', 'w..yy..w', 'wwwwwwww', 'wddwwddw', 
  'wdwwwwdw', 'dddddddd'
];
const SHRINE = [
  '......CC', '.....CCC', '......CC', '.....CCC', '......cc', 
  '..wwww..', '.wwwwww.', '.wddddw.', '.wwwwww.', 'wwwwwwww', 
  'dddddddd', 'dddddddd'
];
EVENTART.well = render(WELL);
EVENTART.shrine = render(SHRINE);
EVENTART.gambler = P({ style: 'tophat', H: 'k', F: 'S', E: 'd', C: 'r', A: 'W' });
EVENTART.knight = SPRITE.knight;
const STREAM = [
  'gGgGGgGg', 'GGGGGGGG', 'yyy..yyy', 'CCCCCCCC', 'CcCCCCcC', 
  'CCCcCCCC', 'CCCCcCCC', 'CcCCCCCc', 'CCCCCCCC', 'yyy..yyy', 
  'gGgGGgGg', 'GGGGGGGG'
];
EVENTART.stream = render(STREAM);
const GNOME = [        // red cap, white beard, a stick he believes is a spear
  '.....rr.', '....rRRr', '...rRRRr', '..rrrrrr', '..Sssss.', '..skSss.',
  '.wWWWWWW', 'wWWWWWWw', '..yyyyy.', '..yyYyy.', '..y..y..', '..n..n..',
];
EVENTART.gnome = render(GNOME);
const WATERFALL = [    // black wet rock, the fall, the pool at its foot
  '........', '.wBBBBw.', '.wBCBBw.', '..bBBb..', '..BCBb..', '..bBCb..',
  '..BCBb..', '..bBBb..', '...bb...', '.cCCCCc.', 'cCwCCwCc', 'cwwwwwwc',
];
EVENTART.waterfall = render(WATERFALL);
const GARDEN = [
  '.gGGGGg.', 'GGGGGGGG', 'GG....GG', 'GG....GG', 'gG....Gg', 
  'GG....GG', 'GGGG..GG', 'GgGG..gG', 'yyy....y', 'wddw..wd', 
  'dwwd..dw', 'wwwwwwww'
];
EVENTART.garden = render(GARDEN);
const HORSE = [        // a hay bale with binding straps: the stables prop reads at 16px, a front-on horse does not
  '........', '..YYYY..', '.YYYYYY.', 'yyynyyyy', 'yyynyyyy', 'yyynyyyy',
  'yyynyyyy', 'yyynyyyy', 'yyynyyyy', '.yyyyyy.', '..nnnn..', '........',
];
EVENTART.horse = render(HORSE);
const CAMP = [
  '..y.....', '..W....Y', '.WWw..YR', '.WWWw.RY', 'WWWWwwRY', 'WWnnWwoR',
  'WWnnWwRo', 'WWnnWwyy', 'GgGgGgyy', 'gGgGgGgG', 'ggGggGgg', 'nnnnnnnn',
];
EVENTART.camp = render(CAMP);
EVENTART.merc2 = P({ style: 'long', H: 'Y', F: 'S', E: 'G', C: 'g', A: 'y' });
EVENTART.merc3 = P({ bald: true, F: 'G', E: 'd', C: 'y', A: 'r', tusks: true });

// ---- town people with a silhouette of their own ---------------------------------------
// Rows are the LEFT half of a 16 px figure (art.render mirrors them), so a distinguishing
// prop has to sit near column 7 (the centre line): a mug, an orb, a lute, a beard, a brim.
const AUDREY = [      // Crazy Audrey: long magenta hair, flowered dress
  '....MMMM', '...MMMMM', '..MMMMMM', 'MMMMssss', 'MMMMskss', 'MMMMssss',
  'MMM.sssr', 'MM...sss', 'MM.CCCYY', '.MCCCCCC', '..CCCCCC', '..CCCCCC',
];
const GYPSY = [       // fortune teller: red scarf, purple shawl, glowing orb in her hands
  '....RRRR', '...RRRRR', '..RRRRRR', 'RRRRssss', 'RRRRskss', 'RRRRssss',
  'RRR.sssr', 'RR...sss', '..mmmmmm', '.mmmmmmm', '..mmCCCC', '..mmmmmm',
];
const PEDDLER = [     // wide straw brim over a body that is mostly pack
  '....yyyy', '...yyyyy', 'yyyyyyyy', '..yyssss', '..yyskss', '..yyssss',
  '...ysssr', '..nnnnnn', '.nnnnnnn', 'nnnnnnnn', 'nnnYYYYn', '..nnnnnn',
];
const HOARDER = [     // a bald head peering over a heap of coin
  '...sssss', '..ssssss', '..ssskss', '..ssssss', '..sssss.', '.YYYYYYY',
  'YYYYYYYY', 'YYYyyyyy', 'YYYYYYYy', 'yyyyYYYy', 'YYYYYYYY', '.nnnnnnn',
];
const FOILWENCH = [   // barmaid: red hair to the shoulder, white blouse, tray
  '....rrrr', '...rrrrr', '..rrrrrr', 'rrrrssss', 'rrrrskss', 'rrrrssss',
  'rrr.sssr', 'rr...sss', '..WWWWWW', 'WWWWWWWW', 'WWWWWYYY', '..WWWWWW',
];
const OLDMAN = [
  '....WWWW', '...WWWWW', '..WWWWWW', '..Wsssss', '..Wsskss', '..Wsssss',
  '..Wssssd', '...WWWWW', '...WWWWW', '....WWWW', '..dddddd', '.ddddddd',
  'ddd.dddd', 'ddd.dddd', '...ddddd', '...nnnnn',
];
const MERC1 = [
  '......rr', '.....rrr', '...wwwww', '..wwwwww', '..wwwwww', '..wddddd',
  '..wwwwkk', '..wwwwww', '...wwwww', '..WWWWWW', 'wwwwwwww', 'www.wwrr',
  'www.wwrr', 'www.wwrr', '...wwwww', '...ddddd',
];
const MERC4 = [       // hooded mage: shadowed face, blue eye slit, a spell in the hand
  '....wwww', '...wwwww', '..wkkkkk', '..wkkBBB', '..wkkkkk', '..wwwwww',
  '...WWWWr', '...WWWWW', '..WWWWWW', '.WWWWWWW', '..WWWCCC', '..WWWWWW',
];
const BARTENDER = [   // generic innkeep: straw hair, white shirt over a brown apron
  '....yyyy', '...yyyyy', '..yyyyyy', '..ysssss', '..ysksss', '..ysssss',
  '...ssssr', '..WWWWWW', 'WWWWWWWW', 'WWWnnnnn', 'WWWYYnnn', '..WWWWWW',
];
const CEDRIK = [      // Cedrik the Barkeep: dark cap, white moustache, grey shirt, ale
  '....nnnn', '...nnnnn', '..nnnnnn', '..nsssss', '..nsksss', '..nsssss',
  '...WWWWr', '..wwwwww', '.wwwwwww', '.wwnnnnn', '.wwYYnnn', '..wwnnnn',
];
const SETH = [        // a wandering minstrel: muted red hair, green tunic, a lute at his chest
  '....yyyy', '...yyyyy', '..yyyyyy', '..ygssss', '..yyskss', '..yyssss',
  '...ysssr', '..gggggg', '.ggyyyyy', '.ggynnny', '.ggyyyyy', '..gggggg',
];
const HOSTLER = [     // straw hat, leather smock, a bale of hay under one arm
  '....yyyy', '...yyyyy', 'yyyyyyyy', '..yyssss', '..yyskss', '..yyssss',
  '...ysssr', '..dddddd', '.ddddddd', '.dddYYYY', '.ddddYYY', '..dddddd',
];
const PEOPLE = { audrey: AUDREY, gypsy: GYPSY, peddler: PEDDLER, hoarder: HOARDER,
  foilwench: FOILWENCH, oldman: OLDMAN, merc1: MERC1, merc4: MERC4,
  bartender: BARTENDER, hostler: HOSTLER, cedrik: CEDRIK, seth: SETH };
for (const k of Object.keys(PEOPLE)) EVENTART[k] = render(PEOPLE[k]);

// ---- the dead dragon (victory scene) -----------------------------------------------
const DRAGON_DEAD = [
  '..........w.', '.........w..', '..........w.', '......W.rRRR', '.......rRkRR', '......rRRRWd',
  '..rrrrRRRRRd', '.rrrrrrRRYYY', 'rrrrrrrrRYYY', 'rRrRrRrrRYYY', '.rrrrrrrrYYY', '..rr...RRYYY',
];
const DRAGONDEADART = render(DRAGON_DEAD);

// ---- scenes for the screens that had no picture --------------------------------------
const FOREST = [   // 8x12: two canopies, trunks, forest floor
  '.g....g.', 'gGg..gGg', 'GGGggGGG', 'GGG..GGG', 'gGg..gGg', '.n....n.',
  '.n....n.', 'gGg..gGg', 'GGGggGGG', 'GgGggGgG', 'nnnnnnnn', 'nyynnnyn',
];
const GRAVE = [
  '....wwww', '...wWWWW', '..wWWWWd', '..wWWddd', '..wWWWWd', '..wWWWWd',
  '..wWWWWd', '..wwwwww', 'GgGgGgGg', 'gGgGgGgG', 'nnnnnnnn', 'nnnnnnnn',
];
const CHEST = [
  '.Y..Y...', '...YYYYY', '..YyYYyY', '.yyyyyyy', '.yyyyyyy', '.ydyyydy',
  '.yyyyyyy', '.ydyyydy', '.yyyyYYY', '.yyyyYWY', '.ddddddd', '........',
];
const SCROLL = [
  '.nnnnnnn', 'nyllllll', '.lddddll', '.lllllll', '.lddlddl', '.lllllll',
  '.lddddll', '.lllllll', '.lddlddl', '.lllllll', 'nyllllll', '.nnnnnnn',
];
const TROPHY = [
  '..YYYYYY', '.YYWYYYY', 'Y.YWYYYY', 'Y.YWYYYy', 'Y.YYYYYy', '.YYYYYYy',
  '..YYYYyy', '....YYyy', '.....Yyy', '....YYYY', '...yyyyy', '..nnnnnn',
];
EVENTART.forest = render(FOREST);
EVENTART.grave = render(GRAVE);
EVENTART.chest = render(CHEST);
EVENTART.scroll = render(SCROLL);
EVENTART.trophy = render(TROPHY);

// Tag every shipped sprite with a stable key, so a graphical client can name the art
// the screen is showing without guessing from pixels.
MONART.forEach((a, i) => { a.key = 'mon:' + (i + 1); });
Object.entries(SPRITE).forEach(([k, a]) => { a.key = a.key || 'cr:' + k; });
Object.entries(NPCART).forEach(([k, a]) => { a.key = a.key || 'npc:' + k; });
Object.entries(EVENTART).forEach(([k, a]) => { a.key = a.key || 'evt:' + k; });
DRAGONART.key = 'dragon'; DRAGONDEADART.key = 'dragonDead';

// The whole atlas in source form: { key: { w, rows, full } }.  The graphical client
// (public/play.html) draws these pixels on a canvas at any size it likes.
const atlas = () => {
  const o = {};
  const put = a => { if (a && a.key && a.src) o[a.key] = { w: a.w, rows: a.src, full: !!a.full }; };
  MONART.forEach(put); Object.values(SPRITE).forEach(put); Object.values(NPCART).forEach(put);
  Object.values(EVENTART).forEach(put); put(DRAGONART); put(DRAGONDEADART);
  return o;
};

module.exports = {
  mon: L => MONART[L - 1],
  npc: k => NPCART[k],
  dragon: () => DRAGONART,
  dragonDead: () => DRAGONDEADART,
  evt: k => EVENTART[k],
  folk: Object.keys(NPCART),
  pal: RGB,
  atlas,
  // Everything by name, for tools/sprite-sheet.py
  all: () => ({
    ...Object.fromEntries(MONART.map((a, i) => ['level ' + (i + 1), a])),
    ...Object.fromEntries(Object.entries(SPRITE).map(([k, v]) => ['creature ' + k, v])),
    ...Object.fromEntries(Object.entries(NPCART).map(([k, v]) => ['npc ' + k, v])),
    ...Object.fromEntries(Object.entries(EVENTART).map(([k, v]) => ['scene ' + k, v])),
    'boss dragon': DRAGONART, 'boss dragon dead': DRAGONDEADART,
  }),
  // Choose a sprite that fits a creature name, falling back to the sprite of its level.
  forName(name, L) {
    for (const [re, key] of BYNAME) if (re.test(name)) return SPRITE[key];
    return MONART[L - 1];
  },
};
