// Makes every icon of TiJarvis from studio/logo/app-icon.svg: the program, the
// installers and the one near the clock. Needs Playwright.   node studio/icons.mjs
import fs from 'fs'; import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
const at = (p) => new URL(p, import.meta.url), logo = fs.readFileSync(at('logo/app-icon.svg'), 'utf8'), out = (n, d) => fs.writeFileSync(at('../app/assets/' + n), d);
// Small icons get a bigger mark on their tile, otherwise the J is only a few dots wide.
const big = logo.replace(/translate\([^)]*\) scale\([^)]*\)/, 'translate(4.48 3.2) scale(.48)').replace('rx="12"', 'rx="13"');
const look = { '': big, '-live': big.replace('#101923', '#1493D6').replace('#38BDF8', '#FFFFFF'), '-deaf': big.replace('#FFFFFF', '#7D8894').replace('#38BDF8', '#4C5763') };
const b = await chromium.launch(), p = await b.newPage();
const draw = async (svg, n) => { await p.setViewportSize({ width: n, height: n }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${svg}`); return p.screenshot({ omitBackground: true }); };
out('icon.png', await draw(logo, 512));
for (const [k, svg] of Object.entries(look)) { out(`tray${k}.png`, await draw(svg, 32)); out(`tray${k}@2x.png`, await draw(svg, 64)); }
const sizes = [16, 24, 32, 48, 64, 128, 256], pics = []; for (const n of sizes) pics.push(await draw(n < 48 ? big : logo, n));
const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4); let pos = head.length;
pics.forEach((d, i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = sizes[i] % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(d.length, o + 8); head.writeUInt32LE(pos, o + 12); pos += d.length; });
out('icon.ico', Buffer.concat([head, ...pics])); await b.close(); console.log('icons made');
