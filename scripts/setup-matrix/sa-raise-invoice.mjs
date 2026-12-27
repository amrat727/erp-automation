// WRITE (27 Dec sub-agent credit run, user asked to check how invoices behave for sub-agent bookings):
// Finance > Agent Invoices > To Invoice > Raise Invoice for <ref>; dumps the form as the ERP proposes it,
// then (POST=1) posts it UNCHANGED, so we see what the ERP bills by default.  node sa-raise-invoice.mjs 000870 [POST=1]
import { session, shot, clean } from './lib.mjs';
const REF = process.argv[2]; const POST = process.env.POST === '1';
const { browser, page, api } = await session({ allowWrites: POST }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true }); const out = { REF, POST };
try {
  await page.goto('/agentinvoices'); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: /^To Invoice/ })).first().click(); await page.waitForTimeout(6000);
  const list = vis(page.locator('[role=dialog]')).last();
  await list.locator('tr').filter({ hasText: REF }).first().getByText('Raise Invoice').click(); await page.waitForTimeout(6000);
  const f = vis(page.locator('[role=dialog]')).last();
  out.form = clean(await f.innerText()).slice(0, 2500);
  out.fields = await f.locator('input, textarea').filter({ visible: true }).evaluateAll(e => e.map(x => `${x.placeholder || x.name || x.getAttribute('aria-label') || '?'}=${x.value}`));
  await shot(page, `SA-inv-${REF}-form`, false);
  if (POST) {
    const rp = page.waitForResponse(r => /\/accounts\/agent-invoices(\?|$)/.test(r.url()) && r.request().method() === 'POST', { timeout: 90000 });
    await f.getByRole('button', { name: /^Post Invoice/ }).click(); const r = await rp; out.post = `${r.status()} ${(await r.text()).slice(0, 1200)}`;
    await page.waitForTimeout(5000); await shot(page, `SA-inv-${REF}-after`, false);
  }
} catch (e) { out.error = String(e).slice(0, 400); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
