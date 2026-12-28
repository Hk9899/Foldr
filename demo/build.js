// node demo/build.js out.html : puts the real screens and made-up orders in one file, to look at and try
import { readFileSync, writeFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('public/style.css').replace(/url\(([\w-]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(new URL('../public/' + f, import.meta.url), 'base64')})`);
const js = [...['public/rules.js', 'public/line.js', 'phone/shop.js', 'demo/server.js', 'public/main.js'].map(f => read(f).replace(/^import .*\n/gm, '').replace(/^export \{.*\n?/gm, '').replace(/^export /gm, ''))].join('\n').replaceAll('</script', '<\\/script');
writeFileSync(process.argv[2], read('public/index.html')
  .replace(/<title>.*<\/title>/, `<title>Foldr shop cash</title>\n<meta name="claude:search" content="Working demo of a phone-first shop app for a washing and ironing shop, with made-up orders. A person takes orders with picture buttons, marks them ready or collected, opens a WhatsApp message, counts the day's cash, records spending, and reads weekly and monthly reports. The next order to do hangs on a clothes line, with three main screens at the bottom. Also: laundry order book, ironing shop cash register, dry cleaner tracker.">`)
  .replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '').replace('<link rel="stylesheet" href="style.css">', () => `<style>${css}</style>`).replace('<script type="module" src="main.js"></script>', '')
  .replace(/ <div id="put">.*\n/, '').replace('<p id="ver" hidden></p>', '<p id="ver">Demo with made-up orders. What you type stays in this browser.</p>').replace('>Log out<', '>Start the demo again<')
  .replace('</body>', () => `<div hidden><div id="put"><i id="putHow"></i><button id="putB"></button></div></div>\n<script type="module">\n${js}\n</script>\n</body>`));
