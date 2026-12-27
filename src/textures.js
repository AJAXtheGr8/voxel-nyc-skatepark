/**
 * Procedural PBR voxel textures — every surface is drawn on a <canvas> at build/run
 * time; zero external assets.
 * @exports buildTextures() — () => TextureSet
 * @exports repeatTexture(tex, rx, ry) — (THREE.Texture, number, number) => THREE.Texture (cloned + RepeatWrapping)
 * TextureSet = { asphalt, concrete, sidewalk, brick, partyBrick, glass, steel, grip, chrome, water, caution,
 *   facades: { brickRed, brickBrown, brownstone, limestone, grayStone, terracotta } — each an
 *     array of two seeded material variants (512 px tiles, 6.4 m × 3.2 m per tile)
 *   laneWhite, laneYellow, deck, deckEdge, graffiti, roof, carPaint(hex: string) => Material (cached), carDamaged }
 * Each material carries map (SRGBColorSpace) + bumpMap + roughnessMap; carPaint returns a MeshStandardMaterial.
 */
import * as THREE from 'three';

// Deterministic RNG (mulberry32) so textures are reproducible between reloads.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas2d(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function colorTex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function dataTex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Build one PBR material from albedo/bump/rough(/emissive) draw callbacks. */
function pbr({
  size = 128,
  drawAlbedo,
  drawBump = null,
  drawRough = null,
  drawEmissive = null,
  roughness = 1,
  metalness = 0,
  bumpScale = 0.4,
  emissiveColor = 0xffffff,
  emissiveIntensity = 1,
}) {
  const [ac, actx] = canvas2d(size);
  drawAlbedo(actx, size);
  const [bc, bctx] = canvas2d(size);
  if (drawBump) drawBump(bctx, size);
  else {
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);
  }
  const [rc, rctx] = canvas2d(size);
  if (drawRough) drawRough(rctx, size);
  else {
    const g = Math.round(roughness * 255);
    rctx.fillStyle = `rgb(${g},${g},${g})`;
    rctx.fillRect(0, 0, size, size);
  }
  const m = new THREE.MeshStandardMaterial({
    map: colorTex(ac),
    bumpMap: dataTex(bc),
    roughnessMap: dataTex(rc),
    roughness,
    metalness,
    bumpScale,
  });
  if (drawEmissive) {
    const [ec, ectx] = canvas2d(size);
    drawEmissive(ectx, size);
    m.emissiveMap = colorTex(ec);
    m.emissive = new THREE.Color(emissiveColor);
    m.emissiveIntensity = emissiveIntensity;
  }
  return m;
}

export function repeatTexture(t, rx, ry) {
  const c = t.clone();
  c.wrapS = c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}

// ---------- shared drawing helpers ----------

function speckle(ctx, size, n, rand, colors, aMin = 0.05, aMax = 0.25, sMax = 2) {
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = aMin + rand() * (aMax - aMin);
    ctx.fillStyle = colors[(rand() * colors.length) | 0];
    const s = 1 + rand() * sMax;
    ctx.fillRect(rand() * size, rand() * size, s, s);
  }
  ctx.globalAlpha = 1;
}

function cracks(ctx, rand, n, color, size) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = 4 + ((rand() * 6) | 0);
    for (let s = 0; s < steps; s++) {
      x += (rand() - 0.5) * 18;
      y += (rand() - 0.5) * 18;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function diamond(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

// ---------- surfaces ----------

function drawAsphalt(ctx, s) {
  const rand = rng(11);
  ctx.fillStyle = '#2b2e33';
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 900, rand, ['#22252a', '#34383e', '#1d2024', '#3a3f46'], 0.2, 0.5, 2);
  for (let i = 0; i < 2; i++) {
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#26292d';
    ctx.fillRect(rand() * s, rand() * s, 20 + rand() * 30, 14 + rand() * 20);
  }
  ctx.globalAlpha = 1;
  cracks(ctx, rand, 5, '#1a1c20', s);
}

function drawAsphaltBump(ctx, s) {
  const rand = rng(11);
  ctx.fillStyle = '#7d7d7d';
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 900, rand, ['#666666', '#909090'], 0.3, 0.6, 2);
  cracks(ctx, rand, 5, '#3a3a3a', s);
}

