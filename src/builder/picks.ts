import { validId, type Avatar, type Picture } from './catalog.ts';

export const ROLES = ['front','profile','detail'] as const;
export type Role = typeof ROLES[number];
export const label = {front:'Front',profile:'Side',detail:'Detail'};
export type Pick = {role:Role;assetId:string;sha256:string};
export type Picks = {owner:'hapa-avatar-builder';avatarId:string;pictures:Pick[]};
export function readPicks(input:unknown):Picks {
  const value=input as Picks;
  if (value?.owner!=='hapa-avatar-builder'||!validId(value.avatarId)||Object.keys(value).length!==3 ||
      !Array.isArray(value.pictures)||!value.pictures.length||value.pictures.length>3)
    throw Error('Invalid Avatar Builder source.');
  const used=new Set<Role>(), ids=new Set<string>(), digests=new Set<string>();
  const pictures=value.pictures.map(pic=>{
    if (!ROLES.includes(pic?.role)||!validId(pic.assetId)||Object.keys(pic).length!==3||
        typeof pic.sha256!=='string'||!/^([a-f0-9]{64})$/.test(pic.sha256))
      throw Error('Invalid Avatar Builder picture.');
    if (used.has(pic.role)||ids.has(pic.assetId)||digests.has(pic.sha256))
      throw Error('Use a different picture for each view.');
    used.add(pic.role); ids.add(pic.assetId); digests.add(pic.sha256);
    return {role:pic.role,assetId:pic.assetId,sha256:pic.sha256};
  });
  if (!used.has('front')) throw Error('Choose a front portrait to begin.');
  return {owner:'hapa-avatar-builder',avatarId:value.avatarId,pictures};
}
export function ordered(card:Avatar) {
  function score(pic:Picture) {
    const t=pic.tag+' '+pic.name;
    return pic.tag==='motion_avatar_source'?0:/\b(front|portrait|face|headshot)\b/i.test(t.replace(/[_-]/g,' '))?1:2;
  }
  return card.images.slice().sort((a,b)=>score(a)-score(b));
}
export function findPicture(card:Avatar|undefined,source:Picks,p:Pick) {
  if (!card||source.avatarId!==card.id) throw Error('This Avatar is missing from the selected library.');
  const file=card.images.find(v=>v.id===p.assetId);
  if (!file) throw Error(label[p.role]+' image is missing or unsupported.');
  return file;
}
export function match(p:Pick,sha:string) {
  if (p.sha256!==sha) throw Error(label[p.role]+' image has changed. Select the new picture explicitly or restore the original.');
}
