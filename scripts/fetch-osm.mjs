// Build-time reference generator for the NYC voxel skatepark block.
//
// Fetches REAL OpenStreetMap data (a named NYC skate spot + a dense Manhattan
// street grid) via Overpass and distills it into:
//   reference/nyc-osm.json      raw OSM payload (evidence, build-time only)
//   reference/nyc-summary.json  distilled stats
//   src/layout-data.js          GENERATED module the game imports (block
//                               constants + real building footprints)
//
// The game never fetches anything at runtime — layout-data.js ships with it.
// If the network is unavailable, documented NYC standards are used instead so
// the build never breaks.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = resolve(root, 'reference');
const LAYOUT_FILE = resolve(root, 'src', 'layout-data.js');

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(query, timeoutMs = 120000) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    for (const url of ENDPOINTS) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
            'User-Agent': 'nyc-voxel-skatepark-build-reference/1.0 (local build-time schematic fetch)',
          },
          body: 'data=' + encodeURIComponent(query),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      } catch (err) {
        lastErr = err;
        console.warn(`attempt ${attempt + 1}: ${url} failed: ${err.message}`);
      }
    }
    if (attempt < 2) {
      console.warn('backing off 8s before retrying all endpoints...');
      await sleep(8000);
    }
  }
  throw lastErr ?? new Error('all Overpass endpoints failed');
}

const centerOf = (el) =>
  el.center ??
  (typeof el.lat === 'number' ? { lat: el.lat, lon: el.lon } : null) ??
  (el.bounds
    ? { lat: (el.bounds.minlat + el.bounds.maxlat) / 2, lon: (el.bounds.minlon + el.bounds.maxlon) / 2 }
    : null);

async function fetchGrid(lat, lon) {
  return overpass(`[out:json][timeout:120];
(
  nwr["highway"](around:280,${lat},${lon});
  nwr["building"](around:220,${lat},${lon});
  nwr["leisure"="skatepark"](around:700,${lat},${lon});
);
out body geom;`);
}

// Meters per degree of latitude / longitude at a given latitude.
const M_LAT = 111320;
const mLon = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);

// OSM width tags around NYC are frequently in FEET; meter values are always
// <= ~30. Normalize anything above 30 from feet to meters.
const normWidth = (v) => (v > 30 ? v / 3.28084 : v);

function wayMetrics(el, anchor) {
  const kx = mLon(anchor.lat);
  const pts = el.geometry.map((g) => ({
    x: (g.lon - anchor.lon) * kx,
    y: (g.lat - anchor.lat) * M_LAT,
  }));
  let area2 = 0;
  let length = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    area2 += pts[i].x * pts[i + 1].y - pts[i + 1].x * pts[i].y;
    length += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  }
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minx = Math.min(...xs);
  const maxx = Math.max(...xs);
  const miny = Math.min(...ys);
  const maxy = Math.max(...ys);
  return {
    area: Math.abs(area2) / 2,
    length,
    cx: (minx + maxx) / 2,
    cz: (miny + maxy) / 2,
    w: maxx - minx,
    d: maxy - miny,
  };
}

const median = (a) => (a.length ? a[Math.floor(a.length / 2)] : null);
const percentile = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : null);

// Documented NYC standards (fallback + constants the OSM data does not tag):
//   average block ~800 ft x 260 ft (NYC Dept. of City Planning)
//   sidewalk width ~15 ft min, commonly 15-20 ft
const DEFAULT_WIDTHS = { residential: 9, service: 5.5, tertiary: 12, secondary: 16, primary: 20 };
const DEFAULT_BLOCK = { blockLengthM: 244, blockWidthM: 79 };
const SIDEWALK_WIDTH_M = 5;
const MAX_FOOTPRINTS = 80;

