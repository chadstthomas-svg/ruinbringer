# Ruinbringer

Become the giant. Break everything. A browser game about titans levelling fully destructible, generated cities.

- Three titans, each with three transformations unlocked by destruction
- Charged beams, giant bombs, deep earth blasts, and launch-and-chase combat
- Six scenarios plus a world randomizer with replayable codes
- Pipes and tunnels under the streets that burst, flood and explode
- Real recorded blasts, collapses, roars and storms, with music that builds as the fight does
- Photographed skies that light each world, and lightning in bad weather
- Keyboard and mouse, or a controller (Xbox-style layout, with 8BitDo Lite 2 button names)

## Play it locally

You need [Node.js](https://nodejs.org) and an internet connection, because Three.js and Jolt Physics load from a CDN.

```
node serve.mjs
```

Then open http://localhost:5178.

## Files

| Path | What it holds |
| --- | --- |
| `index.html`, `style.css` | Menu, controls panel and in-game display |
| `js/main.js` | Game loop, input, camera and menus |
| `js/combat.js`, `js/army.js`, `js/creature.js` | Titans, attacks, rivals and the army |
| `js/destruct.js`, `js/physics.js`, `js/underground.js` | Building destruction, Jolt physics, pipes and flooding |
| `js/worldgen.js`, `js/worlds.js`, `js/scenarios.js` | Generated worlds and missions |
| `js/pad.js` | Controller support and button mapping |
| `js/devtools.js` | Test helpers, not loaded by the game |
| `js/audio.js`, `js/sky.js` | Sound, music, skies and reflections |
| `tex/` | Surface textures, credited in `tex/CREDITS.txt` |
| `snd/` | Sound effects and music, credited in `snd/CREDITS.txt` |
| `sky/` | Photographed skies, credited in `sky/CREDITS.txt` |

## Credits

Built with [Three.js](https://threejs.org) and [Jolt Physics](https://github.com/jrouwe/JoltPhysics.js) (both MIT). Some textures are adapted from [NVIDIA SimReady assets](https://huggingface.co/datasets/nvidia/simready-assets) (CC BY 4.0). Other surfaces were rendered with Pelagic Studio. Music is by Komiku; sound effects come from Freesound recordists and SFX Kit by Wyzowl; skies come from Poly Haven and ambientCG. The sounds, music and skies are all CC0.
