// read-only: save all ERP JS bundles loaded on the agent pages to scratch/bundles.txt for grepping enum labels
import fs from 'fs';
import { open } from '../scripts/lib/probe-lib.mjs';
const { browser, page } = await open({});
const urls = new Set(); page.on('response', r => { if (/\.js(\?|$)/.test(r.url())) urls.add(r.url()); });
for (const p of ['/agents', '/agents/new', '/suppliers/398']) { await page.goto(p); await page.waitForTimeout(8000); }
let all = ''; for (const u of urls) all += '\n//FILE ' + u + '\n' + await (await fetch(u)).text();
fs.writeFileSync('scratch/bundles.txt', all); console.log('files', urls.size, 'chars', all.length); await browser.close();
