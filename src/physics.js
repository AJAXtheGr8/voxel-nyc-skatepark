/**
 * Kinematic skater controller: ground snap via raycasts, step-up over curbs/stairs,
 * tangential gravity pumping on transitions, ballistic air + landing, grind snap onto
 * registered rails/ledges (y lerped along the segment), wall blocking/sliding, bail +
 * respawn, trick scoring, and camera collision clamp for tight NYC canyons.
 * @exports createSkaterPhysics(world, park, rig, input) — (CANNON.World, Park, SkaterRig, InputState) => SkaterPhysics
 * InputState = { push, brake, steer (-1|0|1), ollieEdge, kickEdge, heelEdge, crouch }
 * SkaterPhysics = { state, update(dt), crash(dir: THREE.Vector3), clampCamera(from, to): THREE.Vector3, onEvent(type, data) }
 */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const GRAVITY = 9.82;
const MAX_SPEED = 9.5;
const PUSH_ACCEL = 6.5;
const ROLL_FRICTION = 0.5;
const STEER_RATE = 2.4;
const OLLIE_VY = 4.6;
const JUMP_CHARGE_TIME = 0.7; // seconds of hold to reach full charge
const JUMP_CHARGE_GAIN = 0.6; // full charge adds 60% pop height
const STEP_UP = 0.32;
const GRIND_RADIUS = 1.15;
const GRIND_FRICTION = 0.35;
const GRIND_PUMP = 5.0; // W pumps the trucks while grinding
const GRIND_PUMP_MAX = 12.0; // cap above MAX_SPEED so shallow-angle rails keep life
const GRIND_EXIT_PUSH = 3.2; // A/D + jump kicks you off the rail laterally
const FLIP_TIME = 0.35;
const SPIN_RATE = 5.5;
const STATIC_GROUP = 1; // park bodies stay in the default group; cars use group 2

const _from = new CANNON.Vec3();
const _to = new CANNON.Vec3();
const _result = new CANNON.RaycastResult();
const _fwd = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _segDir = new THREE.Vector3();
const _segLen = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _camRay = new CANNON.Ray();

function closestOnSegment(p, a, b, out) {
  _segDir.subVectors(b, a);
  const len2 = _segDir.lengthSq();
  let t = len2 > 0 ? _tmp.subVectors(p, a).dot(_segDir) / len2 : 0;
  t = THREE.MathUtils.clamp(t, 0, 1);
  out.copy(a).addScaledVector(_segDir, t);
  return t;
}

