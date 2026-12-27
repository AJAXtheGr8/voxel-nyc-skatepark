/**
 * Traffic: cars looping the two street lanes (kinematic along lane polylines) and
 * parked cars as dynamic Cannon bodies that act as walls, dent on hard impacts, and
 * crash the skater on contact.
 * @exports createTraffic(scene, world, park, physics, textures) — (THREE.Scene, CANNON.World, Park, SkaterPhysics, TextureSet) => TrafficSystem
 * TrafficSystem = { update(dt, skaterState), onEvent(type, data) }
 */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const PAINTS = [0xc0392b, 0x2980b9, 0xf1c40f, 0xecf0f1, 0x2c3e50, 0x27ae60, 0x7f8c8d, 0x8e44ad];
const CAR_HALF = new CANNON.Vec3(0.9, 0.7, 2.1);
const CRASH_DIST_SQ = 2.4 * 2.4;

function makeCarMesh(textures, paintHex, isTaxi) {
  const g = new THREE.Group();
  const paint = textures.carPaint(paintHex);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.35, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0e1420, roughness: 0.15, metalness: 0.6 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0x3a3f46, emissive: 0xfff2c0, emissiveIntensity: 1.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x3a3f46, emissive: 0xff3b30, emissiveIntensity: 1.0 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 4.2), paint);
  body.position.y = 0.62;
  body.castShadow = true;
  g.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 2.1), glassMat);
  cabin.position.set(0, 1.14, -0.15);
  cabin.castShadow = true;
  g.add(cabin);
  const wheels = [];
  for (const wx of [-0.85, 0.85]) {
    for (const wz of [-1.35, 1.35]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), darkMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.32, wz);
      g.add(wheel);
      wheels.push(wheel);
    }
  }
  for (const hx of [-0.55, 0.55]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.06), lightMat);
    head.position.set(hx, 0.72, 2.11);
    g.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.06), tailMat);
    tail.position.set(hx, 0.72, -2.11);
    g.add(tail);
  }
  if (isTaxi) {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf5f0e0, emissive: 0xf5e6b0, emissiveIntensity: 0.7 }));
    sign.position.set(0, 1.48, -0.15);
    g.add(sign);
  }
  return { group: g, body, wheels, paint };
}

function makeBusMesh(textures) {
  const g = new THREE.Group();
  const paint = textures.carPaint(0xe8ecef);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.35, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0e1420, roughness: 0.15, metalness: 0.6 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: 0.4, metalness: 0.3 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.5, 9), paint);
  body.position.y = 1.55;
  body.castShadow = true;
  g.add(body);
  const windows = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.95, 7.6), glassMat);
  windows.position.set(0, 2.0, 0);
  windows.castShadow = true;
  g.add(windows);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.05, 0.14), glassMat);
  windshield.position.set(0, 2.0, 4.52);
  g.add(windshield);
  const rearWindow = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.95, 0.14), glassMat);
  rearWindow.position.set(0, 2.05, -4.52);
  g.add(rearWindow);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.35, 9.04), stripeMat);
  stripe.position.set(0, 0.75, 0);
  g.add(stripe);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 8.6), darkMat);
  roof.position.set(0, 2.9, 0); // floats above the body top — avoids coplanar z-fighting
  roof.castShadow = true;
  g.add(roof);
  const wheels = [];
  for (const wx of [-1.15, 1.15]) {
    for (const wz of [-3.2, 0, 3.2]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 12), darkMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.5, wz);
      g.add(wheel);
      wheels.push(wheel);
    }
  }
  return { group: g, body, wheels };
}

