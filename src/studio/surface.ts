import { type Mesh, pose, normals } from './model.ts';
import { follicles, type Fibers } from './fibers.ts';
import { coverage, profile, strandLength } from '../identity/growth.ts';
import { shades } from '../identity/hair.ts';
import type { Identity } from '../identity/recipe.ts';

export const bound = (x: number) => Math.max(0, Math.min(1, x));
const iris = { brown: [101, 66, 43], hazel: [116, 102, 68], blue: [91, 123, 143], green: [83, 113, 89] };
// Radial samples concentrate detail at the pupil, iris and limbus.
const rings = [0, .08, .15, .161, .167, .205, .26, .31, .376, .415, .46, .48, .49, .51,
  .55, .61, .68, .78, .90, 1.04, 1.22, 1.45, 1.7, 2, 2.4, 2.8, Math.PI];
export const slices = 56, eyeSize = slices * rings.length;

export function surface(mesh: Mesh, person: Identity, age: number) {
  const { pos: skin, eyes, scale } = pose(mesh, person, age);
  const pos = new Float32Array(skin.length + 6 * eyeSize);
  const n = new Float32Array(pos.length), color = new Float32Array(pos.length);
  const faces = new Uint16Array(mesh.faces.length + 12 * slices * (rings.length - 1));
  const ao = new Float32Array(pos.length / 3), collar = new Float32Array(pos.length / 3);
  pos.set(skin); n.set(normals(skin, mesh.faces)); faces.set(mesh.faces);
  const geometric = n.slice();
  softenNormals(n, mesh.faces);
  let fibers: Fibers | undefined;
  // A lazy strand pass must retain the same week's settings as the baked
  // skin even if its caller subsequently edits the recipe in place.
  const roots = {...person,groom:structuredClone(person.groom)};
  const getFibers = () => fibers ??= follicles(mesh, roots, age);
  const weekly = person.groom?.care ? profile(person.groom) : undefined;
  const shade = person.hair && person.hair !== 'natural' ? shades[person.hair].preview : null;
  const pigment = person.pigment / 100, flush = person.flush / 100;
  const red = 198 + 35 * Math.max(0, -pigment) - 101 * Math.max(0, pigment);
  const green = red * (.726 - pigment * .113 - flush * .085);
  const blue = red * (.60 - pigment * .154 - flush * .052);
  const fading = bound((age - 45) / 42);
  for (let i = 0, j = 0, v = 0; i < skin.length; i += 3, j += 4, v++) {
    const lips = mesh.mask[j] / 255;
    let brow = bound(mesh.mask[j + 1] / 255 * (person.groom?.brows ?? 100) / 100);
    const cavity = mesh.mask[j + 2] / 255;
    let hair = mesh.mask[j + 3] / 255;
    if (weekly) {
      const rx = 1000*mesh.rest[i], ry = 1000*mesh.rest[i+1], rz = 1000*mesh.rest[i+2];
      const kind = ry> -18 || rz< -27 ? 0 : 1;
      const c = weekly[kind], b = weekly[2];
      if (brow) brow = bound(brow*coverage(b,2,rx,ry,rz)*bound(strandLength(b,2,3.4,ry)/3)*(1-b.gray*.008));
      if (hair) {
        const length = strandLength(c,kind,kind===0?8:1.5,ry);
        hair = bound(hair*coverage(c,kind,rx,ry,rz)*(1-c.gray*.008)*
          (kind===0 ? bound(Math.sqrt(length/7)) : bound((age-14)/10)*Math.sqrt(length/1.5)));
      }
    } else if (person.groom) {
      const scalp = mesh.rest[i+1] > -.018 || mesh.rest[i+2] < -.027;
      hair = bound(hair * (scalp ? .33 + .67 * bound(person.groom.scalp / 100) :
        bound((age - 14) / 10) * Math.sqrt(person.groom.stubble / 100)));
    }
    const x = Math.abs(pos[i]) / scale, y = pos[i + 1] / scale, z = pos[i + 2] / scale;
    const shadow = (1 - brow ** 1.65 * (.76 - .36 * fading)) * (1 - cavity * .88);
    const stubble = hair * (.12 + .2 * bound((age - 14) / 12)) * (1 - .5 * fading);
    const warmth = bound(1 - ((x - .048) / .04) ** 2 - ((y + .016) / .036) ** 2) * bound((z - .03) * 18);
    const accent = warmth * (.07 + flush * .045);
    ao[v] = mesh.ao[v] / 255;
    color[i] = red * shadow * (1 - .10 * lips - stubble + accent);
    color[i + 1] = green * shadow * (1 - .31 * lips - .85 * stubble - accent * .5);
    color[i + 2] = blue * shadow * (1 - .17 * lips - .55 * stubble - accent * .3);
    if (shade) {
      const strength = Math.max(hair * bound((y + .018) / .04), brow * .66) * (.97 - .50 * fading);
      const uneven = .85 + .30 * (Math.imul(v ^ person.seed, 0x9e3779b9) >>> 24) / 255;
      for (let c = 0; c < 3; c++) color[i + c] += (shade[c] * uneven - color[i + c]) * strength;
    }
    // Interpolate this distance, not the collar color, across coarse triangles.
    collar[v] = -.117 + Math.min(.016, Math.max(0, x - .025) * .34) - y;
  }
  let next = mesh.faces.length;
  for (let side = 0; side < 2; side++) {
    const eye = eyes[side];
    for (let r = 0; r < rings.length; r++) {
      const theta = rings[r], radial = Math.sin(theta), forward = Math.cos(theta);
      // Same 11.6 mm globe and 7.8 mm corneal cap as the detailed renderer.
      const radius = theta < .7 ? Math.max(.0116, .0048 * forward + Math.sqrt(.0078 ** 2 - (.0048 * radial) ** 2)) : .0116;
      for (let s = 0; s < slices; s++) {
        const angle = s * 2 * Math.PI / slices, x = Math.cos(angle) * radial, y = Math.sin(angle) * radial;
        const v = skin.length / 3 + side * eyeSize + r * slices + s;
        const i = v * 3;
        pos[i] = eye[0] + x * radius;
        pos[i + 1] = eye[1] + y * radius;
        pos[i + 2] = eye[2] + forward * radius;
        n[i] = geometric[i] = x; n[i + 1] = geometric[i + 1] = y; n[i + 2] = geometric[i + 2] = forward;
        const light = bound(.89 - y * .55 - Math.abs(x) * .18);
        const flecks = .92 + Math.sin(71 * angle + person.seed + theta * 9) * .09 + Math.cos(19 * angle + theta * 3) * .13;
        const band = theta > .45 ? .4 : theta < .21 ? .55 : 1;
        for (let k = 0; k < 3; k++)
          color[i + k] = light * (theta < .166 ? 12 : theta < .5 ? iris[person.iris][k] * band * flecks : 197 - 6 * k);
        ao[v] = .68; collar[v] = -.2;
        if (r === rings.length - 1) continue;
        const b = s === slices - 1 ? v - s : v + 1;
        faces[next++] = v; faces[next++] = v + slices; faces[next++] = b;
        faces[next++] = b; faces[next++] = v + slices; faces[next++] = b + slices;
      }
    }
  }
  return { pos, n, geometric, faces, ao, color, collar, eyes, scale, skinCount: skin.length / 3, age, seed: person.seed,
    axes: new Float32Array([1,0,0, 0,1,0, 0,0,1]), blink:[0,0], time:0, weather:{wind:0,wet:0},
    getFibers, groomed: !!person.groom };
}
export type Surface = ReturnType<typeof surface>;

// Suppress the ray proxy's triangulation noise without smoothing positions or
// bridging the two sides of a sharp crease. Keep raw normals for the data pass.
function softenNormals(n: Float32Array, faces: Uint16Array) {
  const sum = new Float32Array(n.length);
  function share(a: number, b: number) {
    const w = bound(5 * (n[a] * n[b] + n[a + 1] * n[b + 1] + n[a + 2] * n[b + 2] - .74));
    for (let k = 0; k < 3; k++) {
      sum[a + k] += w * n[b + k];
      sum[b + k] += w * n[a + k];
    }
  }
  for (let j = 0; j < 2; j++) {
    sum.fill(0);
    for (let i = 0; i < faces.length; i += 3) {
      const a = 3 * faces[i], b = 3 * faces[i + 1], c = 3 * faces[i + 2];
      share(a, b); share(b, c); share(c, a);
    }
    for (let i = 0; i < n.length; i += 3) {
      const x = n[i] * 4 + sum[i], y = n[i + 1] * 4 + sum[i + 1], z = n[i + 2] * 4 + sum[i + 2];
      const inv = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
      n[i] = x * inv; n[i + 1] = y * inv; n[i + 2] = z * inv;
    }
  }
}
