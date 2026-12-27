/**
 * Voxel skater rig: blocky rider + skateboard, posed procedurally per physics state.
 * @exports createSkaterRig(textures) — () => SkaterRig
 * SkaterRig = { root: THREE.Group, boardGroup: THREE.Group,
 *   pose(state: SkaterState), update(dt: number, state: SkaterState), reset() }
 * SkaterState = { speed: number, grounded: boolean, grinding: boolean, ollie: number (0..1 pop phase),
 *   carve: number (turn rate -1..1), crouch: number (0..1), pump: number (-1..1), bail: number (0..1),
 *   flip: number (0..1 flip progress), flipDir: number (-1 heel | 0 | 1 kick), spin: number (air yaw, rad),
 *   pushPhase: number (foot-push stroke cycle while driving with W) }
 * root.position = board contact point; root.rotation.y = heading yaw.
 */
import * as THREE from 'three';

export function createSkaterRig(textures) {
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.8 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe8e6dc, roughness: 0.7 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x27ae60, roughness: 0.8 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0xefe6d0, roughness: 0.4 });
  const truckMat = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.4, metalness: 0.7 });

  const root = new THREE.Group();

  // --- skateboard (deck long axis along local +z = heading) ---
  const boardGroup = new THREE.Group();
  const deckMats = [
    textures.deckEdge, textures.deckEdge,
    textures.grip, textures.deck,
    textures.deckEdge, textures.deckEdge,
  ];
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.8), deckMats);
  deck.position.y = 0.09;
  deck.castShadow = true;
  boardGroup.add(deck);
  for (const tz of [-0.24, 0.24]) {
    const truck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.16), truckMat);
    truck.position.set(0, 0.05, tz);
    boardGroup.add(truck);
  }
  const wheels = [];
  for (const wx of [-0.11, 0.11]) {
    for (const wz of [-0.26, 0.26]) {
      const mount = new THREE.Group();
      mount.position.set(wx, 0.035, wz);
      mount.rotation.z = Math.PI / 2; // axle across the board width
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), wheelMat);
      wheel.castShadow = true;
      mount.add(wheel);
      boardGroup.add(mount);
      wheels.push(wheel);
    }
  }
  root.add(boardGroup);

  // --- rider (stance: body sideways across the board) ---
  const BASE_Y = 0.11; // deck top
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = BASE_Y;
  bodyGroup.rotation.y = Math.PI / 2; // shoulders across the board
  root.add(bodyGroup);

  const torso = new THREE.Group();
  torso.position.y = 0.85; // hips
  bodyGroup.add(torso);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.52, 0.22), shirtMat);
  chest.position.y = 0.26;
  chest.castShadow = true;
  torso.add(chest);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.56;
  torso.add(headGroup);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.2), skinMat);
  head.position.y = 0.11;
  head.castShadow = true;
  headGroup.add(head);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.24), capMat);
  cap.position.y = 0.24;
  headGroup.add(cap);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.1), capMat);
  brim.position.set(0, 0.21, 0.15);
  headGroup.add(brim);

  function makeArm(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.23, 0.48, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.09), shirtMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    g.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    g.add(elbow);
    const fore = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.08), skinMat);
    fore.position.y = -0.13;
    elbow.add(fore);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), skinMat);
    hand.position.y = -0.28;
    elbow.add(hand);
    torso.add(g);
    return { shoulder: g, elbow };
  }

  function makeLeg(side, footZ) {
    const thigh = new THREE.Group();
    thigh.position.set(-footZ * 0.45, 0, side * 0.07);
    torso.add(thigh);
    const thighMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.14), pantsMat);
    thighMesh.position.y = -0.21;
    thighMesh.castShadow = true;
    thigh.add(thighMesh);
    const shin = new THREE.Group();
    shin.position.y = -0.42;
    thigh.add(shin);
    const shinMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.13), pantsMat);
    shinMesh.position.y = -0.2;
    shinMesh.castShadow = true;
    shin.add(shinMesh);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.12), shoeMat);
    shoe.position.set(0, -0.42, 0);
    shin.add(shoe);
    return { thigh, shin };
  }

  const armL = makeArm(1);
  const armR = makeArm(-1);
  const legF = makeLeg(1, 0.55); // front foot toward the nose
  const legB = makeLeg(-1, -0.55); // back foot toward the tail

  const state0 = { speed: 0, grounded: true, grinding: false, ollie: 0, carve: 0, crouch: 0, pump: 0, bail: 0, flip: 0, flipDir: 0, spin: 0, pushPhase: 0 };
  let wheelSpin = 0;

  function pose(state = state0) {
    const squat = Math.max(state.crouch, state.ollie * 0.9, state.bail * 0.5);
    legF.thigh.rotation.z = -0.55 * squat;
    legF.shin.rotation.z = 1.15 * squat;
    legB.thigh.rotation.z = -0.4 * squat;
    legB.shin.rotation.z = 1.0 * squat;
    torso.position.y = 0.85 - 0.3 * squat;
    torso.rotation.x = 0.22 * squat - 0.18 * state.pump;
    torso.rotation.z = -state.carve * 0.3;

    // arms: tucked on the pop, flailing on a bail, out for balance while grinding/carving
    const balance = state.grinding ? 1.0 : 0.3 + Math.abs(state.carve) * 0.5;
    if (state.bail > 0) {
      const b = state.bail;
      armL.shoulder.rotation.x = -2.2 * b + Math.sin(b * 25) * 0.4;
      armR.shoulder.rotation.x = -1.8 * b - Math.sin(b * 25) * 0.4;
      armL.shoulder.rotation.z = 1.2 * b;
      armR.shoulder.rotation.z = -1.2 * b;
      armL.elbow.rotation.x = -0.8;
      armR.elbow.rotation.x = -0.6;
      bodyGroup.rotation.x = 1.3 * b; // topple backward
      bodyGroup.position.y = BASE_Y - 0.05 * b;
    } else {
      armL.shoulder.rotation.set(state.ollie ? -1.4 : 0.15, 0, 0.45 + balance * 0.75);
      armR.shoulder.rotation.set(state.ollie ? -1.1 : 0.1, 0, -0.45 - balance * 0.75);
      armL.elbow.rotation.x = state.ollie ? -0.9 : -0.35;
      armR.elbow.rotation.x = state.ollie ? -0.7 : -0.3;
      bodyGroup.rotation.x = 0;
      bodyGroup.position.y = BASE_Y;
    }
    // foot pushing: back leg strokes toward the tail and reaches the ground
    const push = state.pushPhase > 0 ? Math.max(0, Math.sin(state.pushPhase)) : 0;
    if (push > 0) {
      legB.thigh.rotation.z += 0.5 * push;
      legB.shin.rotation.z += 0.45 * push;
      torso.rotation.z += 0.06 * push;
    }
    headGroup.rotation.y = state.carve * 0.4;

    // board: nose pops up during the ollie, tilts with carve, separates on a bail
    boardGroup.rotation.x = state.ollie ? -0.45 * Math.sin(state.ollie * Math.PI) : 0;
    // kickflip/heelflip roll the deck about its long (z) axis; airborne spin twists rider + board
    boardGroup.rotation.z = -state.carve * 0.15 + (state.flip > 0 ? state.flipDir * Math.PI * 2 * state.flip : 0);
    boardGroup.rotation.y = state.spin;
    bodyGroup.rotation.y = Math.PI / 2 + state.spin;
    if (state.bail > 0) {
      boardGroup.position.z = 0.6 * state.bail;
      boardGroup.position.y = 0.3 * Math.sin(state.bail * Math.PI);
      boardGroup.rotation.x = 2.4 * state.bail;
    } else {
      boardGroup.position.set(0, 0, 0);
    }
  }

  function update(dt, state = state0) {
    wheelSpin += (state.speed / 0.035) * dt;
    for (const w of wheels) w.rotation.y = wheelSpin;
  }

  function reset() {
    pose(state0);
    boardGroup.position.set(0, 0, 0);
    boardGroup.rotation.set(0, 0, 0);
    bodyGroup.rotation.set(0, Math.PI / 2, 0);
  }

  return { root, boardGroup, pose, update, reset };
}