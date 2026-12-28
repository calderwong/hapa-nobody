import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readMotion, NATURAL } from '../src/identity/motion.ts';
import { resolve, parseRecipe, upgrade } from '../src/identity/recipe.ts';
import { studyCast, studyTake } from '../src/motion/study.ts';
import { reactionLabel, layer, reactions, repertoire, readLayers } from '../src/motion/repertoire.ts';
import { motionCurves } from '../src/motion/curves.ts';
import { keyMoments } from '../src/motion/poses.ts';
import { performancePath, readPerformanceLink } from '../src/motion/launch.ts';
import { TakePlayer, parseTake } from '../src/motion/take.ts';
import { options } from '../tools/reference.mjs';

const cast = studyCast(), face = resolve(cast.members[1]);
function mix(...layers) {
  const t = studyTake(false);
  t.seconds = 4;
  t.motion.offset = 5;
  if (layers.length) t.motion.reactions = layers;
  return t;
}
function response(t, f=face) {
  const actor = new TakePlayer(f,t);
  return Array.from({length:t.seconds*24},(_,i)=>{
    const {c,bas,nefes} = actor.sample(i);
    return [...c.kas, c.huy.cene/10,c.huy.ceneYan/4, ...bas.map(a=>a/12),c.goz.L.ust/10,
      c.goz.R.ust/10,nefes.omuz[0]/10,nefes.omuz[1]/10];
  });
}

test('all three reaction groups drive the native rig, with distinct mild and strong performances',()=>{
  const info = repertoire(), base = response(mix());
  assert.deepEqual(Array.from(new Set(Object.values(info.presets).map(p=>p.group))),['Emotion','Response','Environment']);
  for (const name of reactions) {
    const soft = response(mix(layer(name,44))), strong = response(mix(layer(name,114)));
    assert.deepEqual(strong.slice(0,6),base.slice(0,6));
    const delta = (a,b)=>Math.max(...a.map((p,i)=>Math.max(...p.map((v,j)=>Math.abs(v-b[i][j])))));
    assert(delta(soft,base)>.03,name+' had no visible response');
    assert(delta(strong,soft)>.055,name+' did not vary with strength');
    for (const frame of strong) assert(frame.every(Number.isFinite),name);
  }
  assert.deepEqual(response(mix(layer('light',0))),base);
});

test('timed reaction beats survive offset, high detail launch, all four actors, a saved take and rewind',()=>{
  const take = mix(layer('noise',104,0),layer('doubt',77,31,96));
  const r = upgrade(cast.members[3]); r.motion=take.motion;
  assert.deepEqual(parseRecipe(JSON.stringify(r)).motion,take.motion);
  const link = new URL(performancePath(r,true,12,{take,frames:'0,11,34,77'}),'https://example.invalid/');
  const request = readPerformanceLink(link.hash);
  assert.deepEqual(request.face.motion,take.motion);
  assert.deepEqual(request.performance.take,parseTake(JSON.stringify(take)));
  const a = new TakePlayer(face,take), first = Array.from(a.sample(56).c.kas);
  a.sample(2);
  assert.deepEqual(Array.from(a.sample(56).c.kas),first);
  const curves = motionCurves(face,take);
  assert.deepEqual(curves.reactions.map(r=>r.feel),['surprise','doubt']);
  assert.equal(Object.keys(curves.tracks).length,63);
  for (const r of cast.members) assert.deepEqual(motionCurves(resolve(r),take),curves);
  const mixed = response(take), plain = response(mix(take.motion.reactions[0]));
  assert.deepEqual(mixed.slice(0,31),plain.slice(0,31));
  assert.notDeepEqual(mixed[48],plain[48]);
  assert.equal(new Set(keyMoments(face,mix(layer('noise',100,72),layer('wind',111,72)),8)).size,8);
  assert(reactionLabel(take.motion.reactions).includes('Doubt'));
});

test('eyes, brows and shoulders take different sides, and the flash changes pupil radius',()=>{
  const track = (name,key)=>motionCurves(face,mix(layer(name,100))).tracks[key].values;
  const eye = track('touched','eye.upperLidDrop.left'), other = track('touched','eye.upperLidDrop.right');
  assert(Math.max(...eye.map((v,i)=>v-other[i]))>2);
  const left = track('doubt','muscle.outerBrowRaise.left'), right=track('doubt','muscle.outerBrowRaise.right');
  assert(Math.max(...left.map((v,i)=>v-right[i]))>.17);
  const neutral = motionCurves(face,mix()).tracks['pupil.radius'].values;
  assert(Math.max(...track('light','pupil.radius').map((v,i)=>neutral[i]-v))>.05);
});

test('reaction and command inputs are bounded, named data only',()=>{
  const l = layer('smile');
  for (const input of [null,[],[l,l,l],[{...l,frame:73}],[{...l,strength:-1}],[{...l,speed:200}],
      [{...l,name:'constructor'}],[{...l,name:'__proto__'}],[{...l,drive:{jaw:4}}]]) {
    assert.throws(()=>readLayers(input));
    assert.throws(()=>readMotion({...NATURAL,reactions:input}));
  }
  const args=['--preset','Vale','--reaction','spokenTo:95:3,smile:93:18:83','--frames','0,18,55','--check'];
  assert.deepEqual(options(args).take.motion.reactions,[layer('spokenTo',95,3),layer('smile',93,18,83)]);
  assert.throws(()=>options(['--preset','Vale','--reaction','smile:4::bad','--check']));
});