function drawAsphaltRough(ctx, s) {
  const rand = rng(12);
  ctx.fillStyle = '#ececec'; // ~0.93 roughness
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 400, rand, ['#d8d8d8', '#ffffff'], 0.15, 0.4, 3);
}

function drawConcrete(ctx, s) {
  const rand = rng(21);
  ctx.fillStyle = '#a9aeb4';
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 700, rand, ['#9ba0a6', '#b6bbc1', '#8f959b'], 0.15, 0.35, 2);
  for (let i = 0; i < 5; i++) {
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#7c8288';
    ctx.beginPath();
    ctx.ellipse(rand() * s, rand() * s, 8 + rand() * 22, 6 + rand() * 16, rand() * 3, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#878c92';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, s - 2, s - 2);
  ctx.beginPath();
  ctx.moveTo(s / 2, 0);
  ctx.lineTo(s / 2, s);
  ctx.moveTo(0, s / 2);
  ctx.lineTo(s, s / 2);
  ctx.stroke();
}

function drawConcreteBump(ctx, s) {
  ctx.fillStyle = '#8a8a8a';
  ctx.fillRect(0, 0, s, s);
  const rand = rng(21);
  speckle(ctx, s, 700, rand, ['#7c7c7c', '#989898'], 0.2, 0.5, 2);
  ctx.strokeStyle = '#4c4c4c';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, s - 2, s - 2);
  ctx.beginPath();
  ctx.moveTo(s / 2, 0);
  ctx.lineTo(s / 2, s);
  ctx.moveTo(0, s / 2);
  ctx.lineTo(s, s / 2);
  ctx.stroke();
}

function drawSidewalk(ctx, s) {
  const rand = rng(22);
  ctx.fillStyle = '#b7bbbf';
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 600, rand, ['#a8acb0', '#c4c8cc', '#9ba0a4'], 0.15, 0.3, 2);
  // gum spots
  for (let i = 0; i < 14; i++) {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#6d6f72';
    ctx.beginPath();
    ctx.ellipse(rand() * s, rand() * s, 1.5 + rand() * 2, 1 + rand() * 1.5, 0, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#9ea2a6';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, s - 2, s - 2);
  ctx.beginPath();
  ctx.moveTo(s / 2, 0);
  ctx.lineTo(s / 2, s);
  ctx.moveTo(0, s / 2);
  ctx.lineTo(s, s / 2);
  ctx.stroke();
  cracks(ctx, rand, 2, '#a2a6aa', s);
}

function drawSidewalkBump(ctx, s) {
  ctx.fillStyle = '#8f8f8f';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#525252';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, s - 2, s - 2);
  ctx.beginPath();
  ctx.moveTo(s / 2, 0);
  ctx.lineTo(s / 2, s);
  ctx.moveTo(0, s / 2);
  ctx.lineTo(s, s / 2);
  ctx.stroke();
  const rand = rng(22);
  speckle(ctx, s, 400, rand, ['#828282', '#9c9c9c'], 0.2, 0.45, 2);
}

function drawBrick(ctx, s, dark) {
  const rand = rng(dark ? 31 : 32);
  ctx.fillStyle = dark ? '#3c322e' : '#c9c0b4'; // mortar
  ctx.fillRect(0, 0, s, s);
  const bh = 8;
  const bw = 18;
  const mortar = 2;
  const palette = dark
    ? ['#5d463d', '#54403a', '#63493f', '#4e3b34']
    : ['#9c5443', '#a55e4a', '#8d4c3d', '#b06a52', '#93503f'];
  for (let row = 0; row < s / bh; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col < s / bw + 1; col++) {
      ctx.fillStyle = palette[(rand() * palette.length) | 0];
      ctx.fillRect(col * bw + off + mortar / 2, row * bh + mortar / 2, bw - mortar, bh - mortar);
    }
  }
  speckle(ctx, s, 260, rand, ['#2a211d', '#1c1613'], 0.08, 0.2, 2); // soot
}

