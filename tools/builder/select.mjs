import { validId } from '../../src/builder/catalog.ts';
import { ordered, findPicture, match } from '../../src/builder/picks.ts';
import { study, applyMeasurement } from '../../src/builder/study.ts';
import { original, newId, validate, MAX_BYTES } from '../../src/identity/recipe.ts';
import { resolve } from '../../src/identity/recipe.ts';
import { colors } from '../../src/builder/appearance.ts';
import { appliedError, fit } from '../../src/identity/reference.ts';
import { LINEUP } from '../../src/identity/lineup.ts';
import { estimate } from './front.mjs';
import { sha, json } from './io.mjs';

const PLAN='hapa-nobody/builder-run@1';
const MAX=128;
const integer=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const signature=card=>sha(JSON.stringify(card??null));

export function prepare(index,{ids,all,input,age=38,attempts=3,raw=false,palette=true}) {
  const entries=input?(input.schema===LINEUP?input.members:[input]):null;
  const selected=entries?entries.map(r=>r.builder?.avatarId):all?index.avatars.map(v=>v.id):ids;
  if (!Array.isArray(selected)||selected.some(id=>!validId(id)))
    throw Error('Select Avatar IDs or Studio studies with Builder links.');
  if (!selected.length||selected.length>MAX||new Set(selected).size!==selected.length)
    throw Error('Select 1 to 128 distinct Avatars. Split larger requests into explicit lists of IDs.');
  if (!integer(age,8,90)||!integer(attempts,1,6)) throw Error('Age is 8–90 and --attempts is 1–6.');
  const jobs=selected.map((avatarId,i)=>{
    const recipe=entries?validate(entries[i]):undefined;
    const card=index.avatars.find(v=>v.id===avatarId);
    return {avatarId,id:recipe?.id??newId(),measurementId:newId(),signature:signature(card),...(recipe?{recipe}:{})};
  });
  const {avatars,assets,images,excluded,invalidAvatars}=index;
  const counts={avatars:avatars.length,assets,images,excluded,invalidAvatars,requested:jobs.length,
    outsideSelection:avatars.filter(c=>!selected.includes(c.id)).length,unknownIDs:jobs.filter(j=>!avatars.some(c=>c.id===j.avatarId)).length};
  return {schema:PLAN,id:newId(),counts,age,attempts,raw,palette,jobs};
}
export function validatePlan(plan,index) {
  if (plan?.schema!==PLAN||!Array.isArray(plan.jobs)||plan.jobs.length<1||plan.jobs.length>MAX||
    !integer(plan.age,8,90)||!integer(plan.attempts,1,6)||typeof plan.raw!=='boolean'||typeof plan.palette!=='boolean') throw Error('Invalid saved run.');
  if (!plan.counts || !['avatars','assets','images','excluded','invalidAvatars','requested','outsideSelection','unknownIDs']
      .every(k=>integer(plan.counts[k],0,150000))||plan.counts.requested!==plan.jobs.length)
    throw Error('Invalid saved run counts.');
  const ids=new Set();
  for (const {avatarId,id,measurementId,recipe,signature:sig} of plan.jobs) {
    if (!validId(avatarId)||ids.has(avatarId)) throw Error('Invalid saved Avatar ID.');
    ids.add(avatarId);
    validate(original(id));validate(original(measurementId));
    if (recipe&&(validate(recipe).builder?.avatarId!==avatarId||recipe.id!==id)) throw Error('Mismatched saved study.');
    if (signature(index.avatars.find(v=>v.id===avatarId))!==sig)
      throw Error('Selected Avatar metadata changed. Use a new run or restore the original library.');
  }
  return plan;
}

export function choose(card,job,plan,picture,observe) {
  const observations=[];
  const reject=reason=>({status:'needs-review',reason,observations});
  if (!card) return reject('Avatar not found in this index.');
  if (!card.images.length) return reject('No eligible local pictures.');
  const requested=job.recipe?.builder;
  const fixed=requested?.pictures.find(p=>p.role==='front');
  let candidates;
  try {candidates=fixed?[findPicture(card,requested,fixed)]:ordered(card);}
  catch(e) {return reject(e.message);}
  const files=new Set(), attempted=new Set();
  for (const pic of candidates) {
    if (observations.length>=plan.attempts) break;
    if (files.has(pic.file)) continue;
    files.add(pic.file);
    const entry={assetId:pic.id};
    observations.push(entry);
    try {
      const {bytes,digest}=picture(pic);
      entry.sha256=digest;
      if (attempted.has(digest)) {entry.reason='Duplicate picture.';continue;}
      attempted.add(digest);
      if (fixed) match(fixed,digest);
      const source=requested??{owner:'hapa-avatar-builder',avatarId:card.id,pictures:[{role:'front',assetId:pic.id,sha256:digest}]};
      const measured=job.recipe?.references.find(ref=>ref.sha256===digest&&ref.kind!=='profile');
      const detection=observe(bytes,!measured);
      const ratios=measured?.ratios??estimate(detection,!plan.raw);
      // Check every saved link even when a manual measurement is reused.
      for (const pin of source.pictures) if (pin.role!=='front') {
        const linked=findPicture(card,source,pin);
        const asset=picture(linked); match(pin,asset.digest);
        observe(asset.bytes,false);
      }
      let recipe;
      const swatch=!job.recipe&&plan.palette?colors(detection,detection.face?.leftPupil?.[0],detection.face?.rightPupil?.[0]):undefined;
      if (job.recipe) recipe=validate(job.recipe);
      else {
        recipe=study(card,source);
        recipe.id=job.id;
        recipe.view.age=plan.age;
        recipe.view.zoom=94;
        if (swatch) Object.assign(recipe,swatch);
      }
      if (!measured) recipe=applyMeasurement(recipe,{id:job.measurementId,sha256:digest,age:recipe.view.age,weight:100,ratios});
      if (Buffer.byteLength(json(recipe))>MAX_BYTES) throw Error('Study exceeds the Studio limit.');
      const guidance=fit(recipe.references);
      const who=resolve(recipe);
      const residual=appliedError(recipe.references,who.shape,who.traits);
      entry.used=true;
      const mode=measured?'Saved front measurements':plan.raw?'Vision estimate · raw':'Vision estimate · adjusted';
      const side=source.pictures.find(p=>p.role==='profile');
      const palette=job.recipe?'Saved settings':swatch?.hair?'Face and hair estimated':swatch?'Face color estimated':'Base palette';
      return {status:'fit',mode,residual,palette,observations,recipe,detection,limited:guidance.limited,
        profile:!side?'none':recipe.references.some(r=>r.kind==='profile'&&r.sha256===side.sha256)?'measured':'linked only'};
    } catch(e) {
      if (e.fatal) throw e;
      entry.reason=e.code?'Picture unavailable.':e.message;
    }
  }
  return reject(observations.at(-1)?.reason??'No usable front view.');
}
