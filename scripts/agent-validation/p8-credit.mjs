// Agent ID > Financials > Edit > "Credit" dialog: dump it; TRY list of limits [{limit, days?, expect}] each typed + Save attempted; SAVE=0 blocks.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832; const SAVE = process.env.SAVE !== '0'; const TRY = JSON.parse(process.env.TRY || '[]'); const TAG = process.env.TAG || 'cr';
const { browser, page } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = { saves: [], tries: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 400)}`); });
const main = () => vis(page.locator('main')).last();
const fields = async root => root.locator('input, textarea').filter({ visible: true }).evaluateAll(e => e.map(x => `${x.placeholder || x.name}|${x.type}=${x.type === 'checkbox' ? x.checked : x.value}`));
try {
  await page.goto(`/agents/${ID}/financials`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(2500);
  const open = async () => { await main().getByRole('button', { name: 'Credit', exact: true }).click(); await page.waitForTimeout(2500); return vis(page.locator('[role=dialog]')).last(); };
  let d = await open(); out.form = clean(await d.innerText()).slice(0, 1500); out.fields = await fields(d); await shot(page, `p8-${TAG}-form`);
  for (const t of TRY) {
    const inputs = vis(d.locator('input[type=text], input[type=number], input:not([type])'));
    const lim = vis(d.getByPlaceholder(/limit|amount/i)).first(); const target = (await lim.count()) ? lim : inputs.first();
    await target.fill(''); await target.type(String(t.limit), { delay: 30 }); await page.waitForTimeout(600);
    const shown = await target.inputValue(); if (t.note != null) await d.getByPlaceholder(/Why it/).fill(t.note);
    const r = { try: t, shown, saves: out.saves.length };
    const save = vis(d.getByRole('button', { name: /^(Save|Update|Apply)$/ })).last(); r.saveEnabled = await save.isEnabled().catch(() => null);
    if (r.saveEnabled) { await save.click(); await page.waitForTimeout(3500); }
    r.errors = (await vis(page.locator('.Mui-error, [role=alert], .MuiFormHelperText-root')).allInnerTexts()).map(clean).filter(Boolean);
    r.newCalls = out.saves.slice(r.saves).map(x => x.slice(0, 250)); r.dialogOpen = await vis(page.locator('[role=dialog]')).count() > 0;
    await shot(page, `p8-${TAG}-${String(t.limit).replace(/\W/g, '_')}`); out.tries.push(r);
    if (!r.dialogOpen) d = await open(); else d = vis(page.locator('[role=dialog]')).last();
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  if (SAVE && process.env.DONE) { const b = vis(main().getByRole('button', { name: /^(Done|Save)$/ })).last(); if (await b.count()) { await b.click(); await page.waitForTimeout(4000); } }
  const t = clean(await main().innerText()); const i = t.indexOf('Currencies'); out.after = t.slice(i, i + 500);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, `p8-${TAG}-error`); }
fs.writeFileSync(`scratch/agt23/p8-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 6000));
await browser.close();
