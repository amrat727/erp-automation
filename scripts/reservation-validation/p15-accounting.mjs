// 000894 Accounting tab: Agent / Suppliers / Transactions read; Invoice dialog read; SAVE=1 posts the agent invoice (no receipts/payments).
import { start, vis, clean } from './p15-common.mjs';
import fs from 'fs';
const SAVE = process.env.SAVE === '1'; const TAG = process.env.TAG || 'acc';
const { browser, page, log, api, sh, main, guard, open, toast, btns, inputs } = await start({ allowWrites: SAVE, TAG: 'A-' + TAG });
const out = { SAVE };
const body = async () => clean(await main().innerText()).split('Feedback').slice(1).join('Feedback').slice(0, 4000);
const step = async (k, fn) => { try { await fn(); } catch (e) { out['ERR_' + k] = String(e).split('\n')[0].slice(0, 250); await sh('err-' + k); await page.keyboard.press('Escape').catch(() => {}); } };
await open('Accounting');
await step('tabs', async () => {
  out.agent = await body(); out.agentBtns = (await btns(main())).slice(-25); await sh('agent');
  for (const t of ['Suppliers', 'Transactions']) { const b = vis(page.getByRole('tab', { name: new RegExp('^' + t) }).or(page.getByRole('button', { name: new RegExp('^' + t) }))).last();
    if (await b.count()) { await b.click(); await page.waitForTimeout(3500); await guard(t); out[t] = await body(); await sh(t.toLowerCase()); } else out[t] = 'NO TAB/BUTTON'; }
  const a = vis(page.getByRole('tab', { name: /^Agent/ }).or(page.getByRole('button', { name: /^Agent$/ }))).last(); if (await a.count()) { await a.click(); await page.waitForTimeout(2500); }
});
await step('invoice', async () => {
  await guard('inv'); await vis(page.getByRole('button', { name: /^(Invoice|Raise Invoice|Create Invoice)$/ })).first().click(); await page.waitForTimeout(4000);
  const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last();
  out.invDialog = clean(await d.innerText()).slice(0, 4000); out.invInputs = await inputs(d); out.invBtns = await btns(d);
  out.invRows = await vis(d.locator('tbody tr')).evaluateAll(trs => trs.map(tr => tr.innerText.replace(/\s+/g, ' ') + ' :: ' + [...tr.querySelectorAll('input')].map(i => i.value).join(' | ')));
  await sh('invoice-dialog');
  if (SAVE) { await guard('post'); const n0 = api.length; await vis(d.getByRole('button', { name: /^(Post Invoice|Post|Save|Create)/ })).last().click(); await page.waitForTimeout(7000);
    out.postToast = await toast(); out.postErrors = (await vis(page.locator('.Mui-error, .MuiFormHelperText-root.Mui-error')).allInnerTexts().catch(() => [])).filter(Boolean);
    out.postCalls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.req.slice(0, 1200)} => ${c.res.slice(0, 800)}`); await sh('invoice-posted');
    await open('Accounting'); out.agentAfter = await body(); await sh('agent-after');
    for (const t of ['Suppliers', 'Transactions']) { const b = vis(page.getByRole('tab', { name: new RegExp('^' + t) }).or(page.getByRole('button', { name: new RegExp('^' + t) }))).last();
      if (await b.count()) { await b.click(); await page.waitForTimeout(3500); out[t + 'After'] = await body(); await sh(t.toLowerCase() + '-after'); } }
  } else await page.keyboard.press('Escape');
});
out.log = log.slice(-15); fs.writeFileSync(`scratch/res29/p15-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 16000));
await browser.close();
