// Agent ID > Financials > Edit > Add Currency: dump the form; fill AED, credit, terms, bank; Save; then Save the tab. SAVE=0 blocks saves.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832; const SAVE = process.env.SAVE !== '0';
const { browser, page } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 700)}`); });
const fields = async root => root.locator('input, textarea').filter({ visible: true }).evaluateAll(e => e.map(x => {
  const lab = x.closest('.MuiFormControl-root, .MuiTextField-root')?.querySelector('label')?.innerText || x.getAttribute('aria-label') || x.placeholder || x.name || '';
  return `${lab.trim().replace(/\s+/g, ' ')}|${x.placeholder}|${x.type}=${x.type === 'checkbox' ? x.checked : (x.value || '')}`; }));
const main = () => vis(page.locator('main')).last();
const pickPh = async (root, ph, re) => { const c = root.getByPlaceholder(ph).first(); await c.click(); await page.waitForTimeout(1500); const opts = await vis(page.getByRole('option')).allInnerTexts(); const o = vis(page.getByRole('option')).filter({ hasText: re }).first(); if (await o.count()) await o.click(); await page.waitForTimeout(500); return opts.slice(0, 20); };
try {
  await page.goto(`/agents/${ID}/financials`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(3000);
  await main().getByRole('button', { name: 'Add Currency', exact: true }).click(); await page.waitForTimeout(2500);
  const d = vis(page.locator('[role=dialog]')).last(); const root = (await d.count()) ? d : main();
  out.form = clean(await root.innerText()).slice(-1600); out.fields = (await fields(root)).slice(-25); await shot(page, 'p4-add-currency-form');
  if (process.env.EXPLORE) throw Error('explore only');
  out.currencyOptions = await pickPh(root, 'Select currency', /UAE Dirham/);
  out.termOptions = await pickPh(root, 'Select payment terms', /^Days after invoice/);
  await root.getByPlaceholder('Enter days').fill('15');
  out.filled = (await fields(root)).filter(s => /=\S/.test(s)).slice(-20); await shot(page, 'p4-add-currency-filled');
  await vis(root.getByRole('button', { name: /^(Save|Add)$/ })).last().click(); await page.waitForTimeout(3000);
  out.dialogErrors = (await vis(page.locator('.Mui-error, [role=alert]')).allInnerTexts()).map(clean).filter(Boolean);
  out.afterAdd = clean(await main().innerText()).split('Currencies')[1]?.slice(0, 1200); out.rowInputs = (await fields(main())).filter(s => !/\|\|checkbox|=10$/.test(s)).slice(0, 40); await shot(page, 'p4-after-add');
  if (SAVE) { const b = vis(main().getByRole('button', { name: /^(Done|Save)$/ })).last(); if (await b.count()) { await b.click(); await page.waitForTimeout(5000); } }
  const t = clean(await main().innerText()); const i = t.indexOf('Currencies'); out.after = t.slice(i, i + 900); await shot(page, 'p4-financials-after');
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p4-error'); }
fs.writeFileSync('scratch/agt23/p4.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 7000));
await browser.close();
