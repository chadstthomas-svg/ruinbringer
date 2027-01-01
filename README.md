<p align="center">
  <a href="https://chadstthomas-svg.github.io/ruinbringer/"><img width="100%" src="docs/media/ruinbringer.gif" alt="Ruinbringer. All nine fighters cycle through their final forms behind the city skyline."></a>
</p>

<h3 align="center">Become the giant. Break everything.</h3>

<p align="center">
  <a href="https://chadstthomas-svg.github.io/ruinbringer/"><strong>▶ Play Ruinbringer</strong></a> &nbsp; · &nbsp;
  <a href="#first-fight">First fight</a> &nbsp; · &nbsp;
  <a href="#phone-controls">Phone controls</a> &nbsp; · &nbsp;
  <a href="#play-it-locally">Run locally</a>
</p>

Pick a fighter and drop into a city built to come apart. Slice through a landmark with a charged beam, throw a rival through a wall or crack the road open and watch water rush through the breach. Every block you level brings your next transformation closer.

| **Lyra** · Queen of Midnight | **Gorrath** · Philadelphia City Hall |
| :--- | :--- |
| ![Lyra transforms and sends a shockwave across the arena](docs/media/lyra.gif) | ![Gorrath cuts through the tower of Philadelphia City Hall with a blue beam](docs/media/city-hall.gif) |

## First fight

**Try a final form.** Open **Single missions → Free Rampage**, turn on **Practice** and start the rampage. Transform three times and try both moves after each change. Refill health and energy whenever you need another shot.

| | Phone | Keyboard and mouse | Controller |
| --- | --- | --- | --- |
| Move and aim | Drag left and right sides | WASD and mouse | Left and right sticks |
| Jump or climb | Tap **Jump** or hold **Rise** | Space | Bottom face button |
| Descend | Hold **Dive** | C | Right face button |
| Strike or grab | Tap or hold the left side | Tap or hold right click | Left face button |
| Shoot or charge a beam | Tap or hold the right side | Tap or hold left click | Right trigger |
| Signature and special | Tap a move by name | **Z** and **X** | D-pad left and right |
| Transform | **+ → Transform** | **T** | D-pad up |
| Lock on to a rival | **+ → Lock on** | **Tab** | D-pad down |

**Meet the nine.** Gorrath, Vael, Ixion, Hrimnar, Vespera and Nhalos tower over the streets. Orren, Kest and Lyra fight at a smaller scale. Each has four forms and two moves per form, for **72 signature and special attacks**.

**Take on the campaign.** Fight through 16 missions across four chapters. Bring down a warship, a walking fortress, a flying fortress and a fallen titan. Spend destruction points on eight permanent upgrades with five levels each.

**Choose the battlefield.** Play six single missions or generate a world and share its replay code. Explore the street plans of 17 cities, 45 destructible landmarks, underground pipes and tunnels, and mountains shaped by satellite elevations.

## Phone controls

**Jump or fly while steering.** Keep one thumb moving on the left. With the other, tap **Jump** for a leap. Flying fighters get **Rise** and **Dive** just above the move buttons. Tap for a small height change, hold to keep going, or slide from one button to the other to reverse direction. Release to hover.

