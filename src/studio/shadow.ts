/** Orthographic depth from the light. Also used at build time to estimate
 * hemispherical visibility on the original head. No timers or GPU resources. */
export function shadowMap(pos: Float32Array, lx: number, ly: number, lz: number, faces: Uint16Array, side: number) {
  const horizontal = Math.hypot(lx, lz);
  const u = horizontal > 1e-8 ? lz / horizontal : 1, w = horizontal > 1e-8 ? -lx / horizontal : 0;
  const fromLight = new Float32Array(pos.length);
  const rate = side / .43;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    fromLight[i] = (u * x + w * z) * rate + side * .5;
    fromLight[i + 1] = (w * ly * x + horizontal * y - u * ly * z) * rate + side * .5;
    fromLight[i + 2] = x * lx + y * ly + z * lz;
  }
  const zbuffer = new Float32Array(side * side).fill(-1);
  const p = fromLight;
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i] * 3, b = faces[i + 1] * 3, c = faces[i + 2] * 3;
    const x = p[a], y = p[a + 1], z = p[a + 2];
    const dx = p[b] - x, dy = p[b + 1] - y, dz = p[b + 2] - z;
    const ex = p[c] - x, ey = p[c + 1] - y, ez = p[c + 2] - z;
    const area = dx * ey - dy * ex;
    if (area <= .00001) continue;
    const l = Math.max(0, Math.ceil(Math.min(x, x + dx, x + ex)));
    const r = Math.min(side - 1, Math.floor(Math.max(x, x + dx, x + ex)));
    const t = Math.max(0, Math.ceil(Math.min(y, y + dy, y + ey)));
    const end = Math.min(side - 1, Math.floor(Math.max(y, y + dy, y + ey)));
    for (let row = t; row <= end; row++) {
      let v = (l - x) * ey - (row - y) * ex, q = dx * (row - y) - dy * (l - x);
      for (let j = row * side + l, last = row * side + r; j <= last; j++, v += ey, q -= dy) {
        if (v < 0 || q < 0 || v + q > area) continue;
        const depth = z + (dz * v + ez * q) / area;
        if (depth > zbuffer[j]) zbuffer[j] = depth;
      }
    }
  }
  return { fromLight, zbuffer, side };
}

export function visibility(map: ReturnType<typeof shadowMap>, i: number): number {
  const { fromLight: p, side, zbuffer } = map;
  const x = Math.round(p[i]), y = Math.round(p[i + 1]), z = p[i + 2];
  if (x < 1 || x > side - 2 || y < 1 || y > side - 2) return 1;
  const center = y * side + x;
  let blocked = 0;
  for (let j = center - side; j <= center + side; j += side) {
    for (let k = j - 1; k <= j + 1; k++)
      blocked += Math.min(1, Math.max(0, (zbuffer[k] - z - .0018) * 460));
  }
  return 1 - blocked / 9;
}
