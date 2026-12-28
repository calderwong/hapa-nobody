import test from 'node:test';
import assert from 'node:assert/strict';
import { batch } from '../tools/builder/run.mjs';
import { prepare, choose, validatePlan } from '../tools/builder/select.mjs';
import { estimate } from '../tools/builder/front.mjs';
import { sha, destination } from '../tools/builder/io.mjs';
import { parseDocument } from '../src/identity/lineup.ts';
import { newId, parseRecipe } from '../src/identity/recipe.ts';
import { applyMeasurement, study } from '../src/builder/study.ts';
import { buildMesh } from '../tools/model.mjs';

const front={
  width:120,height:160,data:Buffer.alloc(120*160*4,144),count:1,
  face:{width:102,yaw:0,roll:0,confidence:.93,leftPupil:[[35,40]],rightPupil:[[85,40]],
    edge:[[5,40],[4,50],[8,75],[15,98],[31,120],[60,130],[89,120],[105,98],[112,75],[116,50],[115,40]],
    lips:[[39,92],[50,89],[60,88],[70,89],[81,92],[60,98]],nose:[[60,54],[47,69],[49,74],[60,77],[73,69]]}
};
const cards=['A','B','C'].map(id=>({id,name:id+' <picture>',images:[{id:'front-'+id,name:'Front',file:id+'.png',tag:''}],assets:1,ignored:0}));
const index={avatars:cards,assets:3,images:3,excluded:0,invalidAvatars:0};
const picture=pic=>({bytes:Buffer.from(pic.file),digest:sha(pic.file)});
function output(){
  const files=new Map();
  return {files,get:key=>files.get(key),put(key,bytes){
    if (files.has(key)) assert.deepEqual(files.get(key),Buffer.from(bytes));
    else files.set(key,Buffer.from(bytes));
  }};
}

test('Batch derives five proportions and declines multiple, missing, tiny and sideways faces',()=>{
  const raw=estimate(front,false), corrected=estimate(front);
  assert.equal(raw.chin,1.8);assert.equal(raw.nose,.52);assert.ok(corrected.nose>raw.nose);
  for (const d of [{count:0},{count:2},{...front,face:{...front.face,yaw:.7}},
    {...front,face:{...front.face,width:50}},{...front,face:{...front.face,lips:[]}}])
    assert.throws(()=>estimate(d));
});
test('Batch keeps missing and skipped subjects visible and refuses changed metadata or unsafe outputs',()=>{
  const run=prepare(index,{ids:['A','unknown']});
  assert.equal(run.counts.unknownIDs,1);assert.equal(run.counts.outsideSelection,2);
  assert.equal(choose(undefined,run.jobs[1],run,picture,()=>front).status,'needs-review');
  assert.throws(()=>validatePlan(run,{...index,avatars:[]}),/changed/);
  assert.throws(()=>prepare(index,{ids:['A','A']}));
  assert.throws(()=>prepare(index,{all:true,attempts:7}));
  assert.throws(()=>destination('generated',undefined,false),/outside/);
  assert.throws(()=>destination(process.cwd(),process.cwd(),false),/outside/);
  const attempts=choose(cards[0],run.jobs[0],run,picture,()=>({count:0}));
  assert.equal(attempts.status,'needs-review');assert.equal(attempts.observations.length,1);
  assert.throws(()=>choose(cards[0],run.jobs[0],run,picture,()=>{throw Object.assign(Error('offline'),{fatal:true})}),/offline/);
});
test('Manual Builder links win, validate every view, and never silently substitute another picture',()=>{
  const card={...cards[0],images:[cards[0].images[0],cards[1].images[0]]};
  const pins={owner:'hapa-avatar-builder',avatarId:'A',pictures:card.images.map((p,i)=>({
    role:i?'detail':'front',assetId:p.id,sha256:picture(p).digest}))};
  const recipe=applyMeasurement(study(card,pins),{id:newId(),weight:65,age:42,sha256:pins.pictures[0].sha256,ratios:estimate(front)});
  const run=prepare({...index,avatars:[card]},{input:recipe});
  const flags=[];
  const result=choose(card,run.jobs[0],run,picture,(_,detect)=>{flags.push(detect);return front;});
  assert.deepEqual(flags,[false,false]);assert.deepEqual(result.recipe,recipe);
  assert.equal(result.mode,'Saved front measurements');
  const changed=choose(card,run.jobs[0],run,p=>p.id==='front-B'?{digest:sha('new')}:picture(p),()=>front);
  assert.equal(changed.status,'needs-review');assert.match(changed.reason,/changed/);
});
test('Interrupted batch preserves a completed recipe, resumes once and validates both source and result bytes',()=>{
  const plan=prepare(index,{all:true}),out=output(),src={index,picture};
  let observed=0,closed=0,mesh;
  const deps={build:()=>mesh??=buildMesh(),vision:()=>({observe:()=>{observed++;return front;},close:()=>closed++})};
  assert.throws(()=>batch(src,out,plan,{...deps,progress:()=>{throw Error('pause');}}),/pause/);
  assert.equal(closed,1);assert.equal(observed,1);
  const first=parseRecipe(out.get('study-001.nobody.json').toString());
  const report=batch(src,out,undefined,deps);
  assert.equal(observed,3);assert.equal(closed,2);assert.equal(report.counts.fitted,3);
  const members=parseDocument(out.get(report.lineups[0]).toString()).members;
  assert.deepEqual(members[0],first);assert.equal(first.id,plan.jobs[0].id);
  assert.equal(new Set(members.map(r=>r.id)).size,3);
  assert.doesNotMatch(out.get('index.html').toString(),/<picture>/);
  assert.match(out.get('credits.md').toString(),/EddizEge/);
  assert.deepEqual(batch(src,out),report);
  assert.throws(()=>batch({...src,picture:()=>({digest:sha('changed')})},out),/changed/);
  out.files.set('study-002.png',Buffer.from('damaged'));
  assert.throws(()=>batch(src,out),/changed/);
});

test('Appearance uses local color patches, skips weak evidence and respects geometry-only runs',async()=>{
  const {colors}=await import('../src/builder/appearance.ts');
  const data=Buffer.alloc(200*240*4),frame={...front,width:200,height:240,data};
  for (let y=0;y<240;y++) for(let x=0;x<200;x++) data.set(y<46?[33,29,27,255]:[159,110,86,255],(y*200+x)*4);
  const left=[75,112],right=[125,112];
  assert.equal(colors(frame,left,right).hair,'ebony');
  assert.ok(colors(frame,left,right).pigment>40);
  assert.equal(colors(frame,left,[78,112]),undefined);
  assert.equal(colors({...frame,data:Buffer.alloc(data.length)},left,right),undefined);
  const view={...frame,face:{...front.face}};
  for (const key of ['leftPupil','rightPupil','nose','edge','lips'])
    view.face[key]=view.face[key].map(([x,y])=>[x+40,y+72]);
  for (const palette of [true,false]){
    const run=prepare(index,{ids:['A'],palette});
    const result=choose(cards[0],run.jobs[0],run,picture,()=>view);
    assert.equal(result.recipe.hair,palette?'ebony':'natural');
    assert.equal(result.recipe.pigment>40,palette);
    assert.deepEqual(parseRecipe(JSON.stringify(result.recipe)),result.recipe);
  }
});
