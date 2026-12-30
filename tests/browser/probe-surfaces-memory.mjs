// Probe: what does the surface array actually cost at each quality preset?
// Measures the driver's stored level-0 size per layer, plus what three.js
// records, rather than computing bytes from the JS buffer.
import {session} from './session.mjs';

const rows = {};
for (const quality of ['low', 'medium', 'high']) {
  await session(async (page, ready) => {
    await ready();
    rows[quality] = await page.evaluate(async () => {
      const { U } = await import('./js/util.js');
      const { LAYERS } = await import('./js/surfaces.js');
      const r = __game.renderer, gl = r.getContext();
      const measure = t => {
        const h = r.properties.get(t).__webglTexture;
        if (!h) return { error: 'no webglTexture handle — texture not yet uploaded' };
        const prev = gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, h);
        const lvl0 = { w: gl.getParameter(gl.TEXTURE_WIDTH_2D_ARRAY),
                       h: gl.getParameter(gl.TEXTURE_HEIGHT_2D_ARRAY),
                       d: gl.getParameter(gl.TEXTURE_DEPTH_2D_ARRAY) };
        const base = gl.getParameter(gl.TEXTURE_BASE_LEVEL), max = gl.getParameter(gl.TEXTURE_MAX_LEVEL);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, prev);
        const img = t.image || {};
        return {
          glLevel0: lvl0, baseLevel: base, maxLevel: max,
          jsImage: { w: img.width, h: img.height },
          fmt: { format: t.format, type: t.type, internalFormat: t.internalFormat },
          cpuData: img.data ? img.data.byteLength : null,
          anisotropy: t.anisotropy, generateMipmaps: t.generateMipmaps,
        };
      };
      const C = measure(U.tC.value), D = measure(U.tD.value);
      const w = C.glLevel0?.w ?? C.jsImage.w, h = C.glLevel0?.h ?? C.jsImage.h;
      const perLayer = w * h * 4; // RGBA8, confirmed below by fmt
      const mips = Math.floor(Math.log2(Math.max(w, h))) + 1;
      return {
        tex: __game.q.tex ?? null, anis: __game.q.anis, layers: LAYERS.length, C, D,
        perLayerBytes: perLayer,
        totalLevel0MiB: +(perLayer * LAYERS.length * 2 / 1048576).toFixed(2),
        totalWithMipsMiB: +(perLayer * LAYERS.length * 2 * (4 / 3) / 1048576).toFixed(2),
        mipLevels: mips,
      };
    });
  }, { quality, mode: 'free' });
}
for (const [q, x] of Object.entries(rows))
  console.log(q.padEnd(7), 'tex=' + String(x.tex).padEnd(5),
    'glLevel0=' + (x.C.glLevel0 ? `${x.C.glLevel0.w}x${x.C.glLevel0.h}x${x.C.glLevel0.d}` : 'ERR'),
    'perLayer=' + x.perLayerBytes + 'B',
    'totalLevel0=' + x.totalLevel0MiB + 'MiB',
    'withMips=' + x.totalWithMipsMiB + 'MiB',
    'fmt=' + JSON.stringify(x.C.fmt));
console.log(JSON.stringify(rows, null, 1));
