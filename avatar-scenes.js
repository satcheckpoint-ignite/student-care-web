// Original artwork for the four avatar families, on a shared 800 x 300 stage.
// Render only the selected illustration. All SVG markup is built from the fixed shapes below.
const times = (n, paint) => Array.from({ length: n }, (_, i) => paint(i)).join('');
const group = (x, y, s, html, rotate = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${s})">${html}</g>`;
const fill = (d, c) => `<path fill="${c}" d="${d}"/>`;
const line = (d, c, w = 2) => `<path fill="none" stroke="${c}" stroke-width="${w}" d="${d}"/>`;
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const oval = (x, y, w, h, c) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}"/>`;
const rect = (x, y, w, h, c, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const stars = (x, y, r, c) => group(x, y, r / 10, fill('M0 -12 Q1 -2 9 0 Q1 2 0 12 Q-1 2 -9 0 Q-1 -2 0 -12Z', c));
const url = (id) => 'url(#' + id + ')';
const stops = (colors) =>
  colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('');
const grad = (id, colors, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x2="${x2}" y2="${y2}">${stops(colors)}</linearGradient>`;
const glow = (id, c) => `<radialGradient id="${id}">${stops([c, c.slice(0, 7) + '00'])}</radialGradient>`;
const anim = (cl, inner, period, delay = 0) =>
  `<g class="scene-motion ${cl}" style="--t:${period}s;--d:-${delay}s">${inner}</g>`;
const cloud = (x, y, s, color) =>
  group(
    x,
    y,
    s,
    fill('M-76 0 Q-75 -9 -55 -8 Q-53 -21 -31 -19 C-18 -59 25 -51 31 -25 Q52 -34 60 -10 Q86 -10 90 0Z', color),
  );
const leaf = (x, y, a, s, c, vein) =>
  group(
    x,
    y,
    s,
    fill('M0 0C-22 -11 -13 -38 0 -49C13 -34 20 -10 0 0', c) + line('M0 2Q-3 -18 0 -37', vein || '#fff7c484', 1.5),
    a,
  );
const vine = (x, y, h, flip = 1) =>
  `<g transform="translate(${x} ${y}) scale(${flip} 1)">` +
  line(`M0 0 q-12 ${h * 0.25} -2 ${h * 0.5} t-4 ${h * 0.49}`, '#577f54', 2.5) +
  times(Math.floor(h / 13), (i) =>
    group(
      -2 - 4 * Math.sin(i * 0.78),
      i * 13 + 3,
      0.95 - i * 0.035,
      fill('M0 0Q18 -4 23 18Q1 20 0 0', ['#568457', '#79a451', '#98b858', '#699455'][i % 4]) +
        line('M0 0L16 13', '#f4ecaa88', 1.4),
      i % 2 ? 92 : 4,
    ),
  ) +
  '</g>';
const wrap = (defs, scene) =>
  `<svg class="scene" viewBox="0 0 800 300" preserveAspectRatio="none" aria-hidden="true" focusable="false" stroke-linejoin="round" stroke-linecap="round"><defs>${defs}</defs>${scene}</svg>`;
const brush = (x, y, len, col) => rect(x, y, len, 2, col, 1);

function readingCorner() {
  const defs =
    grad('roomSky', ['#82cfdc', '#ffedd4', '#ffd089']) +
    grad('desk', ['#efb372', '#fdcf97', '#f1b57a']) +
    grad('papers', ['#e9b58a', '#fff2cd']) +
    grad('rwall', ['#f7b376', '#fed5a2', '#f7ac69'], 0.95, 0.14) +
    glow('rday', '#fffbd6');
  let s = rect(0, 0, 800, 300, url('rwall')) + rect(97, 0, 630, 215, url('roomSky'));
  s +=
    dot(272, 82, 109, url('rday')) +
    dot(272, 82, 37, '#fffddd') +
    cloud(180, 65, 0.83, '#fffcf4c9') +
    cloud(389, 97, 1.1, '#fffdf4d5') +
    cloud(591, 63, 0.71, '#fffef6cf');
  s +=
    fill('M100 142Q181 75 292 127T466 125T690 93V221H95Z', '#9cb9a6') +
    fill('M108 120Q199 108 237 153Q290 170 390 137T603 140Q653 85 720 118V218H88Z', '#85a281');
  s += times(9, (i) => {
    let h = 48 + ((i * 31) % 41),
      c = ['#f3d59f', '#f6b582', '#fff3c5'][i % 3];
    return group(
      116 + i * 68,
      208 - h,
      1,
      rect(0, 0, 69, h, c) +
        fill('M-4 0L16 -16H50L73 0Z', ['#c7785c', '#d79660', '#c57e64'][i % 3]) +
        times(3, (j) => rect(10 + j * 18, 9, 9, 14, '#b98165', 2) + rect(10 + j * 18, 32, 9, 14, '#cf9670', 2)),
    );
  });
  s += times(16, (i) =>
    group(
      120 + i * 39,
      195,
      1,
      rect(0, -10, 5, 35, '#a47c45') +
        dot(0, -12, 20 + ((i * 7) % 17), ['#dfc562', '#93b36b', '#b8c773'][i % 3]) +
        dot(-10, -22, 16 + ((i * 3) % 11), ['#ffdd69', '#cfdb72', '#8eaf60'][i % 3]),
    ),
  );
  s += rect(90, 194, 644, 25, '#e59755') + rect(92, 188, 638, 14, '#fff0ce');
  for (const x of [137, 355, 596, 694])
    s +=
      rect(x - 7, -2, 22, 199, '#e1a063') +
      rect(x - 8, -2, 16, 193, '#fff0cc') +
      rect(x - 9, 0, 4, 191, '#fffbe7');
  s += rect(99, 40, 621, 11, '#ffefc1') + rect(99, 51, 621, 4, '#e6995e') + rect(99, 39, 621, 4, '#fffbe3');
  s +=
    rect(92, 206, 640, 12, '#cc743f', 3) +
    rect(82, 197, 655, 13, '#ffcc83', 3) +
    rect(81, 196, 656, 6, '#fff1b5', 2);
  s +=
    fill('M660 0H800V226Q685 176 660 0', '#c3733d62') +
    fill('M653 -12C625 45 668 143 738 165L694 238Q742 252 823 228V-12Z', '#e68450') +
    fill(
      'M657 -15Q623 78 748 160Q687 61 716 -9M722 238L754 171L750 238Q737 246 722 238M774 -12Q765 66 789 159Q742 97 741 -12',
      '#ffbb73',
    ) +
    fill('M745 159L787 148L792 161L742 173Z', '#ad5533');
  s += anim(
    'sunbeam',
    fill('M172 -20H309L536 300H59ZM369 -20H405L626 300H555ZM561 0H592L754 274H683Z', '#fff5c665'),
    7,
  );
  s +=
    rect(0, 228, 810, 80, url('desk')) +
    rect(0, 225, 810, 5, '#ffe3a3') +
    fill('M89 229L229 229L343 300H162ZM302 229L456 229L560 300H412ZM550 229L652 229L765 300H678Z', '#fff9bf66');
  s += times(18, (i) =>
    brush(120 + ((i * 139) % 670), 233 + ((i * 31) % 65), 31 + ((i * 11) % 51), i % 2 ? '#e9a3649a' : '#ffe9b096'),
  );
  // A terracotta plant by the window.
  let plant =
    oval(0, 2, 75, 8, '#a85b3445') +
    line(
      'M6 -44Q10 -111 -35 -139M-6 -42Q-1 -124 39 -145M2 -51Q-22 -100 -59 -96M23 -58Q32 -103 64 -103',
      '#4e7c47',
      4,
    );
  for (const a of [
    [-19, -114, -34, 1.4, '#6d9649'],
    [-14, -100, -71, 1.2, '#a5b94f'],
    [-4, -87, -5, 1.5, '#497e52'],
    [12, -109, 38, 1.6, '#89b45a'],
    [17, -130, -5, 1.2, '#477a4d'],
    [21, -92, 54, 1.45, '#547f39'],
    [-26, -76, -62, 1.27, '#34674a'],
    [29, -61, 62, 1, '#729040'],
    [2, -60, 14, 1.37, '#a3b64e'],
    [12, -59, 73, 0.82, '#76a249'],
    [-14, -62, -39, 0.81, '#8baf54'],
  ])
    plant += leaf(...a);
  plant +=
    fill('M-39 -64L-31 -10Q-30 4 0 4T32 -10L40 -64Z', '#be5939') +
    fill('M-39 -64L-30 -11Q-4 2 12 -4L19 -64Z', '#eb8856') +
    rect(-44, -70, 88, 15, '#ffad6a', 4) +
    rect(-43, -69, 83, 4, '#ffd48b', 2) +
    line('M-32 -32Q0 -26 33 -32M-32 -24Q0 -17 32 -24', '#ffd499', 2);
  s += group(741, 251, 0.91, anim('plantSway', plant, 8));
  s += vine(781, -6, 84, -1) + vine(754, -8, 46) + vine(705, -7, 58, -1);
  const book = (w, c, t) =>
    rect(-w / 2, 0, w, 21, c, 5) +
    rect(-w / 2 + 7, 4, w - 7, 13, url('papers'), 2) +
    line(`M${-w / 2 + 11} 9h${w * 0.54}m8 0h19`, '#d8af85', 1) +
    rect(w / 2 - 28, 4, 26, 13, c, 1) +
    line(`M${w / 2 - 20} 4v13m7 0V4`, t, 1.5);
  s +=
    oval(207, 263, 113, 10, '#ad562545') +
    group(199, 239, 1, book(162, '#aa4947', '#f2a863')) +
    group(185, 219, 1, book(145, '#62837b', '#92bd9e'), -2) +
    group(207, 199, 1, book(148, '#dc8539', '#ffd37a')) +
    group(193, 174, 1, book(122, '#9c5659', '#f6af6a'), 3);
  let cup =
    oval(0, 0, 64, 9, '#b75b385d') +
    line('M-25 -56Q-73 -69 -54 -31Q-45 -22 -29 -21', '#fef2d7', 10) +
    fill('M-38 -65H38L33 -17Q32 0 0 0T-33 -17Z', '#ffe6bb') +
    fill('M15 -64H38L33 -17Q31 -2 3 -1Q26 -6 15 -64', '#e3a86f') +
    oval(0, -65, 38, 9, '#fffbe7') +
    oval(0, -64, 31, 5, '#9c5337') +
    rect(-17, -48, 29, 29, '#ffbb34', 9) +
    line('M-10 -34l6 6l11 -12', '#802134', 3);
  for (let i = 0; i < 2; i++)
    cup += anim('steam', line(`M${i * 20 - 10} -75q-9 -9 0 -17t0 -17`, '#fff8e1', 4), 3.6, i * 1.75);
  s += group(303, 273, 0.92, cup);
  let pen =
    oval(0, 0, 43, 6, '#a754364f') +
    times(4, (i) =>
      group(
        i * 6 - 12,
        -35,
        1,
        rect(-4, -92, 8, 93, ['#fcb834', '#a4433c', '#518c84', '#f6954e'][i]) +
          fill('M-4 -92L0 -105L4 -92', '#ffe3b0') +
          fill('M-1.6 -100L0 -105L1.6 -100', '#683943'),
        i * 11 - 16,
      ),
    );
  pen +=
    fill('M-32 -67H32L27 -7Q24 3 0 3T-27 -7Z', '#548779') +
    fill('M-32 -67H5L3 2Q-24 3 -27 -7Z', '#79ac94') +
    rect(-33, -69, 66, 8, '#9fd8b1', 3) +
    line('M-28 -20Q-6 -12 26 -20', '#a5d3a7', 2);
  s += group(651, 261, 0.92, pen);
  s += times(19, (i) =>
    anim(
      'motes',
      dot(141 + ((i * 139) % 600), 38 + ((i * 73) % 199), 1.3 + (i % 3) * 0.7, '#fffde5'),
      5 + (i % 4),
      (i * 2.37) % 6,
    ),
  );
  return wrap(defs, s);
}

function forest() {
  const defs =
    grad('fsky', ['#8bcfce', '#f4ecc0', '#ffdd90']) +
    grad('fmeadow', ['#c7df78', '#599e59']) +
    glow('fsun', '#fffcc5');
  let s =
    rect(0, 0, 800, 300, url('fsky')) +
    dot(312, 53, 102, url('fsun')) +
    dot(312, 53, 31, '#fff8c0') +
    cloud(182, 53, 0.78, '#fffdf1b3') +
    cloud(416, 81, 0.84, '#fffce7b0') +
    cloud(638, 89, 1.2, '#fffcebdb');
  s +=
    fill('M91 156L155 90L202 111L250 69L338 131L410 85L527 142L607 65L644 89L730 41L825 118V260H88Z', '#90bb9b') +
    fill('M97 157L250 69L227 116L206 119L188 151ZM542 137L607 65L601 111L578 124L562 155Z', '#b5d3a4');
  s += fill('M50 160Q110 117 201 134T330 127Q410 91 487 144Q543 86 614 129Q679 89 808 93V233H79Z', '#669f83');
  const tree = (x, y, k, c, h) =>
    group(
      x,
      y,
      k,
      rect(-3, -38, 7, 41, '#765139') +
        fill('M0 -129L-23 -80L-13 -84L-33 -44L-20 -49L-44 -12Q-10 0 44 -12L21 -49L32 -44L12 -84L24 -80Z', c) +
        fill('M0 -129L-23 -80L-13 -84L-33 -44L-20 -49L-44 -12L-3 -28L-13 -26L-1 -56L-11 -53L0 -91L-7 -85Z', h),
    );
  s += times(27, (i) =>
    tree(84 + i * 28, 188 + 9 * Math.sin(i), 0.4 + ((i * 11) % 27) * 0.014, '#518973', '#75a881'),
  );
  s +=
    fill('M61 194Q178 153 314 188T566 186Q681 133 819 164V313H56Z', '#8cc372') +
    fill('M-30 231Q178 165 365 195T833 177V314H-30Z', url('fmeadow'));
  s +=
    tree(378, 195, 0.86, '#31765e', '#67a261') +
    tree(66, 223, 1.24, '#29644e', '#558d5f') +
    tree(154, 208, 1.44, '#256955', '#4a9063');
  // Timber cabin and winding path.
  s +=
    fill(
      'M225 195Q296 205 260 219C106 250 208 254 267 303H415C276 261 184 252 292 225Q351 204 245 193Z',
      '#edd498',
    ) + line('M237 216Q177 235 201 248T253 274', '#ffe8a2', 5);
  let c =
    oval(2, 0, 95, 9, '#51845669') +
    rect(-70, -60, 137, 60, '#9a4a29') +
    fill('M-70 -61L-22 -112L25 -61V0H-70Z', '#cf7841');
  c += times(6, (i) => line(`M-70 ${-5 - i * 10}h91`, '#9b4c26', 2) + line(`M25 ${-6 - i * 10}h41`, '#733e2d', 2));
  c += rect(-35, -43, 24, 43, '#6b3b2b', 5) + rect(-31, -39, 16, 39, '#8c4929', 3) + dot(-19, -19, 2, '#ffdc6e');
  const win = (x, y) =>
    group(
      x,
      y,
      1,
      rect(-11, -13, 22, 26, '#783b2a', 2) +
        rect(-8, -10, 16, 20, '#ffda6c') +
        line('M0 -10V10M-8 -2H8', '#aa5930', 2) +
        rect(-13, 12, 26, 4, '#ffe0a5', 1),
    );
  c +=
    win(-54, -30) +
    win(5, -30) +
    win(44, -30) +
    dot(-22, -69, 10, '#874129') +
    dot(-22, -69, 7, '#ffd273') +
    line('M-22 -75v12m-6 -6h12', '#ab5d2f', 2);
  c += rect(31, -116, 18, 34, '#995b3c') + rect(29, -119, 22, 7, '#c7784b', 2);
  for (let j = 0; j < 3; j++) c += anim('smoke', dot(40, -122, 7, '#fffef3cd'), 6, 2 * j);
  c +=
    fill('M-22 -116L40 -111L85 -55L29 -52Z', '#ab4531') +
    times(5, (i) => line(`M${-17 + 10 * i} -108l41 51`, '#df7045', 3)) +
    line('M-79 -51L-22 -116L30 -52L82 -54', '#773a29', 10) +
    line('M-79 -54L-22 -119L30 -55L82 -58', '#ffd584', 5) +
    rect(-41, -3, 36, 5, '#ffcf90', 2);
  s += group(257, 193, 0.89, c);
  s +=
    tree(332, 209, 0.64, '#21644f', '#48975c') +
    tree(115, 256, 1.51, '#23594d', '#3c8355') +
    tree(624, 194, 1.18, '#387b62', '#5ca367') +
    tree(708, 176, 1.76, '#286852', '#479359') +
    tree(759, 229, 1.87, '#215643', '#397b51');
  s +=
    line('M144 207l63 5M287 207l65 -9M142 214l64 5M285 214l63 -9', '#a67640', 4) +
    times(9, (i) =>
      group(
        i < 4 ? 144 + i * 17 : 288 + (i - 4) * 16,
        i < 4 ? 198 + i : 198 - (i - 4) * 2,
        1,
        rect(0, 0, 6, 25, '#98663e', 2) + rect(0, 0, 3, 22, '#ebbc7c', 2),
      ),
    );
  s += fill('M531 272Q662 173 800 188V315H0L-10 200Q159 166 242 290Q392 253 531 272Z', '#78aa52');
  for (const [x, y] of [
    [82, 245],
    [161, 273],
    [674, 258],
    [751, 227],
    [786, 218],
    [637, 293],
    [218, 318],
    [746, 301],
  ])
    s += group(
      x,
      y,
      1,
      times(8, (j) =>
        dot(
          -37 + j * 10,
          -8 - 24 * Math.cos(j * 0.22),
          14 + 7 * (j % 2),
          ['#337759', '#4c9152', '#60a147'][j % 3],
        ),
      ) + oval(1, 14, 62, 36, '#327654'),
    );
  s += times(25, (i) => {
    const x = i < 10 ? 88 + i * 17 : 603 + (i - 10) * 14,
      y = 239 + ((i * 13) % 58);
    return group(
      x,
      y,
      0.42 + (i % 4) * 0.11,
      line('M0 2Q3 21 -4 25', '#396c43', 2) +
        times(5, (j) => group(0, 0, 1, oval(0, -6, 4.5, 6.2, i % 3 ? '#fffad6' : '#ffc047'), j * 72)) +
        dot(0, 0, 4, '#f69d3d'),
      i % 2 ? 18 : -19,
    );
  });
  s +=
    fill('M720 -7L709 33Q752 69 783 165L773 269L811 284V-7Z', '#644830') +
    line('M743 41Q797 80 784 174', '#936039', 7);
  s += times(13, (i) =>
    dot(550 + i * 23, -15 + Math.sin(i) * 21, 28 + i * 2, ['#2c7052', '#438354', '#699840'][i % 3]),
  );
  s += vine(731, -2, 90) + vine(672, -2, 61, -1);
  for (let i = 0; i < 7; i++)
    s += anim(
      'leaffall',
      group(
        [164, 227, 324, 681, 710, 746, 578][i],
        0,
        1,
        anim(
          'spinleaf',
          leaf(0, 8, 40, 0.4, ['#de9b30', '#a9c138', '#f6ca45', '#8ebd44'][i % 4]),
          3 + i * 0.38,
          i,
        ),
      ),
      8 + i * 0.69,
      1.65 * i + 0.4,
    );
  return wrap(defs, s);
}

function sea() {
  const defs =
    grad('aqua', ['#85ece7', '#3cc1d1', '#198bb3', '#176292']) +
    grad('reefRay', ['#e7fffa83', '#d4fffb00']) +
    grad('sand', ['#ffe1ac', '#eab580']) +
    glow('aquaSun', '#dafffa');
  let s = rect(0, 0, 800, 300, url('aqua')) + dot(307, -29, 248, url('aquaSun'));
  s += anim(
    'shimmer',
    fill(
      'M195 -10H254L82 248H-50ZM328 -10H397L189 261H80ZM417 -5H443L303 263H258ZM600 -2H682L514 259H376ZM736 -5H767L673 219H606Z',
      url('reefRay'),
    ),
    9,
  );
  s +=
    fill('M0 0H800V13Q765 1 732 13T639 12T536 14T397 10T256 16T120 9T0 14Z', '#c2fff1aa') +
    times(19, (i) =>
      group(i * 43, 17 + ((i * 19) % 21), 0.5 + (i % 3) * 0.22, line('M0 0q22 -5 42 0', '#eafffba8', 2.5)),
    );
  s +=
    fill(
      'M-3 167Q82 188 164 136Q172 170 209 191Q243 208 269 199L316 221Q490 174 560 205Q608 154 654 161Q703 185 808 92V310H0Z',
      '#1876a28a',
    ) + fill('M95 270Q191 214 333 243T563 261Q724 234 809 159V313H68Z', '#155a88ad');
  const weed = (x, y, k, col, a) =>
    group(
      x,
      y,
      k,
      fill('M0 0C-28 -19 1 -56 -9 -73Q-32 -111 -10 -135C-16 -92 18 -84 7 -50Q-4 -28 10 0Z', col) +
        line('M2 -2C-17 -34 10 -45 -6 -79', '#f0ffcc47', 2),
      a,
    );
  s += times(16, (i) =>
    weed(
      i < 8 ? 65 + i * 16 : 674 + (i - 8) * 17,
      251,
      0.62 + ((i * 7) % 9) * 0.08,
      ['#126c8c', '#236b9a', '#268fb0'][i % 3],
      i % 2 ? 10 : -15,
    ),
  );
  s +=
    fill('M0 267Q138 201 330 255T641 249Q715 220 808 223V305H0Z', url('sand')) +
    fill('M104 283Q202 244 342 265T620 266T800 239V265Q705 250 646 278T351 286T104 302Z', '#ffeac3a9');
  const coral = (x, y, k, color, lit, a) =>
    group(
      x,
      y,
      k,
      line(
        'M0 0Q-6 -38 0 -78M-2 -29Q-32 -21 -35 -53M-2 -45Q29 -44 25 -85M-35 -43Q-51 -42 -53 -63M-31 -37Q-19 -44 -22 -66M24 -58Q42 -58 40 -73M-1 -60Q-14 -66 -10 -85',
        color,
        10,
      ) + line('M-4 -8Q-6 -42 -2 -78M-9 -30Q-34 -25 -37 -52M26 -72L26 -82', lit, 2.3),
      a,
    );
  const rock = (x, y, k, c) =>
    group(
      x,
      y,
      k,
      fill('M-65 4Q-58 -31 -36 -35L-26 -46Q18 -70 33 -37Q54 -40 67 4Z', c) +
        fill('M-39 -30Q-11 -73 23 -43Q-14 -39 -10 -27Z', '#ffffff36'),
    );
  const tube = (x, y, k, angle) =>
    group(
      x,
      y,
      k,
      fill('M-9 10L-16 -58H16L9 10Z', '#e79947') +
        oval(0, -58, 16, 7, '#ffd882') +
        oval(0, -58, 10, 4, '#a95c48') +
        line('M-10 -46L-5 -9', '#ffd783', 3),
      angle,
    );
  s +=
    coral(257, 241, 1.12, '#fb6d60', '#ffb48a', 10) +
    coral(180, 241, 0.88, '#ffa050', '#ffdb93', -16) +
    coral(718, 227, 1.34, '#f87578', '#ffd0a6', 6);
  for (let i = 0; i < 9; i++)
    s += weed(
      i < 5 ? 81 + i * 22 : 670 + i * 15,
      252,
      0.59 + i * 0.04,
      ['#289e83', '#13a892', '#69d0a8'][i % 3],
      (i % 3) * 18 - 19,
    );
  s +=
    rock(725, 261, 1.18, '#5062a0') +
    rock(162, 270, 1.54, '#5579ad') +
    rock(254, 263, 0.63, '#4472a6') +
    tube(649, 266, 1.07, -19) +
    tube(673, 273, 1.23, 1) +
    tube(693, 279, 0.77, 14) +
    rock(632, 291, 0.74, '#3c668c') +
    rock(704, 302, 0.9, '#315279') +
    rock(782, 289, 1.21, '#2a6380');
  s += coral(778, 307, 1.22, '#ff9573', '#ffcd84', 8) + coral(178, 282, 1.02, '#f38492', '#ffd1b2', -10);
  s += times(25, (i) =>
    oval(180 + ((i * 137) % 470), 268 + ((i * 7) % 33), 3 + (i % 6), 1 + (i % 2), i % 3 ? '#dd9f69' : '#fff7d6'),
  );
  s += group(
    290,
    277,
    1,
    fill('M0 -22Q6 -6 24 -9Q11 3 16 19Q2 9 -15 21Q-11 5 -23 -5Q-6 -5 0 -22Z', '#f07847') +
      times(5, (i) => group(0, 0, 1, dot(0, -10, 2, '#ffd299'), i * 72)),
    -20,
  );
  function fish(x, y, k, c, back = false) {
    const fishy =
      anim('tail', fill('M-18 0Q-31 -13 -39 -12L-35 0L-39 13Q-26 11 -18 0Z', c), 1.49, x % 3) +
      fill('M-17 -8Q-7 -25 9 -12L-1 -7Z', c) +
      oval(0, 0, 26, 15, c) +
      fill('M-15 -12Q-19 1 -14 13L-7 14Q-12 1 -8 -14M6 -14Q1 -2 6 14L11 14Q6 2 11 -13Z', '#fff9d9') +
      dot(17, -2, 3, '#21425d') +
      dot(18, -3, 1.2, '#fff') +
      fill('M1 2Q-20 -5 -7 10Q0 10 1 2', '#e38235');
    return group(
      x,
      y,
      k,
      anim('swimmer', back ? '<g transform="scale(-1 1)">' + fishy + '</g>' : fishy, 7 + (x % 4), y % 6),
    );
  }
  s +=
    fish(248, 95, 1, '#ff9943') +
    fish(189, 127, 0.57, '#ffd954') +
    fish(701, 71, 0.83, '#ffca45', true) +
    fish(747, 95, 0.48, '#ff9777', true);
  s += times(6, (i) =>
    group(295 + i * 16, 168 - ((i * 29) % 51), 0.57, fill('M-12 -5L-12 5L-5 1Q4 9 12 0Q4 -9 -5 -1Z', '#10658699')),
  );
  for (let i = 0; i < 22; i++) {
    const x = [184, 224, 279, 315, 358, 614, 648, 709, 767][i % 9] + ((i * 7) % 21),
      r = [4, 7.5, 5, 10, 3, 6.5, 3][i % 7];
    s += anim(
      'bubble',
      group(
        x,
        0,
        r / 10,
        `<circle r="10" stroke="#ecfffbcd" fill="#e0fffb21" stroke-width="1.2"/>` +
          line('M-6 -2Q-5 -6 -1 -7', '#fff', 2.3),
      ),
      5 + ((i * 1.31) % 6),
      0.6 + ((i * 4.63) % 8),
    );
  }
  return wrap(defs, s);
}

function skyCastle() {
  const defs =
    grad('violet', ['#7762c6', '#b08ada', '#f6b3d1', '#ffdcad']) +
    grad('clouds', ['#fff6df', '#ffcbe1', '#d3a0df']) +
    grad('bigClouds', ['#ffedfb', '#c3a4f7']) +
    grad('spires', ['#5350a1', '#865bba']) +
    grad('walls', ['#ffdbc0', '#fff1d5', '#f0a9be'], 0.88, 0.1) +
    grad('grass', ['#ad7bd4', '#6e53a8']) +
    glow('mglow', '#fbf4a7b3');
  let s = rect(0, 0, 800, 300, url('violet'));
  s +=
    dot(685, 69, 92, url('mglow')) +
    group(
      687,
      66,
      1,
      fill('M0 -34A36 36 0 1 0 32 14A31 31 0 0 1 0 -34', '#fff5c1') + stars(15, -12, 10, '#fffbd5'),
      -9,
    );
  s += times(63, (i) => dot(116 + ((i * 227) % 679), (i * 133) % 187, (i % 3) * 0.4 + 0.65, '#fffcf1bd'));
  s += anim(
    'comet',
    line('M0 0l35 -15', '#fffce5ab', 2) + line('M15 -7l39 -16', '#ffffff55', 1) + stars(0, 0, 6, '#fff3c8'),
    11,
    5,
  );
  s +=
    cloud(127, 144, 1.24, '#ffdaee82') +
    cloud(625, 191, 1.34, '#ffdcf2c1') +
    cloud(746, 150, 0.68, '#ffd5eb88') +
    cloud(316, 195, 1.03, '#ffecf3b5');
  const tower = (x, y, k, flag = false) =>
    group(
      x,
      y,
      k,
      rect(-16, -77, 32, 78, url('walls'), 3) +
        rect(-20, -84, 40, 17, '#de90aa', 4) +
        rect(-20, -77, 40, 6, '#ffdaaf', 2) +
        fill('M-21 -84Q-7 -107 0 -135Q7 -107 21 -84Z', url('spires')) +
        fill('M-18 -85L0 -130L-3 -85Z', '#b885de') +
        line('M-21 -84h42', '#ffe7a0', 3) +
        fill('M-5 -41V-53Q0 -67 5 -53V-41Z', '#8d5c99') +
        line('M0 -52v8', '#ffdd8a', 3) +
        dot(0, -136, 3.3, '#ffd475') +
        (flag
          ? line('M0 -136v-24', '#704583', 2) +
            fill('M1 -161Q14 -165 26 -156Q14 -158 1 -148Z', '#ec567a') +
            dot(0, -162, 2.5, '#ffebc5')
          : ''),
    );
  let castle =
    fill('M-81 0Q-62 28 -33 33L-27 51L-17 44L0 64L19 43L41 38L52 19L74 10L81 -4Z', url('grass')) +
    fill('M-68 5L-44 16L-29 43L-27 16L-5 21L7 49L13 14L37 15L40 32L65 5Z', '#be76bc') +
    oval(0, -3, 83, 17, '#9475c0') +
    oval(0, -8, 83, 13, '#ebabe0');
  castle +=
    tower(1, -18, 1.06, true) +
    tower(32, -23, 0.78) +
    tower(-35, -27, 0.69, true) +
    rect(-52, -57, 104, 48, url('walls')) +
    fill('M-56 -54L-40 -75H45L57 -54Z', '#965cb1') +
    line('M-56 -54H56', '#ffc686', 3);
  castle +=
    fill('M-24 -9V-59L0 -86L24 -59V-9Z', '#fff2d4') +
    line('M-29 -56L0 -86L29 -56', '#7753a9', 7) +
    line('M-29 -58L0 -88L29 -58', '#eb91bc', 2) +
    dot(0, -56, 10, '#ce729d') +
    dot(0, -56, 7, '#9270c3') +
    stars(0, -56, 6, '#ffec9b');
  castle +=
    fill('M-12 -6V-28Q0 -51 12 -28V-6Z', '#99588c') +
    line('M0 -32v24', '#cf86a0', 1.5) +
    tower(-56, -9, 0.63) +
    tower(56, -9, 0.61, true);
  castle += times(7, (i) =>
    dot(i % 2 ? -73 + i * 5 : 75 - i * 5, -11, 7 + (i % 3) * 2, i % 2 ? '#d979ab' : '#fb9ca9'),
  );
  castle +=
    fill('M-10 -7Q-9 8 24 22T33 60L52 57Q69 30 36 17T10 -7Z', '#ffe2b0') +
    line('M-3 -6Q-2 4 31 19T44 53', '#fff5d6', 3);
  s += group(265, 213, 0.91, anim('floating', castle, 8.5));
  s += group(
    726,
    190,
    0.51,
    anim(
      'floating',
      fill('M-61 0L-17 42L8 28L23 41L67 0Z', '#9166b2') +
        oval(0, -4, 67, 16, '#ffb9e0') +
        tower(-20, -8, 0.71, true) +
        tower(13, -9, 0.51),
      7,
      3,
    ),
  );
  s += times(12, (i) => cloud(65 + i * 71, 283 - ((i * 193) % 51), 0.91 + (i % 3) * 0.4, url('clouds')));
  s += anim(
    'dream',
    times(7, (i) => cloud(100 + i * 111, 299 - ((i * 3) % 4) * 12, 1.37 + (i % 3) * 0.32, url('bigClouds'))),
    14,
  );
  s += fill(
    'M34 310V279Q86 225 148 269Q169 208 216 252Q255 209 304 260Q357 233 400 281L555 286Q595 229 656 254Q691 204 740 235Q788 162 835 203V313Z',
    url('clouds'),
  );
  s += cloud(740, 313, 1.66, '#ffeafa') + cloud(354, 314, 1.02, '#ffefeb') + cloud(149, 322, 1.37, '#fff0fa');
  const sparkles = [
    [162, 62, 8],
    [199, 29, 5],
    [345, 45, 13],
    [384, 113, 5],
    [362, 185, 9],
    [216, 253, 8],
    [604, 111, 8],
    [654, 176, 11],
    [637, 54, 6],
    [761, 42, 9],
    [785, 163, 11],
    [717, 251, 7],
    [305, 89, 6],
    [143, 176, 12],
    [457, 26, 5],
    [575, 25, 6],
  ];
  s += sparkles
    .map(([x, y, r], i) =>
      group(
        x,
        y,
        1,
        anim(
          'blinkStar',
          stars(0, 0, r, i % 3 ? '#fff5ba' : '#fffcef') + dot(0, 0, r * 0.32, '#fff'),
          2.7 + (i % 4) * 0.65,
          (i * 0.83) % 3,
        ),
      ),
    )
    .join('');
  return wrap(defs, s);
}

const illustrations = [readingCorner, forest, sea, skyCastle];

export function sceneSVG(family, preview = false) {
  // Gradients must stay distinct while both the picker and the banner are visible.
  const prefix = (preview ? 'picker-' : 'home-') + family + '-';
  return illustrations[family]()
    .replaceAll('id="', 'id="' + prefix)
    .replaceAll('url(#', 'url(#' + prefix);
}