In the [live game](https://chadstthomas-svg.github.io/ruinbringer/), tap **Pause → Edit controls**. Drag a button into thumb range and adjust its size with the slider. Tap **Powers** to arrange the extra attacks. The **↕** button moves the editor out of the way.

<p align="center"><img src="docs/media/controls.jpg" width="100%" alt="Landscape editor with the signature move enlarged and moved to the left thumb"></p>

**Save** keeps separate portrait and landscape layouts in this browser. **Reset** restores the current orientation when you save. **Cancel** discards your edits. Tap the eye during a fight for a clear view, or pause for full screen where available.

## Play it locally

Use [Node.js](https://nodejs.org) to serve the folder. This copy includes [Three.js 0.186.1](vendor/three/LICENSE) and [Jolt Physics 1.0.0](vendor/jolt/LICENSE). No package installation is needed to play. The menu requests optional web fonts and falls back to system fonts offline.

```
node serve.mjs
```

Then open [the local game](http://localhost:5178). Campaign progress stays in that browser profile and site. The local server and GitHub Pages have separate saves.

Developers can [set up equal-gear duels](tests/combat/duels.md), [inspect the results](tests/combat/duel-results.md) and [run the regression tests](tests/README.md).

<details>
<summary><strong>Inside the engine · source guide and performance</strong></summary>

## Files

| Path | What it holds |
| --- | --- |
| `index.html`, `style.css`, `phone.css` | Menu, controls panel and in-game display |
| `js/phone.js`, `js/gestures.js`, `js/layout.js`, `js/layout-grid.js`, `layout.css` | Phone controls, gestures and orientation changes |
| `js/title.js` | The opening and the building letters |
| `js/preview.js` | Menu portraits and transformation close-ups: framing the camera, and clearing props from the sight line without touching gameplay cover |
| `js/main.js` | Game loop, input, camera and menus |
| `js/util.js` | Shared maths, seeded random numbers, the noise texture and the uniforms every shader reads |
| `js/combat.js`, `js/army.js` | Titans' powers and movement, rivals and the army |
| `js/melee.js` | Spacing and contact between fighters: capsule gaps, separation, dive height, and where a strike lands |
| `js/rays.js` | Line of sight between two points, beam against beam clashes, and exact contact with a machine boss's parts |
| `js/rival.js` | When a rival uses its signature and special moves |
| `js/moves.js` | Close combat: strings, combo moves, their numbers and their poses |
| `js/titans.js` | How each titan is sculpted and dressed: muscles, armour, horns, cloth, and what each form adds |
| `js/hrimnar.js`, `js/vespera.js`, `js/nhalos.js`, `js/orren.js`, `js/kest.js`, `js/lyra.js` | The six newer fighters |
| `js/cast.js`, `cast/` | The modelled bodies of all nine fighters, stored small and loaded only when picked. `bakeCast()` in `js/devtools.js` makes them |
| `js/techniques.js`, `js/lineage.js`, `js/skill-fx.js`, `js/gesture.js` | Signature and special moves: rules, sizes, effects and poses |
| `js/ascent.js`, `js/direction.js`, `js/pressure.js` | How a transformation is staged: camera, growth, shock and aura |
| `js/loadout.js` | The move display and practice mode |
| `js/duel.js` | Development duels: reading the query string, placing both fighters and driving the opponent, with campaign settings left intact |
| `js/machine-detail.js` | Detailed tanks, aircraft and boss parts |
| `js/tracks.js` | Where a tank's treads meet the ground, and the suspension that drives it over slopes and drops |
| `js/flight.js` | How army jets, helicopters and drones fly, banking around buildings and sweeping each contact so an opening stays traversable |
| `js/creature.js` | Titan skeleton, skin shader and animation |
| `js/strike.js` | Where beams and bolts land, and knocking off roofs, tanks and ledges |
| `js/clearance.js` | Sweeping a moving segment against the live structural grid: how far it travels before a wall, with no dependency on rebuilt render or Jolt shapes |
| `js/destruct.js`, `js/physics.js` | Building destruction and Jolt physics |
| `js/collapse.js` | Falling building sections: velocities, hinges, landings and the crushing they do on what they land on |
| `js/props.js` | Street objects breaking: shared damage thresholds for trees, lamps, signals, hydrants and covers, and the stumps they leave |
| `js/vehicles.js` | Cars and street poles thrown by blasts, with spinning wheels, lost support and axle contact with the road |
| `js/wreckage.js` | Short-lived combat debris, reusing a bounded set of transforms and one instance batch per part |
| `js/underground.js`, `js/pipejets.js`, `js/flood.js` | Broken mains, jets, wall barriers and shallow water transport |
| `js/streetpipes.js` | One road graph shared by every underground network, keeping the surviving pieces so valves, taps and jets can follow later cuts |
| `js/campaign.js` | Chapters, missions, upgrades and saved progress. Change goals, points and difficulty at the top |
| `js/saves.js` | Campaign storage: one origin-wide lock for local reads and writes, and the hosted account document where a host provides one |
| `js/options.js` | Reading saved settings and high scores back, keeping valid fields even if the roster, map list or a stored shape has changed |
| `js/boss.js` | The three machine bosses |
| `js/worldgen.js`, `js/worlds.js`, `js/scenarios.js` | Generated worlds and missions |
| `js/cities.js`, `js/landmarks.js` | The look of each real city, and its landmarks |
| `js/crowd.js` | Props drawn in batches: what is in view, what is hidden behind buildings, detail levels, flat pictures of distant trees, and compact models |
| `js/models.js` | The shapes themselves: cars, buses and trucks, trees, lamps, signals, hydrants, covers, benches, rocks and crystals |
| `js/lighting.js` | Lighting shortcuts and the baked street light |
| `js/materials.js` | Surface shaders: one material draws every building style, intact or broken, another draws the ground, with flood, mountain and water variants |
| `js/surfaces.js` | Photographic and baked surface textures, packed into two texture arrays that every shader reads |
| `js/terrain.js` | The ground mesh, tiled to match Jolt's heightfield. Craters rewrite only the tiles they touch, and low quality thins the index buffer around the player |
| `js/render.js` | The picture pipeline: HDR scene, contact shadows, fog, effects layer, bloom, film grade and edge smoothing, plus the drawing resolution cap |
| `js/fx.js` | Smoke, fire, sparks, beams, shockwaves, light flashes and rain, all drawn in one soft half-size layer |
| `js/detail.js` | Rooftops, carved stone, parks, camps and hive growths |
| `js/real.js` | Real terrain, city plans and street furniture |
| `js/pad.js` | Controller support and button mapping |
| `js/markers.js` | Mission target and rival markers on screen, with distance labels that move around the rest of the HUD |
| `js/caps.js` | Capability detection: the real GPU behind a throwaway WebGL2 context, the WebGPU device, the NPU and the quality tier they are strong enough for |
| `js/gpu.js` | GPU timing: a WebGPU benchmark that only runs on a device it really created, the WebGL2 disjoint timer, and the chain that takes whichever answers first |
| `js/devtools.js` | Test helpers, not loaded by the game |
| `js/audio.js`, `js/sky.js` | Sound, music, skies and reflections |
| `tex/` | Surface textures, credited in `tex/CREDITS.txt` |
| `snd/` | Sound effects and music, credited in `snd/CREDITS.txt` |
| `sky/` | Photographed skies, credited in `sky/CREDITS.txt` |
| `city/` | Street plans and buildings (ODbL), described and credited in `city/CREDITS.txt` |
| `land/` | Elevation patches, credited in `land/CREDITS.txt` |
| `street/` | Street furniture, every creator listed in `street/CREDITS.txt` |

The nine character models, their moves and the transformation staging come from the Ruinbringer Legends pack, made with ChatGPT for this game.

## Keeping it fast

Every frame draws only what can be seen, at the detail its distance deserves:

- Props outside the view, or hidden behind intact buildings, are skipped (`Sight` in `js/crowd.js`)
- Props have three detail levels, and leafy trees become flat pictures taken from eight sides when far away. Titans have three levels too, and cast shadows from the lightest
- Each kind of prop is one draw call. Outskirts and landmark skins are batched over wide areas
- Models store normals, colours and bone weights in small number types
- Lamps that are off, sunlight on faces turned away and reflections on rough walls are not computed (`js/lighting.js`)
- If frames still run long, the game lowers its drawing resolution by itself
- **Auto** quality starts from the detected hardware and moves down a preset if fights stay slow. **Frame rate limit** (60 or 30) saves battery and heat
- Shaders for stumps and wall collars are built while loading, so the first building to fall does not freeze the picture
- Street light is rebaked only around a fallen building
- Phones and tablets get touch controls at any size. Touch laptops keep the keyboard layout, and a controller works everywhere

`perfRun`, `kinds`, `costs` and `worldTour` in `js/devtools.js` measure all of this. Compare two versions one after the other, because timings drift as the computer warms up.

What this machine's probes established — the one proven render path, the usable WebGL2 extensions, and the WebGPU and WebNN limits — is written up in [docs/hardware-notes.md](docs/hardware-notes.md).

</details>

## Credits

Built with [Three.js](https://threejs.org) and [Jolt Physics](https://github.com/jrouwe/JoltPhysics.js) (both MIT). Some textures are adapted from [NVIDIA SimReady assets](https://huggingface.co/datasets/nvidia/simready-assets) (CC BY 4.0). Other surfaces were rendered with Pelagic Studio. Music is by Komiku; sound effects come from Freesound recordists and SFX Kit by Wyzowl; skies come from Poly Haven and ambientCG. The sounds, music and skies are all CC0.

City plans contain information from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), by way of Urban OpenGen tiles by Differential (differential.studio). The files in `city/` are offered under the same licence. Street furniture is adapted from [UrbanVerse](https://huggingface.co/datasets/UCLA-VAIL/UrbanVerse-SimReady-Validated) by UCLA VAIL and 31 Sketchfab creators (CC BY 4.0). Mountains come from [World Heightmaps](https://huggingface.co/datasets/novaia/world-heightmaps-360px) (Apache 2.0).
