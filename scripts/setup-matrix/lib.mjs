// WRITE helper for the 27 Dec setup-combination matrix on DMC (user on the voice call: "Now start this testing" - realistic hotel, contract, allotment, agent market changes).
// Works through the ERP SCREENS like a user. Every saved record is noted in reports/Setup-Matrix-Validation/records.json.
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';
export const DIR = 'reports/Setup-Matrix-Validation';
export const REC = process.env.REC_FILE || `${DIR}/records.json`;
export const rec = e => { const b = fs.existsSync(REC) ? JSON.parse(fs.readFileSync(REC, 'utf8')) : []; b.push({ ...e, at: new Date().toISOString() }); fs.writeFileSync(REC, JSON.stringify(b, null, 1)); };
export const shot = (page, n, full = true) => page.screenshot({ path: `${DIR}/shots/${n}.png`, fullPage: full, timeout: 60000 }).catch(() => {});
export const clean = s => (s || '').replace(/[\u200b]/g, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
export async function session({ allowWrites = true } = {}) {
  const log = []; const o = await open({ allowWrites, log }); o.page.setDefaultTimeout(45000);
  const api = [];
  o.page.on('response', async r => { const m = r.request().method();
    if (/apiproxy\.|pilottest/.test(r.url()) && m !== 'GET' && !/negotiate|\/auth\/|ai\/history/.test(r.url()))
      api.push({ m, url: r.url().replace(/^https:\/\/[^/]+(\/pilot)?/, ''), status: r.status(), req: (r.request().postData() || '').slice(0, 1500), res: (await r.text().catch(() => '')).slice(0, 1500) }); });
  return { ...o, log, api };
}
export async function typeDate(page, input, d) {
  await input.click(); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace');
  await input.pressSequentially(d, { delay: 60 }); await page.waitForTimeout(400); await page.keyboard.press('Tab'); await page.waitForTimeout(300);
  const v = await input.inputValue(); if (v !== d) throw Error(`date typed "${d}" but field shows "${v}"`);
}
/** type into an autocomplete and pick the first option matching optRe */
export async function pick(page, input, q, optRe) {
  await input.click(); if (q) { await input.fill(''); await input.pressSequentially(q, { delay: 50 }); } await page.waitForTimeout(2500);
  const opts = page.getByRole('option'); if (!(await opts.count())) { await input.press('ArrowDown'); await page.waitForTimeout(2000); }
  const o = opts.filter({ hasText: optRe ?? q }).first();
  if (!(await o.count())) throw Error(`no option ${optRe ?? q}; have: ${(await opts.allInnerTexts()).slice(0, 15).join(' / ')}`);
  await o.click(); await page.waitForTimeout(500);
}
export async function toast(page) { await page.waitForTimeout(1200); return clean(await page.locator('[role=status],[role=alert],.MuiAlert-message,.MuiSnackbar-root').allInnerTexts().then(a => a.join(' | ')).catch(() => '')); }
