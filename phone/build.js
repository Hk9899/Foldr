// node phone/build.js folder : makes the one-phone Foldr. The folder can go on any website host; there is no server and no database.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const here = f => new URL(f, import.meta.url), out = process.argv[2], put = (f, s) => writeFileSync(out + '/' + f, s);
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('Not found: ' + a); return s.replace(a, () => b); };
mkdirSync(out, { recursive: true }); cpSync(here('../public/'), out, { recursive: true });
for (const f of ['problems.js', 'shop.js', 'store.js', 'app.js']) put(f, readFileSync(here(f), 'utf8').replaceAll('../public/', './'));
let h = readFileSync(here('../public/index.html'), 'utf8');
h = swap(h, '<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'">`);
h = swap(h, 'src="main.js"', 'src="app.js"');
h = swap(h, '<button id="out">Log out</button>', '<button id="out" hidden>Log out</button>');
if (process.env.VERSION) h = swap(h, '<p id="ver" hidden></p>', `<p id="ver">Foldr version ${process.env.VERSION}</p>`);
h = swap(h, '<div id="put">', `<div id="safe"><b>Keep your records safe</b><p>All records are only in this phone. Save a backup every week. <span id="safeWhen"></span></p>
 <div class="row"><button id="safeSave">Save backup</button><button id="safeBack">Bring back a backup</button><button id="safeUndo" hidden>Undo the last backup change</button></div>
 <input type="file" id="safeFile" accept=".txt,text/plain" aria-label="Backup file" hidden>
 <div id="safeAsk" hidden><p id="safeText"></p><div class="row"><button id="safeYes">Use this backup</button><button id="safeNo">Cancel</button></div></div><p id="safeSaid" role="status"></p>
 <div id="auto" hidden><b>Automatic backup</b><p id="autoText"></p><button id="autoPick"></button></div></div>
 <div class="card" id="lockCard" hidden><button id="lock" role="switch">Lock Foldr <i></i></button><p>Foldr asks for this phone's fingerprint or PIN when you open it.</p><p id="lockSaid" class="err" role="status"></p></div>
 <div class="card" id="help"><b>Something not working?</b><p id="helpText"></p><div class="row"><a id="helpSend" target="_blank" rel="noopener">Send a report on WhatsApp</a></div></div>
 <div id="put">`);
put('index.html', h);
put('manifest.webmanifest', swap(swap(readFileSync(here('../public/manifest.webmanifest'), 'utf8'), '"id":"/",', ''), '"start_url":"/"', '"start_url":"./"'));
const files = readdirSync(out).filter(f => f != 'sw.js').sort(), hash = createHash('sha256'); for (const f of files) hash.update(f).update(readFileSync(out + '/' + f));
put('sw.js', swap(swap(readFileSync(here('sw.js'), 'utf8'), 'VERSION', hash.digest('hex').slice(0, 12)), 'FILES = []', 'FILES = ' + JSON.stringify(['./', ...files.filter(f => f != 'index.html')])));
