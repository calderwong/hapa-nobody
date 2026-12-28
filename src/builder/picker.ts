import { el, button, modal, errorText } from '../studio/ui.ts';
import { source } from '../studio/image.ts';
import { choose, canChoose, dropped, openLibrary, type Directory, type Library } from './folder.ts';
import { label, ordered, readPicks, ROLES, type Pick, type Picks, type Role } from './picks.ts';
import type { Avatar, Picture } from './catalog.ts';

export function picker(library:Library|undefined,previous:Picks|undefined,example:()=>Library,
  connect:(lib:Library|undefined)=>void,start:(card:Avatar,picks:Picks)=>void) {
  const {content,close,signal}=modal('From Avatar Builder','builder');
  const intro=el('div',undefined,'builder-intro'), main=el('div');
  const status=el('p','','subtle'), warning=el('p','','error');
  status.setAttribute('role','status'); warning.setAttribute('role','alert');
  const controls=el('div',undefined,'builder-bar'), grid=el('div',undefined,'builder-grid');
  const summary=el('div',undefined,'builder-selected');
  const pages=el('div',undefined,'builder-bar'), note=el('p','','subtle');
  const search=el('input'); search.type='search'; search.setAttribute('aria-label','Search by name or ID');
  const back=button('All Avatars',()=>show(undefined));
  const leave=button('Disconnect',()=>set(undefined),'text');
  const startButton=button('Start study',begin,'primary');
  startButton.id='builder-start';
  const browse=button('Choose data folder',()=>void read(choose()),'primary');
  browse.id='builder-browse';
  browse.hidden=!canChoose();
  const trial=button('Try sample cast',()=>set(example())); trial.id='builder-sample';
  const drop=el('div',undefined,'builder-drop');
  const line=el('div',undefined,'actions'); line.append(browse,trial);
  drop.append(el('h2','Drop the data folder here'),el('p','Use the data folder inside hapa-avatar-builder. Studio reads avatar-store.json and opens individual pictures in media as needed.'),line);
  const hint=el('p','Read only · No upload. Close the page or disconnect to release the folder. Select only pictures you have permission to use.','subtle');
  intro.append(drop,hint);
  controls.append(back,search,leave);
  main.append(controls,note,summary,grid,pages);
  content.append(intro,status,warning,main);
  let page=0, card:Avatar|undefined, work=new AbortController();
  let selected:Pick[]=[];
  signal.addEventListener('abort',()=>work.abort());
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over');};
  drop.ondragleave=()=>drop.classList.remove('over');
  drop.ondrop=e=>{
    e.preventDefault();drop.classList.remove('over');
    if (trial.disabled) return;
    try { void read(Promise.resolve(dropped(e.dataTransfer?.items[0]))); }
    catch(e) { warning.textContent=errorText(e); }
  };
  async function read(folder:Promise<Directory>) {
    warning.textContent=''; browse.disabled=trial.disabled=true;
    try {
      const data=await openLibrary(await folder,signal,n=>status.textContent='Reading Avatar index · '+n+'%');
      if (!signal.aborted) set(data);
    } catch(e) {
      if (!signal.aborted) {status.textContent='';warning.textContent=e instanceof DOMException&&e.name==='AbortError'?'':errorText(e);}
    } finally { browse.disabled=trial.disabled=false; }
  }
  function set(data?:Library) {
    work.abort();
    library=data;connect(data);
    intro.hidden=!!data; main.hidden=!data;
    status.textContent=warning.textContent='';
    if (!data) {card=undefined;selected=[];grid.replaceChildren();summary.replaceChildren();return;}
    const {avatars,images,assets,excluded,invalidAvatars}=data.index;
    status.textContent=(data.example?'Sample cast · ':'')+avatars.length+' Avatars · '+images+' local pictures of '+assets+' assets · '+excluded+' unsupported assets · '+invalidAvatars+' invalid Avatar IDs';
    show(previous&&avatars.find(a=>a.id===previous.avatarId));
  }
  function show(next?:Avatar) {
    page=0;card=next; search.value='';back.hidden=!card;
    selected=next&&previous?.avatarId===next.id?previous.pictures.slice():[];
    search.placeholder=card?'Find a picture…':'Find an Avatar…';
    note.textContent=card?card.name+' · '+card.images.length+' pictures · '+card.ignored+' unsupported. Choose a front, then add a side or detail if useful.':'Choose an Avatar by name or face. These are candidate pictures. Check the view before you measure.';
    render();
  }
  search.oninput=()=>{page=0;render();};
  function refresh() {
    summary.replaceChildren(); summary.hidden=!card;
    if (!card) return;
    for (const role of ROLES) {
      const pick=selected.find(s=>s.role===role);
      const photo=card.images.find(p=>p.id===pick?.assetId);
      const tag=button(label[role]+' · '+(pick?(photo?.name??'Missing')+' ×':role==='front'?'Choose':'Optional'),()=>{
        selected=selected.filter(p=>p.role!==role);refresh();
      });
      tag.title=pick?'Remove '+label[role]+' · '+pick.assetId+' · '+pick.sha256:'';
      tag.disabled=!pick;summary.append(tag);
    }
    startButton.disabled=!selected.some(p=>p.role==='front');
    startButton.textContent=previous?.avatarId===card.id?'Update study':'Start study';
    summary.append(startButton);
    for (const b of grid.querySelectorAll<HTMLButtonElement>('[data-role]')) {
      const pick=selected.find(p=>p.assetId===b.dataset.pic);
      b.setAttribute('aria-pressed',String(pick?.role===b.dataset.role));
    }
  }
  function toggle(photo:Picture,role:Role,sha256:string) {
    warning.textContent='';
    const entry=selected.find(p=>p.assetId===photo.id);
    if (selected.some(p=>p.sha256===sha256&&p.role!==role&&p.assetId!==photo.id)) {
      warning.textContent='That picture is already in use under another ID.';return;
    }
    selected=selected.filter(p=>p.assetId!==photo.id&&p.role!==role);
    if (entry?.role!==role||entry.sha256!==sha256) selected.push({assetId:photo.id,role,sha256});
    refresh();
  }
  function render() {
    work.abort();work=new AbortController();const task=work.signal;
    const lib=library!;
    warning.textContent='';
    const q=search.value.trim().toLowerCase();
    const items:(Avatar|Picture)[]=card?ordered(card):lib.index.avatars;
    const matches=items.filter(v=>(v.name+' '+v.id+('tag' in v?' '+v.tag:'')).toLowerCase().includes(q));
    const size=8, first=page*size, visible=matches.slice(first,first+size);
    const prev=button('Previous',()=>{page--;render();}), next=button('Next',()=>{page++;render();});
    prev.disabled=!page; next.disabled=first+size>=matches.length;
    pages.replaceChildren(prev,el('span',matches.length?(first+1)+'–'+(first+visible.length)+' of '+matches.length:'No matches','subtle'),next);
    grid.replaceChildren();
    const jobs=visible.map(v=>{
      const avatar='images' in v?v:undefined;
      const pic='images' in v?ordered(v)[0]:v;
      const box=el('div',undefined,'builder-item'), canvas=el('canvas');
      canvas.width=160;canvas.height=170;canvas.setAttribute('aria-label',v.name);
      const name=el('strong',v.name), small=el('span',avatar?avatar.images.length+' pictures':pic.tag||'Picture','subtle');
      const face=button('',()=>{if (avatar) show(avatar);},'builder-photo');
      face.disabled=!avatar||!pic;
      face.title=v.name+' · '+v.id;
      face.append(canvas,name,small);box.append(face);
      const choices=el('div',undefined,'builder-choices');
      if (!avatar) box.append(choices);
      else if (!pic) small.textContent='No local picture';
      grid.append(box);
      return async()=>{
        if (!pic||task.aborted) return;
        try {
          const digest=await source(await lib.image(pic),canvas,task,240);
          if (!digest||task.aborted) return;
          if (avatar) return;
          const bound=selected.find(p=>p.assetId===pic.id);
          if (bound&&bound.sha256!==digest) small.textContent='Changed · select again';
          face.title+=' · '+digest;
          face.disabled=false;
          face.onclick=()=>toggle(pic,ROLES.find(role=>!selected.some(p=>p.role===role))??'front',digest);
          for (const role of ROLES) {
            const use=button(label[role],()=>toggle(pic,role,digest));
            use.dataset.pic=pic.id;use.dataset.role=role;
            use.setAttribute('aria-pressed',String(bound?.role===role&&bound.sha256===digest));
            choices.append(use);
          }
        } catch(e) { if (!task.aborted) small.textContent=errorText(e).slice(0,92)||'Preview unavailable'; }
      };
    });
    refresh();
    void (async()=>{for (const job of jobs){if(task.aborted)return;await job();}})();
  }
  function begin() {
    if (!card) return;
    try {
      const picks=readPicks({owner:'hapa-avatar-builder',avatarId:card.id,pictures:selected});
      start(card,picks); close();
    } catch(e) {warning.textContent=errorText(e);}
  }
  set(library);
  if (library) search.focus();else (canChoose()?browse:trial).focus();
}
