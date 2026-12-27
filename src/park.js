/**
 * NYC voxel block + skatepark: street grid, sidewalks, OSM-derived buildings, park obstacles,
 * traffic lane geometry, and all static collision bodies.
 * @exports createPark(scene, world, textures) — (THREE.Scene, CANNON.World, TextureSet) => Park
 * Park = { grindRails: Array<{start: THREE.Vector3, end: THREE.Vector3, type: 'rail'|'ledge'}>,
 *   spawn: {position: THREE.Vector3, yaw: number}, lanes: Array<{points: THREE.Vector3[]}>,
 *   parkedSpots: Array<{position: THREE.Vector3, yaw: number}>,
 *   NPC_AREA: {sidewalkInner: number, sidewalkOuter: number, plazaHalf: number} }
 * Street widths / sidewalk width come from the build-time OSM reference (BLOCK).
 */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { BLOCK, FOOTPRINTS } from './layout-data.js';
import { repeatTexture } from './textures.js';

const BLOCK_HALF = 80; // interior block half-size (design constant; ring-road superblock)
const ROAD_W = BLOCK.streetWidthM?.avenue ?? 16; // OSM avenue median width
const SIDEWALK_W = BLOCK.sidewalkWidthM ?? 5; // NYC sidewalk standard ~15 ft
const INNER_SIDEWALK = BLOCK_HALF - SIDEWALK_W; // 75
const ROAD_OUTER = BLOCK_HALF + ROAD_W; // 96
const OUTER_SIDEWALK = ROAD_OUTER + SIDEWALK_W; // 101
const WORLD_HALF = 180;
const SLAB_H = 0.12;