function drawBrickBump(ctx, s) {
  ctx.fillStyle = '#4a4a4a'; // mortar grooves
  ctx.fillRect(0, 0, s, s);
  const bh = 8;
  const bw = 18;
  const mortar = 2;
  ctx.fillStyle = '#8a8a8a'; // brick faces proud
  for (let row = 0; row < s / bh; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col < s / bw + 1; col++) {
      ctx.fillRect(col * bw + off + mortar / 2, row * bh + mortar / 2, bw - mortar, bh - mortar);
    }
  }
}

// Curtain-wall tower: tile = 1 floor (3.2 m) × 2 bays (6.4 m) at 512 px.
// Vision glass spans most of the floor with a spandrel band at the slab line.
function glassPanes(s) {
  const bay = s / 2;
  const mx = Math.max(3, Math.round(s / 85));
  const gy0 = Math.round(0.05 * s);
  const gy1 = Math.round(0.78 * s);
  return [0, bay].map((bx) => ({ x: bx + mx, y: gy0, w: bay - 2 * mx, h: gy1 - gy0 }));
}

function drawGlass(ctx, s) {
  const rand = rng(41);
  ctx.fillStyle = '#4d565f'; // mullion frame
  ctx.fillRect(0, 0, s, s);
  for (const p of glassPanes(s)) {
    const v = 0.88 + rand() * 0.24;
    const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
    g.addColorStop(0, `rgb(${Math.round(122 * v)},${Math.round(142 * v)},${Math.round(160 * v)})`);
    g.addColorStop(0.55, `rgb(${Math.round(88 * v)},${Math.round(104 * v)},${Math.round(120 * v)})`);
    g.addColorStop(1, `rgb(${Math.round(62 * v)},${Math.round(76 * v)},${Math.round(90 * v)})`);
    ctx.fillStyle = g;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.globalAlpha = 0.1; // sky reflection streak
    ctx.fillStyle = '#e8f2fa';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + p.h);
    ctx.lineTo(p.x + p.w * 0.55, p.y);
    ctx.lineTo(p.x + p.w * 0.75, p.y);
    ctx.lineTo(p.x + p.w * 0.2, p.y + p.h);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#39424c'; // spandrel band at the slab line
  ctx.fillRect(0, Math.round(0.78 * s), s, s - Math.round(0.78 * s));
  ctx.fillStyle = '#59636d';
  ctx.fillRect(0, Math.round(0.78 * s), s, Math.max(2, Math.round(0.01 * s)));
}

function drawGlassRough(ctx, s) {
  ctx.fillStyle = '#b0b0b0'; // mullions ~0.69
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#2e2e2e'; // panes ~0.18
  for (const p of glassPanes(s)) ctx.fillRect(p.x, p.y, p.w, p.h);
}

function drawSteel(ctx, s) {
  const rand = rng(51);
  ctx.fillStyle = '#949aa2';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 220; i++) {
    ctx.globalAlpha = 0.1 + rand() * 0.2;
    ctx.fillStyle = rand() < 0.5 ? '#7e848c' : '#aeb4bc';
    const y = rand() * s;
    ctx.fillRect(0, y, s, 1);
  }
  ctx.globalAlpha = 1;
}

function drawSteelRough(ctx, s) {
  const rand = rng(52);
  ctx.fillStyle = '#6b6b6b'; // ~0.42
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 160; i++) {
    ctx.globalAlpha = 0.3;
    const g = 90 + ((rand() * 60) | 0);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(0, rand() * s, s, 1);
  }
  ctx.globalAlpha = 1;
}

function drawGrip(ctx, s) {
  const rand = rng(61);
  ctx.fillStyle = '#15171b';
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 1600, rand, ['#0c0e11', '#22262c', '#1a1d22'], 0.3, 0.7, 1.5);
}

function drawGripBump(ctx, s) {
  const rand = rng(61);
  ctx.fillStyle = '#606060';
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 1600, rand, ['#303030', '#909090'], 0.4, 0.8, 1.5);
}

function drawChrome(ctx, s) {
  const rand = rng(71);
  ctx.fillStyle = '#dde3ea';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 120; i++) {
    ctx.globalAlpha = 0.08 + rand() * 0.1;
    ctx.fillStyle = rand() < 0.5 ? '#c2c9d2' : '#f2f6fa';
    ctx.fillRect(0, rand() * s, s, 1);
  }
  ctx.globalAlpha = 1;
}

