// READ ONLY (writes are blocked by session({allowWrites:false})): accounting picture of B2B agent 807 Arabian Gulf Holidays LLC (AG-00807),
// to compare before/after sub-agent "Testing" (id 1) bookings. usage: node scripts/setup-matrix/sa-acct-read.mjs <TAG>   -> scratch/mx27/sa/<TAG>.json
// Screens: Agent 807 > Financials (Currencies / Credit requests / Ledger / Tax), Finance > Agent Invoices (+ To Invoice list),
// Receivables (agent chosen), Receipt Vouchers, Finance reports Agent Balances / Sales Register / Ledger; API /agent/agents/807/credit + /wallet.
import { session, shot, clean } from './lib.mjs'; import { get } from '../../scratch/deep/api.mjs'; import fs from 'fs';
const TAG = process.argv[2] || 'RUN'; const AG = 807; const NAME = 'Arabian Gulf Holidays LLC'; const AGRE = /Arabian Gulf/i;
const WATCH = (process.env.WATCH || '000864,000866,000867').split(',');
fs.mkdirSync('scratch/mx27/sa', { recursive: true }); fs.mkdirSync('reports/Setup-Matrix-Validation/shots', { recursive: true });
const vis = l => l.filter({ visible: true }); const wait = ms => page.waitForTimeout(ms);
const { browser, page, log } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1700, height: 1600 });
const main = () => vis(page.locator('main')).last();
const out = { TAG, at: new Date().toISOString(), agent: { id: AG, code: 'AG-00807', name: NAME }, notFound: [], errors: {} };
const step = async (k, fn) => { try { await fn(); } catch (e) { out.errors[k] = String(e).split('\n')[0].slice(0, 300); await shot(page, `SA-${TAG}-${k}-error`); } };
const rows = async (scope = main()) => (await vis(scope.locator('tbody tr')).evaluateAll(trs => trs.map(tr => [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/[\u2060\u200b]/g, '').replace(/\s+/g, ' ').trim())))).filter(r => r.some(Boolean));
async function rowsPerPage(n = 100) { const sel = vis(main().locator('.MuiTablePagination-select, .MuiTablePagination-root [role=combobox]')).last();
  if (!(await sel.count())) return false; await sel.click(); await wait(800);
  const opts = vis(page.getByRole('option')); const want = opts.filter({ hasText: new RegExp(`^${n}$`) });
  const o = (await want.count()) ? want.first() : opts.last(); await o.click(); await wait(6000); return true; }
async function pickAuto(input, q, re) { await input.click(); await input.fill(''); await input.pressSequentially(q, { delay: 60 }); await wait(3000);
  const o = vis(page.getByRole('option')).filter({ hasText: re }).first(); if (!(await o.count())) return 'no option ' + re; await o.click(); await wait(7000); return 'ok'; }

