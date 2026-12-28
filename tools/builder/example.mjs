import { studyCast } from '../../src/motion/study.ts';
import { catalog } from '../../src/builder/catalog.ts';
import { resolve } from '../../src/identity/recipe.ts';
import { surface } from '../../src/studio/surface.ts';
import { render } from '../../src/studio/render.ts';
import { buildMesh } from '../model.mjs';
import { png } from '../png.mjs';
import { sha } from './io.mjs';

// Build three front portraits on demand. No access to an installed library.
// Exercise the real parser, PNG decoder, landmark detector and output code.
export async function example() {
  const actors=studyCast().members.slice(1);
  const avatars=actors.map((r,i)=>{
    const id='generated-example-'+(i+1);
    return {id,primaryName:r.name,assets:[{id:id+'-front',name:'Front',type:'image',uri:'/media/'+id+'.png'}]};
  });
  const index=await catalog((async function*(){
    yield Buffer.from(JSON.stringify({schemaVersion:'hapa.avatar-store.v1',avatars}));
  })());
  let mesh;
  function build() {return mesh??=buildMesh();}
  return {index,build,picture(pic){
    const actor=actors[avatars.findIndex(a=>a.assets[0].id===pic.id)];
    const view={...actor.view,yaw:0,zoom:94,lens:0,light:-28,fill:54};
    const bytes=png(render(surface(build(),resolve(actor),38),view,384));
    return {bytes,digest:sha(bytes)};
  }};
}