function drawLane(ctx, s, color, seed) {
  const rand = rng(seed);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 260, rand, ['#8f9298', '#6f7378', '#5a5e63'], 0.2, 0.55, 3); // worn chips
}

function drawDeck(ctx, w, h) {
  const rand = rng(81);
  ctx.fillStyle = '#e9dfc6';
  ctx.fillRect(0, 0, w, h);
  const cs = 8;
  for (let band = 0; band < 2; band++) {
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < w / cs; x++) {
        ctx.fillStyle = (x + y + band) % 2 ? '#1c1c1c' : '#e9dfc6';
        ctx.fillRect(x * cs, band === 0 ? y * cs : h - (y + 1) * cs, cs, cs);
      }
    }
  }
  ctx.fillStyle = '#c0392b';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NYC', w / 2, h / 2 + 1);
  ctx.fillStyle = '#f1c40f';
  diamond(ctx, 22, h / 2, 6);
  diamond(ctx, w - 22, h / 2, 6);
  ctx.fillStyle = '#2980b9';
  diamond(ctx, w / 2 - 46, h / 2, 4);
  diamond(ctx, w / 2 + 46, h / 2, 4);
  speckle(ctx, w, 90, rand, ['#8a7f66', '#6d6450'], 0.08, 0.2, 2); // travel wear
}

function drawDeckEdge(ctx, w, h) {
  const rand = rng(82);
  ctx.fillStyle = '#caa06a'; // 7-ply maple edge
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 7; i++) {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = i % 2 ? '#b98f58' : '#d8ae76';
    ctx.fillRect(0, (i * h) / 7, w, h / 7 - 1);
  }
  ctx.globalAlpha = 1;
  speckle(ctx, w, 60, rand, ['#9c7844'], 0.1, 0.25, 2);
}

function drawGraffiti(ctx, s) {
  drawBrick(ctx, s, true);
  const rand = rng(91);
  const colors = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22'];
  for (let i = 0; i < 7; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 8 + rand() * 16;
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = colors[(rand() * colors.length) | 0];
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.6, rand() * 3, 0, 7);
    ctx.fill();
    // paint drips
    for (let d = 0; d < 3; d++) {
      ctx.fillRect(x - r + rand() * r * 2, y, 1.5, 4 + rand() * 10);
    }
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let px = x - r;
    let py = y;
    ctx.moveTo(px, py);
    for (let k = 0; k < 5; k++) {
      px += r * 0.5;
      py += (rand() - 0.5) * r;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawRoof(ctx, s) {
  const rand = rng(101);
  ctx.fillStyle = '#4b4e53';
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 1100, rand, ['#3f4247', '#585c62', '#33363a'], 0.25, 0.55, 2);
}

// ---------- water + caution stripes (plaza fixtures) ----------

function drawWater(ctx, s) {
  const rand = rng(151);
  ctx.fillStyle = '#2e6f8e';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 26; i++) {
    ctx.globalAlpha = 0.25 + rand() * 0.3;
    ctx.strokeStyle = rand() < 0.5 ? '#3f86a8' : '#57a0c4';
    ctx.lineWidth = 1 + rand() * 2;
    const y = rand() * s;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= s; x += 16) ctx.lineTo(x, y + Math.sin(x / 14 + i) * 3);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  speckle(ctx, s, 90, rand, ['#bfe3f2', '#8fc7dd'], 0.15, 0.5, 2); // sparkle
}

function drawWaterRough(ctx, s) {
  const rand = rng(152);
  ctx.fillStyle = '#262626'; // ≈0.15 — wet, mirror-ish
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 160, rand, ['#3a3a3a', '#1a1a1a'], 0.2, 0.5, 3);
}

function drawCaution(ctx, s) {
  const rand = rng(153);
  ctx.fillStyle = '#f0ead8';
  ctx.fillRect(0, 0, s, s);
  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#d35400';
  const sw = s / 4;
  for (let x = -s; x < s; x += sw * 2) ctx.fillRect(x, -s, sw, s * 2);
  ctx.restore();
  speckle(ctx, s, 220, rand, ['#5a5148', '#8a8177'], 0.08, 0.3, 2); // scuffs/dirt
  ctx.strokeStyle = '#5a5148';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, s - 3, s - 3);
}

