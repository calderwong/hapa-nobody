import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { portableCredits } from '../src/credit-text.ts';
import { ADAM } from '../src/sozlesme/kisi.ts';
import { Canli } from '../src/huy/canli.ts';
import { IS_AD } from '../src/huy/mizac.ts';
import { Huylu } from '../src/sayfa/hal.ts';
import { icYas } from '../src/yas/yas.ts';
import { ACTIONS, isCue } from '../src/motion/behavior.ts';
import { Player } from '../src/motion/player.ts';
import { motionCurves } from '../src/motion/curves.ts';
import { performancePath, readPerformanceLink } from '../src/motion/launch.ts';
import { studyCast, studyTake } from '../src/motion/study.ts';
import { poseManifest } from '../src/studio/pose-print.ts';
import { detailedPoses, posePlan, parseMoments, keyMoments } from '../src/motion/poses.ts';
import { lineup } from '../src/identity/lineup.ts';
import { TakePlayer, parseTake, takeFor, FPS } from '../src/motion/take.ts';
import { NATURAL, STYLES, dialKeys } from '../src/identity/motion.ts';
import { personFrom } from '../src/identity/person.ts';
import { resolve, original, parseRecipe, upgrade, validate, readFace, shotSetup } from '../src/identity/recipe.ts';
import { detailedPath, captureRecipe } from '../src/identity/detail.ts';
import { preset } from '../src/identity/shots.ts';
import { buildMesh } from '../tools/model.mjs';
import { surface } from '../src/studio/surface.ts';
import { render } from '../src/studio/render.ts';
import { decodeRig, LiveSurface } from '../src/studio/rig.ts';

function customized(name = 'Vale') {
  const r = upgrade(preset(name));
  r.motion = { ...NATURAL, ...STYLES.Curious, seed: 854 };
  return r;
}
function snapshot(h) {
  return [...h.c.kas, ...h.bas, ...h.basYer, h.c.huy.cene, h.c.huy.ceneYan, h.c.rp, h.nefes.v,
    ...['L','R'].flatMap(side => { const g = h.c.goz[side]; return [g.x,g.y,g.ust,g.alt,g.kapali]; })];
}

test('motion is optional, validated and travels through the detailed viewer and captured recipe', () => {
  const legacy = original(), r = customized(), face = resolve(r);
  assert.deepEqual(validate(legacy), legacy);
  assert.deepEqual(validate(upgrade(legacy)), legacy);
  assert.deepEqual(parseRecipe(JSON.stringify(r)), r);
  assert.deepEqual(resolve({ ...r, motion: undefined }), (({motion,...rest})=>rest)(face));
  const link = new URL(detailedPath(r, false, 12), 'file:///studio.html');
  assert(!decodeURIComponent(link.hash).includes(r.name));
  assert.deepEqual(readFace(link.hash), face);
  assert.deepEqual(resolve(captureRecipe(face,shotSetup(r),false,12)), face);
  assert.deepEqual(personFrom(face).motion, r.motion);
  assert.equal(personFrom(resolve(original())), ADAM);
  for (const bad of [{seed:-2},{seed:2.2},{breath:0},{activity:201},{warmth:null},{expression:1e8},{evil:1}]) {
    const motion = { ...r.motion, ...bad };
    assert.throws(() => validate({ ...r,motion }));
    assert.throws(() => readFace('#face1=' + encodeURIComponent(JSON.stringify({...face,motion}))));
  }
  assert.throws(() => validate({ ...original(), motion: r.motion }));
  assert.throws(() => validate({ ...r, motion:{} }));
});

test('the natural setting follows the upstream actor exactly at each age anchor', () => {
  for (const age of [8,24,58,90]) {
    const native = new Canli(ADAM,ADAM.tohum);
    const person = personFrom({ ...resolve(preset('Rowan')),motion:{...NATURAL,seed:ADAM.tohum} });
    const custom = new Huylu(person);
    native.yasla(icYas(age)); custom.yasla(icYas(age));
    native.karsila(false); custom.karsila(false);
    for (let i=0; i<480; i++) {
      const kamera = [0,.016,.77], isaret = i>=140 && i<280 ? [.12,.06,.38] : null;
      if (i === 300) { native.huy.oyna('tekKas'); custom.cue('tekKas'); }
      const source = native.adim(1/120,{ kamera,isaret,olay:[] });
      const h = custom.adim(1/120,{kamera,isaret,olay:null,dokun:[]});
      assert.deepEqual(h.c.kas, source.kas);
      assert.deepEqual(h.c.goz, source.goz);
      assert.deepEqual(h.c.bas, source.bas);
      assert.deepEqual(h.c.huy.nefes, source.huy.nefes);
      assert.equal(h.c.huy.cene, source.huy.cene);
      assert.equal(h.c.rp, source.rp);
    }
  }
});

