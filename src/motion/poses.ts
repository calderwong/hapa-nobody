import { arrange, type Plan, type Shot } from '../identity/shots.ts';
import { captureRecipe, type DetailedViews } from '../identity/detail.ts';
import { resolve, type Identity, type Recipe } from '../identity/recipe.ts';
import type { Lineup } from '../identity/lineup.ts';
import { FPS, TakePlayer, type Take } from './take.ts';

export const TAKE_FILE = 'performance.nobody-take.json';
export { POSE_SCHEMA } from '../identity/recipe.ts';
export type PosePlan = Plan & { moments: number[]; take: Take };
export const momentLimit = (people: number) => people > 1 ? 5 : 8;

// Sample the actual performance, including reactions which happen between
// cues. Pick diverse expressions with a small preference for temporal spread.
// Only a vector of scalars is kept from each step. Hal is intentionally mutable.
export function keyMoments(identity: Identity, take: Take, count = 4): number[] {
  if (!Number.isInteger(count) || count < 1 || count > 8) throw Error('Choose one to eight poses.');
  const player = new TakePlayer(identity,take);
  const frames = take.seconds * FPS;
  const track: number[][] = [];
  for (let i = 0; i < frames; i++) {
    const h = player.sample(i), g = h.c.goz;
    track.push([...h.c.kas, .68*h.c.huy.cene, .68*h.c.huy.ceneYan, ...h.bas.map(v => v/7),
      g.L.kapali,g.R.kapali, g.L.x/17,g.L.y/17,g.R.x/17,g.R.y/17, h.nefes.v*.25]);
  }
  // Reserve one response per authored cue before filling spare slots.
  // Otherwise a large jaw opening can displace a subtler brow or gaze change.
  const windows: [number,number][] = [];
  const second = (take.seconds/2+.5)*FPS;
  if (take.first) windows.push([FPS+1,Math.min(second,FPS+32)]);
  if (take.second) windows.push([second+1,Math.min(frames,second+32)]);
  for (const l of take.motion.reactions ?? []) {
    if (l.strength>0) windows.push([l.frame+1,Math.min(frames,l.frame+Math.ceil(3400/l.speed))]);
  }
  const selected = [0];
  const apart = new Float64Array(frames).fill(Infinity);
  const spacing = Math.min(8,Math.floor(frames/count/2));
  while (selected.length < count) {
    const last = selected[selected.length-1], previous = track[last];
    let [start,end] = windows.shift() ?? [0,frames];
    if (!Array.from({length:end-start},(_,k)=>start+k).some(i=>selected.every(j=>Math.abs(i-j)>=spacing))) {
      start = 0; end = frames;
    }
    let best = -1, at = 0;
    for (let i=0; i<frames; i++) {
      let cost = 0;
      for (let k=0; k<previous.length; k++) cost += (previous[k]-track[i][k]) ** 2;
      apart[i] = Math.min(apart[i],cost + .46*((i-last)/frames)**2);
      if (i < start || i >= end || apart[i] <= best || selected.some(j => Math.abs(i-j) < spacing)) continue;
      best = apart[i]; at = i;
    }
    selected.push(at);
  }
  return selected.sort((a,b) => a-b);
}

export function parseMoments(raw: string, take: Take, people: number): number[] {
  if (typeof raw !== 'string' || raw.length > 55) throw Error('Enter frame numbers separated by commas.');
  const items = raw.split(',').map(s => s.trim());
  const limit = momentLimit(people), end = FPS*take.seconds;
  if (!items.length || items.length > limit || !items.every(x => /^\d{1,3}$/.test(x) && Number(x)<end))
    throw Error('Choose 1–' + limit + ' frame numbers from 0 to ' + (end-1) + '.');
  const moments = items.map(Number);
  if (new Set(moments).size !== moments.length) throw Error('Choose distinct frames.');
  return moments;
}

export function posePlan(r: Recipe, take: Take, group?: Lineup, frames?: string): PosePlan {
  const people = group?.members ?? [r], lead = resolve(r);
  const moments = frames === undefined ? keyMoments(lead,take) : parseMoments(frames,take,people.length);
  const shots: Shot[] = [];
  for (const [ix, member] of people.entries()) {
    const person = { ...resolve(member), motion:{...take.motion} };
    const view = { ...r.view, age:take.age };
    for (const frame of moments) shots.push({
      frame, member:ix+1, person, view,
      title: (group ? '0' + (ix+1) + ' / ' : '') + (frame/FPS).toFixed(2) + ' s',
    });
  }
  const columns = group || moments.length <= 4 ? moments.length : Math.ceil(moments.length / 2);
  return { ...arrange('poses',shots,columns,r.sheet), moments, take };
}

// Re-openable resolved face, including the actual take age. Offset, seed and
// cues live in the take. Retain the identity's own idle when the take is cleared.
export function detailedPoses(face: Identity, config: DetailedViews, full: boolean, take: Take, frames?: string) {
  const setup = structuredClone(config.setup);
  setup.view.age = take.age;
  setup.sheet.ages = [take.age];
  const replay = captureRecipe(face,setup,full,config.samples);
  return { setup, replay, layout: posePlan(replay,take,undefined,frames) };
}