function drawCautionBump(ctx, s) {
  const rand = rng(153);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, s, s);
  speckle(ctx, s, 220, rand, ['#6a6a6a', '#969696'], 0.2, 0.5, 2);
}

// ---------- NYC street-wall facades ----------
// Tile = one floor (≈3.2 m) × two bays; masonry palettes per the rowhouse/walk-up
// vocabulary (brick, brownstone, limestone, stone, terracotta) with arched heads on brownstone.

const FACADE_STYLES = {
  brickRed: { kind: 'brick', mortar: '#c9c0b4', palette: ['#9c5443', '#a55e4a', '#8d4c3d', '#b06a52', '#93503f'], arch: false },
  brickBrown: { kind: 'brick', mortar: '#b8a89a', palette: ['#6d4a3a', '#63423a', '#75503f', '#5a3c33'], arch: false },
  brownstone: { kind: 'stone', mortar: '#8a7a6c', palette: ['#5d4a3f', '#54443c', '#665044', '#4c3e37'], arch: true },
  limestone: { kind: 'stone', mortar: '#a89f8a', palette: ['#c9bfa8', '#bfb59e', '#d2c8b2', '#b5ab94'], arch: false },
  grayStone: { kind: 'stone', mortar: '#6f6d68', palette: ['#8f8d86', '#84827b', '#999790', '#7a7872'], arch: false },
  terracotta: { kind: 'brick', mortar: '#c8b098', palette: ['#a0522d', '#96492a', '#ab5c36', '#8d4527'], arch: false },
};

// Bay centers and window box as fractions of the tile edge (tile = 6.4 m × 3.2 m).
const FACADE_BAYS = [0.25, 0.75];
const FACADE_WIN = { w: 0.235, h: 0.55, y: 0.09 };

function facadeWindowRects(s) {
  const { w, h, y } = FACADE_WIN;
  return FACADE_BAYS.map((f) => ({
    x: Math.round(f * s - (w * s) / 2),
    y: Math.round(y * s),
    w: Math.round(w * s),
    h: Math.round(h * s),
  }));
}

// Courses sized in world metres: tile is 6.4 m wide × 3.2 m tall.
function facadeCourses(ctx, s, kind, palette, rand) {
  const bw = Math.round((kind === 'brick' ? 0.3 : 0.7) * (s / 6.4));
  const bh = Math.round((kind === 'brick' ? 0.1 : 0.35) * (s / 3.2));
  for (let row = 0; row < Math.ceil(s / bh); row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col < s / bw + 1; col++) {
      ctx.fillStyle = palette[(rand() * palette.length) | 0];
      ctx.fillRect(col * bw + off + 1, row * bh + 1, bw - 2, bh - 2);
    }
  }
}