export function createPark(scene, world, textures) {
  const grindRails = [];
  const staticMat = new CANNON.Material('static');

  // --- helpers -------------------------------------------------------------
  function retile(mat, rx, ry) {
    const m = mat.clone();
    for (const key of ['map', 'bumpMap', 'roughnessMap', 'emissiveMap']) {
      if (m[key]) m[key] = repeatTexture(m[key], rx, ry);
    }
    return m;
  }

  function addMesh(geo, mat, x, y, z, { cast = true, receive = true, ry = 0, rx = 0, rz = 0 } = {}) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (rx) mesh.rotation.x = rx;
    if (ry) mesh.rotation.y = ry;
    if (rz) mesh.rotation.z = rz;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    scene.add(mesh);
    return mesh;
  }

  function addStaticBox(x, y, z, hx, hy, hz, quat = null) {
    const body = new CANNON.Body({
      mass: 0,
      material: staticMat,
      shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)),
      position: new CANNON.Vec3(x, y, z),
    });
    if (quat) body.quaternion.set(quat.x, quat.y, quat.z, quat.w);
    world.addBody(body);
    return body;
  }

  function addRail(start, end, type) {
    grindRails.push({ start: start.clone(), end: end.clone(), type });
    if (type !== 'rail') return;
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 10), textures.steel);
    cyl.position.copy(mid);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    cyl.castShadow = true;
    scene.add(cyl);
    for (const p of [start, end]) {
      addMesh(new THREE.BoxGeometry(0.08, p.y, 0.08), textures.steel, p.x, p.y / 2, p.z);
    }
    const q = cyl.quaternion;
    addStaticBox(mid.x, mid.y, mid.z, len / 2, 0.06, 0.06, q);
  }

  // --- ground / plaza / sidewalks ------------------------------------------
  const groundMat = retile(textures.asphalt, WORLD_HALF / 2, WORLD_HALF / 2);
  addMesh(new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2), groundMat, 0, 0, 0, { cast: false, rx: -Math.PI / 2 });
  addStaticBox(0, -0.5, 0, WORLD_HALF, 0.5, WORLD_HALF);

  const plazaMat = retile(textures.concrete, (INNER_SIDEWALK * 2) / 4, (INNER_SIDEWALK * 2) / 4);
  addMesh(new THREE.PlaneGeometry(INNER_SIDEWALK * 2, INNER_SIDEWALK * 2), plazaMat, 0, 0.012, 0, { cast: false, rx: -Math.PI / 2 });

  // sidewalk slabs: inner ring (no corner overlap) + outer ring
  const walkTop = retile(textures.sidewalk, 37, 1.25);
  const walkTopEW = retile(textures.sidewalk, 40, 1.25);
  const curbMat = textures.concrete;
  const slabMats = [curbMat, curbMat, walkTop, curbMat, curbMat, curbMat];
  const slabMatsEW = [curbMat, curbMat, walkTopEW, curbMat, curbMat, curbMat];
  const innerSlabs = [
    { geo: new THREE.BoxGeometry(150, SLAB_H, SIDEWALK_W), pos: [0, SLAB_H / 2, -(INNER_SIDEWALK + SIDEWALK_W / 2)], mats: slabMats, body: [75, SLAB_H / 2, 2.5] },
    { geo: new THREE.BoxGeometry(150, SLAB_H, SIDEWALK_W), pos: [0, SLAB_H / 2, INNER_SIDEWALK + SIDEWALK_W / 2], mats: slabMats, body: [75, SLAB_H / 2, 2.5] },
    { geo: new THREE.BoxGeometry(SIDEWALK_W, SLAB_H, 160), pos: [-(INNER_SIDEWALK + SIDEWALK_W / 2), SLAB_H / 2, 0], mats: slabMatsEW, body: [2.5, SLAB_H / 2, 80] },
    { geo: new THREE.BoxGeometry(SIDEWALK_W, SLAB_H, 160), pos: [INNER_SIDEWALK + SIDEWALK_W / 2, SLAB_H / 2, 0], mats: slabMatsEW, body: [2.5, SLAB_H / 2, 80] },
  ];
  const outerSlabs = [
    { geo: new THREE.BoxGeometry(202, SLAB_H, SIDEWALK_W), pos: [0, SLAB_H / 2, -(ROAD_OUTER + SIDEWALK_W / 2)], mats: slabMats, body: [101, SLAB_H / 2, 2.5] },
    { geo: new THREE.BoxGeometry(202, SLAB_H, SIDEWALK_W), pos: [0, SLAB_H / 2, ROAD_OUTER + SIDEWALK_W / 2], mats: slabMats, body: [101, SLAB_H / 2, 2.5] },
    { geo: new THREE.BoxGeometry(SIDEWALK_W, SLAB_H, 192), pos: [-(ROAD_OUTER + SIDEWALK_W / 2), SLAB_H / 2, 0], mats: slabMatsEW, body: [2.5, SLAB_H / 2, 96] },
    { geo: new THREE.BoxGeometry(SIDEWALK_W, SLAB_H, 192), pos: [ROAD_OUTER + SIDEWALK_W / 2, SLAB_H / 2, 0], mats: slabMatsEW, body: [2.5, SLAB_H / 2, 96] },
  ];
  for (const s of [...innerSlabs, ...outerSlabs]) {
    addMesh(s.geo, s.mats, ...s.pos);
    addStaticBox(s.pos[0], s.pos[1], s.pos[2], s.body[0], s.body[1], s.body[2]);
  }

  // --- road markings --------------------------------------------------------
  const yellow = (w, d, x, z) => addMesh(new THREE.PlaneGeometry(w, d), textures.laneYellow, x, 0.013, z, { cast: false, rx: -Math.PI / 2 });
  const white = (w, d, x, z) => addMesh(new THREE.PlaneGeometry(w, d), textures.laneWhite, x, 0.013, z, { cast: false, rx: -Math.PI / 2 });
  // double-yellow centerlines + curb edge lines on all four roads
  for (const s of [-1, 1]) {
    yellow(192, 0.16, 0, s * 88 - 0.18);
    yellow(192, 0.16, 0, s * 88 + 0.18);
    yellow(0.16, 192, s * 88 - 0.18, 0);
    yellow(0.16, 192, s * 88 + 0.18, 0);
    white(192, 0.12, 0, s * 80.5);
    white(192, 0.12, 0, s * 95.5);
    white(0.12, 192, s * 80.5, 0);
    white(0.12, 192, s * 95.5, 0);
  }
  // corner crosswalks (zebra stripes across each road near the corner)
  for (const cx of [-1, 1]) {
    for (const cz of [-1, 1]) {
      for (let i = 0; i < 15; i++) {
        const z = cz * (95.5 - i * 1.05);
        white(8, 0.5, cx * 88, z);
        const x = cx * (95.5 - i * 1.05);
        white(0.5, 8, x, cz * 88);
      }
    }
  }

  // --- street furniture ------------------------------------------------------
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x23282e, roughness: 0.6, metalness: 0.4 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0x3a3f46, emissive: 0xffd9a0, emissiveIntensity: 1.6 });
  const lampSpots = [
    [-77.5, -40], [-77.5, 40], [77.5, -40], [77.5, 40], [-40, -77.5], [40, -77.5], [-40, 77.5], [40, 77.5],
    [0, -77.5], [0, 77.5], [-77.5, 0], [77.5, 0],
    [-98.5, -98.5], [98.5, -98.5], [-98.5, 98.5], [98.5, 98.5],
  ];
  for (const [x, z] of lampSpots) {
    addMesh(new THREE.CylinderGeometry(0.09, 0.12, 5.5, 8), lampMat, x, 2.75, z);
    addMesh(new THREE.BoxGeometry(0.08, 0.08, 0.9), lampMat, x, 5.4, z + (z === 0 ? 0.45 : 0));
    addMesh(new THREE.BoxGeometry(0.45, 0.14, 0.24), lampHeadMat, x, 5.32, z + 0.45 * Math.sign(z || 1) * 0.4, { cast: false });
  }

  const woodMat = textures.deckEdge;
  const benchSpots = [
    [-30, 60, 0], [30, 60, Math.PI], [-60, -30, Math.PI / 2], [60, 30, -Math.PI / 2],
  ];
  for (const [x, z, ry] of benchSpots) {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.5), woodMat);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.08), woodMat);
    back.position.set(0, 0.75, -0.21);
    for (const lx of [-0.8, 0.8]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.5), lampMat);
      leg.position.set(lx, 0.225, 0);
      g.add(leg);
    }
    g.add(seat, back);
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    scene.add(g);
  }

  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.5, metalness: 0.2 });
  for (const [x, z] of [[77.5, -20], [-77.5, 35], [20, -98.5]]) {
    addMesh(new THREE.CylinderGeometry(0.12, 0.15, 0.6, 10), hydrantMat, x, 0.42, z);
    addMesh(new THREE.SphereGeometry(0.12, 10, 8), hydrantMat, x, 0.74, z);
    addMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8), hydrantMat, x + 0.15, 0.5, z, { ry: Math.PI / 2 });
  }

  const binMat = new THREE.MeshStandardMaterial({ color: 0x2d4a3e, roughness: 0.7, metalness: 0.3 });
  for (const [x, z] of [[-60, 77.5], [60, -77.5], [-77.5, -60], [77.5, 60]]) {
    addMesh(new THREE.CylinderGeometry(0.35, 0.3, 0.9, 12), binMat, x, 0.57, z);
    addMesh(new THREE.CylinderGeometry(0.37, 0.37, 0.06, 12), lampMat, x, 1.05, z);
  }

  const bushMat = new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.95 });
  for (const [x, z] of [[-62, -62], [62, -62], [-62, 62], [62, 62], [0, -68], [0, 68]]) {
    addMesh(new THREE.BoxGeometry(1.3, 0.55, 1.3), textures.concrete, x, 0.275, z);
    addMesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), bushMat, x, 0.9, z);
    addMesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), bushMat, x + 0.15, 1.45, z - 0.1);
  }

  // Street trees on the curb line (offset from the NPC walking ring at 77.5).
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.9 });
  for (const [x, z] of [[-20, 79.2], [20, 79.2], [62, 79.2], [-30, -79.2], [30, -79.2], [-60, -79.2], [-79.2, 60], [-79.2, -20]]) {
    addMesh(new THREE.BoxGeometry(1.2, 0.5, 1.2), textures.concrete, x, 0.25, z);
    addStaticBox(x, 0.25, z, 0.6, 0.25, 0.6);
    addMesh(new THREE.BoxGeometry(0.24, 1.6, 0.24), treeMat, x, 1.3, z);
    addStaticBox(x, 1.3, z, 0.12, 0.8, 0.12);
    addMesh(new THREE.BoxGeometry(1.3, 1.0, 1.3), bushMat, x, 2.6, z);
    addMesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), bushMat, x + 0.12, 3.35, z - 0.1);
  }

  // Green ring framing the skatepark: tree pits and planters between the
  // obstacles and the sidewalk so the plaza edges read as landscaped.
  const leafMats = [
    bushMat,
    new THREE.MeshStandardMaterial({ color: 0x365e30, roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ color: 0x4a7a3c, roughness: 0.95 }),
  ];
  let gi = 0;
  for (const s of [-56, 56]) {
    for (const a of [-40, -16, 16, 40]) {
      for (const [x, z] of [[a, s], [s, a]]) {
        const leaf = leafMats[gi % leafMats.length];
        addMesh(new THREE.BoxGeometry(1.2, 0.5, 1.2), textures.concrete, x, 0.25, z);
        addStaticBox(x, 0.25, z, 0.6, 0.25, 0.6);
        addMesh(new THREE.BoxGeometry(0.24, 1.6, 0.24), treeMat, x, 1.3, z);
        addStaticBox(x, 1.3, z, 0.12, 0.8, 0.12);
        addMesh(new THREE.BoxGeometry(1.3, 1.0, 1.3), leaf, x, 2.6, z);
        addMesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), leaf, x + 0.12, 3.35, z - 0.1);
        gi++;
      }
    }
  }
  for (const [x, z] of [[0, -56], [0, 56], [-56, 0], [56, 0]]) {
    const leaf = leafMats[gi % leafMats.length];
    addMesh(new THREE.BoxGeometry(1.6, 0.5, 1.6), textures.concrete, x, 0.25, z);
    addStaticBox(x, 0.25, z, 0.8, 0.25, 0.8);
    addMesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), leaf, x, 0.9, z);
    addMesh(new THREE.BoxGeometry(0.7, 0.5, 0.7), leaf, x + 0.12, 1.5, z - 0.1);
    gi++;
  }

  // Neighborhood Ave bus stop: shelter, bench and sign at the inner curb.
  const shelterMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: 0.5, metalness: 0.4 });
  addMesh(new THREE.BoxGeometry(0.12, 2.3, 2.2), shelterMat, 42.76, 1.15, 78.8);
  addStaticBox(42.76, 1.15, 78.8, 0.06, 1.15, 1.1);
  addMesh(new THREE.BoxGeometry(0.12, 2.3, 2.2), shelterMat, 47.24, 1.15, 78.8);
  addStaticBox(47.24, 1.15, 78.8, 0.06, 1.15, 1.1);
  addMesh(new THREE.BoxGeometry(4.36, 2.3, 0.12), shelterMat, 45, 1.15, 79.85);
  addStaticBox(45, 1.15, 79.85, 2.18, 1.15, 0.06);
  addMesh(new THREE.BoxGeometry(4.9, 0.14, 2.6), shelterMat, 45, 2.37, 78.8);
  addMesh(new THREE.BoxGeometry(4.2, 0.08, 0.5), woodMat, 45, 0.5, 78.8);
  for (const lx of [-1.8, 1.8]) {
    addMesh(new THREE.BoxGeometry(0.08, 0.45, 0.5), lampMat, 45 + lx, 0.225, 78.8);
  }
  addMesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), lampMat, 41.5, 1.1, 78.8);
  addMesh(new THREE.BoxGeometry(0.5, 0.5, 0.06), textures.laneWhite, 41.5, 2.0, 78.8);

  // --- park obstacles ---------------------------------------------------------
  // Stair set (descending +x) with sloped handrail — grindable.
  const stairZ = 20;
  for (let i = 0; i < 6; i++) {
    const h = 0.9 - i * 0.15;
    const x = -26.2 + i * 0.4;
    addMesh(new THREE.BoxGeometry(0.4, h, 6), textures.concrete, x, h / 2, stairZ);
    addStaticBox(x, h / 2, stairZ, 0.2, h / 2, 3);
  }
  addRail(new THREE.Vector3(-26.5, 1.05, stairZ + 3.3), new THREE.Vector3(-23.9, 0.25, stairZ + 3.3), 'rail');

  // Kickers: voxel wedge ramps (rotated boxes), launch +x and -x.
  for (const [x, z, rz] of [[24, -18, 0.32], [-18, -26, -0.32]]) {
    const mesh = addMesh(new THREE.BoxGeometry(4, 0.24, 3), textures.concrete, x, 0.42, z);
    mesh.rotation.z = rz;
    const q = mesh.quaternion;
    addStaticBox(x, 0.42, z, 2, 0.12, 1.5, q);
  }

  // Half-pipe at (0, -38): flat bottom, stepped transitions up to two decks,
  // coping grinds along the outer deck edges. Steps rise 0.3 m each (walkable).
  addMesh(new THREE.BoxGeometry(20, 0.1, 8), textures.concrete, 0, 0.05, -38, { cast: false });
  addStaticBox(0, 0.05, -38, 10, 0.05, 4);
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const h = 0.3 * (i + 1);
      const zc = -38 + dir * (4.45 + i * 0.9);
      addMesh(new THREE.BoxGeometry(20, h, 0.9), textures.concrete, 0, h / 2, zc);
      addStaticBox(0, h / 2, zc, 10, h / 2, 0.45);
    }
    const pz = -38 + dir * 11.1; // deck butts against the top step
    addMesh(new THREE.BoxGeometry(20, 2.1, 3.4), textures.concrete, 0, 1.05, pz);
    addStaticBox(0, 1.05, pz, 10, 1.05, 1.7);
    const cz = -38 + dir * 12.8; // coping on the outer deck edge
    const coping = addMesh(new THREE.CylinderGeometry(0.07, 0.07, 20, 10), textures.steel, 0, 2.17, cz);
    coping.rotation.z = Math.PI / 2;
    grindRails.push({
      start: new THREE.Vector3(-10, 2.17, cz),
      end: new THREE.Vector3(10, 2.17, cz),
      type: 'ledge',
    });
  }

  // Mini ramp at (0, 34): flat bottom between two quarter curves + top platforms.
  addMesh(new THREE.BoxGeometry(10, 0.1, 6), textures.concrete, 0, 0.05, 34, { cast: false });
  addStaticBox(0, 0.05, 34, 5, 0.05, 3);
  const miniHeights = [0.4, 0.9, 1.5, 2.1];
  for (const dir of [1, -1]) {
    miniHeights.forEach((h, i) => {
      // mirror the curve pair around the flat bottom at z=34
      const zc = dir === 1 ? 37.5 + i * 1.1 : 30.5 - i * 1.1;
      addMesh(new THREE.BoxGeometry(10, h, 1.1), textures.concrete, 0, h / 2, zc);
      addStaticBox(0, h / 2, zc, 5, h / 2, 0.55);
    });
    const pz = dir === 1 ? 43.5 : 24.5;
    addMesh(new THREE.BoxGeometry(10, 2.1, 3), textures.concrete, 0, 1.05, pz);
    addStaticBox(0, 1.05, pz, 5, 1.05, 1.5);
  }

  // Flat bars + ledges + hubbas.
  addRail(new THREE.Vector3(-12, 0.45, -14), new THREE.Vector3(-2, 0.45, -14), 'rail');
  addRail(new THREE.Vector3(2, 0.45, 8), new THREE.Vector3(8, 0.45, 0), 'rail');
  // Ledge 1: concrete block, grindable top.
  addMesh(new THREE.BoxGeometry(8, 0.9, 0.6), textures.concrete, -8, 0.45, 26);
  addStaticBox(-8, 0.45, 26, 4, 0.45, 0.3);
  grindRails.push({ start: new THREE.Vector3(-12, 0.9, 26), end: new THREE.Vector3(-4, 0.9, 26), type: 'ledge' });
  // Hubbas: round grind pads.
  for (const [hx, hz] of [[12, 36], [-16, -12], [36, -14]]) {
    addMesh(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 18), textures.concrete, hx, 0.15, hz);
    addStaticBox(hx, 0.15, hz, 1.2, 0.15, 1.2);
    grindRails.push({
      start: new THREE.Vector3(hx - 1.3, 0.3, hz),
      end: new THREE.Vector3(hx + 1.3, 0.3, hz),
      type: 'ledge',
    });
  }

  // Concrete bowl at (30, 6): concentric square rings stepping down to a flat
  // floor. The two outermost north walls are split for a 6 m entry gap; rim
  // ledges are grindable. Each ring rise is 0.25 m so the bowl is walkable in/out.
  const bowlX = 30;
  const bowlZ = 6;
  const bowlHeights = [1.0, 0.75, 0.5, 0.25];
  for (let k = 0; k < 4; k++) {
    const outer = 13 - 2.6 * k;
    const inner = outer - 2.6;
    const mid = (outer + inner) / 2;
    const h = bowlHeights[k];
    if (k < 2) {
      // split north wall: two segments with a 6 m gap centred on x = 30
      const segW = outer - 3;
      const off = 3 + segW / 2;
      addMesh(new THREE.BoxGeometry(segW, h, 2.6), textures.concrete, bowlX - off, h / 2, bowlZ - mid);
      addStaticBox(bowlX - off, h / 2, bowlZ - mid, segW / 2, h / 2, 1.3);
      addMesh(new THREE.BoxGeometry(segW, h, 2.6), textures.concrete, bowlX + off, h / 2, bowlZ - mid);
      addStaticBox(bowlX + off, h / 2, bowlZ - mid, segW / 2, h / 2, 1.3);
    } else {
      addMesh(new THREE.BoxGeometry(outer * 2, h, 2.6), textures.concrete, bowlX, h / 2, bowlZ - mid);
      addStaticBox(bowlX, h / 2, bowlZ - mid, outer, h / 2, 1.3);
    }
    addMesh(new THREE.BoxGeometry(outer * 2, h, 2.6), textures.concrete, bowlX, h / 2, bowlZ + mid);
    addStaticBox(bowlX, h / 2, bowlZ + mid, outer, h / 2, 1.3);
    addMesh(new THREE.BoxGeometry(2.6, h, inner * 2), textures.concrete, bowlX - mid, h / 2, bowlZ);
    addStaticBox(bowlX - mid, h / 2, bowlZ, 1.3, h / 2, inner);
    addMesh(new THREE.BoxGeometry(2.6, h, inner * 2), textures.concrete, bowlX + mid, h / 2, bowlZ);
    addStaticBox(bowlX + mid, h / 2, bowlZ, 1.3, h / 2, inner);
  }
  addMesh(new THREE.BoxGeometry(5.2, 0.12, 5.2), textures.concrete, bowlX, 0.06, bowlZ, { cast: false });
  addStaticBox(bowlX, 0.06, bowlZ, 2.6, 0.06, 2.6);
  // rim ledge grinds on the outermost ring top (y = 1.0)
  grindRails.push({ start: new THREE.Vector3(17, 1.05, 17.7), end: new THREE.Vector3(43, 1.05, 17.7), type: 'ledge' });
  grindRails.push({ start: new THREE.Vector3(17, 1.05, -5.7), end: new THREE.Vector3(27, 1.05, -5.7), type: 'ledge' });
  grindRails.push({ start: new THREE.Vector3(33, 1.05, -5.7), end: new THREE.Vector3(43, 1.05, -5.7), type: 'ledge' });
  grindRails.push({ start: new THREE.Vector3(18.3, 1.05, -4.4), end: new THREE.Vector3(18.3, 1.05, 16.4), type: 'ledge' });
  grindRails.push({ start: new THREE.Vector3(41.7, 1.05, -4.4), end: new THREE.Vector3(41.7, 1.05, 16.4), type: 'ledge' });

  // Building grid ledges: six low bars in a 3x2 grid, grindable tops.
  for (const gx of [-40, -33, -26]) {
    for (const gz of [7, 13]) {
      addMesh(new THREE.BoxGeometry(5, 0.7, 0.6), textures.concrete, gx, 0.35, gz);
      addStaticBox(gx, 0.35, gz, 2.5, 0.35, 0.3);
      grindRails.push({ start: new THREE.Vector3(gx - 2.5, 0.75, gz), end: new THREE.Vector3(gx + 2.5, 0.75, gz), type: 'ledge' });
    }
  }

  // Scaffolding gap: two collapsed scaffold towers (4 m apart) with a deck
  // plank bridging them and a grind rail along the north side.
  for (const [px, pz] of [[-36.4, -35.4], [-36.4, -32.6], [-32.1, -35.4], [-32.1, -32.6], [-27.9, -35.4], [-27.9, -32.6], [-23.6, -35.4], [-23.6, -32.6]]) {
    addMesh(new THREE.BoxGeometry(0.16, 2.6, 0.16), textures.steel, px, 1.3, pz);
    addStaticBox(px, 1.3, pz, 0.08, 1.3, 0.08);
  }
  for (const sx of [-34.25, -25.75]) {
    for (const sz of [-35.4, -32.6]) {
      addMesh(new THREE.BoxGeometry(4.5, 0.12, 0.12), textures.steel, sx, 2.5, sz);
    }
  }
  addMesh(new THREE.BoxGeometry(13, 0.14, 2.8), textures.deck, -30, 0.7, -34);
  addStaticBox(-30, 0.7, -34, 6.5, 0.07, 1.4);
  addRail(new THREE.Vector3(-36.5, 0.95, -31.8), new THREE.Vector3(-23.5, 0.95, -31.8), 'rail');

  // Construction gap: caution barricades wall off a street section; a manual
  // pad with a ledge grind sits between them, cones mark the approach.
  addMesh(new THREE.BoxGeometry(6, 1.1, 0.25), textures.caution, 38, 0.55, -35.2);
  addStaticBox(38, 0.55, -35.2, 3, 0.55, 0.125);
  addMesh(new THREE.BoxGeometry(6, 1.1, 0.25), textures.caution, 38, 0.55, -28.8);
  addStaticBox(38, 0.55, -28.8, 3, 0.55, 0.125);
  addMesh(new THREE.BoxGeometry(4, 0.22, 1.4), textures.concrete, 38, 0.11, -32);
  addStaticBox(38, 0.11, -32, 2, 0.11, 0.7);
  grindRails.push({ start: new THREE.Vector3(36.2, 0.26, -32), end: new THREE.Vector3(39.8, 0.26, -32), type: 'ledge' });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xd35400, roughness: 0.7 });
  for (const [cx, cz] of [[34.5, -32], [41.5, -32], [38, -37.5]]) {
    addMesh(new THREE.BoxGeometry(0.34, 0.5, 0.34), coneMat, cx, 0.25, cz);
    addStaticBox(cx, 0.25, cz, 0.17, 0.25, 0.17);
  }

  // Water fountain kicker: basin with spray plus an adjacent launch wedge.
  addMesh(new THREE.BoxGeometry(3.2, 0.55, 0.3), textures.concrete, -38, 0.275, 45.55);
  addStaticBox(-38, 0.275, 45.55, 1.6, 0.275, 0.15);
  addMesh(new THREE.BoxGeometry(3.2, 0.55, 0.3), textures.concrete, -38, 0.275, 48.45);
  addStaticBox(-38, 0.275, 48.45, 1.6, 0.275, 0.15);
  addMesh(new THREE.BoxGeometry(0.3, 0.55, 2.6), textures.concrete, -39.45, 0.275, 47);
  addStaticBox(-39.45, 0.275, 47, 0.15, 0.275, 1.3);
  addMesh(new THREE.BoxGeometry(0.3, 0.55, 2.6), textures.concrete, -36.55, 0.275, 47);
  addStaticBox(-36.55, 0.275, 47, 0.15, 0.275, 1.3);
  addMesh(new THREE.BoxGeometry(2.6, 0.08, 2.6), textures.water, -38, 0.4, 47, { cast: false });
  addMesh(new THREE.BoxGeometry(0.24, 0.9, 0.24), textures.chrome, -38, 0.95, 47);
  addMesh(new THREE.BoxGeometry(0.6, 0.12, 0.6), textures.water, -38, 1.42, 47, { cast: false });
  // launch wedge east of the basin, low edge toward the plaza so riders launch west over the water
  const fountainKick = addMesh(new THREE.BoxGeometry(4, 0.24, 3), textures.concrete, -32, 0.42, 47);
  fountainKick.rotation.z = -0.32;
  addStaticBox(-32, 0.42, 47, 2, 0.12, 1.5, fountainKick.quaternion);

  // --- alleys: walled passages at x = ±45 with graffiti + alley rails ---------
  for (const side of [1, -1]) {
    const innerX = side * 42.3;
    const outerX = side * 47.7;
    for (const zc of [-47.5, 47.5]) {
      // inner wall: graffiti faces the corridor
      const innerMats = side === 1
        ? [textures.graffiti, textures.partyBrick, textures.roof, textures.roof, textures.partyBrick, textures.partyBrick]
        : [textures.partyBrick, textures.graffiti, textures.roof, textures.roof, textures.partyBrick, textures.partyBrick];
      addMesh(new THREE.BoxGeometry(0.4, 7, 45), innerMats, innerX, 3.5, zc);
      addStaticBox(innerX, 3.5, zc, 0.2, 3.5, 22.5);
      const outerMats = side === 1
        ? [textures.partyBrick, textures.graffiti, textures.roof, textures.roof, textures.partyBrick, textures.partyBrick]
        : [textures.graffiti, textures.partyBrick, textures.roof, textures.roof, textures.partyBrick, textures.partyBrick];
      addMesh(new THREE.BoxGeometry(0.4, 7, 45), outerMats, outerX, 3.5, zc);
      addStaticBox(outerX, 3.5, zc, 0.2, 3.5, 22.5);
    }
    if (side === 1) {
      addRail(new THREE.Vector3(45, 0.45, 10), new THREE.Vector3(45, 0.45, 30), 'rail');
    }
  }

  // Subway entrance plaza in the west alley gap: a three-level platform
  // (0.3 m steps) with a rail grind along its top.
  addMesh(new THREE.BoxGeometry(3, 0.9, 14), textures.concrete, -45, 0.45, -5);
  addStaticBox(-45, 0.45, -5, 1.5, 0.45, 7);
  addMesh(new THREE.BoxGeometry(3, 0.6, 0.9), textures.concrete, -45, 0.3, 2.45);
  addStaticBox(-45, 0.3, 2.45, 1.5, 0.3, 0.45);
  addMesh(new THREE.BoxGeometry(3, 0.3, 0.9), textures.concrete, -45, 0.15, 3.35);
  addStaticBox(-45, 0.15, 3.35, 1.5, 0.15, 0.45);
  addRail(new THREE.Vector3(-45, 0.95, -11.5), new THREE.Vector3(-45, 0.95, 1.5), 'rail');

  // --- buildings from the OSM footprint reference ----------------------------
  function facadeMaterial(base, rx, ry) {
    const m = base.clone();
    for (const key of ['map', 'bumpMap', 'roughnessMap', 'emissiveMap']) {
      if (m[key]) m[key] = repeatTexture(m[key], rx, ry);
    }
    return m;
  }

  const roofMat = textures.roof;
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x6d5a48, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.85 });

  // Continuous building ring: 4 sides × 10 slots tile the -101..101 street
  // front exactly, so the skyline seals the map and the skater cannot slip
  // past a road to the edge. Adjacent slots share face planes (internal, safe).
  const RING_SLOTS = 10;
  const ringW = (OUTER_SIDEWALK * 2) / RING_SLOTS; // 20.2
  const ringDepths = [12, 15, 18];
  const palettes = {
    row: ['brownstone', 'brickRed', 'limestone', 'grayStone'],
    tenement: ['brickRed', 'brickBrown', 'terracotta'],
    midrise: ['grayStone', 'terracotta', 'brickBrown'],
  };
  let tallest = 12;

  function placeRingBuilding(side, along, w, d, h, type, facadeBase, withTank, shopIdx) {
    const glass = type === 'tower';
    const base = glass ? textures.glass : facadeBase;
    // facade tile = 2 bays (6.4 m) wide × 1 floor (3.2 m) tall
    const rx = Math.max(1, Math.round(w / 6.4));
    const ry = Math.max(1, Math.round(h / 3.2));
    const facade = facadeMaterial(base, rx, ry);
    const mats = [facade, facade, roofMat, roofMat, facade, facade];
    let x = 0;
    let z = 0;
    let bw = w;
    let bd = d;
    if (side === 0 || side === 1) {
      z = (side === 0 ? -1 : 1) * (OUTER_SIDEWALK + d / 2);
      x = along;
    } else {
      x = (side === 2 ? -1 : 1) * (OUTER_SIDEWALK + d / 2);
      z = along;
      bw = d;
      bd = w;
    }
    tallest = Math.max(tallest, h);
    addMesh(new THREE.BoxGeometry(bw, h, bd), mats, x, h / 2, z);
    if (!glass) {
      addMesh(new THREE.BoxGeometry(bw + 0.5, 0.45, bd + 0.5), trimMat, x, h - 0.5, z); // cornice
      // ground-floor shops: fascia sign + display glass wrapping the base
      const shop = facadeMaterial(textures.storefront[shopIdx % textures.storefront.length], rx, 1);
      addMesh(new THREE.BoxGeometry(bw + 0.12, 3.0, bd + 0.12), shop, x, 1.5, z);
      if (type !== 'row') {
        // striped canopy sloping down toward the plaza; the face it hangs on
        // always spans bw (swapped on sides 2/3), so length + offset use bw
        const L = bw - 1.6;
        const stripeN = Math.max(1, Math.round(bw / 1.6));
        const awnU = facadeMaterial(textures.awnings[shopIdx % textures.awnings.length], stripeN, 1);
        const awnV = facadeMaterial(textures.awningsT[shopIdx % textures.awningsT.length], 1, stripeN);
        if (side === 0) {
          addMesh(new THREE.BoxGeometry(L, 0.09, 1.0), awnU, x, 2.62, z + bd / 2 + 0.45, { rx: 0.3 });
        } else if (side === 1) {
          addMesh(new THREE.BoxGeometry(L, 0.09, 1.0), awnU, x, 2.62, z - bd / 2 - 0.45, { rx: -0.3 });
        } else if (side === 2) {
          addMesh(new THREE.BoxGeometry(1.0, 0.09, L), awnV, x + bw / 2 + 0.45, 2.62, z, { rz: -0.3 });
        } else {
          addMesh(new THREE.BoxGeometry(1.0, 0.09, L), awnV, x - bw / 2 - 0.45, 2.62, z, { rz: 0.3 });
        }
      }
    }
    addMesh(new THREE.BoxGeometry(bw + 0.6, 0.7, bd + 0.6), roofMat, x, h + 0.35, z); // parapet
    addStaticBox(x, h / 2, z, bw / 2, h / 2, bd / 2);
    if (!glass && withTank) {
      // rooftop water tank — NYC silhouette detail
      addMesh(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 10), tankMat, x + bw * 0.2, h + 1.6, z);
    }
    addMesh(new THREE.BoxGeometry(2.2, 1.1, 2.2), roofMat, x - bw * 0.22, h + 1.1, z + bd * 0.2); // roof bulkhead
  }

  for (let side = 0; side < 4; side++) {
    for (let slot = 0; slot < RING_SLOTS; slot++) {
      const idx = side * RING_SLOTS + slot;
      const fp = FOOTPRINTS[idx % FOOTPRINTS.length];
      const along = -OUTER_SIDEWALK + ringW / 2 + slot * ringW;
      const d = ringDepths[idx % ringDepths.length];
      const rawH = fp.h || 16;
      const type = rawH < 11 ? 'row' : rawH < 21 ? 'tenement' : rawH < 33 ? 'midrise' : 'tower';
      const range = { row: [8, 15], tenement: [12, 21], midrise: [16, 32], tower: [34, 60] }[type];
      const h = THREE.MathUtils.clamp(rawH, range[0], range[1]);
      const paletteName = type === 'tower' ? null : palettes[type][idx % palettes[type].length];
      const variants = paletteName ? textures.facades[paletteName] : null;
      const facadeBase = variants ? variants[idx % variants.length] : null;
      placeRingBuilding(side, along, ringW, d, h, type, facadeBase, idx % 4 < 2, idx % 2);
    }
  }

  // Corner blocks: seal the corners where ring sides meet (overlap side rows by 2 m).
  for (const cx of [-1, 1]) {
    for (const cz of [-1, 1]) {
      const h = THREE.MathUtils.clamp(tallest * 0.85, 22, 58);
      const cm = facadeMaterial(textures.facades.brownstone[0], 3, Math.max(1, Math.round(h / 3.2)));
      addMesh(new THREE.BoxGeometry(18, h, 18), [cm, cm, roofMat, roofMat, cm, cm], cx * 108, h / 2, cz * 108);
      addMesh(new THREE.BoxGeometry(18.5, 0.45, 18.5), trimMat, cx * 108, h - 0.5, cz * 108);
      addMesh(new THREE.BoxGeometry(18.6, 0.7, 18.6), roofMat, cx * 108, h + 0.35, cz * 108);
      addStaticBox(cx * 108, h / 2, cz * 108, 9, h / 2, 9);
    }
  }

  // world boundary (invisible) behind the building ring so skaters cannot leave the map
  for (const [x, z, hx, hz] of [[122, 0, 2, 122], [-122, 0, 2, 122], [0, 122, 122, 2], [0, -122, 122, 2]]) {
    addStaticBox(x, 10, z, hx, 10, hz);
  }

  // --- contracts: spawn, traffic lanes, parked-car spots ----------------------
  const lanes = [
    { points: [new THREE.Vector3(84, 0, -84), new THREE.Vector3(84, 0, 84), new THREE.Vector3(-84, 0, 84), new THREE.Vector3(-84, 0, -84)] },
    { points: [new THREE.Vector3(92, 0, 92), new THREE.Vector3(92, 0, -92), new THREE.Vector3(-92, 0, -92), new THREE.Vector3(-92, 0, 92)] },
  ];
  const parkedSpots = [];
  for (let i = 0; i < 5; i++) {
    const t = -64 + i * 32;
    parkedSpots.push({ position: new THREE.Vector3(94.7, 0, t), yaw: i % 2 ? 0 : Math.PI });
    parkedSpots.push({ position: new THREE.Vector3(-94.7, 0, t), yaw: i % 2 ? Math.PI : 0 });
    parkedSpots.push({ position: new THREE.Vector3(t, 0, -94.7), yaw: i % 2 ? Math.PI / 2 : -Math.PI / 2 });
    parkedSpots.push({ position: new THREE.Vector3(t, 0, 94.7), yaw: i % 2 ? -Math.PI / 2 : Math.PI / 2 });
  }

  return {
    grindRails,
    spawn: { position: new THREE.Vector3(0, 0, 16), yaw: Math.PI },
    lanes,
    parkedSpots,
    NPC_AREA: { sidewalkInner: 77.5, sidewalkOuter: 98.5, plazaHalf: 74 },
  };
}