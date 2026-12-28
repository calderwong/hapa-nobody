import type { Mesh } from '../studio/model.ts';
import { addReference } from '../studio/measure.ts';
import { source } from '../studio/image.ts';
import { btn, el, get, button, notice, modal, errorText } from '../studio/ui.ts';
import { MAX_REFERENCES, type Recipe } from '../identity/recipe.ts';
import { sample } from './sample.ts';
import { picker } from './picker.ts';
import { applyMeasurement, study } from './study.ts';
import { findPicture, label, match, ROLES, type Pick } from './picks.ts';
import type { Library } from './folder.ts';

export function builderPanel(mesh:Mesh,current:()=>Recipe,replace:(r:Recipe)=>void) {
  const panel=get('builder-sources');
  let library:Library|undefined, last='', load=new AbortController();
  function disconnect() {
    library=undefined;last='';sync(current());
  }
  function open() {
    picker(library,current().builder,()=>sample(mesh),lib=>{
      if (library!==lib){ library=lib;last='';sync(current()); }
    },(card,picks)=>{
      const next=study(card,picks,current());
      if (library?.example) next.view.age=38;
      replace(next);
      const target=ROLES.filter(r=>r!=='detail').map(role=>picks.pictures.find(p=>p.role===role))
        .find(p=>p&&!next.references.some(r=>r.sha256===p.sha256));
      if (target) get('modal').addEventListener('close',()=>void inspect(target),{once:true});
      else notice('Builder sources linked. Check each view under References.');
    });
  }
  btn('builder').onclick=open;
  async function read(pick:Pick,canvas:HTMLCanvasElement,task:AbortSignal,edge:number) {
    const sourceInfo=current().builder!,lib=library!;
    const card=lib.index.avatars.find(v=>v.id===sourceInfo.avatarId);
    const picture=findPicture(card,sourceInfo,pick);
    const blob=await lib.image(picture);
    task.throwIfAborted();
    const hash=await source(blob,canvas,task,edge);
    task.throwIfAborted();
    if (!hash) throw Error('Image unavailable.');
    match(pick,hash);
    return {picture,blob,lib};
  }
  async function inspect(p:Pick) {
    if (!library) {open();return;}
    const task=load.signal,canvas=el('canvas');
    try {
      const {picture,blob,lib}=await read(p,canvas,task,p.role==='detail'?1120:160);
      if (task.aborted||get<HTMLDialogElement>('modal').open) return;
      const r=current(),title=r.name+' · '+label[p.role];
      if (p.role==='detail') {
        const {content,signal}=modal(title,'builder-detail');
        content.append(canvas,el('p',picture.name+' · Visual guide for hair, eyes and surface. Use Look to match the features.','subtle'),
          el('p',p.assetId+' · SHA-256 '+p.sha256,'mono'));
        signal.addEventListener('abort',()=>{canvas.width=canvas.height=1;});
        return;
      }
      const prior=r.references.find(ref=>ref.sha256===p.sha256);
      if (!prior&&r.references.length>=MAX_REFERENCES) throw Error('Remove a reference before measuring another view.');
      addReference(mesh,prior?.age??r.view.age,(ref,look)=>{
        replace(Object.assign(applyMeasurement(current(),ref),look));
        notice(p.role==='front'&&r.builder?.pictures.some(v=>v.role==='profile')?
          'Front fitted. Choose Side under References for the profile.':'Saved the measurements on this study.');
      },{file:blob,label:title+' · '+picture.name,kind:p.role,sha256:p.sha256,targets:lib.example?.(picture),keepLook:!!prior||r.hair!=='natural'||!!r.pigment||!!r.flush});
    } catch(e) { if (!task.aborted) notice(errorText(e),true); }
  }
  function sync(r:Recipe) {
    const key=JSON.stringify([r.builder,r.references.map(ref=>ref.sha256)]);
    if (key===last) return;
    last=key;load.abort();load=new AbortController();
    const task=load.signal;
    panel.replaceChildren();panel.hidden=!r.builder;
    if (!r.builder) return;
    const info=r.builder;
    const row=el('div',undefined,'builder-pins');
    const infoBox=el('details'), summary=el('summary','Builder sources');
    infoBox.append(summary,el('p','Avatar · '+info.avatarId,'mono'));
    for (const item of info.pictures)
      infoBox.append(el('p',label[item.role]+' · '+item.assetId+' · SHA-256 '+item.sha256,'mono'));
    const unlink=button('Unlink IDs',()=>{
      const copy=structuredClone(current());delete copy.builder;replace(copy);
      notice('Unlinked Builder IDs. Measurements keep their fingerprints.');
    },'text');
    infoBox.append(unlink);
    if (library) infoBox.append(button('Disconnect',disconnect,'text'));
    panel.append(row,infoBox);
    if (!library) {
      row.append(button('Reconnect pictures',open));
      panel.append(el('p','Choose the same folder to check the saved pictures. Fitted proportions work offline.','subtle'));
      return;
    }
    const jobs=ROLES.flatMap(role=>{
      const p=info.pictures.find(v=>v.role===role);
      if (!p) return [];
      const measured=r.references.some(ref=>ref.sha256===p.sha256);
      const canvas=el('canvas'),use=button('',()=>void inspect(p));
      use.disabled=true;use.dataset.view=role;
      use.title=p.assetId+' · '+p.sha256;
      canvas.width=110;canvas.height=120;
      use.append(canvas,el('span',label[role]+(measured?' ✓':'')));
      row.append(use);
      return [async()=>{
        try {
          await read(p,canvas,task,184);
          if(!task.aborted)use.disabled=false;
        } catch(e) {
          if (task.aborted) return;
          canvas.width=canvas.height=1;
          use.replaceChildren(el('span',label[role]+' !'));
          panel.append(el('p',errorText(e),'error'));
        }
      }];
    });
    void (async()=>{for (const job of jobs){if(task.aborted)return;await job();}})();
    if (!r.references.length) panel.append(el('p','Select a portrait to measure. No proportions applied yet.','subtle'));
  }
  return sync;
}
