// 7 Dec 2026: quote / complete / reject a QA amendment request in the ERP (Amendment Requests screen).
// Refuses anything not on a "QA Lead Auto" reservation of "QA Auto B2B Agent". Without --write every save is blocked.
//   node scripts/probes/res7dec-amdquote.mjs 21 quote [amount] [--write]     | complete | reject
import { open } from '../lib/probe-lib.mjs';
const [ID, ACTION = 'quote', AMOUNT = '50'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const WRITE = process.argv.includes('--write');
const log = []; const { browser, page } = await open({ log, allowWrites: WRITE });
await page.setViewportSize({ width: 1500, height: 950 });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
page.on('response', async r => { const q = r.request(); if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(q.method()) && r.url().includes('/pilot/')) console.log('CALL', r.status(), q.method(), r.url().split('/pilot')[1], (q.postData() || '').slice(0, 500), '=>', (await r.text().catch(() => '')).slice(0, 600)); });
await page.goto('/amendments'); await page.waitForTimeout(8000);
const amd = JSON.parse(await (await page.request.fetch(base + `/reservation-amendments/${ID}`, { headers: { authorization: auth } })).text());
// GUARD_RES / GUARD_AGENT (10 Dec, DMC): the approved realistic booking instead of the QA one
const GR = process.env.GUARD_RES ? new RegExp(process.env.GUARD_RES) : /^QA Lead Auto /, GA = process.env.GUARD_AGENT || 'QA Auto B2B Agent';
if (!GR.test(amd.reservationName) || amd.agentName !== GA) { console.log('NOT a QA amendment, stop', amd.reservationName, amd.agentName); process.exit(1); }
console.log('BEFORE', amd.status, 'canQuote', amd.canQuote, 'canComplete', amd.canComplete, 'canReject', amd.canReject, JSON.stringify(amd.quote));
const card = page.locator('main div').filter({ hasText: `AMD-${ID}` }).filter({ has: page.getByRole('button') }).last();
await page.getByText(`AMD-${ID}`, { exact: true }).first().scrollIntoViewIfNeeded().catch(() => {});
const btnName = { quote: /^Quote$/, complete: /^(Complete|Mark Complete|Mark as Complete)/, reject: /^Reject$/ }[ACTION];
const cards = page.locator('main').locator('div').filter({ hasText: new RegExp(`^AMD-${ID}\b`) });
const all = page.locator('button').filter({ hasText: btnName });
const idx = await all.evaluateAll((els, id) => els.findIndex(e => ((e.closest('[class*=Card], [class*=Paper], li, article')?.innerText || '').trim().split(/\s/)[0]) === 'AMD-' + id), ID);
console.log('button index', idx); if (idx < 0) { console.log('no', ACTION, 'button for AMD-' + ID); await browser.close(); process.exit(1); }
const btn = all.nth(idx);
console.log('button visible', await btn.isVisible().catch(() => false));
await btn.click({ timeout: 20000 }); await page.waitForTimeout(3000);
const dlg = page.locator('[role=dialog]:visible').last();
console.log('DIALOG', (await dlg.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 2000));
console.log('FIELDS', JSON.stringify(await dlg.locator('input:visible, textarea:visible, [role=combobox]:visible').evaluateAll(els => els.map(e => `${e.tagName}:${e.type || e.getAttribute('role')}:${e.getAttribute('name') || ''}:${(e.labels?.[0]?.innerText || e.getAttribute('aria-label') || e.placeholder || '').trim()}=${e.value ?? ''}`))));
await page.screenshot({ path: `screenshots/res7dec/amd-${ID}-${ACTION}-dialog.png` });
if (ACTION === 'quote') {
  const amt = dlg.locator('input[type=number], input[inputmode=decimal], input[name*=mount i]').first();
  const nums = dlg.locator('input[type=number]'); await nums.nth(0).fill(AMOUNT); if (await nums.count() > 1) await nums.nth(1).fill(String(Math.round(Number(AMOUNT) * 0.6)));
  const note = dlg.locator('textarea').first(); if (await note.isVisible().catch(() => false)) await note.fill(process.env.NOTE || `QA Auto quote AED ${AMOUNT} (automation test)`);
} else if (ACTION !== 'quote') { const note = dlg.locator('textarea, input[type=text]').first(); if (await note.isVisible().catch(() => false)) await note.fill(process.env.NOTE || `QA Auto ${ACTION} (automation test)`); }
console.log('FILLED', (await dlg.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 1200));
await page.screenshot({ path: `screenshots/res7dec/amd-${ID}-${ACTION}-filled.png` });
const submit = dlg.getByRole('button', { name: /^(Send|Save|Quote|Send Quote|Submit|Complete|Reject|Confirm)/ }).last();
console.log('submit', await submit.innerText().catch(() => '-'), 'enabled', await submit.isEnabled().catch(() => false));
if (WRITE) { const [resp] = await Promise.all([page.waitForResponse(r => /reservation-amendments\/\d+\/(quote|complete|reject)/.test(r.url()) && r.request().method() !== 'GET', { timeout: 120000 }).catch(e => null), submit.click()]); console.log('RESPONSE', resp?.status(), (await resp?.text().catch(() => ''))?.slice(0, 1200)); await page.waitForTimeout(3000);
  const after = JSON.parse(await (await page.request.fetch(base + `/reservation-amendments/${ID}`, { headers: { authorization: auth } })).text());
  console.log('AFTER', after.status, 'canComplete', after.canComplete, JSON.stringify(after.quote), JSON.stringify(after.history).slice(0, 800));
  await page.screenshot({ path: `screenshots/res7dec/amd-${ID}-${ACTION}-after.png`, fullPage: true }); }
console.log('blocked', JSON.stringify(log.filter(l => /block/i.test(JSON.stringify(l)))).slice(0, 600));
await browser.close();