test('the same take survives rewind, changes of appearance, and arbitrary sample order', () => {
  const r = customized();
  const take = { ...takeFor(r), first:'kikir', second:'tekKas' };
  assert.deepEqual(parseTake(JSON.stringify(take)), take);
  const a = new TakePlayer(resolve(r),take), b = new TakePlayer(resolve(preset('Sen')),take);
  const native = new TakePlayer(personFrom(resolve(preset('Sen'))), take);
  for (const i of [0,19,26,46,56,135,155,0,35,133,191]) {
    const pose = snapshot(a.sample(i));
    assert.deepEqual(pose, snapshot(b.sample(i)));
    assert.deepEqual(pose, snapshot(native.sample(i)));
  }
  assert.throws(() => b.sample(8*FPS));
  for (const bad of [{seconds:1000},{age:91},{first:'__proto__'},{second:'constructor'},
    {motion:{...NATURAL}},{script:'x'},{first:false}])
    assert.throws(() => parseTake(JSON.stringify({...take,...bad})));
  assert.throws(() => parseTake(' '.repeat(4097)));
});

test('an idle offset reproduces an uninterrupted native performance and survives saving a take', () => {
  const r = customized();
  const a = new Player(resolve(r),r.view.age);
  for (let i=0; i<6*FPS; i++) a.advance(1 / FPS);
  r.motion.offset = 6;
  const same = parseTake(JSON.stringify(takeFor(r)));
  assert.equal(same.motion.offset,6);
  const b = new TakePlayer(personFrom(resolve(r)),same);
  for (let i=0; i<60; i++) assert.deepEqual(snapshot(a.advance(1 / FPS)),snapshot(b.sample(i)));
  for (const offset of [-1,.5,null,21,'6']) assert.throws(() => validate({...r,motion:{...r.motion,offset}}));
});

test('pose sheets reserve cue responses and compare the same frame at the same age across faces', () => {
  const a = preset('Rowan'), b = preset('Vale');
  const t = { ...takeFor(a), seconds:4, first:'kikir', second:'tekKas' };
  const auto = keyMoments(resolve(a),t);
  assert.equal(auto.length,4);
  assert(auto.includes(0)); assert(auto.some(i=>i > 24 && i < 57));
  assert(auto.some(i=>i > 60 && i < 92));
  const plan = posePlan(a,t,lineup([a,b],false,true),'50, 0, 91');
  assert.deepEqual(plan.shots.map(s=>s.frame),[50,0,91,50,0,91]);
  assert(plan.shots.every(s=>s.view.age===t.age && s.person.motion.seed===t.motion.seed));
  assert.deepEqual(plan.shots.map(s=>s.person.seed),[a.seed,a.seed,a.seed,b.seed,b.seed,b.seed]);
  for (const bad of ['','-1','95,96','7,7','1,2,3,4,5,6','2e1','1.5']) assert.throws(()=>parseMoments(bad,t,2));
});

test('detailed poses carry a resolved face, distinct live settings, matched age and ordered timestamps', () => {
  const r = customized(), face = resolve(r);
  const config = { setup:shotSetup(r), samples:12 };
  config.setup.sheet.layout = 'turn';
  config.setup.sheet.size = 1024;
  config.setup.view.finish = 'portrait';
  const original = structuredClone(config);
  const t = { ...takeFor(preset('Rowan')), age:47, seconds:4, first:'kikir', second:'tekKas' };
  const { layout, setup, replay } = detailedPoses(face,config,true,t,'90,0,7,13,24,37,55,83');
  assert.equal(layout.scale,1024);
  assert.equal(setup.view.age,47);
  assert.deepEqual(config,original);
  assert.deepEqual(replay.motion,face.motion);
  assert.deepEqual(layout.shots.map(s=>s.frame),[90,0,7,13,24,37,55,83]);
  assert(layout.shots.every(s=>s.view.age===47 && s.person.motion.seed===t.motion.seed));
  const report = { ...poseManifest(replay,layout), replay, renderer:'WebGPU' };
  assert.deepEqual(parseRecipe(JSON.stringify(report)),replay);
  assert.throws(()=>parseRecipe(JSON.stringify({...report,renderer:'studio-motion-v1'})));
  assert.throws(()=>detailedPoses(face,config,true,t,'96'));
  assert.throws(()=>detailedPoses(face,config,true,t,'  '.repeat(100)+'0'));
  assert.deepEqual(detailedPoses(face,config,true,t).layout.moments,keyMoments(face,t));
});

