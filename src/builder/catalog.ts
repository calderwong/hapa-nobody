// A Builder store can be hundreds of megabytes, mostly unrelated records.
// Project only direct Avatar and image attributes in one pass. No media
// bytes, nested histories, notes, embedded URIs or paths enter the result.
export const CATALOG_BYTES = 768*1024*1024;
export type Picture = { id:string; name:string; file:string; tag:string; family:string };
export type Avatar = {id:string;name:string;images:Picture[]; assets:number; ignored:number};
export type Catalog = {avatars:Avatar[]; assets:number; images:number; excluded:number; invalidAvatars:number};
const clean = (v:string | undefined,limit:number)=> v && v.length<=limit && !/[\u0000-\u001f\u007f]/.test(v) ? v.trim() : '';
export const validId = (v:unknown):v is string=> typeof v==='string' && v.length>0 && v.length<=384 &&
  v.trim()===v && !/[\\/\u0000-\u001f\u007f]/.test(v) && v!=='.' && v!=='..';

export function mediaName(uri:string) {
  if (!uri.startsWith('/media/')) return;
  let name:string;
  try { name=decodeURIComponent(uri.slice(7)); } catch { return; }
  if (name.length>255 || /^[. ]/.test(name) || /[\\/:?#%\u0000-\u001f\u007f]/.test(name) ||
      !/\.(png|webp|jpe?g)$/i.test(name)) return;
  return name;
}

type Role = 'root'|'avatars'|'avatar'|'assets'|'asset'|'meta'|'other';
type Scope = { kind:'{'|'['; role:Role; key:string; phase:'key'|'colon'|'value'|'end'; empty:boolean };
type Fields = Record<string,string>;
const need = new Set(['schemaVersion','primaryName','name','id','uri','type','requirementId','parentAssetId','sourceAssetId','sourceVideoAssetId','sha256']);
function fail():never { throw Error('Choose a complete Hapa Avatar Builder data folder with avatar-store.json.'); }

export async function catalog(chunks:AsyncIterable<Uint8Array>,signal?:AbortSignal,progress?:(n:number)=>void):Promise<Catalog> {
  const output:Catalog={avatars:[],assets:0,images:0,excluded:0,invalidAvatars:0};
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const stack:Scope[]=[];
  const seen=new Set<string>();
  let current:Scope|undefined, avatar:Fields={}, asset:Fields={}, meta:Fields={};
  let images:Picture[]=[], raw=0, version='', complete=false, found=false;
  let bytes=0, records=0, saved=0;
  function begin(kind:'{'|'[') {
    const path=current?.role, key=current?.key;
    let role:Role='other';
    if (!current) {
      if (complete || kind!=='{') fail();
      role='root';
    } else if (current.phase!=='value') fail();
    else if (path==='root' && key==='avatars') {
      if (kind!=='[' || found) fail();
      found=true; role='avatars';
    } else if (path==='avatars') {
      if (kind!=='{') fail();
      role='avatar'; avatar={}; images=[]; raw=0;
    } else if (path==='avatar' && key==='assets') {
      if (kind!=='[') fail();
      role='assets';
    } else if (path==='assets') {
      if (kind!=='{') fail();
      role='asset'; asset={};meta={};
    } else if (path==='asset' && key==='metadata' && kind==='{') role='meta';
    if (stack.length>=160) fail();
    if (current) current.phase='end';
    current={role,kind,phase:kind==='{'?'key':'value',key:'',empty:true};
    stack.push(current);
  }
  function close(tag:string) {
    if (!current || current.kind!==(tag==='}'?'{':'[') ||
        current.phase!=='end' && !(current.empty && (current.phase==='key' || current.kind==='['))) fail();
    if (current.role==='asset') {
      if (++output.assets>150000) throw Error('This store exceeds the 150,000 asset limit.');
      raw++;
      const file=mediaName(asset.uri??'');
      if (asset.type==='image' && validId(asset.id) && file) {
        const name=clean(asset.name,144) || 'Picture '+raw;
        const tag=clean(asset.requirementId,96);
        const family=clean(meta.sha256,64) || clean(asset.parentAssetId||meta.sourceAssetId||meta.sourceVideoAssetId,384) || file;
        saved+=file.length+asset.id.length+name.length+tag.length+family.length;
        if (saved>16000000 || images.length>=12000) throw Error('Image index exceeds the local preview budget.');
        images.push({id:asset.id,name,file,tag,family});
      }
    } else if (current.role==='avatar') {
      if (++records>5000) throw Error('This store exceeds the 5,000 Avatar limit.');
      if (!validId(avatar.id)) output.invalidAvatars++;
      else {
        if (seen.has(avatar.id)) throw Error('A duplicate Avatar ID needs attention in Builder.');
        seen.add(avatar.id);
        const ids=new Set<string>();
        for (const a of images) {
          if (ids.has(a.id)) throw Error('Two images on the same card have one ID. Select a consistent store.');
          ids.add(a.id);
        }
        output.avatars.push({id:avatar.id,name:clean(avatar.primaryName,120)||clean(avatar.name,120)||avatar.id,
          images,assets:raw,ignored:raw-images.length});
        output.images+=images.length;
      }
    }
    stack.pop(); current=stack.at(-1);
    if (!current) complete=true;
  }
  function string(s:string) {
    const c=current;
    if (!c) fail();
    if (c.phase==='key') { c.key=s; c.phase='colon'; c.empty=false; return; }
    if (c.phase!=='value'|| c.role==='avatars' || c.role==='assets') fail();
    if (need.has(c.key)) {
      if (c.role==='root'&&c.key==='schemaVersion') version=s;
      if (c.role==='avatar') avatar[c.key]=s;
      if (c.role==='asset') asset[c.key]=s;
      if (c.role==='meta') meta[c.key]=s;
    }
    c.phase='end';
  }
  // The tokenizer keeps only short string tokens spanning chunk boundaries.
  // Long base64 fields are scanned and dropped. Only known keys are retained.
  let quoted=false,escaped=false,oversize=false,token='',literal='';
  function scan(s:string) {
    for(let i=0;i<s.length;i++){
      const ch=s[i];
      if (quoted) {
        if (ch==='"'&&!escaped) {
          quoted=false;
          string(oversize?'':JSON.parse('"'+token+'"'));
          token='';oversize=false;
        } else {
          if (!oversize) { if(token.length>=2048)oversize=true; else token+=ch; }
          escaped=ch==='\\'&&!escaped;
        }
        continue;
      }
      if (literal) {
        if (/[0-9eE+\-.a-z]/.test(ch)) { if (literal.length>=80) fail(); literal+=ch; continue; }
        JSON.parse(literal); literal='';
        if (!current || current.phase!=='value' || current.role==='avatars' || current.role==='assets') fail();
        current.phase='end';
      }
      if(ch===' '||ch==='\t'||ch==='\r'||ch==='\n') continue;
      if(ch==='"') quoted=true;
      else if(ch==='{' || ch==='[') begin(ch);
      else if(ch==='}' || ch===']') close(ch);
      else if(ch===':' && current?.phase==='colon') current.phase='value';
      else if(ch===',' && current?.phase==='end') {
        current.phase=current.kind==='['?'value':'key'; current.empty=false; current.key='';
      } else if (/[-0-9ntf]/.test(ch)) literal=ch;
      else fail();
    }
  }
  for await (const buf of chunks) {
    signal?.throwIfAborted();
    bytes+=buf.length;
    if (bytes>CATALOG_BYTES) throw Error('This Builder store exceeds 768 MiB.');
    scan(decoder.decode(buf,{stream:true}));
    progress?.(bytes);
  }
  scan(decoder.decode());
  if (!complete || stack.length || quoted || literal || !found || version!=='hapa.avatar-store.v1') fail();
  output.excluded=output.assets-output.images;
  return output;
}
