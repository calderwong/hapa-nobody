import { surface } from './surface.ts';
import { render, type Picture } from './render.ts';
import type { Mesh } from './model.ts';
import type { Plan, Shot } from '../identity/shots.ts';

// Use the same area filter in the browser and in Node, including at a
// transparent silhouette. Work on one tile at a time, even for large grids.
export function reduce2(frame: Picture): Picture {
  const { width: w, height: h, data } = frame;
  if (w % 2 || h % 2) throw Error('Use an even supersampled image.');
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0, i = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2, i += 4) {
      const a = (y * w + x) * 4, b = a + 4, c = a + w * 4, d = c + 4;
      const aa = data[a + 3], ab = data[b + 3], ac = data[c + 3], ad = data[d + 3];
      const sum = aa + ab + ac + ad;
      if (!sum) continue;
      for (let k = 0; k < 3; k++)
        out[i + k] = (aa * data[a + k] + ab * data[b + k] + ac * data[c + k] + ad * data[d + k]) / sum;
      out[i + 3] = sum / 4;
    }
  }
  return { width: w / 2, height: h / 2, data: out };
}

export function portrait(mesh: Mesh, shot: Shot, size: number): Picture {
  return reduce2(render(surface(mesh, shot.person, shot.view.age), shot.view, size * 2));
}

// The small caption alphabet is drawn here so sheet labels travel with the
// model. A system font or browser text rasterizer would make CLI results vary.
const glyphs: Record<string, number[]> = {
  '0': [14,17,19,21,25,17,14], '1': [4,12,4,4,4,4,14], '2': [14,17,1,2,4,8,31],
  '3': [30,1,1,14,1,1,30], '4': [2,6,10,18,31,2,2], '5': [31,16,16,30,1,1,30],
  '6': [6,8,16,30,17,17,14], '7': [31,1,2,4,8,8,8], '8': [14,17,17,14,17,17,14],
  '9': [14,17,17,15,1,2,12], '°': [6,9,9,6], '+': [0,4,4,31,4,4,0], '-': [0,0,0,31],
  '/': [1,1,2,4,8,16,16], A: [14,17,17,31,17,17,17], G: [14,17,16,23,17,17,14],
  E: [31,16,16,30,16,16,31], K: [17,18,20,24,20,18,17], Y: [17,17,10,4,4,4,4],
  S: [15,16,16,14,1,1,30], D: [30,17,17,17,17,17,30], ' ': [], '.': [0,0,0,0,0,12,12],
};
export function emptySheet(plan: Plan): Picture {
  const { width, height } = plan;
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

export function place(sheet: Picture, plan: Plan, i: number, tile: Picture) {
  const { columns, scale, labelHeight: band } = plan;
  const ox = (i % columns) * scale, oy = Math.floor(i / columns) * (tile.height + band);
  const stride = tile.width * 4;
  if (tile.width !== scale || tile.height !== scale * 1.25 || sheet.width !== plan.width ||
      sheet.height !== plan.height || !plan.shots[i]) throw Error('Unexpected sheet dimensions.');
  for (let y = 0; y < tile.height; y++)
    sheet.data.set(tile.data.subarray(y * stride, (y + 1) * stride), 4 * ((oy + y) * sheet.width + ox));
  if (!band) return;
  const paper = plan.shots[i].view.background === 'paper';
  const title = plan.shots[i].title.toUpperCase().replace(/ +/g, ' ');
  const font = Math.max(1, Math.floor(Math.min(band / 13, scale / (7 * title.length))));
  const l = Math.floor((scale - (title.length * 6 - 1) * font) / 2);
  const top = Math.floor((band - font * 7) / 2);
  const bg = paper ? [249, 246, 238] : [12, 18, 27], fg = paper ? [53, 46, 41] : [244, 216, 161];
  for (let y = 0; y < band; y++) {
    for (let x = 0; x < scale; x++) {
      const j = 4 * ((oy + tile.height + y) * sheet.width + ox + x);
      const u = Math.floor((x - l) / font), v = Math.floor((y - top) / font);
      const line = glyphs[title[Math.floor(u / 6)]]?.[v] ?? 0;
      const color = line & (16 >> (u % 6)) ? fg : bg;
      sheet.data[j] = color[0]; sheet.data[j + 1] = color[1]; sheet.data[j + 2] = color[2]; sheet.data[j + 3] = 255;
    }
  }
}
