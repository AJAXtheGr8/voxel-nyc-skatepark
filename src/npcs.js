/**
 * Blocky pedestrians wandering the plaza ring and the inner sidewalk. Visual only
 * (no physics bodies); they stop when the skater barrels toward them.
 * @exports createNPCs(scene, park, textures) — (THREE.Scene, Park, TextureSet) => NPCSystem
 * NPCSystem = { update(dt, skaterState) }
 */
import * as THREE from 'three';

const SHIRT_COLORS = [0xc0392b, 0x2980b9, 0x27ae60, 0x8e44ad, 0xf39c12, 0xecf0f1, 0x34495e, 0xd35400];
const PANTS_COLORS = [0x2c3e50, 0x34495e, 0x5d4037, 0x1c2833, 0x4a4a4a];
const SKIN_COLORS = [0xd9a066, 0xc68642, 0x8d5524, 0xf1c27d];

function makeNPC(shirt, pants, skin) {
  const g = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.8 });

  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.09, 0.78, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.12), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    leg.add(thigh);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.11), pantsMat);
    shin.position.y = -0.58;
    shin.castShadow = true;
    leg.add(shin);
    g.add(leg);
    legs.push(leg);
  }
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.2), shirtMat);
  torso.position.y = 1.03;
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.21, 0.19), skinMat);
  head.position.y = 1.39;
  head.castShadow = true;
  g.add(head);
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), shirtMat);
    arm.position.set(side * 0.22, 1.05, 0);
    arm.castShadow = true;
    g.add(arm);
    arms.push(arm);
  }
  return { group: g, legs, arms };
}

function hash(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

export function createNPCs(scene, park) {
  const { plazaHalf } = park.NPC_AREA;
  const ringMin = 52; // keeps pedestrians clear of every park obstacle
  const ringMax = plazaHalf - 3;
  const sidewalkR = park.NPC_AREA.sidewalkInner;

  function plazaWaypoint() {
    // random point on the square ring between ringMin and ringMax
    for (let tries = 0; tries < 8; tries++) {
      const side = Math.floor(hash(tries * 7 + Math.random() * 999) * 4);
      const along = (Math.random() * 2 - 1) * ringMax;
      const across = ringMin + Math.random() * (ringMax - ringMin);
      const p = side === 0 ? [along, -across] : side === 1 ? [across, along] : side === 2 ? [-along, across] : [-across, -along];
      return new THREE.Vector3(p[0], 0, p[1]);
    }
    return new THREE.Vector3(ringMin, 0, 0);
  }

  const npcs = [];
  for (let i = 0; i < 16; i++) {
    const h = hash(i * 131 + 7);
    const rig = makeNPC(
      SHIRT_COLORS[Math.floor(h * SHIRT_COLORS.length)],
      PANTS_COLORS[Math.floor(hash(i * 311) * PANTS_COLORS.length)],
      SKIN_COLORS[Math.floor(hash(i * 719) * SKIN_COLORS.length)],
    );
    const onSidewalk = i >= 10; // last six walk the inner sidewalk ring
    const npc = {
      rig,
      onSidewalk,
      pos: new THREE.Vector3(),
      target: new THREE.Vector3(),
      yaw: 0,
      speed: 1.1 + hash(i * 17) * 0.5,
      phase: hash(i * 53) * Math.PI * 2,
      wait: 0,
      ringT: hash(i * 97), // parameter along the sidewalk ring
      dir: hash(i * 13) > 0.5 ? 1 : -1,
    };
    if (onSidewalk) {
      npc.ringT = hash(i * 97);
      sidewalkPoint(npc.ringT, npc.pos);
      npc.target.copy(npc.pos);
      npc.wait = 1 + hash(i * 3) * 3;
    } else {
      npc.pos.copy(plazaWaypoint());
      npc.target.copy(plazaWaypoint());
    }
    rig.group.position.copy(npc.pos);
    scene.add(rig.group);
    npcs.push(npc);
  }

  // point on the inner-sidewalk square ring (centerline radius sidewalkR)
  function sidewalkPoint(t, out) {
    const per = sidewalkR * 8;
    let d = ((t % 1) + 1) % 1 * per;
    const side = Math.floor(d / (sidewalkR * 2));
    const u = d - side * sidewalkR * 2;
    const v = u - sidewalkR; // -sidewalkR .. +sidewalkR along the side
    if (side === 0) out.set(v, 0.12, -sidewalkR);
    else if (side === 1) out.set(sidewalkR, 0.12, v);
    else if (side === 2) out.set(-v, 0.12, sidewalkR);
    else out.set(-sidewalkR, 0.12, -v);
    return out;
  }

  function update(dt, skaterState) {
    const skater = skaterState.position;
    for (const npc of npcs) {
      const g = npc.rig.group;
      // stop and lean away when the skater closes in fast
      const dx = skater.x - npc.pos.x;
      const dz = skater.z - npc.pos.z;
      const distSq = dx * dx + dz * dz;
      const threatened = distSq < 3.2 && skaterState.speed > 2.5 && skaterState.bail === 0;
      if (threatened) {
        npc.wait = Math.max(npc.wait, 0.4);
        g.position.copy(npc.pos);
        npc.rig.legs[0].rotation.x = 0.25;
        npc.rig.legs[1].rotation.x = -0.25;
        continue;
      }
      if (npc.wait > 0) {
        npc.wait -= dt;
        g.position.copy(npc.pos);
        continue;
      }
      if (npc.onSidewalk) {
        npc.ringT += (npc.dir * npc.speed * dt) / (sidewalkR * 8);
        sidewalkPoint(npc.ringT, npc.target);
      } else if (npc.pos.distanceToSquared(npc.target) < 0.5) {
        npc.target.copy(plazaWaypoint());
        npc.wait = Math.random() * 2.5;
      }
      const dx2 = npc.target.x - npc.pos.x;
      const dz2 = npc.target.z - npc.pos.z;
      const len = Math.hypot(dx2, dz2);
      if (len > 0.05) {
        const step = Math.min(npc.speed * dt, len);
        npc.pos.x += (dx2 / len) * step;
        npc.pos.z += (dz2 / len) * step;
        npc.yaw = Math.atan2(dx2, dz2);
        npc.phase += npc.speed * dt * 4.5;
        const swing = Math.sin(npc.phase) * 0.45;
        npc.rig.legs[0].rotation.x = swing;
        npc.rig.legs[1].rotation.x = -swing;
        npc.rig.arms[0].rotation.x = -swing * 0.6;
        npc.rig.arms[1].rotation.x = swing * 0.6;
      }
      g.position.copy(npc.pos);
      g.rotation.y = npc.yaw;
    }
  }

  return { update, npcs };
}