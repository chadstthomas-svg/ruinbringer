// Continuous segment against the live structural grid. A small radius expands
// the occupied cell faces (conservative at corners). Returns the earliest
// fraction of travel, or Infinity. No dependency on rebuilt render/Jolt shapes.
const visited = new Set();
export function wallSweep(W, a, b, r = 0, hit = null) {
  if (!W.grid?.size) return Infinity;
  const x0 = Math.min(a.x,b.x)-r, x1 = Math.max(a.x,b.x)+r;
  const y0 = Math.min(a.y,b.y)-r, y1 = Math.max(a.y,b.y)+r;
  const z0 = Math.min(a.z,b.z)-r, z1 = Math.max(a.z,b.z)+r;
  const dx = b.x-a.x, dy = b.y-a.y, dz = b.z-a.z;
  let best = Infinity;
  for (let gx = Math.floor(x0/64); gx <= Math.floor(x1/64); gx++)
    for (let gz = Math.floor(z0/64); gz <= Math.floor(z1/64); gz++) {
      const list = W.grid.get(W.key(gx,gz));
      if (!list) continue;
      for (const building of list) {
        if (!building.left || building.top < y0 || building.y0 > y1 ||
            building.x1 < x0 || building.x0 > x1 || building.z1 < z0 || building.z0 > z1 || visited.has(building)) continue;
        visited.add(building);
        for (const v of building.vols) {
          if (!v.alive) continue;
          const left = v.x-v.W/2, back = v.z-v.D/2;
          const imax = Math.min(v.nx-1,Math.floor((x1-left)/5));
          const jmax = Math.min(v.ny-1,Math.floor((y1-v.y)/4));
          const kmax = Math.min(v.nz-1,Math.floor((z1-back)/5));
          for (let j = Math.max(0,Math.floor((y0-v.y)/4)); j <= jmax; j++)
            for (let k = Math.max(0,Math.floor((z0-back)/5)); k <= kmax; k++)
              for (let i = Math.max(0,Math.floor((x0-left)/5)); i <= imax; i++) {
                const id = v.idx(i,j,k);
                if (!v.hp[id]) continue;
                const x = left+i*5-a.x, y = v.y+j*4-a.y, z = back+k*5-a.z;
                let near = 0, far = Math.min(1,best);
                if (dx) {
                  near = Math.max(near,(dx>0 ? x-r : x+5+r)/dx);
                  far = Math.min(far,(dx>0 ? x+5+r : x-r)/dx);
                } else if (x>r || x+5 < -r) continue;
                if (near>far) continue;
                if (dy) {
                  near = Math.max(near,(dy>0 ? y-r : y+4+r)/dy);
                  far = Math.min(far,(dy>0 ? y+4+r : y-r)/dy);
                } else if (y>r || y+4 < -r) continue;
                if (near>far) continue;
                if (dz) {
                  near = Math.max(near,(dz>0 ? z-r : z+5+r)/dz);
                  far = Math.min(far,(dz>0 ? z+5+r : z-r)/dz);
                } else if (z>r || z+5 < -r) continue;
                if (near>far || near>=best) continue;
                best = near;
                if (hit) { hit.v=v; hit.id=id; }
              }
        }
      }
    }
  visited.clear();
  return best;
}
