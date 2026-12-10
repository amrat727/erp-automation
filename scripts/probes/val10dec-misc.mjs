// READ-ONLY probe (10 Dec 2026 validation, DMC company). Every save is blocked (probe-lib); dialogs are cancelled.
//  KAN-122 Package > Add New: AI Generated greyed "Coming soon", Manual opens the form
//  KAN-139 Financial Periods: "Close year" disabled for a year without periods
//  KAN-199 Dashboard > Look-to-book ratio
//  KAN-205 Agent > Access: Portal menus (no Book group), Products (Combined group)
//  SHOTS=<folder> node scripts/probes/val10dec-misc.mjs [only=KAN-122,KAN-139,...]
import { open } from '../lib/probe-lib.mjs';

const SHOTS = process.env.SHOTS || '.';
const only = (process.argv.find(a => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = k => !only.length || only.includes(k);
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\sâ€‹]+/g, ' ').trim();
const main = () => page.locator('main');
const mtext = async () => clean(await main().innerText().catch(() => ''));
const shot = (n, full = true) => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: full });
const run = async (k, fn) => { if (!want(k)) return; console.log(`\n===== ${k}`); try { await fn(); } catch (e) { console.log(`${k} ERROR: ${String(e).split('\n')[0]}`); await shot(`${k}-error`).catch(() => {}); } };

await run('KAN-122', async () => {
  await page.goto('/packages'); await main().locator('tbody tr, h1, h2').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
  await main().getByRole('button', { name: /^Add (New|Package)/i }).first().click(); await page.waitForTimeout(2500);
  const d = page.locator('[role=dialog]:visible, [role=menu]:visible').last();
  console.log('Add New shows:', clean(await d.innerText().catch(() => '')) || (await mtext()).slice(0, 400));
  const ai = page.getByText('AI Generated', { exact: true }).first();
  const card = ai.locator('xpath=ancestor::*[self::button or @role="button" or contains(@class,"Card")][1]');
  console.log('AI card: disabled attr =', await card.getAttribute('disabled').catch(() => null), '| aria-disabled =', await card.getAttribute('aria-disabled').catch(() => null),
    '| opacity =', await card.evaluate(e => getComputedStyle(e).opacity).catch(() => '?'), '| "Coming soon" visible =', await page.getByText(/coming soon/i).first().isVisible().catch(() => false));
  await shot('KAN-122-add-new', false);
  const before = page.url();
  await ai.click({ force: true }).catch(() => {}); await page.waitForTimeout(2500);
  console.log('after clicking AI Generated: url', page.url() === before ? 'unchanged' : page.url(), '| dialogs', await page.locator('[role=dialog]:visible').count());
  await page.getByText('Manual', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
  for (const b of ['Continue', 'Next', 'Create', 'Start']) { const x = page.getByRole('button', { name: b, exact: true }).filter({ visible: true }); if (await x.count()) { await x.first().click(); break; } }
  await page.waitForTimeout(4000);
  console.log('after Manual: url', page.url(), '| text', (await mtext()).slice(0, 300));
  await shot('KAN-122-manual', false);
});

await run('KAN-139', async () => {
  await page.goto('/financialperiods'); await page.waitForTimeout(8000);
  console.log('page:', (await mtext()).slice(0, 700));
  const close = page.getByRole('button', { name: /^Close year$/i }).first();
  console.log('Close year visible', await close.isVisible().catch(() => false), '| enabled', await close.isEnabled().catch(() => '?'));
  await shot('KAN-139-financial-periods', false);
  // year picker: list the years offered
  const yr = main().getByRole('combobox').first();
  for (const y of ['2028', '2029']) { await yr.click(); await page.waitForTimeout(1000); await page.getByRole('option', { name: y, exact: true }).click(); await page.waitForTimeout(5000);
    console.log(y, ':', (await mtext()).slice(0, 260), '| Close Year enabled =', await page.getByRole('button', { name: /^Close year$/i }).first().isEnabled().catch(() => '?')); await shot('KAN-139-' + y, false); }
});

await run('KAN-199', async () => {
  await page.goto('/dashboard'); await page.getByText(/^Overview$/).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(4000);
  await page.getByRole('tab', { name: /^Look-to-book/ }).first().click().catch(() => page.getByText('Look-to-book', { exact: true }).first().click());
  await page.waitForTimeout(30000);
  const t = await mtext(); const i = t.indexOf('Look-to-book');
  console.log(t.slice(i, i + 900));
  await shot('KAN-199-look-to-book', false);
});

await run('KAN-205', async () => {
  await page.goto('/agents'); await main().locator('tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
  await main().locator('tbody tr', { hasText: (process.env.AGENT || 'Corniche') }).first().click(); await page.waitForTimeout(5000);
  await page.getByRole('tab', { name: /^Access/ }).first().click(); await page.waitForTimeout(5000);
  const t = await mtext();
  for (const sec of ['Products', 'Portal menus']) { const i = t.indexOf(sec); console.log(`${sec}:`, i < 0 ? 'NOT FOUND' : t.slice(i, i + 600)); }
  await shot('KAN-205-agent-access');
});

console.log('\nblocked/sent:', log);
await browser.close();
