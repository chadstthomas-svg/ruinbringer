# Ruinbringer destruction regressions

Run from this directory with Node 26.15.0. The tests use the actual game modules and local copies of the same Three and Jolt versions used by the browser. They run in separate processes. The checkout under test must be trusted.

```sh
npm install --no-save --no-package-lock --ignore-scripts three@0.186.1 jolt-physics@1.0.0
node verify.mjs
```

Pass a different game root as the first argument to verify.mjs to check another build. Set RUIN_JOLT_FILE to an absolute path to jolt-physics.wasm-compat.js if using a separate installation. Only the test directory needs Node packages. No changes to the game import map are required.

| Handoff | What the gate checks |
| --- | --- |
| 06, 69 | Render target lifetimes, quality changes, reused box mass and inertia, recycled slab and hull mass |
| 63–64 | Ground and crater support, diagonal and mirrored cuts, sloping terrain, carried loads through nested stories, collapse credit |
| 63–65 | All 45 authored sites on flat ground, pristine inspections, scorch stability and Jolt volume coverage |
| 65 | Fresh breaches and intact lanes at 30, 60 and 120 Hz, tall walls, 48 simultaneous breaches, 128 grid reconstructions and 900 shape swaps |
| 66 | Falling tower contact centroid, normal speed, car below the strike, strength of four materials, wall slides and a tilted ground strike |
| 67 | Head-on and glancing contacts, openings, near misses, unequal mass, fast crossings, three sections, moving blast targets and attack credit |
| 68 | Airborne and supported roofs, support loss after 16 seconds, dry and flooded cuts, limited debris slots and 23 detached sections above a severed overhang |
| 70 | Launch near ground, both sides of the 56–57 Hz cutoff, normal Jolt and the real body limit |
| 71 | Parking on flat and freshly cut ground, six stock models, no explosion |
| 72 | Side, front and roof impulses on eight road vehicles, same-shape mass changes, partial exposure, torque, additive strikes, shockwaves and curbs |
| 73 | Jet, helicopter and drone flight at 30, 60 and 120 Hz against a tower, one-cell wall, openings and long avoidance routes |
| 74 | Static and moving track loads, complete support loss, submersion, aircraft fragments, wreck transfer, firing through cover and pool clearance |
| 75 | Indexed terrain and seam topology, Jolt rays, fighter and vehicle support, deposition limits and fallback parking |
| 76, 77 | Active flood sources and requested jet forces vs visible sprays, overload and hidden particle time |
| 78 | Paired outlets, line isolation, pressure decay, conserved supply, spray direction, submersion and source limits |

Each named probe also takes a checkout path and writes JSON. Pass --record after the path to structural-gate.mjs, landmark-gate.mjs, wall-gate.mjs or Pool and resize.mjs to measure an older build without requiring a pass. The military observations are diagnostics for other open issues. Debris mass uses Jolt inverse mass, and the box inertia comparison uses Jolt's inverse inertia diagonal. Renderer disposal is counted through Three events without a GPU. The leak tests run real flow updates with counters for kicks and FX. This suite does not certify mission scores, GPU speed or the visual quality of a collapse.

The structural tests use one unit of weight per occupied cell. They compare the standing count immediately after a failure and count each collapse once. Later debris can destroy more cells. The diagonal fixtures prescribe a bearing mask through the ground sampler. The other excavation cases use World.crater. The landmark test measures total shape volume. The grid and projectile tests check placement and openings separately.

For tickets 66–68, use impact-gate.mjs, pair-gate.mjs and rubble-gate.mjs. Each accepts a game path and the optional --record flag. Both simulation modes use the same building section solver. The fixtures check interaction with the game with and without Jolt. Flooded fixtures supply a water surface after excavation. The strip fixture puts two dry banks under the actual footprint with water under the center. Tests capture callbacks, score counters and draw slot release.

The moving section sweep is exact for straight translation at fixed orientation. Rotation uses the current orientation and the chord between frame centers. Pair impulses run once per candidate per update. This is a gameplay approximation for breakable sections. High spin and long stacks still warrant visual review.

For tickets 72–74, run momentum-gate.mjs, aircraft-gate.mjs or tank-gate.mjs with the game directory as the first argument. Use --record after the directory for an older build. Vehicle probes.mjs is the original cross-check. Its controlled launch still checks the earlier sedan flight envelope. The dedicated momentum test separates mass from dimensions, then compares front, side and roof hits on the six car types, truck and bus. Direct Jolt shockwaves carry no destruction credit.

Aircraft use the same steering in both modes. Tests independently sample center travel at half-metre intervals and check a jet wing against a narrow and a wide opening. The longer runs require a surviving pass around or over the tower. The armor tests use synthetic ledges and water plus the native crater. A repeat kill cannot create another wreck. A beam has to stop at a surviving hull and reach the target after that hull clears. The cover is a ray blocker. Area damage, vehicle pathfinding and camera motion are separate.

For ticket 75, run the four ground-*-gate.mjs probes. Each accepts a checkout and optional --record for an earlier build. Keep cast/titan.json and cast/orren.json in the checkout for the baked foot measurements. Mesh tests raycast the indexed Three geometry, reconstructing the old vertex displacement only for the historical comparison. The physics probe casts downward into the native Jolt world. Each requires a median below 0.25 m, the 95th percentile below 0.5 m and a maximum below 0.5 m. The outer 2 m apron is outside the Jolt footprint.

Low graphics switch edited 32 m patches to 4 m spacing near a fighter or camera, with stitched transitions. The soil tests include the 52 m plateau, repeated excavation at the floor, shared vertex normals and parked vehicles with no Jolt body. The contact tests use the installed height samples, fitted suspension and actual animated feet. A large foot or rigid chassis can span a steep drop. Toe and heel extremes, track clearances and wheel gaps on partial support are recorded separately from the tested contact points.

For ticket 78, run pipe-ends-gate.mjs, pipe-reserve-gate.mjs and pipe-flow-gate.mjs with the checkout as the first argument. Add --record to measure an older build. The original 8 m gap is at (52.6, 4) with radius 6 m and depth 8 m. Water and steam should each have one inward-facing outlet at Z = 0 and one at Z = 8. A cut near an existing main cannot reset its pressure clock. Each fed side retains half of its line budget. An isolated span between breaches loses supply. Oldest lines retire together at the 14-source cap in each group.

The flow probe uses live water transport and counts requested impulses and particles. It compares the complete water grid across camera and quality settings per update rate. Injection and retained water measure different quantities. The reserve probe also exercises standalone sources and coastal stubs. Run pipe-jet-gate.mjs only on builds with the continuous jet geometry. It inspects the live mesh, including a raycast comparison against the displaced water surface, without rasterizing a frame.

For ticket 79, run flood-source-gate.mjs and flood-wall-gate.mjs with a checkout and optional --record for earlier builds. The source test covers all 16 neighbour masks, thin shared faces, the map edge and the ocean. The wall test uses real stone cells, damage, craters, detached sections, directed leaks and rubble on both axes. It checks an upper hit, a ground-level opening, a fresh plug and a second pulse at 30, 60 and 120 Hz. It runs the world without a renderer or Jolt.

Flow.totals uses cubic metres. The requested supply (injected) must match the sum of retained water, evaporation and drainage. Rejected supply, trapped water with no outlet during wall closure, coastal outflow and receding films under 3 mm count toward drainage. Displaced water moves within the grid. The probes independently sum the grid including the guard rows. A standing wall is solid at the sampled bed, while a raised terrain cell can be overtopped.
