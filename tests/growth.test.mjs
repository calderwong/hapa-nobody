import { test } from 'node:test';
import assert from 'node:assert/strict';
import { options, referencePlan } from '../tools/reference.mjs';
import { buildMesh } from '../tools/model.mjs';
import { UNCUT, readGroom } from '../src/identity/traits.ts';
import { atWeek, ZONES, cutsFor, record, readCare, coverage, strandLength } from '../src/identity/growth.ts';
import { groomConstant } from '../src/identity/hair.ts';
import { timeline, weekLineup } from '../src/identity/weeks.ts';
import { resolve, upgrade, validate, parseRecipe } from '../src/identity/recipe.ts';
import { studyCast, studyTake } from '../src/motion/study.ts';
import { layer } from '../src/motion/repertoire.ts';
import { TakePlayer } from '../src/motion/take.ts';
import { performancePath, readPerformanceLink } from '../src/motion/launch.ts';
import { History } from '../src/studio/history.ts';
import { decodeRig, LiveSurface } from '../src/studio/rig.ts';
import { surface } from '../src/studio/surface.ts';
import { render } from '../src/studio/render.ts';

test('growth accumulates across weather changes, freezes at zero speed and restarts from the last cut',()=>{
  const g={...UNCUT,care:{week:0,cuts:[]}};
  const change=(week,zone,patch)=>{g.care=record({...g.care,week},zone,patch)};
  change(0,'beard',{length:0});
  change(3,'beard',{gray:30,wet:60});
  change(4,'beard',{rate:0});
  change(7,'beard',{style:'goatee'});
  assert.equal(atWeek(g,'beard').extra,4*1.18);
  assert.equal(atWeek(g,'beard').gray,30);
  change(7,'beard',{rate:130});
  change(9,'beard',{length:26});
  change(11,'scalp',{style:'part'});
  assert(Math.abs(atWeek(g,'beard').extra-2*1.18*1.3)<1e-6);
  assert.equal(atWeek(g,'scalp').extra,11*1.95);
  g.care.week=6;
  assert.equal(atWeek(g,'beard').style,'natural');
  assert.equal(atWeek(g,'beard').length,0);
  for (const zone of ZONES) {
    for (const p of Object.values(cutsFor(zone))) {
      const cut=record(g.care,zone,p);
      assert.deepEqual(readCare(cut),cut);
      assert(groomConstant({...g,care:cut}).includes('HAPA_CARE = true'));
    }
  }
});

test('timeline, growing roots and one-step undo survive local persistence and transfer to the detailed renderer',()=>{
  const r=upgrade(studyCast().members[1]), t=studyTake(false);
  const h=new History(r), before=h.value;
  const after=structuredClone(r); timeline(after).week=4;
  after.groom.care=record(after.groom.care,'scalp',cutsFor('scalp')['Side sweep']);
  h.apply(after);
  assert.deepEqual(h.value,validate(after)); h.undo(); assert.deepEqual(h.value,before);
  h.redo(); assert.deepEqual(h.value,parseRecipe(JSON.stringify(after)));
  const lineup=weekLineup(h.value);
  assert.deepEqual(lineup.members.map(r=>r.groom.care.week),[0,3,4,12]);
  assert(lineup.members.every(row=>row.id===r.id));
  const full=structuredClone(after);
  for(let i=0;i<12;i++) full.groom.care=record({...full.groom.care,week:i},'scalp',
    {length:206,line:-20,wet:100,density:142,wind:100,gray:65,rate:126,style:'brush'});
  t.motion.reactions=[layer('touched',134),layer('startled',87,29)];
  full.motion=t.motion;
  const path=performancePath(full,false,4,{take:t,frames:'0,12,23,77'});
  assert.deepEqual(readPerformanceLink(new URL(path,'https://example.invalid/').hash).face,resolve(full));
  assert.throws(()=>record(full.groom.care,'beard',{length:0}));
  assert.throws(()=>readGroom({...UNCUT,care:{week:1,cuts:[{zone:'lashes',at:0,style:'side'}]}}));
  for (const bad of [{wet:-1},{density:900},{line:'0'},{style:'not a style'},{extra:7}])
    assert.throws(()=>record({week:0,cuts:[]},'scalp',bad));
});

test('a cut changes rooted fibers and their occlusion without editing head topology, weather moves strand tips',async()=>{
  const mesh=buildMesh(), rig=await decodeRig(mesh);
  const r=studyCast().members[1];
  const g=resolve(r);
  const bare=surface(mesh,g,38);
  g.groom.care={week:8,cuts:ZONES.map(zone=>({zone,at:0,length:105,gray:44,wind:-50}))};
  const grown=surface(mesh,g,38);
  assert.deepEqual(grown.pos,bare.pos); assert.deepEqual(grown.faces,bare.faces);
  assert.notDeepEqual(grown.color,bare.color);
  assert(mesh.rims.every(rim=>rim.length===37 && rim.every(i=>i<bare.skinCount)));
  const roots=grown.getFibers().roots, legacy=bare.getFibers().roots;
  assert(roots.length>legacy.length);
  for(let k=0;k<legacy.length;k+=12)for(let i=0;i<5;i++) assert.equal(roots[k+i],legacy[k+i]);
  const t=studyTake(false);t.motion.reactions=[layer('wind',100,0),layer('rain',80,6)];
  const p=new TakePlayer(g,t), live=new LiveSurface(mesh,rig,grown), h=p.sample(18);
  assert(h.weather.wind<-.5&&h.weather.wet>.3);
  const model=live.update(h), pic=render(model,r.view,224);
  const still=render({...model,weather:{wind:0,wet:0}},r.view,224);
  assert.notDeepEqual(pic.data,still.data);
  assert.deepEqual(render(live.update(p.sample(18)),r.view,224).data,pic.data);
  const c=atWeek(g.groom,'scalp');
  assert(coverage({...c,line:95},0,20,72,48)<coverage(c,0,20,72,48));
  assert(strandLength(c,0,8,85)<=c.cap);
});

test('the CLI stages comparisons and preserves a timeline through reaction export',()=>{
  const a=['--preset','Vale','--cut','0:scalp:length=94,style=brush','--cut','6:scalp:length=10,gray=40','--check'];
  const comparison=options([...a,'--weeks','0,5,6,12','--reaction','smile']);
  assert.deepEqual(comparison.group.members.map(r=>r.groom.care.week),[0,5,6,12]);
  assert.equal(referencePlan(comparison).out.rows,4);
  assert.equal(options([...a,'--week','7']).r.groom.care.week,7);
  for(const more of [['--week','14'],['--weeks','0,0'],['--cut','9:eyes:gray=42'],['--cut','1:beard:foo=1']])
    assert.throws(()=>options([...a,...more]));
});