function drawFacade(ctx, s, style, seed) {
  const rand = rng(seed);
  const st = FACADE_STYLES[style];
  ctx.fillStyle = st.mortar;
  ctx.fillRect(0, 0, s, s);
  facadeCourses(ctx, s, st.kind, st.palette, rand);
  speckle(ctx, s, 420, rand, ['#2a211d', '#1c1613'], 0.04, 0.13, 2); // soot/grime
  for (let i = 0; i < 9; i++) { // weather streaks
    ctx.globalAlpha = 0.04 + rand() * 0.06;
    ctx.fillStyle = '#241d18';
    ctx.fillRect(rand() * s, 0, 1 + rand() * 3, s * (0.35 + rand() * 0.65));
  }
  ctx.globalAlpha = 1;
  ctx.globalAlpha = 0.3; // floor bands: lintel course + sill course
  ctx.fillStyle = st.mortar;
  ctx.fillRect(0, 0, s, Math.round(0.06 * s));
  ctx.fillRect(0, s - Math.round(0.05 * s), s, Math.round(0.05 * s));
  ctx.globalAlpha = 1;
  const lintelH = Math.round(0.045 * s);
  const sillH = Math.round(0.035 * s);
  for (const r of facadeWindowRects(s)) {
    if (st.arch) { // arched stone head
      ctx.fillStyle = st.mortar;
      ctx.beginPath();
      ctx.arc(r.x + r.w / 2, r.y, r.w / 2 + 7, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x + r.w / 2, r.y, r.w / 2 + 7, Math.PI, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = st.mortar; // lintel
      ctx.fillRect(r.x - 9, r.y - lintelH, r.w + 18, lintelH);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(r.x - 9, r.y - 2, r.w + 18, 3);
    }
    ctx.fillStyle = '#343a42'; // frame
    ctx.fillRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10);
    const v = 0.82 + rand() * 0.36; // per-pane glass tint + sky gradient
    const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    g.addColorStop(0, `rgb(${Math.round(58 * v)},${Math.round(72 * v)},${Math.round(84 * v)})`);
    g.addColorStop(1, `rgb(${Math.round(24 * v)},${Math.round(30 * v)},${Math.round(37 * v)})`);
    ctx.fillStyle = g;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.globalAlpha = 0.1; // sky reflection streak
    ctx.fillStyle = '#dcebf5';
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.h);
    ctx.lineTo(r.x + r.w * 0.55, r.y);
    ctx.lineTo(r.x + r.w * 0.8, r.y);
    ctx.lineTo(r.x + r.w * 0.25, r.y + r.h);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#2b3036'; // sash muntins (double-hung)
    ctx.fillRect(r.x + r.w / 2 - 2, r.y, 4, r.h);
    ctx.fillRect(r.x, r.y + r.h * 0.42, r.w, 3);
    ctx.fillStyle = st.mortar; // sill
    ctx.fillRect(r.x - 10, r.y + r.h + 5, r.w + 20, sillH);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(r.x - 10, r.y + r.h + 5 + sillH, r.w + 20, 3);
  }
}

function drawFacadeBump(ctx, s, style) {
  const st = FACADE_STYLES[style];
  ctx.fillStyle = '#4a4a4a'; // mortar grooves
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#8a8a8a'; // proud faces
  facadeCourses(ctx, s, st.kind, ['#8a8a8a'], rng(5));
  const lintelH = Math.round(0.045 * s);
  const sillH = Math.round(0.035 * s);
  for (const r of facadeWindowRects(s)) {
    ctx.fillStyle = '#3c3c3c'; // recessed glass
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#9a9a9a'; // proud lintel + sill
    ctx.fillRect(r.x - 9, r.y - lintelH, r.w + 18, lintelH);
    ctx.fillRect(r.x - 10, r.y + r.h + 5, r.w + 20, sillH);
  }
}

function drawFacadeRough(ctx, s) {
  ctx.fillStyle = '#ececec'; // masonry ≈0.93
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#333333'; // panes ≈0.2
  for (const r of facadeWindowRects(s)) ctx.fillRect(r.x, r.y, r.w, r.h);
}

// ---------- ground-floor shops ----------

// Tile = 2 bays (6.4 m) × ground floor (3.2 m): fascia sign band over
// display glass / door, stall framing and a kick plate at the sidewalk.
const SHOP_FASCIAS = ['#5d2a2a', '#2a4636', '#263a50', '#4c3a22'];

