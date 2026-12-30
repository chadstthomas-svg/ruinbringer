# Hardware notes

What the capability probes established on the machine this quality pass ran on (Windows on ARM, Microsoft Edge, default flags), and what the game does with the readings. The layer that takes the readings is `js/caps.js` and `js/gpu.js`; this file keeps the reasons behind the numbers, which the layer records only as raw values and cannot derive.

## The render path

WebGL2 on the Adreno X1-45 through ANGLE's Direct3D11 backend is the only proven path. The unmasked renderer string the probe read is:

```
ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-45 GPU (0x37314430) Direct3D11 vs_5_0 ps_5_0, D3D11)
```

`tests/browser/caps.mjs` pins that exact string against the stub context the tier mapping is tested with. The game keeps drawing through WebGL2 because its GLSL `onBeforeCompile` materials cannot run on a WebGPURenderer (`js/gpu.js`), so no probe result moves it off that path.

A 4x MSAA resolve cost 33.2 → 26 ms a frame on this GPU, so the high tier keeps 4x only where `weakGpu()` says the machine has the room for it (`js/main.js`).

## WebGPU

`navigator.gpu` exists under Edge's default flags, but `requestAdapter()` resolves null: the adapter is blocklisted by a vendor/device pattern, not missing as an API. The test harness therefore launches with `--ignore-gpu-blocklist` (`tests/browser/session.mjs`), and every rung of the ladder in `js/gpu.js` answers null on its own, so a refused adapter, device or shader becomes a fallback rather than a fabricated number.

## WebNN

`navigator.ml` is absent — WebNN is disabled platform-wide on this install — so there is no NPU reading to take. `detectAsync()` records `ml.api` false as a clean fallback and moves on (`js/caps.js`).

## WebGL2 extensions

Five of the probed extensions are usable, and they are the ones the picture pipeline and the GPU-loss recovery lean on (`js/caps.js`):

- `WEBGL_debug_renderer_info`
- `WEBGL_provoking_vertex`
- `EXT_color_buffer_float`
- `EXT_texture_filter_anisotropic`
- `WEBGL_lose_context`

## SharedArrayBuffer

SharedArrayBuffer is unavailable without Cross-Origin-Opener-Policy and Cross-Origin-Embedder-Policy response headers, and neither the local `serve.mjs` nor GitHub Pages sends them, so `crossOriginIsolated` is false (`js/caps.js`). No path may depend on shared memory between workers.

## What the game reads

Before this pass the game read none of these numbers. `js/caps.js` and `js/gpu.js`, wired into the main loop (`js/main.js`) and the default quality pick (`js/options.js`), now record the renderer string, the five extensions, cores and memory, cross-origin isolation, the WebGPU adapter/device ladder and the ML presence — as raw facts. The reasons stated above (why the adapter is null, why WebNN is off, which headers are missing) stay in this file.
