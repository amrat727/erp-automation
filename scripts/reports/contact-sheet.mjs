// Helper: put screenshots 2x2 on one image (each at half size) so many screens can be looked at quickly.
// Usage: node scripts/reports/contact-sheet.mjs <shotsDir> <outDir> [filter regex] [perSheet=4]
import fs from 'fs'; import path from 'path';
import { chromium } from '@playwright/test';
const [dir, out, filter = 'laptop', per = '4'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const files = fs.readdirSync(dir).filter(f => f.endsWith('.png') && new RegExp(filter).test(f)).sort();
const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
for (let i = 0, n = 0; i < files.length; i += +per, n++) {
  const set = files.slice(i, i + +per);
  const cells = set.map(f => `<figure><figcaption>${f}</figcaption><img src="data:image/png;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}"></figure>`).join('');
  await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:1fr 1fr;gap:4px;background:#333}figure{margin:0;background:#fff}figcaption{font:bold 12px sans-serif;background:#ff0;padding:1px 4px}img{width:100%;display:block;max-height:420px;object-fit:cover;object-position:top}</style>${cells}`);
  await page.screenshot({ path: path.join(out, `sheet-${String(n).padStart(2, '0')}.png`), fullPage: true });
  console.log(`sheet-${String(n).padStart(2, '0')}: ${set.join(', ')}`);
}
await browser.close();