function drawStorefront(ctx, s, seed) {
  const rand = rng(seed + 3);
  const fasciaH = Math.round(0.13 * s);
  const kick = Math.round(0.06 * s);
  const div = Math.max(3, Math.round(s / 85));
  const bay = s / 2;
  ctx.fillStyle = '#181c21'; // stall framing
  ctx.fillRect(0, 0, s, s);
  for (let b = 0; b < 2; b++) {
    const x0 = b * bay + div;
    const w = bay - 2 * div;
    const y0 = fasciaH + div;
    const h = s - fasciaH - kick - 2 * div;
    if (b === 1) {
      const dw = Math.round(w * 0.42);
      const dx = x0 + Math.round((w - dw) / 2);
      const side = Math.round((w - dw) / 2) - 4;
      ctx.fillStyle = '#24313a'; // sidelights
      ctx.fillRect(x0, y0, side, h);
      ctx.fillRect(dx + dw + 4, y0, side, h);
      ctx.fillStyle = '#2c3a44'; // door glass
      ctx.fillRect(dx, y0, dw, h);
      ctx.fillStyle = '#39454e'; // kick panel
      ctx.fillRect(dx, y0 + h - Math.round(h * 0.28), dw, Math.round(h * 0.28));
      ctx.fillStyle = '#8a949c'; // pull handle
      ctx.fillRect(dx + dw - 6, y0 + Math.round(h * 0.5), 3, 10);
    } else {
      const g = ctx.createLinearGradient(0, y0, 0, y0 + h);
      g.addColorStop(0, '#2c3a44');
      g.addColorStop(1, '#141b22');
      ctx.fillStyle = g;
      ctx.fillRect(x0, y0, w, h);
      ctx.globalAlpha = 0.12; // reflection streak
      ctx.fillStyle = '#cfe0ea';
      ctx.beginPath();
      ctx.moveTo(x0, y0 + h);
      ctx.lineTo(x0 + w * 0.55, y0);
      ctx.lineTo(x0 + w * 0.75, y0);
      ctx.lineTo(x0 + w * 0.2, y0 + h);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  ctx.fillStyle = '#3a4046'; // kick plate
  ctx.fillRect(0, s - kick, s, kick);
  const fascia = SHOP_FASCIAS[Math.floor(rand() * SHOP_FASCIAS.length)];
  ctx.fillStyle = fascia;
  ctx.fillRect(0, 0, s, fasciaH);
  const sw = Math.round(s * (0.5 + rand() * 0.3));
  const sx = Math.round((s - sw) / 2);
  ctx.fillStyle = '#e6ddc8'; // sign panel
  ctx.fillRect(sx, Math.round(fasciaH * 0.25), sw, Math.round(fasciaH * 0.5));
  ctx.fillStyle = fascia; // letter bars
  const bar = Math.round((sw - 16) / 6);
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(sx + 8 + i * bar, Math.round(fasciaH * 0.36), Math.max(2, bar - 4), Math.round(fasciaH * 0.28));
  }
}

function drawStorefrontRough(ctx, s) {
  ctx.fillStyle = '#9a9a9a'; // painted trim
  ctx.fillRect(0, 0, s, s);
  const fasciaH = Math.round(0.13 * s);
  const kick = Math.round(0.06 * s);
  const div = Math.max(3, Math.round(s / 85));
  const bay = s / 2;
  ctx.fillStyle = '#333333'; // display glass
  for (let b = 0; b < 2; b++) ctx.fillRect(b * bay + div, fasciaH + div, bay - 2 * div, s - fasciaH - kick - 2 * div);
}

// Stripe canopy tile = 1.6 m (two 0.8 m stripes); repeat along the width.
// transposed draws the stripes across v for canopies whose length maps to v.
function drawAwning(ctx, s, hex, transposed) {
  const half = s / 2;
  ctx.fillStyle = hex;
  if (transposed) ctx.fillRect(0, 0, s, half);
  else ctx.fillRect(0, 0, half, s);
  ctx.fillStyle = '#ddd5c4';
  if (transposed) ctx.fillRect(0, half, s, half);
  else ctx.fillRect(half, 0, half, s);
  ctx.globalAlpha = 0.15; // seam between panels
  ctx.fillStyle = '#000000';
  if (transposed) ctx.fillRect(0, half - 2, s, 4);
  else ctx.fillRect(half - 2, 0, 4, s);
  ctx.globalAlpha = 1;
}

// ---------- assembly ----------

const paintCache = new Map();

export function buildTextures() {
  const asphalt = pbr({ drawAlbedo: drawAsphalt, drawBump: drawAsphaltBump, drawRough: drawAsphaltRough, bumpScale: 0.5 });
  const concrete = pbr({ drawAlbedo: drawConcrete, drawBump: drawConcreteBump, roughness: 0.9, bumpScale: 0.35 });
  const sidewalk = pbr({ drawAlbedo: drawSidewalk, drawBump: drawSidewalkBump, roughness: 0.92, bumpScale: 0.35 });
  const brick = pbr({ drawAlbedo: (c, s) => drawBrick(c, s, false), drawBump: drawBrickBump, roughness: 0.9, bumpScale: 0.5 });
  const partyBrick = pbr({ drawAlbedo: (c, s) => drawBrick(c, s, true), drawBump: drawBrickBump, roughness: 0.92, bumpScale: 0.5 });
  const glass = pbr({
    size: 512,
    drawAlbedo: drawGlass,
    drawRough: drawGlassRough,
    metalness: 0.25,
    roughness: 0.25,
    bumpScale: 0.06,
  });
  // no env map in the scene: a flat sky tint keeps shaded glass from going black
  glass.emissive.set('#22303e');
  glass.emissiveIntensity = 0.4;
  const steel = pbr({ drawAlbedo: drawSteel, drawRough: drawSteelRough, metalness: 0.85, bumpScale: 0.15 });
  const grip = pbr({ drawAlbedo: drawGrip, drawBump: drawGripBump, roughness: 1, bumpScale: 0.6 });
  const chrome = pbr({ drawAlbedo: drawChrome, metalness: 1, roughness: 0.15, bumpScale: 0.05 });
  const laneWhite = pbr({ drawAlbedo: (c, s) => drawLane(c, s, '#e8e4d8', 111), roughness: 0.75, bumpScale: 0.1 });
  const laneYellow = pbr({ drawAlbedo: (c, s) => drawLane(c, s, '#d9a92a', 112), roughness: 0.75, bumpScale: 0.1 });
  const water = pbr({ drawAlbedo: drawWater, drawRough: drawWaterRough, metalness: 0.1, roughness: 0.15, bumpScale: 0.05 });
  const caution = pbr({ drawAlbedo: drawCaution, drawBump: drawCautionBump, roughness: 0.7, bumpScale: 0.3 });

  // Retro deck graphic + 7-ply maple edge (non-square canvases).
  const [deckCanvas, deckCtx] = canvas2d(256, 64);
  drawDeck(deckCtx, 256, 64);
  const deck = new THREE.MeshStandardMaterial({ map: colorTex(deckCanvas), roughness: 0.55 });
  const [edgeCanvas, edgeCtx] = canvas2d(128, 32);
  drawDeckEdge(edgeCtx, 128, 32);
  const deckEdge = new THREE.MeshStandardMaterial({ map: colorTex(edgeCanvas), roughness: 0.8 });

  const graffiti = pbr({ drawAlbedo: drawGraffiti, drawBump: drawBrickBump, roughness: 0.9, bumpScale: 0.5 });
  const roof = pbr({ drawAlbedo: drawRoof, roughness: 0.95, bumpScale: 0.4 });
  const carDamaged = new THREE.MeshStandardMaterial({ color: 0x4a4d52, metalness: 0.4, roughness: 0.85 });
  const storefront = [0, 1].map((vi) =>
    pbr({
      size: 512,
      drawAlbedo: (c, s) => drawStorefront(c, s, 311 + vi * 57),
      drawRough: drawStorefrontRough,
      roughness: 0.55,
    })
  );
  const awningHexes = ['#9c3b2a', '#2a6650', '#2b4a66'];
  const awnings = awningHexes.map((hex) =>
    pbr({ size: 512, drawAlbedo: (c, s) => drawAwning(c, s, hex), roughness: 0.85 })
  );
  const awningsT = awningHexes.map((hex) =>
    pbr({ size: 512, drawAlbedo: (c, s) => drawAwning(c, s, hex, true), roughness: 0.85 })
  );
  const facades = {};
  let fi = 0;
  for (const name of Object.keys(FACADE_STYLES)) {
    facades[name] = [0, 1].map((vi) => {
      const seed = 131 + fi * 17 + vi * 53;
      fi++;
      return pbr({
        size: 512,
        drawAlbedo: (c, s) => drawFacade(c, s, name, seed),
        drawBump: (c, s) => drawFacadeBump(c, s, name),
        drawRough: drawFacadeRough,
        roughness: 0.92,
        bumpScale: 0.45,
      });
    });
  }

  return {
    asphalt,
    concrete,
    sidewalk,
    brick,
    partyBrick,
    glass,
    steel,
    grip,
    chrome,
    laneWhite,
    laneYellow,
    water,
    caution,
    deck,
    deckEdge,
    graffiti,
    roof,
    carDamaged,
    facades,
    storefront,
    awnings,
    awningsT,
    carPaint(hex) {
      if (!paintCache.has(hex)) {
        paintCache.set(hex, new THREE.MeshStandardMaterial({ color: hex, metalness: 0.55, roughness: 0.3 }));
      }
      return paintCache.get(hex);
    },
  };
}