export function createSkaterPhysics(world, park, rig, input) {
  const spawn = park.spawn;
  const state = {
    position: spawn.position.clone(),
    velocity: new THREE.Vector3(),
    yaw: spawn.yaw,
    speed: 0,
    grounded: true,
    grinding: false,
    ollie: 0,
    jumpCharge: 0,
    pushPhase: 0,
    carve: 0,
    crouch: 0,
    pump: 0,
    flip: 0,
    flipDir: 0,
    spin: 0,
    bail: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    airTime: 0,
  };
  let grindRail = null;
  let grindT = 0;
  let grindDir = 1;
  let grindCooldown = 0;
  let ollieT = -1;
  let bailPause = 0;
  let grindTime = 0;

  function emit(type, data) {
    if (api.onEvent) api.onEvent(type, data);
  }

  function groundHit(px, py, pz, downFrom, downTo, mask) {
    _from.set(px, downFrom, pz);
    _to.set(px, downTo, pz);
    _result.reset();
    const hit = world.raycastClosest(_from, _to, { collisionFilterMask: mask, skipBackfaces: true }, _result);
    return hit ? _result : null;
  }

  function wallProbe(mask) {
    // horizontal probe at chest height ahead of the skater
    _fwd.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));
    _from.set(state.position.x + _fwd.x * 0.3, state.position.y + 0.4, state.position.z + _fwd.z * 0.3);
    _to.set(state.position.x + _fwd.x * 0.85, state.position.y + 0.4, state.position.z + _fwd.z * 0.85);
    _result.reset();
    const hit = world.raycastClosest(_from, _to, { collisionFilterMask: mask, skipBackfaces: true }, _result);
    return hit ? _result : null;
  }

  function slideOnWall(hit) {
    const n = _tmp.set(hit.hitNormalWorld.x, hit.hitNormalWorld.y, hit.hitNormalWorld.z);
    n.y = 0;
    if (n.lengthSq() < 1e-6) return;
    n.normalize();
    const into = state.velocity.dot(n);
    if (into < 0) state.velocity.addScaledVector(n, -into); // cancel component into the wall
  }

  function findRail() {
    if (grindCooldown > 0) return null;
    let best = null;
    let bestDist = GRIND_RADIUS;
    for (const rail of park.grindRails) {
      const t = closestOnSegment(state.position, rail.start, rail.end, _tmp);
      const railY = rail.start.y + (rail.end.y - rail.start.y) * t;
      const hDist = Math.hypot(_tmp.x - state.position.x, _tmp.z - state.position.z);
      if (hDist < bestDist && Math.abs(railY - state.position.y) < 0.75) {
        best = rail;
        bestDist = hDist;
        best.__t = t;
        best.__y = railY;
      }
    }
    return best;
  }

  function startGrind(rail) {
    grindRail = rail;
    grindCooldown = 0.5;
    grindT = rail.__t;
    _segDir.subVectors(rail.end, rail.start).normalize();
    // Endpoint snaps must ride inward, else the next frame's t-check ends the grind.
    if (rail.__t <= 0.02) grindDir = 1;
    else if (rail.__t >= 0.98) grindDir = -1;
    else grindDir = state.velocity.x * _segDir.x + state.velocity.z * _segDir.z >= 0 ? 1 : -1;
    state.speed = Math.max(2.2, Math.abs(state.velocity.x * _segDir.x + state.velocity.z * _segDir.z));
    state.grinding = true;
    state.grounded = false;
    state.velocity.set(0, 0, 0);
    grindTime = 0;
    state.combo += 1;
    state.comboTimer = 5;
    emit('grindStart', { rail });
  }

  function endGrind(pop) {
    _segDir.subVectors(grindRail.end, grindRail.start).normalize();
    state.velocity.copy(_segDir).multiplyScalar(grindDir * state.speed);
    if (pop) state.velocity.y = OLLIE_VY * 0.8;
    state.grinding = false;
    state.grounded = false;
    grindCooldown = 1.0; // outlast the airborne auto-catch window so pops and rail-end exits actually escape
    emit('grindEnd', { time: grindTime, points: Math.round(grindTime * 60 * (1 + state.combo * 0.25)) });
    addScore(Math.round(grindTime * 60), 'GRIND');
    grindRail = null;
  }

  function addScore(points, label) {
    state.score += Math.round(points * (1 + state.combo * 0.25));
    emit('score', { points: Math.round(points * (1 + state.combo * 0.25)), label });
  }

  const bailSpot = new THREE.Vector3();
  const bailDir = new THREE.Vector3();

  function bail(dir) {
    if (state.bail > 0) return;
    state.bail = 0.001;
    bailSpot.copy(state.position);
    bailDir.set(dir.x, 0, dir.z);
    if (bailDir.lengthSq() > 1e-6) bailDir.normalize();
    state.grinding = false;
    grindRail = null;
    state.grounded = false;
    state.velocity.set(dir.x * 3.5, 2.2, dir.z * 3.5);
    state.combo = 0;
    state.comboTimer = 0;
    state.flip = 0;
    state.flipDir = 0;
    state.spin = 0;
    emit('bail', {});
  }

  function respawn() {
    state.position.copy(spawn.position);
    state.velocity.set(0, 0, 0);
    state.yaw = spawn.yaw;
    state.speed = 0;
    state.grounded = true;
    state.grinding = false;
    state.ollie = 0;
    state.flip = 0;
    state.flipDir = 0;
    state.spin = 0;
    state.bail = 0;
    state.airTime = 0;
    grindRail = null;
    grindCooldown = 0;
    bailPause = 0;
    rig.reset();
    emit('respawn', {});
  }

  // Crash recovery: stand back up where the bail happened, nudged away from
  // the obstacle that was hit, instead of teleporting to the park entrance.
  function respawnNear() {
    state.position.copy(bailSpot);
    state.position.addScaledVector(bailDir, -0.6);
    state.velocity.set(0, 0, 0);
    state.speed = 0;
    state.grounded = true;
    state.grinding = false;
    state.ollie = 0;
    state.flip = 0;
    state.flipDir = 0;
    state.spin = 0;
    state.bail = 0;
    state.airTime = 0;
    grindRail = null;
    grindCooldown = 0;
    bailPause = 0;
    rig.reset();
    emit('respawn', {});
  }

  function update(dt) {
    dt = Math.min(dt, 0.05);
    grindCooldown = Math.max(0, grindCooldown - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }

    // --- bail ragdoll ---
    if (state.bail > 0) {
      state.bail = Math.min(1, state.bail + dt / 0.9);
      state.velocity.y -= GRAVITY * 0.6 * dt;
      state.velocity.multiplyScalar(Math.exp(-2.2 * dt));
      state.position.addScaledVector(state.velocity, dt);
      const g = groundHit(state.position.x, state.position.y, state.position.z, state.position.y + 0.6, state.position.y - 2.5, STATIC_GROUP);
      if (g && g.hitPointWorld.y >= state.position.y - 0.05) {
        state.position.y = g.hitPointWorld.y;
        state.velocity.y = 0;
      }
      if (state.bail >= 1) {
        bailPause += dt;
        if (bailPause > 0.35) respawnNear();
      }
      syncRig(dt);
      return;
    }

    _fwd.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));

    if (state.grinding && grindRail) {
      // --- grind: ride the registered segment ---
      _segLen.subVectors(grindRail.end, grindRail.start);
      const segLen = _segLen.length();
      grindT += (grindDir * state.speed * dt) / segLen;
      state.speed = Math.max(0, state.speed - GRIND_FRICTION * dt);
      if (input.push) state.speed = Math.min(state.speed + GRIND_PUMP * dt, GRIND_PUMP_MAX);
      grindTime += dt;
      if (input.ollieEdge) {
        endGrind(true);
        if (input.steer) {
          // steer +1 = left of heading: pop clears the rail line so the
          // landing cannot snap back onto the same segment
          _tmp.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
          state.velocity.addScaledVector(_tmp, input.steer * GRIND_EXIT_PUSH);
        }
      } else if (grindT <= 0 || grindT >= 1 || state.speed < 0.4) {
        grindT = THREE.MathUtils.clamp(grindT, 0, 1);
        endGrind(false);
      } else {
        const railY = grindRail.start.y + (grindRail.end.y - grindRail.start.y) * grindT;
        _segDir.normalize(); // segment direction for the ride vector
        state.velocity.copy(_segDir).multiplyScalar(grindDir * state.speed);
        state.position.addScaledVector(state.velocity, dt); // ride along the rail
        closestOnSegment(state.position, grindRail.start, grindRail.end, state.position); // stay on the line
        state.position.y = railY;
        state.speed = Math.hypot(state.velocity.x, state.velocity.z);
      }
    } else if (state.grounded) {
      // --- grounded: push, steer, friction, slope pumping ---
      state.carve = THREE.MathUtils.lerp(state.carve, input.steer, Math.min(1, dt * 8));
      if (Math.abs(state.carve) > 0.05) {
        const steerFactor = THREE.MathUtils.clamp(state.speed / 4, 0.2, 1);
        state.yaw += state.carve * STEER_RATE * dt * steerFactor;
      }
      _fwd.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));
      // Car-like grip: a speed scalar follows push/brake/friction and the direction
      // snaps to the heading each frame — no lateral slide after a turn.
      let hs = Math.hypot(state.velocity.x, state.velocity.z);
      if (input.push) hs += PUSH_ACCEL * dt;
      if (input.brake) hs *= Math.exp(-3.5 * dt);
      hs = Math.min(hs * Math.exp(-ROLL_FRICTION * dt), MAX_SPEED);
      state.velocity.set(_fwd.x * hs, 0, _fwd.z * hs);
      state.position.addScaledVector(state.velocity, dt);
      // foot-push stroke cycle while driving with W, faster the quicker we roll
      if (input.push && hs > 0.4) state.pushPhase += dt * (4 + hs);
      else state.pushPhase = 0;

      // ground snap + slope tangent
      const g = groundHit(state.position.x, state.position.y, state.position.z, state.position.y + 0.9, state.position.y - 2.5, STATIC_GROUP);
      if (g && g.hitPointWorld.y <= state.position.y + 0.06) {
        state.position.y = g.hitPointWorld.y;
        const n = _tmp.set(g.hitNormalWorld.x, g.hitNormalWorld.y, g.hitNormalWorld.z).normalize();
        if (n.y < 0.995) {
          // project gravity onto the surface plane: pumps you down transitions, slows climbs
          _tan.set(0, -GRAVITY, 0).addScaledVector(n, GRAVITY * n.y);
          const pumpGain = input.crouch ? 2.0 : 1.0;
          state.velocity.addScaledVector(_tan, pumpGain * dt * 0.85);
          state.pump = THREE.MathUtils.clamp(_tan.length() / GRAVITY, -1, 1);
        } else {
          state.pump = 0;
        }
      } else {
        state.grounded = false; // rolled off an edge
        state.velocity.y = 0;
      }

      // step-up / wall handling
      const w = wallProbe(-1);
      if (w) {
        const rise = w.hitPointWorld.y - state.position.y;
        if (rise > STEP_UP) {
          slideOnWall(w);
          const intoSpeed = Math.hypot(state.velocity.x, state.velocity.z);
          if (intoSpeed > 7) bail(_tmp.set(-w.hitNormalWorld.x, 0, -w.hitNormalWorld.z).normalize());
        }
      }

      // auto-grind: rolling onto a grindable top (hubbas, ledge, coping) engages
      if (Math.hypot(state.velocity.x, state.velocity.z) > 1.2) {
        const rail = findRail();
        if (rail) startGrind(rail);
      }
      // ollie (Space): tap = base hop, hold to charge pop height up to the cap
      let jumped = false;
      if (input.space) {
        state.jumpCharge = Math.min(state.jumpCharge + dt / JUMP_CHARGE_TIME, 1);
      } else if (state.jumpCharge > 0) {
        state.velocity.y = OLLIE_VY * (1 + JUMP_CHARGE_GAIN * state.jumpCharge) + state.speed * 0.12;
        state.jumpCharge = 0;
        jumped = true;
      }
      if (input.kickEdge || input.heelEdge) {
        if (!jumped) state.velocity.y = OLLIE_VY + state.speed * 0.12;
        state.flip = 0.001;
        state.flipDir = input.kickEdge ? 1 : -1;
        jumped = true;
      }
      if (jumped) {
        state.grounded = false;
        ollieT = 0;
        emit('ollie', {});
      }
    } else {
      // --- airborne: ballistic ---
      state.airTime += dt;
      state.velocity.y -= GRAVITY * dt;
      state.position.addScaledVector(state.velocity, dt);
      state.crouch = THREE.MathUtils.lerp(state.crouch, 1, Math.min(1, dt * 6)); // tuck
      if (state.flip === 0 && (input.kickEdge || input.heelEdge)) {
        state.flip = 0.001;
        state.flipDir = input.kickEdge ? 1 : -1;
      }
      if (state.flip > 0) state.flip = Math.min(1, state.flip + dt / FLIP_TIME);
      if (input.steer) state.spin += input.steer * SPIN_RATE * dt;
      if (ollieT >= 0) {
        ollieT += dt;
        state.ollie = Math.min(1, ollieT / 0.22);
      }
      const w = wallProbe(-1);
      if (w) {
        const rise = w.hitPointWorld.y - state.position.y;
        if (rise > 0.1) {
          slideOnWall(w);
          if (state.velocity.length() > 7.5) bail(_tmp.set(-w.hitNormalWorld.x, 0, -w.hitNormalWorld.z).normalize());
        }
      }
      // auto-grind: catch onto rails/ledges while falling past them
      if (state.velocity.y < 0.5) {
        const rail = findRail();
        if (rail) startGrind(rail);
      }
      // landing
      if (state.velocity.y <= 0) {
        const g = groundHit(state.position.x, state.position.y, state.position.z, state.position.y + 0.6, state.position.y - 3.0, STATIC_GROUP);
        if (g && g.hitPointWorld.y >= state.position.y - 0.06) {
          const impact = -state.velocity.y;
          state.position.y = g.hitPointWorld.y;
          state.velocity.y = 0;
          state.grounded = true;
          state.airTime = 0;
          const n = _tmp.set(g.hitNormalWorld.x, g.hitNormalWorld.y, g.hitNormalWorld.z).normalize();
          const steep = n.y < 0.6;
          if (impact > 8.5 && steep) {
            bail(new THREE.Vector3(state.velocity.x, 0, state.velocity.z).normalize());
          } else {
            if (state.airTime > 0.15 || ollieT >= 0) {
              state.combo += 1;
              state.comboTimer = 5;
              addScore(50 + Math.round(state.airTime * 120), 'OLLIE');
            }
            if (state.flip >= 1) addScore(40, state.flipDir > 0 ? 'KICKFLIP' : 'HEELFLIP');
            if (Math.abs(state.spin) >= Math.PI * 2 * 0.9) addScore(60, '360 SPIN');
            state.flip = 0;
            state.flipDir = 0;
            state.spin = 0;
            emit('land', { impact });
          }
          ollieT = -1;
          state.ollie = 0;
        }
      }
    }

    state.speed = state.grinding ? state.speed : Math.hypot(state.velocity.x, state.velocity.z);
    state.crouch = state.grounded
      ? THREE.MathUtils.lerp(state.crouch, input.crouch ? 1 : 0, Math.min(1, dt * 6))
      : state.crouch;
    syncRig(dt);
  }

  function syncRig(dt) {
    rig.root.position.copy(state.position);
    rig.root.rotation.y = state.yaw;
    rig.pose(state);
    rig.update(dt, state);
  }

  function clampCamera(from, to) {
    // pull the camera in before it clips walls/poles/cars in tight blocks;
    // clamps `to` in place and returns it
    _from.set(from.x, from.y, from.z);
    _to.set(to.x, to.y, to.z);
    _result.reset();
    _camRay.from.copy(_from);
    _camRay.to.copy(_to);
    const hit = _camRay.intersectWorld(world, { mode: CANNON.Ray.CLOSEST, skipBackfaces: true, collisionFilterMask: -1 });
    if (hit && _camRay.result.distance > 0.3) {
      const d = Math.max(0.4, _camRay.result.distance * 0.88);
      _tmp.set(to.x - from.x, to.y - from.y, to.z - from.z);
      const len = _tmp.length();
      if (len > d) to.copy(from).addScaledVector(_tmp.divideScalar(len), d);
    }
    return to;
  }

  const api = {
    state,
    update,
    crash: bail,
    clampCamera,
    respawn,
    onEvent: null,
  };
  return api;
}