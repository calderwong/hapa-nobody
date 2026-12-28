import { profile, STYLES } from './growth.ts';
import type { Hair } from './recipe.ts';
import { readGroom, UNCUT, type Groom } from './traits.ts';

// The quick preview uses a strand palette approximating the absorption
// coefficients in the full renderer.
export const shades = {
  ebony:    { preview: [24, 21, 20],   absorption: [2.25, -.45] },
  chestnut: { preview: [52, 32, 22],   absorption: [.56, .38] },
  copper:   { preview: [82, 46, 26],  absorption: [.13, .77] },
  blond:    { preview: [139, 102, 63], absorption: [.10, .16] },
  silver:   { preview: [152, 149, 144], absorption: [.025, -.115] },
} as const;

// Use validated scalar constants in the shared hair shader. Keeping this
// separate also preserves the palette function as a one-argument callback.
export function groomConstant(value?: Groom) {
  const g = value === undefined ? UNCUT : readGroom(value);
  const controls = [g.care?100:g.scalp,g.care?100:g.stubble,g.brows].map(n => (n / 100).toFixed(3));
  const regions = profile(g);
  const vec = (...n:number[])=>'vec4f('+n.map(x=>x.toFixed(4)).join(',')+')';
  return [
    'const HAPA_GROOM = vec3f(' + controls.join(', ') + ');',
    'const HAPA_CARE = '+Boolean(g.care)+';',
    'const HAPA_CUT = array<vec4f,4>('+regions.map(c=>vec(c.length/100,c.extra,c.line/100,c.density/100)).join(',')+');',
    'const HAPA_STYLE = array<vec4f,4>('+regions.map(c=>vec(c.gray/100,c.wet/100,c.wind/100,STYLES.indexOf(c.style))).join(',')+');',
    'const HAPA_CAP = '+vec(...regions.map(c=>c.cap))+';',
  ].join('\n');
}

// Only numbers from the closed palette are used in the shader source.
export function hairConstant(tone?: Hair) {
  const [a, b] = !tone || tone === 'natural' ? [-1, 0] : shades[tone].absorption;
  return 'const HAPA_HAIR = vec2f(' + a.toFixed(4) + ', ' + b.toFixed(4) + ');';
}
