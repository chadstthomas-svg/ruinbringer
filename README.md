# Ruinbringer

[Play Ruinbringer in your browser](https://chadstthomas-svg.github.io/ruinbringer/)

Become the giant. Break everything. A browser game about titans levelling fully destructible, generated cities.

- An opening where ST THOMAS GAMES stands as a skyline of real, destructible buildings and you transform a titan to its final form, then beam through it (`js/title.js`). Change the text in `studio()` and `game()`
- A campaign of 16 missions in four chapters, unlocked in order. Each chapter ends with a boss: a warship, a walking fortress, a flying fortress and a fallen titan
- Eight permanent upgrades with five levels each, bought with points from campaign missions and shared by all titans
- Nine fighters: six titans (Gorrath, Vael, Ixion, Hrimnar, Vespera, Nhalos) and three small ones (Orren, Kest, Lyra). Each has three transformations unlocked by destruction and set off by you (T, or D-pad up)
- 72 evolving moves: every fighter has a signature attack (Z, or D-pad left) and a special (X, or D-pad right) that change with each form
- A practice option in Free Rampage: every form ready on T, and Y refills health and energy
- Charged beams in several looks: burning breath, wound energy or dark-cored lightning. They stop on exactly what you see (roofs, ledges, landmarks, falling towers, the skyline), burn what their sides brush past and light up the street
- Giant bombs, deep earth blasts, and close combat with a different string of blows for each titan, launchers, dives, homing rushes, grabs, vanishing strikes, bursts, beam finishes and a Surge mode
- Six single missions plus a world randomizer with replayable codes
- The real street plans and buildings of 17 cities, from Barcelona to Toronto, in any climate, each with its own architecture, colours, trees and traffic, and 45 landmarks you can knock down
- Mountains shaped by satellite elevation data, and textured street furniture that flies when hit
- Pipes and tunnels under the streets that burst, flood and explode
- Real recorded blasts, collapses, roars and storms, with music that builds as the fight does
- Photographed skies that light each world, and lightning in bad weather
- Phone touch controls, keyboard and mouse, or a controller (Xbox-style layout, with 8BitDo Lite 2 button names)

## Play it locally

Use [Node.js](https://nodejs.org) to serve the folder. This copy includes [Three.js 0.186.1](vendor/three/LICENSE) and [Jolt Physics 1.0.0](vendor/jolt/LICENSE). No package installation is needed to play. The menu requests optional web fonts and falls back to system fonts offline.

```
node serve.mjs
```

Then open [the local game](http://localhost:5178). Campaign progress stays in that browser profile and site. The local server and GitHub Pages have separate saves.

## Try a fight

On a phone, tap **Fighter** or the current mission to open its picker. Drag on the left to move, tap to strike or hold to grab. Drag on the right to aim, tap to shoot or hold and release for a beam. Tap a move by name or open **+** for more powers. The eye hides or restores the display. Pause for controls, battle details and full screen where supported.

In **Single missions**, select **Free Rampage** and enable practice. Transform with **T**, refill with **Y**, and use **Z** and **X** for your two evolving moves. Hold and release the primary mouse button for a beam. Use **Esc** for pause. **Crisp edges** and **Reduce flashes** are separate options under Graphics. For a steady transformation camera, enable your system's reduced motion preference before opening the game.

Developers can [set up equal-gear duels](tests/combat/duels.md), [inspect the paired results](tests/combat/duel-results.md) and [run the regression tests](tests/README.md).

## Files

| Path | What it holds |
| --- | --- |
| `index.html`, `style.css`, `phone.css` | Menu, controls panel and in-game display |
| `js/phone.js`, `js/gestures.js` | Phone controls, gestures and orientation changes |
| `js/title.js` | The opening and the building letters |
| `js/main.js` | Game loop, input, camera and menus |
| `js/combat.js`, `js/army.js` | Titans' powers and movement, rivals and the army |
| `js/rival.js` | When a rival uses its signature and special moves |
| `js/moves.js` | Close combat: strings, combo moves, their numbers and their poses |
| `js/titans.js` | How each titan is sculpted and dressed: muscles, armour, horns, cloth, and what each form adds |
| `js/hrimnar.js`, `js/vespera.js`, `js/nhalos.js`, `js/orren.js`, `js/kest.js`, `js/lyra.js` | The six newer fighters |
| `js/cast.js`, `cast/` | The modelled bodies of all nine fighters, stored small and loaded only when picked. `bakeCast()` in `js/devtools.js` makes them |
| `js/techniques.js`, `js/lineage.js`, `js/skill-fx.js`, `js/gesture.js` | Signature and special moves: rules, sizes, effects and poses |
| `js/ascent.js`, `js/direction.js`, `js/pressure.js` | How a transformation is staged: camera, growth, shock and aura |
| `js/loadout.js` | The move display and practice mode |
| `js/machine-detail.js` | Detailed tanks, aircraft and boss parts |
| `js/creature.js` | Titan skeleton, skin shader and animation |
| `js/strike.js` | Where beams and bolts land, and knocking off roofs, tanks and ledges |
| `js/destruct.js`, `js/physics.js` | Building destruction and Jolt physics |
| `js/underground.js`, `js/pipejets.js`, `js/flood.js` | Broken mains, jets, wall barriers and shallow water transport |
| `js/campaign.js` | Chapters, missions, upgrades and saved progress. Change goals, points and difficulty at the top |
| `js/boss.js` | The three machine bosses |
| `js/worldgen.js`, `js/worlds.js`, `js/scenarios.js` | Generated worlds and missions |
| `js/cities.js`, `js/landmarks.js` | The look of each real city, and its landmarks |
| `js/crowd.js` | Props drawn in batches: what is in view, what is hidden behind buildings, detail levels, flat pictures of distant trees, and compact models |
| `js/lighting.js` | Lighting shortcuts and the baked street light |
| `js/detail.js` | Rooftops, carved stone, parks, camps and hive growths |
| `js/real.js` | Real terrain, city plans and street furniture |
| `js/pad.js` | Controller support and button mapping |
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

`perfRun`, `kinds`, `costs` and `worldTour` in `js/devtools.js` measure all of this. Compare two versions one after the other, because timings drift as the computer warms up.

## Credits

Built with [Three.js](https://threejs.org) and [Jolt Physics](https://github.com/jrouwe/JoltPhysics.js) (both MIT). Some textures are adapted from [NVIDIA SimReady assets](https://huggingface.co/datasets/nvidia/simready-assets) (CC BY 4.0). Other surfaces were rendered with Pelagic Studio. Music is by Komiku; sound effects come from Freesound recordists and SFX Kit by Wyzowl; skies come from Poly Haven and ambientCG. The sounds, music and skies are all CC0.

City plans contain information from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), by way of Urban OpenGen tiles by Differential (differential.studio). The files in `city/` are offered under the same licence. Street furniture is adapted from [UrbanVerse](https://huggingface.co/datasets/UCLA-VAIL/UrbanVerse-SimReady-Validated) by UCLA VAIL and 31 Sketchfab creators (CC BY 4.0). Mountains come from [World Heightmaps](https://huggingface.co/datasets/novaia/world-heightmaps-360px) (Apache 2.0).
