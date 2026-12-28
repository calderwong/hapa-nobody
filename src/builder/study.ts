import { original, upgrade, validate, type Recipe, MAX_BYTES } from '../identity/recipe.ts';
import { UNCUT } from '../identity/traits.ts';
import type { Reference } from '../identity/reference.ts';
import type { Avatar } from './catalog.ts';
import { findPicture, readPicks, type Picks } from './picks.ts';

export function study(card:Avatar,source:Picks,previous?:Recipe) {
  const picks=readPicks(source);
  for (const p of picks.pictures) findPicture(card,picks,p);
  const same=previous?.builder?.avatarId===card.id;
  const recipe=same?structuredClone(previous):upgrade(original());
  if (!same) {
    recipe.groom={...UNCUT};
    recipe.name=card.name.slice(0,48).trim()||'New study';
    if (previous) {
      recipe.view={...previous.view,yaw:0,pitch:0};
      recipe.sheet=structuredClone(previous.sheet);
      if (previous.motion) recipe.motion=structuredClone(previous.motion);
    }
  } else {
    // A replaced picture cannot silently keep driving the fit.
    recipe.references=recipe.references.filter(ref=>{
      const old=previous.builder!.pictures.find(p=>p.sha256===ref.sha256);
      return !old||picks.pictures.some(p=>p.sha256===ref.sha256&&p.role===old.role);
    });
  }
  recipe.builder=picks;
  return checked(recipe);
}
export function applyMeasurement(recipe:Recipe,ref:Reference) {
  const r=structuredClone(recipe);
  const i=r.references.findIndex(v=>v.sha256===ref.sha256&&(v.kind??'front')===(ref.kind??'front'));
  if (i<0) r.references.push(ref);
  else r.references[i]={...ref,id:r.references[i].id,weight:r.references[i].weight};
  return checked(r);
}
function checked(r:Recipe) {
  const valid=validate(r);
  if (new TextEncoder().encode(JSON.stringify(valid,null,2)+'\n').length>MAX_BYTES)
    throw Error('This study exceeds 16 KiB. Shorten its name or remove a reference.');
  return valid;
}
