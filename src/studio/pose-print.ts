import { resolve, type Recipe } from '../identity/recipe.ts';
import type { Lineup } from '../identity/lineup.ts';
import { POSE_SCHEMA, TAKE_FILE, type PosePlan } from '../motion/poses.ts';
import { FPS, TakePlayer } from '../motion/take.ts';
import type { Mesh } from './model.ts';
import { LiveSurface, type Rig } from './rig.ts';
import { manifest } from './pack.ts';
import { reduce2 } from './print.ts';
import { render } from './render.ts';
import { surface } from './surface.ts';

export function poseManifest(r: Recipe, plan: PosePlan, group?: Lineup) {
  const { moments, take, ...layout } = plan;
  return { ...manifest(r,layout,group), schema:POSE_SCHEMA, renderer:'studio-motion-v1',
    take:TAKE_FILE, fps:FPS, duration:take.seconds, moments,
    source: { name:'Nobody', author:'Ediz Ege Mercan', url:'https://github.com/EddizEge/nobody' } };
}

export function poseRenderer(mesh: Mesh, rig: Rig, recipe: Recipe, plan: PosePlan) {
  const player = new TakePlayer(resolve(recipe),plan.take);
  let live: LiveSurface | undefined, current: number | undefined;
  return (index: number) => {
    const shot = plan.shots[index];
    if (!shot || shot.frame === undefined) throw Error('Unknown pose index.');
    if (!live || current !== shot.member) {
      current = shot.member;
      live = new LiveSurface(mesh,rig,surface(mesh,shot.person,plan.take.age));
    }
    return reduce2(render(live.update(player.sample(shot.frame)),shot.view,plan.scale*2));
  };
}