// 1. Agent 807 screen: tabs + Financials tab sections
await step('agentTabs', async () => {
  await page.goto(`/agents/${AG}/overview`); await wait(10000);
  out.agentTabs = (await vis(page.getByRole('tab')).allInnerTexts()).map(clean).filter(t => !/^Agent - /.test(t));
  out.financialTabs = out.agentTabs.filter(t => /financ|credit|wallet|account|statement|ledger|invoice|transaction|payment/i.test(t));
  for (const t of ['Credit', 'Wallet', 'Accounts', 'Statement', 'Ledger', 'Invoices', 'Transactions', 'Payments', 'Credit notes'])
    if (!out.agentTabs.some(x => x.toLowerCase().includes(t.toLowerCase()))) out.notFound.push(`Agent ${AG} tab "${t}" (not a tab; see Financials sections)`);
});
await step('financials', async () => {
  await page.goto(`/agents/${AG}/financials`); await wait(10000);
  const pane = () => { const t = clean(page.__t || ''); const i = t.indexOf('AG-00807'); return i >= 0 ? t.slice(Math.max(0, t.lastIndexOf(NAME, i))) : t; };
  page.__t = await main().innerText(); const f = out.financials = { text: pane().slice(0, 4000) };
  f.sections = [...new Set((await vis(main().getByRole('button')).allInnerTexts()).map(clean))].filter(t => /^(Currencies|Credit requests|Ledger|Tax and documents)$/i.test(t));
  f.creditLine = (f.text.match(/Credit: [^\n]*/) || [''])[0];
  f.currencyRows = (await rows()).filter(r => r.join(' ').match(/\b[A-Z]{3}\b/) && r.join(' ').match(/days|Active|Inactive/));
  await shot(page, `SA-${TAG}-financials`);
  // Credit requests section
  const cr = vis(main().getByRole('button', { name: /^Credit requests$/i })).first();
  if (await cr.count()) { await cr.click(); await wait(3000); page.__t = await main().innerText(); const t = pane(); f.creditRequests = t.slice(t.indexOf('Credit Requests'), t.indexOf('Credit Requests') + 1500); }
  // Ledger section: choose Currency (AED) and the first Account offered (read only selection)
  const lg = vis(main().getByRole('button', { name: /^Ledger$/i })).first();
  if (await lg.count()) { await lg.click(); await wait(3000);
    const tryPick = async (label, pref) => { const c = vis(main().getByRole('combobox', { name: new RegExp(label, 'i') })).last();
      const c2 = (await c.count()) ? c : vis(main().locator(`xpath=.//label[normalize-space()="${label}"]/following::*[@role="combobox" or self::input][1]`)).last();
      if (!(await c2.count())) return `no ${label} field`; await c2.click(); await wait(2000);
      const opts = vis(page.getByRole('option')); const all = (await opts.allInnerTexts()).map(clean);
      const o = pref ? opts.filter({ hasText: pref }).first() : opts.first(); if (!(await o.count())) { await page.keyboard.press('Escape'); return `${label} options: ${all.join(' / ')}`; }
      const picked = clean(await o.innerText()); await o.click(); await wait(5000); return `${label}=${picked} (options: ${all.join(' / ')})`; };
    f.ledgerPick = [await tryPick('Currency', /AED/), await tryPick('Account', null)];
    page.__t = await main().innerText(); const t = pane(); const i = t.lastIndexOf('Ledger\nCurrency'); f.ledgerText = t.slice(i >= 0 ? i : t.indexOf('Ledger')).slice(0, 4000);
    f.ledgerRows = (await rows()).filter(r => r.length > 3 && !r.join(' ').includes('@')).slice(-40); await shot(page, `SA-${TAG}-fin-ledger`); }
});

// 2a. Finance > Agent Invoices (invoices + credit notes) newest rows for Arabian Gulf
const parseInv = r => ({ number: r[1], type: r[2], date: r[3], due: r[4], agent: r[5], reservation: r[6], total: r[7], status: r[8], raw: r.join(' | ') });
await step('agentInvoices', async () => {
  await page.goto('/agentinvoices'); await wait(10000);
  const s = vis(main().getByPlaceholder(/search/i)).first();
  out.agentInvoicesSearch = (await s.count()) ? 'search box used' : 'no search box; filtered rows in script';
  if (await s.count()) { await s.fill('Arabian Gulf'); await wait(6000); }
  await rowsPerPage(100);
  const all = await rows(); out.agentInvoicesPaging = clean((await vis(main().locator('.MuiTablePagination-displayedRows')).allInnerTexts()).join(' '));
  let mine = all.filter(r => AGRE.test(r.join(' '))).map(r => parseInv(r.length >= 9 ? r : ['', ...r]));
  if (!mine.length && (await s.count())) { await s.fill(''); await wait(6000); mine = (await rows()).filter(r => AGRE.test(r.join(' '))).map(r => parseInv(r.length >= 9 ? r : ['', ...r])); }
  out.agentInvoices = mine.slice(0, 15); out.agentInvoicesCount = mine.length;
  out.agentInvoicesWatch = Object.fromEntries(WATCH.map(w => [w, mine.filter(x => x.raw.includes(w)).map(x => `${x.number} ${x.type} ${x.total} ${x.status}`)]));
  await shot(page, `SA-${TAG}-agentinvoices`);
  // To Invoice list (button only opens a list; we never press Raise Invoice)
  const ti = vis(main().getByRole('button', { name: /^To Invoice/ })).first();
  if (await ti.count()) { out.toInvoiceButton = clean(await ti.innerText()); await ti.click(); await wait(7000);
    const scope = vis(page.locator('[role=dialog]')).count().then(n => n ? vis(page.locator('[role=dialog]')).last() : main());
    const sc = await scope; const tr = await rows(sc);
    out.toInvoiceArabian = tr.filter(r => AGRE.test(r.join(' '))).map(r => r.join(' | ')).slice(0, 40);
    out.toInvoiceWatch = Object.fromEntries(WATCH.map(w => [w, tr.filter(r => r.join(' ').includes(w)).map(r => r.join(' | '))]));
    if (!tr.length) out.toInvoiceText = clean(await sc.innerText()).slice(0, 2500);
    await shot(page, `SA-${TAG}-toinvoice`); await page.keyboard.press('Escape'); }
  else out.notFound.push('Agent Invoices "To Invoice" button');
});

