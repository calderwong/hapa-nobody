import { test } from 'node:test';
import assert from 'node:assert/strict';
import { castDefaults, castFrom } from '../src/identity/cast.ts';
import { newId, resolve, readFace, upgrade, validate, viewerPath } from '../src/identity/recipe.ts';
import { shapeFrom, shapeField } from '../src/identity/shape.ts';
import { traitsFrom, traitKeys, UNCUT } from '../src/identity/traits.ts';
import { predict, fit } from '../src/identity/reference.ts';
import { personFrom } from '../src/identity/person.ts';
import { captureRecipe } from '../src/identity/detail.ts';
import { groomConstant } from '../src/identity/hair.ts';
import { shotSetup } from '../src/identity/recipe.ts';
import { preset } from '../src/identity/shots.ts';
import { motionSeed } from '../src/identity/motion.ts';
import { options } from '../tools/reference.mjs';

test('cast seeds reproduce the resolved faces, IDs are independent and locks respect the source', () => {
  const lead = upgrade(preset('Vale'));
  lead.groom = { ...UNCUT, stubble:35 };
  const base = resolve(lead);
  const spec = { ...castDefaults(lead), seed:736254 };
  const a = castFrom(lead,spec), b = castFrom(lead,spec);
  assert.deepEqual(a.map(resolve),b.map(resolve));
  assert.equal(new Set([lead,...a,...b].map(x => x.id)).size,7);
  assert.equal(new Set(a.map(x => JSON.stringify(resolve(x).traits))).size,3);
  const c = castFrom(lead,{ ...spec, appearance:false, grooming:false, behavior:false },a.map(x => x.id));
  for (const [i,r] of c.entries()) {
    const actor = resolve(r);
    assert.deepEqual(actor.shape,resolve(a[i]).shape);
    for (const key of ['pigment','flush','hair','groom','iris']) assert.deepEqual(actor[key],base[key]);
    assert.equal(motionSeed(actor.motion,actor.seed),base.seed);
    assert.equal(r.id,a[i].id);
  }
  const d = castFrom(lead,{...spec,spread:0,behavior:false});
  for (const r of d) assert.deepEqual(resolve(r).shape,base.shape);
  assert.deepEqual(resolve(lead),base);
  assert.throws(() => castFrom(lead,{...spec,seed:-1}));
  assert.throws(() => castFrom(lead,{...spec,spread:101}));
  assert.throws(() => castFrom(lead,spec,[lead.id,newId(),newId()]));
});

test('observed full-weight reference proportions are preserved and data stops at the viewer boundary', () => {
  const lead = preset('Rowan');
  lead.references.push({id:newId(),age:38,weight:100,sha256:'b'.repeat(64),
    ratios:predict(38,shapeFrom(k => k === 'jaw' ? -65 : 42))});
  for (const r of castFrom(lead,castDefaults(lead))) {
    const face = resolve(r);
    for (const k of fit(lead.references).keys) assert.equal(face.shape[k],resolve(lead).shape[k]);
    assert.deepEqual(r.references,lead.references);
    const hash = new URL(viewerPath(r),'file:///studio.html').hash;
    const raw = decodeURIComponent(hash);
    for (const secret of [r.name,r.id,lead.references[0].sha256,'ratios','references']) assert(!raw.includes(secret));
    assert.deepEqual(readFace(hash),face);
    const person = personFrom(face);
    assert.deepEqual(person.groom,face.groom);
    assert.deepEqual(person.traits,face.traits);
    assert.deepEqual(resolve(captureRecipe(face,shotSetup(r),false,12)),face);
  }
});

test('secondary fields respect protected eye contacts and neck seams even at their limits', () => {
  const rest = new Float32Array([.032,.016,.075, -.032,.016,.075, .05,-.14,.02,
    .068,.05,.005, .045,.04,.064, .003,-.014,.114, .049,-.012,.081,
    .062,-.06,.017, .021,-.091,.084, .081,.003,-.007]);
  for (const key of traitKeys) {
    const traits = traitsFrom(k => k === key ? 100 : 0);
    const field = shapeField(rest,shapeFrom(()=>0),traits);
    assert(field.slice(0,9).every(v => v === 0));
    assert(field.slice(9).some(v => Math.abs(v) > .001),key);
    assert(field.every(v => Math.abs(v) < .009));
  }
  const r = castFrom(preset('Sen'),castDefaults(preset('Sen')))[0];
  for (const bad of [{groom:{...UNCUT,scalp:0}},{groom:{...UNCUT,stubble:161}},{groom:{...UNCUT,raw:'@'}},
    {traits:{...r.traits,temple:110}},{traits:{}},{traits:{...r.traits,ears:0.01}}]) {
    assert.throws(()=>validate({...r,...bad}));
  }
  assert.equal(groomConstant(),groomConstant(UNCUT));
  assert.throws(()=>groomConstant({...UNCUT,brows:'100;'}));
});

test('headless controls and a saved cast use the same generator as the browser', () => {
  const args = ['--preset','Vale','--traits','temple=42,arch=-60,ears=-26','--groom','brows=61,scalp=22,stubble=0',
    '--style','Curious','--motion','seed=7848,attention=125','--check'];
  const r = options(args).r;
  assert.equal(r.traits.arch,-60);
  assert.equal(r.motion.seed,7848); assert.equal(r.motion.attention,125);
  const spec = {...castDefaults(r),seed:13,spread:64,grooming:false};
  const {group} = options([...args,'--cast-seed','13','--spread','64','--keep','grooming']);
  assert.deepEqual(group.members.map(resolve),[r,...castFrom(r,spec)].map(resolve));
  for (const bad of [['--keep','colors'],['--motion','seed=0,seed=2'],['--motion','__proto__=4'],
    ['--cast-seed','0','--spread','-3'],['--groom','scalp=150'],['--style','constructor']])
    assert.throws(()=>options(['--preset','Original','--check',...bad]));
});
