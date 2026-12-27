/* Utah Runway — dithered scene engine.
   Scenes are painted into a low-resolution buffer (one dot = 2 CSS px) as
   continuous tone, then reduced to two inks with an 8x8 ordered dither, so
   brightness becomes dot density. Sprites and accents are stamped on top in
   flat colour. The main scene is driven by scroll progress p (0..1):
   morning flight -> landing -> town -> friends -> hosts. Daylight throughout; only the finale is dusk. */
(() => {
  'use strict';

  const B8 = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
  const rgb = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  const PAL = [rgb(11, 12, 14), rgb(244, 239, 230), rgb(255, 90, 31), rgb(47, 107, 246), rgb(255, 196, 61)];
  const DARK = 0, LIGHT = 1, ORANGE = 2, BLUE = 3, YELLOW = 4;

  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const lerp = (a, b, e) => a + (b - a) * e;
  const ease = (e) => e * e * (3 - 2 * e);
  const smooth = (a, b, x) => ease(clamp((x - a) / (b - a)));
  const h2 = (x, y) => {
    let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const vn1 = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h2(i, s) * (1 - u) + h2(i + 1, s) * u; };
  const vn2 = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v);
  };
  const peaks = (x, s, oct) => {
    let a = 0, amp = 0.5, fr = 1;
    for (let o = 0; o < oct; o++) { a += (1 - Math.abs(2 * vn1(x * fr, s + o * 17) - 1)) * amp; amp *= 0.5; fr *= 2.1; }
    return a;
  };

  /* ---------- 3x5 pixel font ---------- */
  const FONT = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
    F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
    K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '111101101101101', O: '111101101101111',
    P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101010010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
    Z: '111001010100111', '!': '010010010000010', '?': '110001010000010', '.': '000000000000010',
    '<': '000101111111010', // heart
  };

  class Surface {
    resize(W, H) { this.W = W; this.H = H; this.L = new Uint8ClampedArray(W * H); this.K = new Uint8Array(W * H); }
    px(x, y, k) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.W && y < this.H) this.K[y * this.W + x] = k + 1; }
    rect(x, y, w, h, k) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, k); }
    box(x, y, w, h, edge, fill) { this.rect(x, y, w, h, edge); if (w > 2 && h > 2) this.rect(x + 1, y + 1, w - 2, h - 2, fill); }
    // tone (0..1) that will be dithered, replacing any flat colour there
    lum(x, y, w, h, v) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const X = (x + i) | 0, Y = (y + j) | 0;
        if (X >= 0 && Y >= 0 && X < this.W && Y < this.H) { this.K[Y * this.W + X] = 0; this.L[Y * this.W + X] = v * 255; }
      }
    }
    sprite(spr, x, y, map) {
      x = Math.round(x); y = Math.round(y);
      for (let j = 0; j < spr.length; j++) for (let i = 0; i < spr[j].length; i++) {
        const k = map[spr[j][i]];
        if (k !== undefined) this.px(x + i, y + j, k);
      }
    }
    text(str, x, y, k) {
      for (const c of str) {
        const g = FONT[c];
        if (g) for (let n = 0; n < 15; n++) if (g[n] === '1') this.px(x + (n % 3), y + ((n / 3) | 0), k);
        x += 4;
      }
    }
    // speech bubble: always paper with dark type so it reads day or night
    bubble(str, cx, by) {
      const w = str.length * 4 + 3, x = Math.round(cx - w / 2), y = Math.round(by - 11);
      this.rect(x + 1, y, w - 2, 9, DARK); this.rect(x, y + 1, w, 7, DARK);
      this.rect(x + 1, y + 1, w - 2, 7, LIGHT);
      this.px(cx, y + 9, DARK); this.px(cx + 1, y + 9, DARK); this.px(cx, y + 10, DARK);
      this.text(str, x + 2, y + 2, DARK);
    }
  }

  /* ---------- sprites ---------- */
  const PLANE = [
    '  XXX                               ',
    '  X--X                              ',
    '  X---X                             ',
    '  X----XXXXXXXXXXXXXXXXXXXXXXXX     ',
    ' XX---------------------------XXX   ',
    ' X----X-X-X-X-X-X-X-X-X-X-------XX  ',
    ' XXoooooooooooooooooooooooooooooooX ',
    '  XX---------XXXXXXXX-----------XX  ',
    '    XXXXXXXXXX------XXXXXXXXXXXX    ',
    '             XX---XX                ',
    '              XXXX                  ',
  ];
  // 8x13 people: X ink, - face, c shirt, b backpack
  const BODY = ['  XXXX  ', ' X----X ', ' X----X ', '  XXXX  '];
  const TORSO = { walk: [' bcccc  ', 'bbccccX ', 'bbcccc X', ' bcccc  ', '  cccc  '], wave: [' bcccc X', 'bbccccX ', 'bbcccc  ', ' bcccc  ', '  cccc  '], up: [' bccccX ', 'bbccccX ', 'bbcccc  ', ' bcccc  ', '  cccc  '] };
  const LEGS = [['  X  X  ', '  X  X  ', '  X  X  ', ' XX  XX '], ['  X  X  ', '  X X   ', ' X   X  ', 'XX   XX ']];
  const person = (pose, step) => BODY.concat(TORSO[pose], LEGS[step]);
  const GULL = [['X     X', ' XX XX ', '   X   '], ['       ', 'XXX XXX', '   X   ']];
  const BUS = [
    ' XXXXXXXXXXXXXXXXXXXXXXXX ',
    'XooooooooooooooooooooooooX',
    'Xo--o--o--o--o--o--o-oo-oX',
    'Xo--o--o--o--o--o--o-oo-oX',
    'XooooooooooooooooooooooooX',
    'XooooooooooooooooooooooooX',
    'XXXX--XXXXXXXXXXXXX--XXXXX',
    '   X--X           X--X    ',
    '    XX             XX     ',
  ];

  // A page can override the town (labels, sizes) and switch off the door/host beats: window.RUNWAY_SCENE = { town: [...], doors: false }
  const CFG = window.RUNWAY_SCENE || {};
  const TOWN = CFG.town || [
    { x: 0, w: 60, h: 78, label: 'STARTUPS', kind: 'office' },
    { x: 72, w: 52, h: 44, label: 'FOUNDERS', kind: 'garage' },
    { x: 138, w: 46, h: 100, label: 'INVESTORS', kind: 'tower' },
    { x: 198, w: 90, h: 52, label: 'CAMPUS', kind: 'campus' },
  ];
  const TOWN_W = 290;
  const CHAT = ['HI!', 'GM', 'TEXT ME', 'SHIP IT', 'SAME!', 'LETS GO', 'U SKI?', '<'];

  function building(S, b, sx, gy, INK, PAPER, night, st, t) {
    const top = gy - b.h, mid = sx + (b.w >> 1);
    // side wall + ground shadow seat the building in the scene
    S.rect(sx + b.w, top + 3, 6, b.h - 3, INK);
    S.lum(sx + b.w, top + 4, 5, b.h - 4, night ? 0.2 : 0.3);
    if (!night) S.lum(sx + 3, gy + 1, b.w + 10, 3, 0.62);
    S.box(sx, top, b.w, b.h, INK, PAPER);
    for (let wy = top + 6; wy + 5 < gy - 38; wy += 9) {
      for (let wx = sx + 6; wx + 5 < sx + b.w - 3; wx += 9) {
        const lit = night && h2(wx - sx + b.x * 7, wy - gy) < 0.55;
        S.rect(wx, wy, 5, 5, INK);
        S.rect(wx + 1, wy + 1, 3, 3, lit ? YELLOW : PAPER);
        if (!lit) { S.px(wx + 2, wy + 1, INK); S.px(wx + 2, wy + 2, INK); S.px(wx + 2, wy + 3, INK); }
      }
    }
    if (b.kind === 'office') {
      S.box(sx + 8, top - 5, 16, 6, INK, PAPER);
      for (let i = 0; i < 10; i++) S.px(sx + b.w - 10, top - 1 - i, INK);
      const f = Math.floor(t * 3) % 2;
      S.rect(sx + b.w - 9, top - 10 + f, 6, 3, ORANGE); S.px(sx + b.w - 3, top - 9 - f + 1, ORANGE);
    } else if (b.kind === 'garage') {
      const half = (b.w >> 1) + 2;
      for (let i = 0; i <= half; i++) {
        const y = top - Math.round((half - i) * 0.5) - 1;
        for (let yy = y; yy < top; yy++) { S.px(mid - i, yy, yy === y ? INK : PAPER); S.px(mid + i - 1, yy, yy === y ? INK : PAPER); }
      }
      S.rect(sx - 2, top, b.w + 4, 1, INK);
      S.box(mid - 4, top - 8, 8, 6, INK, night ? YELLOW : PAPER);
    } else if (b.kind === 'tower') {
      S.box(sx + 8, top - 8, b.w - 16, 9, INK, PAPER);
      S.box(sx + 16, top - 14, b.w - 32, 7, INK, PAPER);
      for (let i = 0; i < 8; i++) S.px(mid, top - 15 - i, INK);
      if (Math.floor(t * 1.5) % 2) S.rect(mid - 1, top - 24, 2, 2, ORANGE);
    } else if (b.kind === 'campus') {
      S.box(mid - 9, top - 22, 18, 23, INK, PAPER);
      for (let i = 0; i <= 10; i++) for (let yy = top - 23 - (10 - i); yy < top - 22; yy++) { S.px(mid - i, yy, INK); S.px(mid + i - 1, yy, INK); }
      S.box(mid - 4, top - 18, 8, 8, INK, night ? YELLOW : PAPER); S.px(mid, top - 15, INK); S.px(mid, top - 16, INK); S.px(mid + 1, top - 14, INK);
      for (let i = 0; i < 9; i++) S.px(mid, top - 34 - i, INK);
      const f = Math.floor(t * 3) % 2;
      S.rect(mid + 1, top - 43 + f, 7, 4, BLUE);
      for (let cx = sx + 5; cx < sx + b.w - 4; cx += 12) if (Math.abs(cx - mid) > 12) S.rect(cx, gy - 24, 2, 24, INK);
    }
    // sign board sits above head height so speech bubbles never cover it
    const tw = b.label.length * 4 - 1, tx = mid - (tw >> 1);
    S.box(tx - 3, gy - 37, tw + 6, 9, INK, PAPER);
    S.text(b.label, tx, gy - 35, INK);
    if (b.kind === 'garage') { S.box(mid - 13, gy - 16, 26, 16, INK, st.busy ? YELLOW : PAPER); if (!st.busy) for (let yy = gy - 13; yy < gy; yy += 3) S.rect(mid - 12, yy, 24, 1, INK); }
    else { S.box(mid - 5, gy - 16, 10, 16, INK, st.busy || night ? YELLOW : PAPER); S.px(mid + 2, gy - 8, INK); }
    if (st.busy) S.bubble(Math.floor(t * 1.2 + b.x) % 2 ? 'HELLO!' : 'COME IN', mid, gy - 38);
  }

  function pine(S, x, base, h, INK, night) {
    S.rect(x - 1, base - 3, 2, 3, INK);
    for (let tier = 0; tier < 3; tier++) {
      const ty = base - 3 - (h - 3) * (tier / 3), th = (h - 3) * 0.5, tw = (h * 0.32) * (1 - tier * 0.22);
      for (let j = 0; j <= th; j++) {
        const half = Math.round(tw * (1 - j / th)) + 1, y = Math.round(ty - j);
        if (night) S.lum(x - half, y, half * 2, 1, 0.3); else S.rect(x - half, y, half * 2, 1, DARK);
        S.px(x - half - 1, y, INK); S.px(x + half, y, INK);
      }
    }
  }

  /* ---------- Salt Lake City (the draft's opening) ---------- */

  // State Capitol: wings, a columned portico, drum and dome. (x = left edge, by = ground line)
  function capitol(S, x, by) {
    S.box(x, by - 11, 46, 11, DARK, LIGHT);
    for (let i = 3; i < 44; i += 3) if (i < 16 || i > 29) { S.px(x + i, by - 8, DARK); S.px(x + i, by - 5, DARK); }
    S.box(x + 15, by - 15, 16, 15, DARK, LIGHT);
    for (let i = 17; i < 30; i += 2) S.rect(x + i, by - 11, 1, 10, DARK);
    S.rect(x + 13, by - 16, 20, 1, DARK); S.rect(x + 15, by - 18, 16, 2, DARK); S.rect(x + 17, by - 19, 12, 1, DARK);
    S.box(x + 17, by - 25, 12, 7, DARK, LIGHT);
    for (let i = 19; i < 28; i += 2) S.rect(x + i, by - 23, 1, 4, DARK);
    for (let j = 0; j <= 7; j++) {
      const half = Math.round(7 * Math.sqrt(1 - (j / 7.5) * (j / 7.5)));
      S.rect(x + 23 - half, by - 26 - j, half * 2, 1, LIGHT); S.px(x + 23 - half - 1, by - 26 - j, DARK); S.px(x + 23 + half, by - 26 - j, DARK);
    }
    S.rect(x + 20, by - 33, 6, 1, DARK); S.box(x + 21, by - 37, 4, 4, DARK, LIGHT); S.rect(x + 22, by - 41, 2, 4, DARK);
  }
  // Temple: a long nave and three spires at each end, the middle one tallest.
  function temple(S, x, by) {
    S.box(x + 4, by - 15, 34, 15, DARK, LIGHT);
    for (let i = 8; i < 36; i += 4) { S.rect(x + i, by - 12, 2, 4, DARK); S.rect(x + i, by - 6, 2, 4, DARK); }
    const spire = (sx, h, gold) => {
      S.box(sx, by - h, 6, h, DARK, LIGHT);
      for (let yy = by - h + 3; yy < by - 3; yy += 5) S.rect(sx + 2, yy, 2, 3, DARK);
      for (let j = 0; j < 7; j++) { const half = Math.max(0, 3 - Math.ceil(j / 2)); S.rect(sx + 3 - half, by - h - 1 - j, half * 2 || 1, 1, DARK); }
      if (gold) { S.rect(sx + 2, by - h - 10, 2, 3, YELLOW); S.px(sx + 4, by - h - 10, YELLOW); }
    };
    spire(x, 22); spire(x + 12, 22); spire(x + 6, 30, true);
    spire(x + 30, 20); spire(x + 42, 20); spire(x + 36, 27);
  }
  // Downtown: a back row of dark towers, a front row of pale ones, then the landmarks.
  function skyline(S, W, gy, t, portrait) {
    const base = gy - 9, x0 = Math.round(W * (portrait ? 0.02 : 0.42)), x1 = W - 2;
    const cx = W * (portrait ? 0.6 : 0.74), spread = W * (portrait ? 0.24 : 0.12);
    const capX = Math.round(W * (portrait ? 0.06 : 0.46)), temX = Math.round(W * (portrait ? 0.3 : 0.57));
    const low = (x) => (x > capX - 6 && x < capX + 52) || (x > temX - 4 && x < temX + 52);
    for (let row = 0; row < 2; row++) {
      let x = x0 + row * 5, i = row * 100;
      while (x < x1 - 6) {
        const w = 7 + Math.floor(h2(i, 11) * (row ? 9 : 12)), c = Math.exp(-Math.pow((x + w / 2 - cx) / spread, 2));
        let h = Math.round(6 + h2(i, 12) * 11 + c * (row ? 16 + h2(i, 13) * 26 : 30 + h2(i, 13) * 40));
        if (low(x) || low(x + w)) h = Math.min(h, row ? 5 : 9);
        const top = base - h;
        if (row === 0) { // back row: solid ink, a few lit windows
          S.rect(x, top, w, h, DARK);
          for (let wy = top + 3; wy < base - 2; wy += 4) for (let wx = x + 2; wx < x + w - 1; wx += 3) if (h2(wx + i, wy) < 0.42) S.px(wx, wy, LIGHT);
          if (h > 46) { S.rect(x + 2, top - 3, w - 4, 3, DARK); S.rect(x + (w >> 1), top - 11, 1, 8, DARK); if (Math.floor(t * 1.5 + i) % 2) S.rect(x + (w >> 1) - 1, top - 13, 2, 2, ORANGE); }
        } else { // front row: paper with ink windows
          S.box(x, top, w, h, DARK, LIGHT);
          for (let wy = top + 3; wy < base - 2; wy += 4) for (let wx = x + 2; wx < x + w - 2; wx += 3) if (h2(wx + i, wy) < 0.82) { S.px(wx, wy, DARK); S.px(wx, wy + 1, DARK); }
          if (h > 26 && h2(i, 14) < 0.6) S.box(x + 2, top - 3, w - 4, 4, DARK, LIGHT);
          else if (h2(i, 15) < 0.3) S.rect(x + 1, top - 4, 1, 4, DARK);
        }
        x += w + (row ? Math.floor(h2(i, 16) * 5) : -1 + Math.floor(h2(i, 16) * 3)); i++;
      }
    }
    // Capitol Hill, then the two landmarks in front of everything
    for (let j = 0; j < 7; j++) { const half = Math.round(34 * Math.sqrt(1 - (j / 7) * (j / 7))); S.lum(capX + 23 - half, base - 1 - j, half * 2, 1, 0.34); }
    capitol(S, capX, base - 6);
    temple(S, temX, base);
    // the airport end of the runway: control tower and a low terminal
    if (!portrait) {
      const ax = Math.round(W * 0.2);
      S.box(ax, base - 7, 46, 7, DARK, LIGHT);
      for (let i = 3; i < 44; i += 4) S.rect(ax + i, base - 5, 2, 3, DARK);
      S.rect(ax - 12, base - 26, 4, 26, DARK); S.rect(ax - 11, base - 25, 2, 25, LIGHT);
      S.box(ax - 15, base - 33, 10, 7, DARK, LIGHT); S.rect(ax - 14, base - 31, 8, 2, DARK);
      S.rect(ax - 16, base - 34, 12, 1, DARK); S.rect(ax - 10, base - 39, 1, 5, DARK);
      if (Math.floor(t * 1.5) % 2) S.rect(ax - 11, base - 41, 2, 2, ORANGE);
    }
    // the lake between the city and the runway: paper with drifting ripples
    for (let y = base; y < gy; y++) {
      const r = y - base, dir = r % 2 ? 1 : -1;
      for (let x = 0; x < W; x++) {
        const seg = Math.floor((x + dir * t * (3 + r)) / (5 + r));
        const dense = Math.abs(x - cx) < spread * 1.6 ? 0.3 : 0.16;
        S.K[y * W + x] = (r === 0 || h2(seg, r * 7 + 3) < dense ? DARK : LIGHT) + 1;
      }
    }
  }

  /* ---------- the scene ---------- */

  function story(S, p, t, o) {
    const { W, H, L, K } = S;
    K.fill(0);
    const dusk = !!o.dusk, city = !!o.city;
    const portrait = H > W * 0.9;
    const gy = Math.floor(H * 0.8);
    const s = dusk ? 0 : 1; // 0 = dusk (finale only), 1 = day. The story is daylight from the first frame.
    const day = s > 0.5, INK = day ? DARK : LIGHT, PAPER = day ? LIGHT : DARK;
    const amp = Math.min(H * 0.46, W * 0.5);
    const T0 = Math.max(W * 1.12, 300) | 0;
    const stopX = Math.round(W * (city ? (portrait ? 0.5 : 0.56) : portrait ? 0.66 : 0.7));
    const camA = T0 - W * 0.42, camB = Math.max(camA, T0 + TOWN_W + 8 - W);
    const cam = city ? 0 : Math.round(camA * ease(clamp((p - 0.22) / 0.14)) + (camB - camA) * ease(clamp((p - 0.36) / 0.4)) + (portrait ? 0 : 46 * smooth(0.5, 0.95, p)));
    const copyR = portrait ? W : W * 0.52, copyB = portrait ? gy - amp * 1.38 : gy * 0.76;

    const sunR = Math.min(H * 0.062, W * 0.09), sunX = W * (portrait ? 0.74 : 0.86);
    const sunY = dusk ? gy - sunR * 0.2 : lerp(portrait ? gy - amp - sunR * 0.2 : H * 0.44, portrait ? gy - amp - sunR * 1.6 : H * 0.19, smooth(0, 0.46, p));
    const glow = dusk ? 1 : smooth(0.07, 0.19, p) * (1 - s);
    const front = lerp(1.3, -0.35, s);

    // ridge profiles for this frame (three ranges, each scrolling at its own speed)
    const MG = 12;
    const tF = S.tF && S.tF.length === W ? S.tF : (S.tF = new Int16Array(W));
    const tM = S.tM && S.tM.length === W + 2 * MG ? S.tM : (S.tM = new Float32Array(W + 2 * MG));
    const tH = S.tH && S.tH.length === W ? S.tH : (S.tH = new Int16Array(W));
    // city opening: one long wall of mountains behind the skyline, the way the Wasatch sits behind Salt Lake
    const env = (x) => (portrait ? 1 : city ? 0.26 + 0.74 * smooth(W * 0.3, W * 0.6, x) : 0.2 + 0.8 * smooth(W * 0.4, W * 0.64, x));
    const fM = city ? 0.0062 : 0.011, pM = city ? 1.7 : 2.2, aM = city ? 1.05 : 1.25;
    const cF = cam * 0.06, cM = cam * 0.18, cH = cam * 0.5;
    for (let x = 0; x < W + 2 * MG; x++) {
      const xs = x - MG;
      tM[x] = gy - (0.05 + Math.pow(peaks((xs + cM) * fM + 3.1, 2, 4), pM) * aM) * amp * env(xs);
    }
    for (let x = 0; x < W; x++) {
      tF[x] = gy - (0.1 + Math.pow(peaks((x + cF) * 0.007 + 9.7, 1, 3), 1.7) * 1.15) * amp * 0.8 * env(x);
      tH[x] = gy - (0.3 + peaks((x + cH) * 0.022 + 29, 3, 2)) * H * 0.062;
    }

    const farL = lerp(0.17, 0.86, s);
    for (let x = 0; x < W; x++) {
      const f = tF[x], m = Math.round(tM[x + MG]), hh = tH[x];
      const lit = clamp(0.5 + (tM[x + MG + 5] - tM[x + MG - 5]) * 0.11), tall = (gy - m) / amp;
      const snowD = tall * amp * 0.2 * (0.45 + vn1((x + cM) * 0.09, 5));
      const dx = x - sunX;
      for (let y = 0; y < gy; y++) {
        let v;
        if (y >= hh) { // near hills: flat silhouette with a rim light
          v = y - hh < 1 ? (day ? 1 : 0.85) : lerp(0, 0.16, s);
        } else if (y >= m) { // main range
          const d = y - m;
          v = d < snowD ? lerp(lerp(0.4, 0.8, s), lerp(0.92, 1, s), lit) : lerp(lerp(0.04, 0.3, s), lerp(0.26, 0.62, s), lit);
          v += (vn2((x + cM) * 0.07, y * 0.13) - 0.5) * (city ? 0.10 : 0.14);
          const mm = d / (gy - m + 1);
          v = lerp(v, farL, mm * mm * 0.5);
        } else if (y >= f) { // far range, hazed out
          v = farL + (y - f < 1 ? 0.12 : 0);
        } else { // sky
          const yn = y / gy;
          const sl = smooth(front - 0.13, front + 0.13, yn);
          const dy = y - sunY, d2 = (dx * dx + dy * dy) / (sunR * sunR);
          if (d2 < 1 && !(dy > sunR * 0.1 && ((dy / (sunR * 0.17)) | 0) % 2 === 1)) { K[y * W + x] = ORANGE + 1; continue; }
          const gx = dx / (W * 0.2), gyy = (gy - y) / (amp * 0.9); let vn = glow * 0.62 * Math.exp(-(gx * gx + gyy * gyy)) * (portrait ? 1 : smooth(copyR, copyR + W * 0.08, x));
          if (sl < 0.6) {
            if (!(x < copyR && y < copyB) && y > H * 0.09) { const hs = h2(x + ((cam * 0.03) | 0), y); if (hs < 0.0022 && Math.sin(t * 2 + hs * 9000) > -0.5) vn = 1; }
          }
          const vd = 1;
          v = lerp(vn, vd, sl);
        }
        L[y * W + x] = v * 255;
      }
    }

    // distant valley lights along the near hills at night
    if (!day) for (let x = 0; x < W; x++) { const hs = h2(x + (cH | 0), 31); if (hs < 0.09) S.px(x, tH[x] + 2 + ((hs * 90) | 0) % 5, hs < 0.03 ? YELLOW : LIGHT); }

    if (city) {
      skyline(S, W, gy, t, portrait);
      // the block U on the foothills
      const ux = Math.round(W * (portrait ? 0.86 : 0.94)), uy = tH[Math.min(W - 1, ux)] + 5;
      if (uy < gy - 16) { S.rect(ux, uy, 2, 6, LIGHT); S.rect(ux + 4, uy, 2, 6, LIGHT); S.rect(ux, uy + 5, 6, 2, LIGHT); }
    }

    // clouds (day): outlined cartoon clouds, right of the copy. On phones the hero copy fills the sky, so they wait for it to leave.
    const skyLife = s > 0.9 && !(portrait && p < 0.09);
    if (skyLife) {
      for (let i = 0; i < 3; i++) {
        const lo = portrait ? 0 : W * 0.58, span = W - lo + 60;
        const cx = lo + ((i * 0.37 * span + t * (1.2 + i * 0.5)) % span) - 30;
        const cy = portrait ? gy - amp * 1.12 - i * 10 : H * (0.1 + 0.09 * i), r = 7 + (i % 2) * 2;
        const inside = (xx, yy) => yy <= 3 && (xx * xx + yy * yy < r * r || (xx + r) * (xx + r) + (yy - 1) * (yy - 1) < r * r * 0.55 || (xx - r) * (xx - r) + (yy - 1) * (yy - 1) < r * r * 0.7);
        for (let yy = -r - 1; yy <= 4; yy++) for (let xx = -r * 2 - 2; xx <= r * 2 + 2; xx++) {
          const X = Math.round(cx + xx), Y = Math.round(cy + yy);
          if (X < 0 || X >= W || Y < 0 || Y >= tF[X] || Y >= tM[X + MG]) continue;
          if (inside(xx, yy)) L[Y * W + X] = yy > 1 ? 150 : 255;
          else if (inside(xx - 1, yy) || inside(xx + 1, yy) || inside(xx, yy - 1) || inside(xx, yy + 1)) S.px(X, Y, DARK);
        }
      }
    }

    // ground: flat tone, kerb, a solid road with centre dashes
    const roadY = gy + 7, roadH = Math.max(10, ((H - gy) * 0.36) | 0);
    for (let y = gy; y < H; y++) {
      const r = y - gy, row = y * W;
      for (let x = 0; x < W; x++) L[row + x] = day ? 255 : 0;
      if (r === 0 || y === roadY || y === roadY + roadH) for (let x = 0; x < W; x++) K[row + x] = INK + 1;
      else if (y > roadY && y < roadY + roadH) {
        const dash = y - roadY === (roadH >> 1);
        for (let x = 0; x < W; x++) K[row + x] = (dash && (((x + cam) / 7) | 0) % 2 ? LIGHT : DARK) + 1;
      }
    }
    // runway dressing: threshold bars, edge lights, windsock
    const rw0 = Math.round(W * 0.1), rw1 = stopX + 50;
    for (let wx = rw0, i = 0; wx < rw1; wx += 14, i++) {
      if (!day) S.rect(wx - cam, gy + 3, 2, 2, (i + Math.floor(t * 7)) % 4 === 0 ? YELLOW : LIGHT);
    }
    { const x = rw0 - 10 - cam, f = Math.floor(t * 4) % 2;
      for (let i = 0; i < 14; i++) S.px(x, gy - 1 - i, INK);
      S.rect(x + 1, gy - 14, 3, 4, ORANGE); S.rect(x + 4, gy - 14 + f, 3, 3, LIGHT); S.rect(x + 7, gy - 13 + f, 2, 2, ORANGE); }
    // crosswalk + lamp posts in town
    if (!city) for (let i = 0; i < 5; i++) S.rect(T0 + 126 + i * 4 - cam, roadY + 2, 2, roadH - 3, LIGHT);
    for (const lx of city ? [] : [-14, 64, 130, 190, TOWN_W + 6]) {
      const x = T0 + lx - cam;
      for (let i = 0; i < 20; i++) S.px(x, gy - i, INK);
      S.rect(x, gy - 21, 4, 1, INK); S.rect(x + 3, gy - 20, 2, 2, day ? INK : YELLOW);
    }

    // daytime life: a couple of gulls, kept right of the copy
    if (skyLife) {
      for (let i = 0; i < 2; i++) {
        const lo = portrait ? 0 : W * 0.62, gx = lo + ((t * 9 * (1 + i * 0.25) + i * 97) % (W - lo + 30)) - 10;
        const yy = (portrait ? gy - amp * 1.25 : H * 0.34) + i * 13 + Math.sin(t + i) * 3;
        S.sprite(GULL[Math.floor(t * 4 + i) % 2], gx, yy, { X: DARK });
      }
    } else if (s < 0.1 && !dusk) {
      const u = (t % 7) / 0.5;
      if (u < 1) for (let i = 0; i < 9; i++) S.px(W * 0.72 - u * 50 + i, H * 0.07 + u * 22 - i * 0.45, LIGHT);
    }

    // town
    const busy = CFG.doors !== false && p > 0.44 && p < 0.5;
    for (const b of city ? [] : TOWN) {
      const sx = T0 + b.x - cam;
      if (sx > W || sx + b.w + 8 < 0) continue;
      building(S, b, sx, gy, INK, PAPER, !day, { busy }, t);
    }

    // shuttle bus loops the town road by day
    if (s > 0.9 && !city) {
      const bxw = T0 - 80 + ((t * 16) % (TOWN_W + 220));
      S.sprite(BUS, bxw - cam, roadY + (roadH >> 1) - 9, { X: DARK, o: ORANGE, '-': LIGHT });
    }

    // plane: glide in, touch down, park. At dusk it climbs back out on a loop.
    const pw = PLANE[0].length, landY = roadY + (roadH >> 1) - PLANE.length;
    let plx, ply, air;
    if (dusk) {
      const u = (t * 0.07) % 1;
      plx = Math.round(lerp(-pw, W + 10, u)); ply = Math.round(lerp(gy - 30, H * 0.1, u * u)); air = true;
    } else {
      const e = ease(clamp(p / (city ? 0.62 : 0.16)));
      const startX = W * (portrait ? 0.06 : 0.52), startY = portrait ? gy - amp * 1.02 : H * 0.13;
      plx = Math.round(lerp(startX, stopX - pw, e)) - cam;
      ply = Math.round(lerp(startY, landY, 1 - Math.pow(1 - e, 1.7)) + (p < 0.02 ? Math.sin(t * 1.6) * 1.5 : 0));
      air = e < 1;
    }
    if (plx > -pw - 60 && plx < W) {
      if (air) for (let i = 2; i < 64; i += 2) { if (h2(i, (t * 10) | 0) < 0.9 - i / 80) S.px(plx - i, ply + 6 + Math.round(i * (dusk ? 0.22 : 0.08)), INK); }
      else { S.rect(plx + 8, ply + 11, 3, 2, INK); S.rect(plx + 27, ply + 11, 3, 2, INK); }
      S.sprite(PLANE, plx, ply, { X: INK, '-': PAPER, o: ORANGE });
      if (Math.floor(t * 2) % 2) S.rect(plx + 2, ply - 1, 2, 2, ORANGE);
    }

    // students: off the plane with their bags, into town, through the doors, then together
    const N = portrait ? 6 : 8, cols = [ORANGE, BLUE, YELLOW], feet = gy + 5;
    const doors = TOWN.map((b) => T0 + b.x + (b.w >> 1));
    const party = dusk || p > 0.56;
    // city opening: the group steps off beside the plane and waves
    if (city) for (let i = 0; i < N; i++) {
      const pi = 0.66 + i * 0.03;
      if (p < pi) continue;
      const slot = stopX + 8 + i * 11, wx = lerp(stopX - 8, slot, ease(clamp((p - pi) / 0.16))), sx = Math.round(wx);
      const here = p >= 1, hop = here ? Math.round(Math.abs(Math.sin(t * 3.2 + i * 1.7)) * 2) : 0;
      if (!here) { S.box(sx - 4, feet - 6, 4, 6, INK, cols[(i + 1) % 3]); S.px(sx - 1, feet - 7, INK); }
      S.sprite(person(here ? ((Math.floor(t * 2.5) + i) % 2 ? 'wave' : 'up') : 'walk', here ? 0 : Math.floor(wx / 3) % 2), sx, feet - 13 - hop, { X: INK, '-': PAPER, c: cols[i % 3], b: INK });
      if (here && Math.floor(t / 1.8) % N === i) S.bubble(CHAT[(Math.floor(t / 1.8) + i) % CHAT.length], sx + 4, feet - 15);
      else if (!here && i === 1 && p < pi + 0.2) S.bubble('HI UTAH!', sx + 4, feet - 15);
    }
    for (let i = 0; i < (city ? 0 : N); i++) {
      const pi = 0.165 + i * 0.007;
      if (!dusk && (p < pi || busy)) continue;
      const slot = doors[i % 4] + (i < 4 ? -9 : 3), gather = T0 + 128 + (i - (N - 1) / 2) * 12;
      const wx = dusk ? gather : p <= 0.44 ? lerp(stopX - 8, slot, ease(clamp((p - pi) / (0.42 - pi)))) : lerp(slot, gather, ease(clamp((p - 0.5) / 0.06)));
      const sx = Math.round(wx) - cam;
      if (sx < -10 || sx > W) continue;
      const hop = party ? Math.round(Math.abs(Math.sin(t * 3.2 + i * 1.7)) * 2) : 0;
      const pose = party ? ((Math.floor(t * 2.5) + i) % 2 ? 'wave' : 'up') : 'walk';
      if (!party && p < 0.34) { S.box(sx - 4, feet - 6, 4, 6, INK, cols[(i + 1) % 3]); S.px(sx - 1, feet - 7, INK); S.px(sx, feet - 8, INK); }
      S.sprite(person(pose, party ? 0 : Math.floor(wx / 3) % 2), sx, feet - 13 - hop, { X: INK, '-': PAPER, c: cols[i % 3], b: INK });
      if (party && Math.floor(t / 1.6) % N === i) S.bubble(CHAT[(Math.floor(t / 1.6) + i) % CHAT.length], sx + 4, feet - 15);
      else if (!party && p > pi && p < pi + 0.06 && i === 1) S.bubble('HI UTAH!', sx + 4, feet - 15);
    }
    // hosts step out of each door and wave
    if (CFG.doors !== false && (dusk || p > 0.74)) {
      for (let j = 0; j < 4; j++) {
        const sx = doors[j] - 4 - cam + (j % 2 ? 9 : -12);
        if (sx < -10 || sx > W) continue;
        S.sprite(person(Math.floor(t * 2.5 + j) % 2 ? 'wave' : 'up', 0), sx, gy - 13, { X: INK, '-': PAPER, c: PAPER });
        if ((Math.floor(t / 2) + j) % 4 === 0) S.bubble(j % 2 ? 'COME BY' : 'DOORS OPEN', sx + 4, gy - 15);
      }
    }

    // foreground: pines and a fence, scrolling fastest
    const cf = cam * 1.7;
    for (let x = 0; x < W; x++) { if (((x + cf) | 0) % 9 === 0) S.rect(x, H - 9, 1, 9, INK); }
    S.rect(0, H - 7, W, 1, INK); S.rect(0, H - 4, W, 1, INK);
    for (let c = Math.floor(cf / 26) - 1; c <= Math.floor((cf + W) / 26) + 1; c++) {
      const hsh = h2(c, 77);
      if (hsh < 0.62) pine(S, Math.round(c * 26 + hsh * 14 - cf), H, 16 + Math.round(h2(c, 5) * 18), INK, !day);
    }
  }

  // small still-lifes for the cards: one building and a couple of people, in daylight
  function icon(S, which, t) {
    const { W, H } = S;
    S.K.fill(0); S.L.fill(255);
    const src = TOWN.find((q) => q.kind === which), b = Object.assign({}, src, { h: Math.min(src.h, H - 36) }), gy = H - 8, sx = ((W - b.w) >> 1) - 3;
    S.rect(0, gy, W, 1, DARK);
    building(S, b, sx, gy, DARK, LIGHT, false, { busy: false }, t);
    const cols = [ORANGE, BLUE, YELLOW];
    for (let i = 0; i < 2; i++) {
      const x = i ? sx + b.w + 12 : sx - 14;
      S.sprite(person(Math.floor(t * 2.5 + i) % 2 ? 'wave' : 'up', 0), x, gy + 4 - 13, { X: DARK, '-': LIGHT, c: cols[(TOWN.indexOf(src) + i) % 3], b: DARK });
    }
  }

  /* ---------- mounting ---------- */

  function mount(canvas) {
    const ctx = canvas.getContext('2d');
    const S = new Surface();
    const kind = canvas.dataset.icon, clear = !!kind;
    const host = canvas.closest('[data-story]');
    const fixed = canvas.dataset.p != null ? +canvas.dataset.p : null;
    const opts = { dusk: canvas.dataset.mode === 'dusk', city: canvas.dataset.scene === 'slc' };
    const auto = +canvas.dataset.auto || 0;
    let t0 = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let img, out, visible = false, raf = 0, last = 0;

    function progress() {
      if (auto) { if (still) return 1; if (!t0) t0 = performance.now(); return clamp((performance.now() - t0) / (auto * 1000)); }
      if (window.__P != null && host) return window.__P;
      if (fixed != null || !host) return fixed || 0;
      const r = host.getBoundingClientRect();
      // data-pmax on the story lets a short page stop the timeline early (e.g. 0.6 ends once everyone has gathered in town)
      return clamp(-r.top / Math.max(1, r.height - innerHeight)) * (+host.dataset.pmax || 1);
    }

    function draw(ms) {
      if (!img) return;
      const p = progress(), t = still ? 0 : ms / 1000;
      if (kind) icon(S, kind, t); else story(S, p, t, opts);
      const { W, H, L, K } = S;
      for (let y = 0, i = 0; y < H; y++) {
        const row = (y & 7) << 3;
        for (let x = 0; x < W; x++, i++) {
          if (K[i]) out[i] = clear && K[i] === LIGHT + 1 ? 0 : PAL[K[i] - 1];
          else { const on = L[i] > B8[row | (x & 7)] * 3.9 + 6; out[i] = on ? (clear ? 0 : PAL[1]) : PAL[0]; }
        }
      }
      ctx.putImageData(img, 0, 0);
      if (host) host.dispatchEvent(new CustomEvent('story', { detail: p }));
    }

    function resize() {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      let dot = 2;
      if ((r.width / 2) * (r.height / 2) > 340000) dot = 3;
      const W = Math.ceil(r.width / dot), H = Math.ceil(r.height / dot);
      if (W === S.W && H === S.H) return;
      canvas.width = W; canvas.height = H;
      S.resize(W, H);
      img = ctx.createImageData(W, H);
      out = new Uint32Array(img.data.buffer);
      draw(performance.now());
    }

    function loop(ms) {
      raf = 0;
      if (!visible) return;
      if (ms - last > 32) { last = ms; draw(ms); }
      raf = requestAnimationFrame(loop);
    }

    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(loop);
    }).observe(canvas);
    resize();
  }

  document.querySelectorAll('canvas[data-scene], canvas[data-icon]').forEach(mount);
})();
