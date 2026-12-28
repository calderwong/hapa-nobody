import type { Hair } from './recipe.ts';

// The cheap mesh has coverage masks, not strands. Its palette gives an
// approximation of the per-strand absorption used by the full renderer.
export const shades = {
  ebony:    { preview: [24, 21, 20],   absorption: [2.25, -.45] },
  chestnut: { preview: [52, 32, 22],   absorption: [.56, .38] },
  copper:   { preview: [82, 46, 26],  absorption: [.13, .77] },
  blond:    { preview: [139, 102, 63], absorption: [.10, .16] },
  silver:   { preview: [152, 149, 144], absorption: [.025, -.115] },
} as const;

// Only numbers from the closed palette are used in the shader source.
export function hairConstant(tone?: Hair) {
  const [a, b] = !tone || tone === 'natural' ? [-1, 0] : shades[tone].absorption;
  return 'const HAPA_HAIR = vec2f(' + a.toFixed(4) + ', ' + b.toFixed(4) + ');';
}