test('a chosen study member and its take travel as bounded settings without names or record IDs', () => {
  const cast = studyCast();
  assert.deepEqual(cast.members.map(x=>x.name),['Original','Ari','Mika','Jules']);
  const idle = studyTake(false), directed = studyTake(true);
  assert.equal(idle.seconds,12);
  assert.equal(idle.first,null);
  assert.equal(directed.second,'tekKas');
  const subject = cast.members[2];
  subject.name = 'PrivateLabel';
  subject.view.age = 65;
  subject.motion.offset = 11;
  const url = new URL(performancePath(subject,false,12,{ take:directed, frames:'90, 22, 0' }), 'https://example.test');
  assert.equal(url.searchParams.get('yas'),'38');
  assert(!decodeURIComponent(url.href).includes(subject.name));
  assert(!decodeURIComponent(url.href).includes(subject.id));
  assert(!decodeURIComponent(url.search).includes('kikir'));
  const {face,performance} = readPerformanceLink(url.hash);
  assert.deepEqual(face,resolve(subject));
  assert.deepEqual(performance,{take:directed,frames:'90,22,0'});
  assert.equal(subject.view.age,65);
  const old = new URL(detailedPath(subject,true,4),'https://example.test').hash;
  assert.deepEqual(readPerformanceLink(old),{face:resolve(subject)});
  assert.deepEqual(readPerformanceLink(''),{face:undefined});
  for (const invalid of [old+'&frames=5',url.hash+'&x=9',url.hash+'0,0',old+'&take1=oops',
      url.hash.replace('90,22,0','96'),old+'&take1='+'a'.repeat(4801)])
    assert.throws(()=>readPerformanceLink(invalid));
  const another = studyCast();
  assert.notEqual(cast.members[1].id,another.members[1].id);
  assert.deepEqual(resolve(cast.members[1]),resolve(another.members[1]));
});

test('plain curves preserve the controller time, units and left/right channels without the source identity', () => {
  const [a,b] = studyCast().members;
  const t = studyTake(true);
  const curves = motionCurves(resolve(a),t);
  assert.deepEqual(curves,motionCurves(resolve(b),t));
  assert.equal(curves.frameCount,96);
  assert.deepEqual(curves.cues.map(c=>c.frame),[24,60]);
  assert.equal(Object.keys(curves.tracks).length,63);
  assert(!JSON.stringify(curves).includes(a.id));
  assert(!('shape' in curves));
  const actor = new TakePlayer(resolve(b),t);
  const near = (a,b) => assert(Math.abs(a-b)<=.00000051);
  for (let i=0; i<curves.frameCount; i++) {
    const h = actor.sample(i), tr=curves.tracks;
    near(tr['eye.closure.left'].values[i],h.c.goz.L.kapali);
    near(tr['eye.closure.right'].values[i],h.c.goz.R.kapali);
    near(tr['jaw.open'].values[i],h.c.huy.cene);
    near(tr['head.pitch'].values[i],h.bas[1]);
    near(tr['muscle.lipCornerPull.left'].values[i],h.c.kas[16]);
    near(tr['muscle.lipCornerPull.right'].values[i],h.c.kas[17]);
    near(tr['breath.fill'].values[i],h.nefes.v);
  }
  const idle = motionCurves(resolve(a),studyTake(false));
  assert.equal(idle.cues.length,0);
  for (const c of Object.values(idle.tracks)) assert(c.values.length===288 && c.values.every(Number.isFinite));
  assert(Math.max(...idle.tracks['eye.closure.left'].values)>.9);
  assert.equal(idle.tracks['eye.yaw.left'].unit,'degree');
  assert.equal(idle.tracks['pupil.radius'].unit,'mm');
  const anatomy=readFileSync(new URL('../src/fizik/kas.ts',import.meta.url),'utf8');
  for (const c of Object.values(curves.tracks)) {
    if (c.source) assert(anatomy.includes("ad: '"+c.source+"', eb: '"+c.actionUnit+"'"));
  }
});

