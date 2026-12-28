import { detailedPath, type DetailedViews } from '../identity/detail.ts';
import { readFace, type Recipe } from '../identity/recipe.ts';
import { parseTake, type Take } from './take.ts';
import { parseMoments } from './poses.ts';

export interface PerformanceLink {
  take: Take;
  frames?: string;
}

// The fragment stays in the browser. Never attach the source label, recipe,
// lineup, path, landmark coordinates or reference fingerprints to a URL.
export function performancePath(r: Recipe, full: boolean, samples: DetailedViews['samples'], link: PerformanceLink) {
  const take = parseTake(JSON.stringify(link.take));
  const frames = link.frames === undefined ? '' : '&frames=' + parseMoments(link.frames,take,1).join(',');
  const path = detailedPath({ ...r,view:{...r.view,age:take.age} },full,samples);
  return path + '&take1=' + encodeURIComponent(JSON.stringify(take)) + frames;
}

// Validate the entire request before the first worker starts. Bound each part
// separately so a take cannot consume the entire link budget.
export function readPerformanceLink(hash: string) {
  if (!hash.startsWith('#face1=') || !hash.includes('&')) return { face:readFace(hash) };
  if (hash.length > 13312) throw Error('The performance link is too long.');
  const parts = hash.split('&');
  if (parts.length > 3 || !parts[1].startsWith('take1=') ||
      (parts.length === 3 && !parts[2].startsWith('frames='))) throw Error('Invalid performance link.');
  const face = readFace(parts[0]);
  const take = parseTake(decodeURIComponent(parts[1].slice(6)));
  const frames = parts.length === 3 ? parseMoments(parts[2].slice(7),take,1).join(',') : undefined;
  return { face, performance:{ take, frames } };
}
