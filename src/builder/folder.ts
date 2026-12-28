import { catalog, CATALOG_BYTES, type Catalog, type Picture } from './catalog.ts';
import type { Point } from '../identity/reference.ts';

export type Library = { index:Catalog; image:(pic:Picture)=>Promise<Blob>; example?:(pic:Picture)=>Point[] };
export type Directory = { file:(name:string)=>Promise<File>; child:(name:string)=>Promise<Directory> };

const modern=(d:FileSystemDirectoryHandle):Directory=>({
  file:async name=>(await d.getFileHandle(name)).getFile(),
  child:async name=>modern(await d.getDirectoryHandle(name)),
});
export const canChoose=()=> 'showDirectoryPicker' in window;
export async function choose() {
  const api=window as Window & {showDirectoryPicker?:(opts:{mode:'read'})=>Promise<FileSystemDirectoryHandle>};
  if (!api.showDirectoryPicker) throw Error('Drop the Builder data folder here or open Studio in Chrome.');
  return modern(await api.showDirectoryPicker({mode:'read'}));
}
export function dropped(item?:DataTransferItem) {
  const entry=item?.webkitGetAsEntry?.();
  if (!entry?.isDirectory) throw Error('Drop the Builder data folder here.');
  const folder=(d:FileSystemDirectoryEntry):Directory=>({
    file:name=>new Promise<File>((ok,no)=>d.getFile(name,{},f=>(f as FileSystemFileEntry).file(ok,no),no)),
    child:name=>new Promise<Directory>((ok,no)=>d.getDirectory(name,{},child=>ok(folder(child as FileSystemDirectoryEntry)),no)),
  });
  return folder(entry as FileSystemDirectoryEntry);
}

async function* chunks(file:File,signal:AbortSignal) {
  if (file.size>CATALOG_BYTES) throw Error('Choose a Builder store up to 768 MiB.');
  const size=1024*1024;
  for (let i=0;i<file.size;i+=size) {
    signal.throwIfAborted();
    yield new Uint8Array(await file.slice(i,i+size).arrayBuffer());
  }
}
export async function openLibrary(dir:Directory,signal:AbortSignal,progress?:(percent:number)=>void):Promise<Library> {
  // Look up precise paths. Never enumerate a library or ask for write access.
  let data=dir;
  let store:File;
  try { store=await data.file('avatar-store.json'); }
  catch {
    try { data=await dir.child('data'); store=await data.file('avatar-store.json'); }
    catch { throw Error('Choose the Avatar Builder folder or its data folder with avatar-store.json.'); }
  }
  const media=await data.child('media').catch(()=>{throw Error('The media folder is missing. Choose Builder’s data folder.');});
  const index=await catalog(chunks(store,signal),signal,n=>progress?.(Math.round(n/store.size*100)));
  signal.throwIfAborted();
  return {index,image:pic=>media.file(pic.file)};
}