export function createTraffic(scene, world, park, physics, textures) {
  const api = { onEvent: null };
  function emit(type, data) {
    if (api.onEvent) api.onEvent(type, data);
  }

  // --- lane geometry with cumulative arc lengths ---
  const lanes = park.lanes.map((lane) => {
    const pts = lane.points;
    const segs = [];
    let total = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const len = a.distanceTo(b);
      segs.push({ a, b, len, start: total });
      total += len;
    }
    return { segs, total };
  });

  function pointAt(lane, dist, outPos, outDir) {
    const d = ((dist % lane.total) + lane.total) % lane.total;
    for (const s of lane.segs) {
      if (d <= s.start + s.len) {
        const t = (d - s.start) / s.len;
        outPos.lerpVectors(s.a, s.b, t);
        outDir.subVectors(s.b, s.a).normalize();
        return;
      }
    }
    const s = lane.segs[0];
    outPos.copy(s.a);
    outDir.subVectors(s.b, s.a).normalize();
  }

  // --- moving cars: kinematic along the loops ---
  const cars = [];
  const _pos = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  for (let laneIdx = 0; laneIdx < lanes.length; laneIdx++) {
    const lane = lanes[laneIdx];
    const perLane = 3;
    for (let i = 0; i < perLane; i++) {
      const hex = PAINTS[(laneIdx * 3 + i) % PAINTS.length];
      const mesh = makeCarMesh(textures, hex, laneIdx === 0 && i === 1);
      scene.add(mesh.group);
      cars.push({
        mesh,
        lane,
        dist: (lane.total * (i + laneIdx * 0.5)) / perLane,
        speed: 6.5 + (laneIdx === 0 ? 0.8 : 0),
        crashSq: CRASH_DIST_SQ,
        wheelR: 0.32,
        crashCooldown: 0,
        dented: false,
      });
    }
  }

  // One city bus looping the outer lane: bigger wheels, wider crash radius.
  {
    const lane = lanes[1];
    const mesh = makeBusMesh(textures);
    scene.add(mesh.group);
    cars.push({
      mesh,
      lane,
      dist: lane.total * 0.37,
      speed: 5.2,
      crashSq: 3.6 * 3.6,
      wheelR: 0.5,
      crashCooldown: 0,
      dented: false,
    });
  }

  // --- parked cars: dynamic bodies (walls + crashables) ---
  const parked = [];
  for (const spot of park.parkedSpots) {
    const hex = PAINTS[Math.floor(Math.random() * PAINTS.length)];
    const mesh = makeCarMesh(textures, hex, false);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spot.yaw, 0));
    const body = new CANNON.Body({
      mass: 1200,
      shape: new CANNON.Box(CAR_HALF),
      position: new CANNON.Vec3(spot.position.x, CAR_HALF.y, spot.position.z),
      allowSleep: true,
    });
    body.quaternion.set(q.x, q.y, q.z, q.w);
    body.addEventListener('collide', (e) => {
      const impact = e.contact?.getImpactVelocityAlongNormal?.() ?? 0;
      if (Math.abs(impact) > 3.5 && !parkedEntry.dented) {
        parkedEntry.dented = true;
        parkedEntry.mesh.body.material = textures.carDamaged;
        parkedEntry.mesh.group.rotation.z = (Math.random() - 0.5) * 0.04;
        emit('dent', { position: parkedEntry.mesh.group.position });
      }
    });
    world.addBody(body);
    // mesh origin sits at wheel level; the physics box is centered at half height
    mesh.group.position.set(spot.position.x, 0, spot.position.z);
    mesh.group.quaternion.copy(body.quaternion);
    scene.add(mesh.group);
    const parkedEntry = { mesh, body, dented: false };
    parked.push(parkedEntry);
  }

  function wrapAngle(a) {
    return ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  }

  function update(dt, skaterState) {
    // moving cars along their loops
    for (const car of cars) {
      car.dist += car.speed * (car.turnSlow ?? 1) * dt;
      pointAt(car.lane, car.dist, _pos, _dir);
      const target = Math.atan2(_dir.x, _dir.z);
      if (car.yaw === undefined) car.yaw = target;
      const diff = wrapAngle(target - car.yaw);
      car.yaw += diff * Math.min(1, dt * 5); // ease into corners instead of snapping
      car.turnSlow = 1 - Math.min(0.5, Math.abs(diff) / Math.PI);
      car.mesh.group.position.set(_pos.x, 0, _pos.z);
      car.mesh.group.rotation.y = car.yaw;
      for (const w of car.mesh.wheels) w.rotation.x += (car.speed / car.wheelR) * dt;
      // crash into the skater
      car.crashCooldown = Math.max(0, car.crashCooldown - dt);
      if (skaterState.bail === 0 && car.crashCooldown === 0) {
        const dx = skaterState.position.x - _pos.x;
        const dz = skaterState.position.z - _pos.z;
        if (dx * dx + dz * dz < car.crashSq) {
          car.crashCooldown = 2;
          physics.crash(new THREE.Vector3(dx, 0, dz).normalize());
          emit('crash', { kind: 'car' });
        }
      }
    }
    // parked cars: sync visuals from the physics bodies (sleeping ones stay put)
    for (const p of parked) {
      if (!p.body.sleepState || p.body.sleepState !== CANNON.Body.SLEEPING) {
        p.mesh.group.position.set(p.body.position.x, p.body.position.y - CAR_HALF.y, p.body.position.z);
        p.mesh.group.quaternion.copy(p.body.quaternion);
      }
    }
  }

  api.update = update;
  api.cars = cars;
  api.parked = parked;
  return api;
}