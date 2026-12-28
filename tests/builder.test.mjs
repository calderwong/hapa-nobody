import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, mediaName } from '../src/builder/catalog.ts';
import { openLibrary } from '../src/builder/folder.ts';
import { readPicks, findPicture, match, ordered } from '../src/builder/picks.ts';
import { study, applyMeasurement } from '../src/builder/study.ts';
import { predict } from '../src/identity/reference.ts';
import { newId, original, validate, resolve, parseRecipe, viewerPath } from '../src/identity/recipe.ts';
import { detailedPath } from '../src/identity/detail.ts';
import { lineup, parseDocument } from '../src/identity/lineup.ts';

const picture={uri:'/media/face%20A.png',type:'image',name:'Front',id:'one'};
const schemaVersion='hapa.avatar-store.v1';
const store={schemaVersion,avatars:[
  {id:'test-A',primaryName:'Écho \"1\"',history:[{assets:[picture]}],
    assets:[{...picture,metadata:{base64:'\\/'.repeat(3400)}},
      {...picture,name:'Cheek',id:'two',uri:'/media/side.webp'},
      {...picture,id:'three',uri:'https://example.org/a.jpg'}, {...picture,id:'four',type:'video'}]},
  {id:'test-B',assets:[]},{name:'unassigned',assets:[picture]},
]};
async function* chunks(t,size=5) {
  const bytes=Buffer.from(t);
  for (let i=0;i<bytes.length;i+=size) yield bytes.subarray(i,i+size);
}
const data=await catalog(chunks(JSON.stringify(store)));
const card=data.avatars[0];
const picks={owner:'hapa-avatar-builder',avatarId:card.id,pictures:[
  {role:'front',assetId:'one',sha256:'a'.repeat(64)},
  {role:'profile',assetId:'two',sha256:'b'.repeat(64)}]};
test('Builder selects direct attributes across UTF-8, escape and long-token boundaries, with full counts',async()=>{
  assert.equal(data.avatars.length,2);assert.equal(data.images,2);assert.equal(data.assets,5);
  assert.equal(data.invalidAvatars,1);assert.equal(data.excluded,3);
  assert.equal(card.name,store.avatars[0].primaryName);
  assert.equal(card.ignored,2);assert.equal(ordered(card)[0].file,'face A.png');
  assert.doesNotMatch(JSON.stringify(data),/history|base64|https/);
  assert.deepEqual(await catalog(chunks(JSON.stringify(store),1024*1024)),data);
  const malformed=['{}',JSON.stringify({...store,schemaVersion:'other'}),JSON.stringify(store).slice(0,-1),
    JSON.stringify({...store,avatars:[store.avatars[0],store.avatars[0]]}),JSON.stringify({...store,avatars:[{id:'x',assets:[picture,picture]}]})];
  for (const raw of malformed)await assert.rejects(catalog(chunks(raw,8192)));
  await assert.rejects(catalog(chunks('{}'),AbortSignal.abort()));
});
test('Builder opens only named read handles. No file traversal or remote URLs',async()=>{
  for (const path of ['../x.png','/media/.h.png','/media/a.svg','/media/xx%2fraw.jpg','/media/a%255cx.png','/media/%23e.png',
    '/media/x.jpg?q','https://example.org/media/x.png','/media//x.png','/media/%00.jpg','/media/%ZZ.png'])assert.equal(mediaName(path),undefined);
  const calls=[];
  const media={file:async n=>{calls.push(n);return new File([],n)}};
  const dir={file:async n=>{calls.push(n);return new File([JSON.stringify(store)],n)},child:async n=>{calls.push(n);return media}};
  const lib=await openLibrary(dir,new AbortController().signal);
  assert.deepEqual(calls,['avatar-store.json','media']);assert.deepEqual(lib.index,data);
  await lib.image(card.images[0]);assert.equal(calls.at(-1),'face A.png');
});
test('Builder links persist through editing and lineups. Simulation gets no provenance',()=>{
  const prev=original();prev.view.age=41;prev.shape.jaw=95;
  const r=study(card,picks,prev);
  assert.equal(r.view.age,41);assert.equal(r.shape.jaw,0);assert.notEqual(r.id,prev.id);
  const input={id:newId(),age:41,weight:72,sha256:picks.pictures[0].sha256,ratios:predict(41,prev.shape)};
  const measured=applyMeasurement(r,input), revised=applyMeasurement(measured,{...input,id:newId(),weight:100});
  assert.deepEqual(revised,measured);assert.ok(resolve(revised).shape.jaw>40);
  assert.deepEqual(parseRecipe(JSON.stringify(measured)),measured);
  assert.deepEqual(parseDocument(JSON.stringify(lineup([measured,prev]))).members[0],measured);
  assert.doesNotMatch(JSON.stringify(measured),/media|face A|base64|side.webp/);
  for (const url of [viewerPath(measured),detailedPath(measured,false,4)])
    assert.doesNotMatch(decodeURIComponent(url),/test-A|sha256|assetId|avatar-builder|[a]{64}/);
  const other=structuredClone(picks);other.pictures[0].sha256='c'.repeat(64);
  const updated=study(card,other,measured);
  assert.equal(updated.id,measured.id);assert.equal(updated.references.length,0);
  assert.throws(()=>validate({...measured,builder:{...picks,path:'x'}}));
  assert.throws(()=>validate({...prev,builder:picks}));
});
test('Builder rejects changed bytes, missing pictures, duplicated subjects and ambiguous slots',()=>{
  const first=picks.pictures[0];
  assert.equal(findPicture(card,picks,first).id,'one');
  assert.throws(()=>findPicture(data.avatars[1],picks,first));
  assert.throws(()=>findPicture(card,picks,{...first,assetId:'missing'}));
  assert.throws(()=>match(first,'e'.repeat(64)),/changed/);
  for (const pictures of [[first,first],[],[picks.pictures[1]],[{...first,assetId:'../x'}],[{...first,bytes:''}],
      [first,{...picks.pictures[1],sha256:first.sha256}]]) assert.throws(()=>readPicks({...picks,pictures}));
});