test('age interpolation, dial changes and repeated tuning are local to one actor', () => {
  const c = new Player(resolve(customized()),58), source = new Player(resolve(original()),58);
  const pick = actor => {
    const { m, Y } = actor.actor.c.huy;
    return [Y.ara, m.mimik, Y.hareket, Y.kirpAra, m.nefes[0], Y.gozIlgi, m.guler];
  };
  const start = pick(source);
  for (const [i,key] of dialKeys.entries()) {
    c.tune({ ...NATURAL, [key]:120 });
    const values = pick(c);
    assert.notEqual(values[i],start[i],key);
    c.tune({ ...NATURAL, [key]:120 }); assert.deepEqual(pick(c),values);
    c.age(8); c.age(58); assert.deepEqual(pick(c),values);
    assert.deepEqual(pick(source),start);
  }
  c.tune(NATURAL); assert.deepEqual(pick(c),start);
});

test('spontaneous idles, reactions, independent eyelids and every native idle cue advance', () => {
  const actor = new Player(resolve(customized()),38);
  const states = new Set(), left = [], right = [], positions = [], breaths = [];
  for (let i=0; i<24*36; i++) {
    const h = actor.advance(1/24);
    if (i > 4*24) for (const s of h.c.huy.is) states.add(s);
    left.push(h.c.goz.L.kapali); right.push(h.c.goz.R.kapali);
    positions.push(h.bas[0]); breaths.push(h.nefes.v);
  }
  assert(states.size>0);
  assert(Math.max(...left)>.84 && Math.max(...right)>.84);
  assert(left.some((v,i)=> Math.abs(v-right[i])>.001));
  assert(Math.max(...positions)-Math.min(...positions)>.65);
  assert(Math.max(...breaths)-Math.min(...breaths)>.35);
  assert(IS_AD.every(isCue)); assert(!isCue('constructor'));
  assert.throws(()=>actor.cue('custom-script'));
  for (const name of [...Object.keys(ACTIONS),'startle','blink']) {
    actor.cue(name);
    const h = actor.advance(.15);
    assert(snapshot(h).every(Number.isFinite), name);
  }
});

test('the live rig changes real geometry while leaving neutral output and inherited topology intact', async () => {
  const mesh = buildMesh(), rig = await decodeRig(mesh);
  for (const [name,age] of [['Original',58],['Rowan',8],['Vale',24],['Sen',90]]) {
    const r = preset(name), id = resolve(r), base = surface(mesh,id,age);
    const before = render(base,r.view,128), live = new LiveSurface(mesh,rig,base);
    const actor = new Player(id,age);
    const a = live.update(actor.advance(.48)).pos.slice();
    const blink = live.update(actor.advance(.45));
    assert.notDeepEqual(a, blink.pos);
    actor.cue('kikir');
    const b = live.update(actor.advance(.64));
    assert(b.pos.every(Number.isFinite)); assert(b.n.every(Number.isFinite));
    assert(b.faces.every(v=>v<b.pos.length/3));
    assert.deepEqual(b.faces.subarray(0,mesh.faces.length),mesh.faces);
    assert.notDeepEqual(render(b,r.view,128).data,before.data);
    assert.deepEqual(render(base,r.view,128).data,before.data);
    const hold = b.pos.slice();
    const pulled = live.update(actor.frame, {x:.035,y:-.03,z:.092,dx:.011,dy:.006,dz:.003});
    assert.notDeepEqual(hold,pulled.pos);
  }
});

test('the offline credits carry the complete source list, including measurement origins and external work', () => {
  const text = f => readFileSync(new URL('../'+f,import.meta.url),'utf8');
  const section = s => s.split('\n## Credits\n')[1].split('\n## License')[0].trim();
  const readme = text('README.md'), notice = text('NOTICE.md');
  assert.equal(section(notice), section(readme));
  const credits = portableCredits(notice,text('LICENSE'),text('THIRD_PARTY_NOTICES.md'));
  assert(credits.includes(text('LICENSE').trim()));
  assert(credits.includes(text('THIRD_PARTY_NOTICES.md').trim()));
  assert.equal(credits.split('\n## Credits\n')[1].split('\n## MIT license')[0].trim(),
    section(readme).replaceAll('](THIRD_PARTY_NOTICES.md)','](#third-party-notices)'));
  for (const [,href] of credits.matchAll(/\]\(([^)]+)\)/g)) assert(/^(#|https?:\/\/)/.test(href));
  assert.match(notice,/Gemini portraits/);
  for (const url of ['https://github.com/EddizEge)', 'https://github.com/EddizEge/nobody)',
    'https://lab.edizegemercan.com/play/nobody/', 'https://lab.edizegemercan.com/posts/nobody/#film'])
    assert(readme.includes(url) && notice.includes(url));
});