// 2b. Receivables with the agent chosen
await step('receivables', async () => {
  await page.goto('/receivables'); await wait(9000);
  const i = vis(main().getByPlaceholder(/agent/i)).first(); if (!(await i.count())) { out.notFound.push('Receivables agent picker'); return; }
  const r = await pickAuto(i, 'Arabian Gulf', AGRE); const t = clean(await main().innerText());
  out.receivables = { pick: r, text: t.slice(0, 4000), rows: (await rows()).slice(0, 40).map(x => x.join(' | ')) }; await shot(page, `SA-${TAG}-receivables`);
});

// 2c. Receipt Vouchers rows for the agent
await step('receiptVouchers', async () => {
  await page.goto('/receiptvouchers'); await wait(9000); await rowsPerPage(100);
  const all = await rows(); out.receiptVouchers = all.filter(r => AGRE.test(r.join(' '))).slice(0, 15).map(r => r.join(' | '));
  out.receiptVouchersTotalRows = all.length;
});

// 2d. Finance reports: Agent Balances, Sales Register, Ledger (Arabian Gulf rows)
await step('agentBalances', async () => {
  await page.goto('/financereports/agent-balances'); await wait(10000); const t = clean(await main().innerText());
  out.agentBalances = { agrees: (t.match(/Agrees with[^\n]*/) || [''])[0], header: (await vis(main().locator('thead tr')).allInnerTexts()).map(clean).join(' / '),
    row: (await rows()).filter(r => AGRE.test(r.join(' '))).map(r => r.join(' | ')) };
});
await step('salesRegister', async () => {
  await page.goto('/financereports/sales-register'); await wait(10000);
  if (/sign in|login/i.test(page.url())) throw Error('not logged in');
  const sc = vis(main().getByRole('checkbox', { name: /cancel/i })).first(); if (await sc.count() && !(await sc.isChecked())) { await sc.check(); await wait(5000); out.salesRegisterShowCancelled = true; }
  const all = await rows(); const t = clean(await main().innerText());
  out.salesRegister = { title: t.split('\n').slice(0, 3).join(' / '), header: (await vis(main().locator('thead tr')).allInnerTexts()).map(clean).join(' / '),
    rows: all.filter(r => AGRE.test(r.join(' '))).slice(-15).map(r => r.join(' | ')), totalRows: all.length };
  if (!all.length) out.salesRegister.text = t.slice(0, 1500);
});
await step('glLedger', async () => {
  await page.goto('/financereports/ledger'); await wait(10000);
  const t0 = clean(await main().innerText()); out.glLedger = { title: t0.split('\n').slice(0, 4).join(' / ') };
  const acc = vis(main().locator('input')).filter({ hasNot: page.locator('[type=checkbox]') });
  const inputs = await acc.evaluateAll(e => e.map(x => x.getAttribute('placeholder') || x.getAttribute('aria-label') || x.value)); out.glLedger.inputs = inputs;
  const a = vis(main().getByRole('combobox')).first();
  if (await a.count()) { out.glLedger.pick = await pickAuto(a, '1200', /1200/); }
  const all = await rows(); out.glLedger.rows = all.filter(r => AGRE.test(r.join(' '))).slice(-20).map(r => r.join(' | ')); out.glLedger.totalRows = all.length;
  out.glLedger.closing = (clean(await main().innerText()).match(/Clos[^\n]*\n?[^\n]*/g) || []).slice(-3);
  await shot(page, `SA-${TAG}-gl-1200`);
});

// 3. API JSON
await step('api', async () => { out.api = {}; for (const p of [`/agent/agents/${AG}/credit`, `/agent/agents/${AG}/wallet`]) { const r = await get(p); out.api[p] = r.status === 200 ? r.body : { status: r.status, body: r.body }; } });

// summary numbers for quick diff
const c = out.api?.[`/agent/agents/${AG}/credit`] || {};
out.summary = { limit: c.limit, used: c.used, available: c.available, screenCredit: out.financials?.creditLine, agentBalanceRow: out.agentBalances?.row?.[0],
  latestDocs: (out.agentInvoices || []).slice(0, 8).map(x => `${x.number} ${x.type} ${x.reservation} ${x.total} ${x.status}`) };
out.blockedWrites = [...new Set(log.filter(l => /BLOCKED/.test(l)).map(l => l.split(' ').slice(0, 3).join(' ')))]; // only the AI-chat autosave is expected here
fs.writeFileSync(`scratch/mx27/sa/${TAG}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.summary, null, 1)); console.log('notFound:', out.notFound, 'errors:', out.errors, '->', `scratch/mx27/sa/${TAG}.json`);
await browser.close();
