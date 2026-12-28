import { lstatSync, realpathSync, openSync, closeSync, constants, readSync, fstatSync, mkdirSync,
  writeFileSync, linkSync, unlinkSync, readdirSync, createReadStream } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join, basename, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalog, CATALOG_BYTES, mediaName } from '../../src/builder/catalog.ts';
import { MAX_BYTES as IMAGE_BYTES } from '../../src/studio/image.ts';

export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const json=value=>JSON.stringify(value,null,2)+'\n';
const inside=(file,base)=>file===base||file.startsWith(base+sep);
const root=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
const BUDGET=72*1024*1024;
const flags=constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK;
function regular(path,limit) {
  const file=lstatSync(path,{throwIfNoEntry:false});
  if (!file?.isFile()||file.size>limit) throw Error('File missing, linked, unsupported or too large.');
  return file;
}
export function read(path,limit) {
  regular(path,limit);
  const fd=openSync(path,flags);
  try {
    const file=fstatSync(fd);
    if (!file.isFile()||file.size>limit) throw Error('Invalid input file.');
    const data=Buffer.alloc(file.size);
    let n=0;
    while (n<data.length) {
      const length=readSync(fd,data,n,data.length-n);
      if (!length) throw Error('File changed while reading.');
      n+=length;
    }
    const check=fstatSync(fd);
    if (file.size!==check.size||file.mtimeMs!==check.mtimeMs) throw Error('File changed while reading.');
    return data;
  } finally { closeSync(fd); }
}
export async function library(path=join(homedir(),'Desktop','hapa-avatar-builder','data')) {
  const selected=realpathSync(path);
  const data=lstatSync(join(selected,'avatar-store.json'),{throwIfNoEntry:false})?selected:join(selected,'data');
  if (!lstatSync(data).isDirectory()) throw Error('Select the Builder data directory.');
  const store=join(data,'avatar-store.json'), media=join(data,'media');
  const before=regular(store,CATALOG_BYTES);
  const index=await catalog(createReadStream(store,{flags,highWaterMark:1024*1024}));
  const after=regular(store,CATALOG_BYTES);
  if (after.ino!==before.ino||after.size!==before.size||after.mtimeMs!==before.mtimeMs)
    throw Error('Builder changed while indexing. Retry after saving.');
  return {
    index, data,
    picture(pic) {
      if (!lstatSync(media,{throwIfNoEntry:false})?.isDirectory()||mediaName('/media/'+encodeURIComponent(pic.file))!==pic.file)
        throw Error('Unsupported media location.');
      const bytes=read(join(media,pic.file),IMAGE_BYTES);
      return {bytes,digest:sha(bytes)};
    },
  };
}
export function destination(path,data,resume) {
  const target=resolve(path);
  const directory=join(realpathSync(dirname(target)),basename(target));
  if (inside(directory,root)||(data&&inside(directory,basename(data)==='data'&&
      lstatSync(join(dirname(data),'package.json'),{throwIfNoEntry:false})?dirname(data):data)))
    throw Error('Write to a local studies folder outside both repositories and the source library.');
  if (!resume) mkdirSync(directory,{mode:0o700});
  if (!lstatSync(directory).isDirectory()||realpathSync(directory)!==directory)
    throw Error('Output must be a real directory.');
  let used=0;
  for (const name of readdirSync(directory)) {
    used+=regular(join(directory,name),BUDGET).size;
    if (used>BUDGET) throw Error('Batch output exceeds 72 MiB.');
  }
  const locate=name=>{
    if (!/^[a-z0-9][a-z0-9.\-]{0,110}$/.test(name)) throw Error('Unexpected output filename.');
    return join(directory,name);
  };
  function get(name,limit=1024*1024) {
    const file=locate(name);
    return lstatSync(file,{throwIfNoEntry:false})?read(file,limit):undefined;
  }
  function put(name,bytes) {
    const file=locate(name), data=Buffer.from(bytes);
    const previous=get(name,data.length);
    if (previous) {
      if (!previous.equals(data)) throw Error('Different '+name+' already exists. Use a new folder.');
      return;
    }
    if (used+data.length>BUDGET) throw Error('Batch output would exceed 72 MiB.');
    const temp=join(directory,'.part-'+randomUUID());
    // Atomic, no replacement. An interruption leaves completed records intact.
    const fd=openSync(temp,'wx',0o600);
    try {
      writeFileSync(fd,data);
      linkSync(temp,file);
      used+=data.length;
    } finally { closeSync(fd);unlinkSync(temp); }
  }
  return {get,put,directory,bytes:()=>used};
}
