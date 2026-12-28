import type { Library } from './folder.ts';
import { studyCast } from '../motion/study.ts';
import { resolve } from '../identity/recipe.ts';
import { landmarks, MARKS, PROFILE_MARKS, type Point } from '../identity/reference.ts';
import { render, camera } from '../studio/render.ts';
import { surface } from '../studio/surface.ts';
import type { Mesh } from '../studio/model.ts';
import { imageBlob } from '../studio/ui.ts';

// Exercise the same browser selection and fitting path with our own renders.
// No photos, user library metadata or sample assets are bundled.
export function sample(mesh:Mesh):Library {
  const actors=studyCast().members.slice(1);
  const avatars=actors.map(actor=>{
    const id='studio-example-'+actor.name;
    const images=['Front portrait','Side view','Hair detail'].map((name,i)=>({
      name,id:id+'-'+i,file:id+'-'+i+'.png',tag:'',family:id,
    }));
    return {name:actor.name,id,images,assets:3,ignored:0};
  });
  const cache=new Map<string,{blob:Blob,points:Point[]}>();
  return {
    index:{avatars,assets:9,images:9,excluded:0,invalidAvatars:0},
    async image(pic) {
      const hit=cache.get(pic.id);
      if (hit) return hit.blob;
      const actor=actors[avatars.findIndex(x=>x.id===pic.family)];
      const who=resolve(actor), side=pic.id.endsWith('-1'), detail=pic.id.endsWith('-2');
      const view={...actor.view,age:38,zoom:detail?142:92,lens:0,yaw:side?90:detail?-35:0,light:side?45:-25,fill:49};
      const frame=render(surface(mesh,who,38),view,448);
      const c=camera(view,frame.width,frame.height);
      const p=c.project(c.rotate(landmarks(view.age,who.shape,side,who.traits),true));
      const points=(side?PROFILE_MARKS:MARKS).map((_,i):Point=>[p[3*i]+.5,p[3*i+1]+.5]);
      const blob=await imageBlob(frame);
      cache.set(pic.id,{blob,points});
      return blob;
    },
    example:pic=>cache.get(pic.id)!.points,
  };
}
