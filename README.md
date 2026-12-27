# Voxel NYC Skatepark

A browser skateboarding game set in a blocky, procedurally generated New York street grid.
Every asset — facades, glass, storefronts, awnings, the skater rig, cars — is painted or
built in code at load time; there are no downloaded textures or models. Rendering is
Three.js, collision is cannon-es, and Vite handles dev/build.

## Design

- **OSM-derived city**: street widths and building footprints are extracted at build time
  from OpenStreetMap (`scripts/fetch-osm.mjs`), then tiled into a continuous building ring.
  Height decides the stock: low rows, brick tenements and mid-rises with cornice + roof
  tanks, and glass curtain-wall towers. Ground floors get storefronts with fascia signs and
  striped awnings.
- **Procedural materials**: all maps are canvas-drawn (brick, curtain wall, storefront,
  awning stripe, deck, grip) with matching bump/roughness variants, tiled per building so
  floors and bays line up. Daytime lighting, fog and ACES tone mapping.
- **Kinematic skater over a Cannon world**: park obstacles (bowls, ledges, rails, stair sets)
  are static bodies; parked cars are dynamic bodies that dent on hard impacts and crash the
  rider; traffic loops the two street lanes and pedestrians walk the sidewalk ring.

## Mechanics

- **Driving**: W pushes (with a foot-push stroke animation), S brakes, A/D carve.
- **Jump**: tap Space for a base ollie; hold Space to charge pop height up to a cap.
  J/K kickflip/heelflip, steer in the air to spin.
- **Grinding**: rolling onto a registered rail or ledge auto-engages a grind. Hold W to pump
  grind speed up to a cap (shallow-angle rails stay alive), Space pops off, and Space + A/D
  exits laterally so the landing cannot snap back onto the same rail.
- **Scoring**: grind time, flip/spin tricks and combos feed a score multiplier.
- **Hazards & recovery**: hard wall impacts and car contact bail the rider; a crash stands
  you back up near the crash site, nudged away from whatever you hit, instead of resetting
  to the park entrance. R respawns to the entrance manually.

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | push (hold on a rail to pump grind speed) |
| S / ↓ | brake |
| A / D | carve / steer (with Space: directional grind exit, air spin) |
| Space | ollie — tap for base pop, hold to charge |
| J / K | kickflip / heelflip |
| V | crouch pump |
| C | camera mode |
| R | respawn at entrance |
| M | mute |

## Run

```sh
npm install
npm run dev      # dev server
npm run build    # production build to dist/
npm run preview  # serve the build
node scripts/smoke.mjs  # headless smoke test (needs preview on :4173)
```