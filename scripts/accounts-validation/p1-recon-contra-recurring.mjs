import { session, pick, typeDate, addToBook, shot } from './post-lib.mjs';
const { browser, page, log } = await session();
const only = process.argv[2];
// E15a Recon account (setup)
if (!only || only === 'recon') try {
  await page.goto('/bankreconaccounts'); await page.waitForTimeout(8000);
  await page.getByRole('button', { name: 'Add Reconciliation Account' }).click(); await page.waitForTimeout(3000);
  const d = page.locator('[role=dialog]').last();
  await d.getByPlaceholder('e.g. Emirates NBD current').fill('Emirates NBD current - AED');
  await d.getByPlaceholder('Enter bank account no. / IBAN').fill('AE07 0260 0010 1523 4567 801');
  await pick(page, d.getByPlaceholder('Select statement currency'), 'UAE', /UAE Dirham|AED/);
  await pick(page, d.getByPlaceholder('Used when a statement row names none'), '6500', /^6500/);
  await d.getByText('Add a GL account').first().click(); await page.waitForTimeout(1500);
  await pick(page, d.getByPlaceholder('Choose a bank or cash account').last(), '1110', /^1110/);
  await page.waitForTimeout(800); await d.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E15a-reconacc-form.png' });
  const rp = page.waitForResponse(r => /bank-recon-accounts/.test(r.url()) && ['POST', 'PUT'].includes(r.request().method()));
  await d.getByRole('button', { name: 'Save' }).click(); const r = await rp; console.log('RECON ACC', r.status(), (await r.text()).slice(0, 400));
  await page.waitForTimeout(5000); await shot(page, 'p1-E15a-reconacc-after');
  console.log((await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 500));
} catch (e) { console.log('RECON ERR', e.message.slice(0, 300)); await shot(page, 'p1-E15a-error'); }
// E9 contra
if (!only || only === 'contra') try {
  await page.goto('/contravouchers'); await page.waitForTimeout(8000);
  await page.getByRole('button', { name: 'Add Contra Voucher' }).click(); await page.waitForTimeout(3000);
  const d = page.locator('[role=dialog]').last();
  const combos = d.getByRole('combobox');
  await pick(page, combos.nth(0), '1110', /^1110/);
  await pick(page, combos.nth(1), '1010', /^1010/);
  await d.locator('input[type=number]').first().fill('2000');
  await typeDate(page, d.getByPlaceholder('DD MMM YYYY').first(), '22 Dec 2026');
  await d.locator('input[aria-label=Narration], textarea[aria-label=Narration], input[placeholder*=arration], textarea[placeholder*=arration]').first().fill('Cash withdrawn for Dubai office petty cash - December 2026');
  const ins = await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder')||'') + '/' + (e.getAttribute('aria-label')||''))); console.log('INPUTS', ins.join(' ; ')); await d.locator('input[aria-label=Reference], input[placeholder*=eference]').first().fill('CHQ 000319').catch(e => console.log('no ref field'));
  await d.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E9-contra-form.png' });
  const rp = page.waitForResponse(r => /\/accounts\//.test(r.url()) && r.request().method() === 'POST' && !/ai\//.test(r.url()));
  await d.getByRole('button', { name: 'Post Contra' }).click(); const r = await rp; const t = await r.text(); console.log('CONTRA', r.status(), r.url(), t.slice(0, 500));
  let j; try { j = JSON.parse(t); } catch {} const h = j?.journal?.header ?? j?.header ?? j;
  if (r.status() < 300) addToBook({ event: 'E9', type: 'Contra', number: h?.number, id: h?.id, date: '2026-12-22', narration: 'Cash withdrawn for Dubai office petty cash - December 2026', lines: [{ acc: '1010', dr: 2000, cr: 0 }, { acc: '1110', dr: 0, cr: 2000 }] });
  await page.waitForTimeout(5000); await shot(page, 'p1-E9-contra-after');
} catch (e) { console.log('CONTRA ERR', e.message.slice(0, 300)); await shot(page, 'p1-E9-error'); }
console.log(log.filter(x => !/ai\/history/.test(x)).map(x => x.slice(0, 300)).join('\n'));
await browser.close();
