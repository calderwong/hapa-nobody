import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { dimensions } from '../../src/studio/image.ts';

const source=fileURLToPath(new URL('./landmarks.m',import.meta.url));
const env={PATH:'/usr/bin:/bin',HOME:homedir(),TMPDIR:tmpdir()};

// Compile once into a fresh private temporary directory. Never load programs
// from the input, export or working directory. The child sees bytes on stdin.
export function localVision() {
  const compiler=['/Library/Developer/CommandLineTools/usr/bin/clang',
    '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang'].find(p=>existsSync(p));
  if (process.platform!=='darwin'||!compiler)
    throw Error('Local Builder batch fitting needs macOS and Apple command line tools. Manual fits work in Studio.');
  const sdk=compiler.startsWith('/Library/')?'/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk':
    '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk';
  const dir=mkdtempSync(join(tmpdir(),'nobody-vision-')),bin=join(dir,'observe');
  function close() {
    if (existsSync(bin)) unlinkSync(bin);
    rmdirSync(dir);
  }
  const compilerRun=spawnSync(compiler,['-isysroot',sdk,'-O1','-fobjc-arc','-fno-modules',
    '-framework','Vision','-framework','Foundation','-framework','CoreGraphics','-framework','ImageIO',source,'-o',bin],
    {env,timeout:45000,maxBuffer:1024*1024,killSignal:'SIGKILL'});
  if (compilerRun.status!==0) {
    close(); throw Error('Local Apple Vision helper did not compile. Check command line tools and the macOS SDK.');
  }
  return {close,observe(bytes,front=true) {
    dimensions(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
    const run=spawnSync(bin,[front?'front':'preview'],{env,input:bytes,timeout:20000,killSignal:'SIGKILL',maxBuffer:2700000});
    if (run.error||run.signal||run.status===7) throw Object.assign(Error('Apple Vision is unavailable or timed out. Resume in a local macOS terminal.'),{fatal:true});
    if (run.status!==0) throw Error('Image could not be decoded.');
    const i=run.stdout.indexOf(10);
    if (i<1||i>65536) throw Error('No image dimensions returned.');
    const meta=JSON.parse(run.stdout.subarray(0,i).toString());
    const data=run.stdout.subarray(i+1), {width,height}=meta;
    if (!(width>0&&width<=800&&height>0&&height<=800&&width*height*4===data.length))
      throw Error('Invalid preview dimensions.');
    return {...meta,data};
  }};
}