function renderLayout({ meta, block, footprints }) {
  const lines = [];
  lines.push('// GENERATED at build time by scripts/fetch-osm.mjs from OpenStreetMap data.');
  lines.push('// Build-time reference only; ships with the game. Do not edit by hand.');
  lines.push(`// Source: ${meta.source}`);
  lines.push(`// Skate-spot anchor: ${meta.spot.name} (${meta.spot.lat}, ${meta.spot.lon})`);
  lines.push(`// Fetched: ${meta.fetchedAt}${meta.offline ? ' [OFFLINE FALLBACK — documented NYC standards]' : ''}`);
  lines.push('');
  lines.push('export const META = ' + JSON.stringify(meta, null, 2) + ';');
  lines.push('');
  lines.push('// Block-scale constants derived from the reference schematic.');
  lines.push('export const BLOCK = ' + JSON.stringify(block, null, 2) + ';');
  lines.push('');
  lines.push('// Real building footprints (meters, re-centered on their centroid cloud,');
  lines.push('// height clamped to a playable range). park.js wraps these around the block.');
  lines.push('export const FOOTPRINTS = ' + JSON.stringify(footprints, null, 2) + ';');
  lines.push('');
  return lines.join('\n');
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(dirname(LAYOUT_FILE), { recursive: true });

  let meta = {
    source: 'OpenStreetMap via Overpass API (build-time reference only)',
    spot: { name: null, lat: null, lon: null },
    anchors: [],
    counts: {},
    offline: false,
  };
  let block = {
    blockLengthM: DEFAULT_BLOCK.blockLengthM,
    blockWidthM: DEFAULT_BLOCK.blockWidthM,
    sidewalkWidthM: SIDEWALK_WIDTH_M,
    streetWidthM: { local: 9, avenue: 16 },
    roadLengthM: { median: null, p90: null, max: null },
    buildingHeightM: { median: null, max: null },
  };
  let footprints = [];

  try {
    // 1) Find a real NYC skate spot by name. (OSM tags NYC skateparks
    // inconsistently — leisure=skatepark has ~0 coverage — so name search.)
    console.log('querying NYC skate spots by name...');
    const parks = await overpass(`[out:json][timeout:90];
nwr["name"~"skate.?park",i](40.5,-74.3,40.9,-73.6);
out center 40;`);
    const withCoords = parks.elements.filter((e) => centerOf(e));
    console.log(`found ${parks.elements.length} skate-named places, ${withCoords.length} with coords`);
    const pick =
      withCoords.find((e) => /park/i.test(e.tags?.name ?? '')) ??
      withCoords[0] ??
      { id: -1, type: 'node', tags: { name: 'Lower Manhattan block (fallback)' }, center: { lat: 40.7183, lon: -73.9855 } };
    const c = centerOf(pick);
    const spotName = pick.tags?.name ?? '(unnamed skate spot)';
    console.log(`reference spot: ${spotName} @ ${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}`);
    meta.spot = { name: spotName, lat: c.lat, lon: c.lon };

    // 2) Street grid + building footprints: at the skate spot AND a dense
    // Manhattan block (for avenue widths and tall-building stats).
    console.log('querying street grids + building footprints...');
    const spotGrid = await fetchGrid(c.lat, c.lon);
    const denseGrid = await fetchGrid(40.758, -73.9855);
    const samples = [
      { name: spotName, lat: c.lat, lon: c.lon, grid: spotGrid },
      { name: 'manhattan-dense-sample', lat: 40.758, lon: -73.9855, grid: denseGrid },
    ];
    meta.anchors = samples.map((s) => ({ name: s.name, lat: s.lat, lon: s.lon }));

    // 3) Distill stats + footprints.
    const widthsByClass = {};
    const lengths = [];
    const rawFootprints = [];
    for (const s of samples) {
      for (const el of s.grid.elements) {
        if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
        const m = wayMetrics(el, s);
        const hw = el.tags?.highway;
        if (hw && !/^(footway|path|steps|corridor)$/.test(hw)) {
          const wTag = parseFloat(el.tags.width);
          const w = Number.isFinite(wTag) ? normWidth(wTag) : (DEFAULT_WIDTHS[hw] ?? 10);
          (widthsByClass[hw] ??= []).push(w);
          lengths.push(m.length);
        }
        if (el.tags?.building && el.geometry.length > 3) {
          const levels = parseFloat(el.tags['building:levels']);
          const hTag = parseFloat(el.tags.height) || (Number.isFinite(levels) ? levels * 3 : NaN);
          rawFootprints.push({ ...m, h: Number.isFinite(hTag) ? hTag : null, name: el.tags.name ?? null });
        }
      }
    }

    const widths = Object.values(widthsByClass).flat();
    const localW = median([...(widthsByClass.residential ?? []), ...(widthsByClass.service ?? [])]);
    const avenueW = median([...(widthsByClass.tertiary ?? []), ...(widthsByClass.secondary ?? []), ...(widthsByClass.primary ?? [])]);
    const heights = rawFootprints.map((f) => f.h).filter(Number.isFinite);
    lengths.sort((a, b) => a - b);
    heights.sort((a, b) => a - b);

    block = {
      blockLengthM: DEFAULT_BLOCK.blockLengthM, // NYC avg block 800 ft (DCP)
      blockWidthM: DEFAULT_BLOCK.blockWidthM, // NYC avg block 260 ft (DCP)
      sidewalkWidthM: SIDEWALK_WIDTH_M, // NYC sidewalk std ~15-20 ft
      streetWidthM: {
        local: localW ?? DEFAULT_WIDTHS.residential,
        avenue: avenueW ?? DEFAULT_WIDTHS.secondary,
      },
      roadWidthSamples: widths.length,
      roadLengthM: { median: median(lengths), p90: percentile(lengths, 0.9), max: lengths.at(-1) ?? null },
      buildingHeightM: { median: median(heights), max: heights.at(-1) ?? null },
    };
    meta.counts = {
      roadWays: lengths.length,
      buildings: rawFootprints.length,
      spotElements: spotGrid.elements.length,
      denseElements: denseGrid.elements.length,
    };
    meta.fetchedAt = new Date().toISOString();

    writeFileSync(resolve(OUT_DIR, 'nyc-osm.json'), JSON.stringify({ spot: pick, anchors: meta.anchors, spotGrid, denseGrid }, null, 2));

    // 4) Keep the largest, playable footprints; re-center on their centroid.
    const playable = rawFootprints.filter(
      (f) => f.area >= 60 && f.w >= 5 && f.d >= 5 && f.w <= 120 && f.d <= 120,
    );
    playable.sort((a, b) => b.area - a.area);
    const top = playable.slice(0, MAX_FOOTPRINTS);
    const hMed = median(heights) ?? 15;
    if (top.length) {
      const mx = median(top.map((f) => f.cx));
      const mz = median(top.map((f) => f.cz));
      footprints = top.map((f) => ({
        cx: +(f.cx - mx).toFixed(1),
        cz: +(f.cz - mz).toFixed(1),
        w: +f.w.toFixed(1),
        d: +f.d.toFixed(1),
        h: +Math.min(95, Math.max(8, f.h ?? hMed)).toFixed(1),
        name: f.name,
      }));
    }
    console.log(`footprints: ${rawFootprints.length} raw -> ${footprints.length} kept`);
  } catch (err) {
    console.warn(`OSM fetch FAILED (${err.message}) — using documented NYC standards fallback.`);
    meta.offline = true;
    meta.fetchedAt = new Date().toISOString();
    footprints = [];
  }

  writeFileSync(LAYOUT_FILE, renderLayout({ meta, block, footprints }));
  writeFileSync(
    resolve(OUT_DIR, 'nyc-summary.json'),
    JSON.stringify({ meta, block, footprintCount: footprints.length }, null, 2),
  );
  console.log('wrote src/layout-data.js + reference/nyc-summary.json');
  console.log(JSON.stringify(block, null, 2));
}

main().catch((err) => {
  console.error('FATAL:', err.message);
  process.exit(1);
});