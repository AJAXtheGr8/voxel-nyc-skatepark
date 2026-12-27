/**
 * Entry point: renderer, scene, lights, post-processing chain, physics world, module
 * wiring, input handling, raycast-clamped chase camera, and the game loop.
 */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildTextures } from './textures.js';
import { createPark } from './park.js';
import { createSkaterRig } from './skater.js';
import { createSkaterPhysics } from './physics.js';
import { createNPCs } from './npcs.js';
import { createTraffic } from './traffic.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';

// --- renderer / scene / camera ---
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fb2cf);
scene.fog = new THREE.Fog(0x9db8cd, 70, 260);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 600);

// --- lights ---
const hemi = new THREE.HemisphereLight(0xbfd4e6, 0x575c63, 0.55);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 1.7);
sun.position.set(70, 110, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -140;
sun.shadow.camera.right = 140;
sun.shadow.camera.top = 140;
sun.shadow.camera.bottom = -140;
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 320;
sun.shadow.bias = -0.0004;
scene.add(sun);

// --- post-processing: render -> bloom -> output (tone mapping + sRGB) ---
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.32, 0.7, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// --- physics world + modules ---
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;

const textures = buildTextures();
const park = createPark(scene, world, textures);
const rig = createSkaterRig(textures);
scene.add(rig.root);

const input = { push: false, brake: false, steer: 0, ollieEdge: false, kickEdge: false, heelEdge: false, crouch: false, space: false };
const physics = createSkaterPhysics(world, park, rig, input);
const npcs = createNPCs(scene, park);
const traffic = createTraffic(scene, world, park, physics, textures);
const audio = createAudio();
const ui = createUI({ onStart: () => audio.init() });

// --- event wiring ---
physics.onEvent = (type, data) => {
  switch (type) {
    case 'ollie':
      audio.ollie();
      break;
    case 'land':
      audio.land(data.impact);
      break;
    case 'bail':
      audio.bail();
      ui.flashCrash();
      break;
    case 'score':
      ui.toast(data.label, data.points);
      break;
    default:
      break;
  }
};
traffic.onEvent = (type) => {
  if (type === 'dent') audio.dent();
  else if (type === 'crash') {
    audio.crash();
    ui.flashCrash();
  }
};

// --- input ---
const held = new Set();
window.addEventListener('keydown', (e) => {
  audio.init(); // any gesture unlocks WebAudio
  switch (e.code) {
    case 'KeyW':
    case 'ArrowUp':
      held.add('fwd');
      input.push = true;
      break;
    case 'KeyS':
    case 'ArrowDown':
      held.add('back');
      input.brake = true;
      break;
    case 'KeyA':
    case 'ArrowLeft':
      held.add('left');
      break;
    case 'KeyD':
    case 'ArrowRight':
      held.add('right');
      break;
    case 'Space':
      input.ollieEdge = true;
      input.space = true;
      e.preventDefault();
      break;
    case 'KeyJ':
      input.kickEdge = true;
      break;
    case 'KeyK':
      input.heelEdge = true;
      break;
    case 'KeyC':
      cycleCamera();
      break;
    case 'KeyV':
      input.crouch = true;
      break;
    case 'KeyM':
      audio.setMuted(!audio.muted);
      break;
    case 'KeyR':
      physics.respawn();
      break;
    default:
      break;
  }
});
window.addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyW':
    case 'ArrowUp':
      held.delete('fwd');
      input.push = false;
      break;
    case 'KeyS':
    case 'ArrowDown':
      held.delete('back');
      input.brake = false;
      break;
    case 'KeyA':
    case 'ArrowLeft':
      held.delete('left');
      break;
    case 'KeyD':
    case 'ArrowRight':
      held.delete('right');
      break;
    case 'KeyV':
      input.crouch = false;
      break;
    case 'Space':
      input.space = false;
      break;
    default:
      break;
  }
});

// surface unexpected failures in the DOM (also visible to headless smoke tests)
window.addEventListener('error', (e) => ui.showError(e.message));
window.addEventListener('unhandledrejection', (e) => ui.showError(e.reason?.message ?? e.reason));

// --- chase camera with wall clamp ---
const _desired = new THREE.Vector3();
const _from = new THREE.Vector3();
const _look = new THREE.Vector3();
const _camPos = new THREE.Vector3(0, 3, 30);
const _lookSmooth = new THREE.Vector3(0, 1, 24);

const CAM_MODES = [
  { name: 'CHASE', dist: 4.7, height: 2.35 },
  { name: 'LOW', dist: 3.1, height: 1.15 },
  { name: 'FAR', dist: 7.6, height: 3.6 },
];
let camMode = 0;
function cycleCamera() {
  camMode = (camMode + 1) % CAM_MODES.length;
  document.getElementById('camera-mode').textContent = CAM_MODES[camMode].name;
}

function updateCamera(dt) {
  const s = physics.state;
  const fwdX = Math.sin(s.yaw);
  const fwdZ = Math.cos(s.yaw);
  const mode = CAM_MODES[camMode];
  const dist = mode.dist + (s.grinding ? 0.7 : 0);
  _desired.set(s.position.x - fwdX * dist, s.position.y + mode.height, s.position.z - fwdZ * dist);
  _from.set(s.position.x, s.position.y + 1.35, s.position.z);
  physics.clampCamera(_from, _desired); // clamps _desired in place
  if (_camPos.distanceToSquared(_desired) > 900) _camPos.copy(_desired); // teleport: snap
  _camPos.lerp(_desired, 1 - Math.exp(-9 * dt));
  _look.set(s.position.x + fwdX * 2, s.position.y + 1.1, s.position.z + fwdZ * 2);
  _lookSmooth.lerp(_look, 1 - Math.exp(-12 * dt));
  camera.position.copy(_camPos);
  camera.lookAt(_lookSmooth);
}

// --- game loop ---
let last = performance.now();
let firstFrame = true;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  // +1 = turn left: yaw growth rotates forward toward camera-left, so A=left, D=right.
  input.steer = (held.has('left') ? 1 : 0) - (held.has('right') ? 1 : 0);

  world.step(1 / 60, dt, 3); // parked cars only (skater is kinematic)
  physics.update(dt);
  input.ollieEdge = false; // one-shot edges
  input.kickEdge = false;
  input.heelEdge = false;
  traffic.update(dt, physics.state);
  npcs.update(dt, physics.state);
  audio.update(dt, physics.state);

  ui.setScore(physics.state.score);
  ui.setCombo(physics.state.combo);
  ui.setSpeed(physics.state.speed, physics.state.speed / 9.5);
  ui.setGrindBalance(physics.state.grinding, dt);

  updateCamera(dt);
  composer.render();

  if (firstFrame) {
    firstFrame = false;
    window.__gameReady = true;
  }
}
requestAnimationFrame(frame);

// --- resize ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// expose internals for the headless smoke test
window.__game = { scene, camera, renderer, world, physics, traffic, npcs, park, input, state: () => physics.state };