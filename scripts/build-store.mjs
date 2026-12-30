// Builds the Chrome Web Store copy of Keep Rolling into dist/store/ and zips it.
// The store build leaves out the `debugger` permission, so YouTube ad Skip and the
// "Continue watching?" answer switch themselves off (see KR.canTrustedClick). It also leaves out
// volume boost and the floating player, which don't fit the store's single-purpose rule.
// The GitHub release keeps the full feature set.
//
//   node scripts/build-store.mjs
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const out = join(root, 'dist', 'store');
const FILES = ['background.js', 'content', 'popup', 'icons'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of FILES) cpSync(join(root, f), join(out, f), { recursive: true });

const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
manifest.permissions = ['storage'];
delete manifest.optional_permissions;
delete manifest.commands['float-video'];
const LEFT_OUT = ['content/sound.js', 'content/media.js', 'content/float.js'];
for (const f of LEFT_OUT) rmSync(join(out, f));
for (const script of manifest.content_scripts) script.js = script.js.filter((f) => !LEFT_OUT.includes(f));
const popup = join(out, 'popup', 'popup.html');
const html = readFileSync(popup, 'utf8');
const lean = html.replace(/ *<script src="\.\.\/content\/sound\.js"><\/script>\r?\n/, '');
if (lean === html) throw new Error('popup.html no longer loads sound.js: update this script');
writeFileSync(popup, lean);
manifest.description =
  'Hands-free Shorts and Reels: moves to the next YouTube Short, Instagram Reel or Facebook Reel when one ends.';
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

const zip = join(root, 'dist', `keep-rolling-v${manifest.version}-store.zip`);
rmSync(zip, { force: true });
// Python's zipfile writes forward-slash paths on every OS, which the store expects.
execFileSync('python', ['-c',
  'import sys,os,zipfile\n' +
  'src,dst=sys.argv[1],sys.argv[2]\n' +
  'z=zipfile.ZipFile(dst,"w",zipfile.ZIP_DEFLATED)\n' +
  'for d,_,fs in os.walk(src):\n' +
  '  for f in sorted(fs):\n' +
  '    p=os.path.join(d,f); z.write(p,os.path.relpath(p,src).replace(os.sep,"/"))\n' +
  'z.close()', out, zip]);
console.log(`store build: ${out}\nzip: ${zip}\npermissions: ${JSON.stringify(manifest.permissions)}`);
