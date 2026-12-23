// Quotes > Add Quote like a user. SPEC (JSON): {key, date, agent, currency, name, exch, configs:[[pax,escorts,driver,guide],...], contact, sic}
//   BLOCK=1 -> saves blocked (wrong-input checks)
import { session, shot, rec, typeDate, pick, toast, clean } from './lib.mjs';
import fs from 'fs';
const s = JSON.parse(process.env.SPEC); const BLOCK = !!process.env.BLOCK;
const { browser, page, log, api } = await session({ allowWrites: !BLOCK });
const vis = l => l.filter({ visible: true }); const out = { key: s.key };
try {
  await page.goto('/quotes/new'); await page.waitForTimeout(9000);
  const m = vis(page.locator('main')).last();
  out.defaults = await m.locator('input').evaluateAll(e => e.map(x => `${x.placeholder || x.getAttribute('aria-label') || x.type}=${x.value}`));
  if (s.date !== undefined) { const d = m.getByPlaceholder('DD MMM YYYY').first(); if (s.date === '') { await d.click(); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace'); } else await typeDate(page, d, s.date); }
  if (s.agent) { const a = m.getByRole('combobox', { name: 'Agent' }).or(m.getByLabel('Agent', { exact: true })).first(); await a.click(); await a.pressSequentially(s.agent.slice(0, 12), { delay: 60 }); await page.waitForTimeout(2500);
    out.agentOptions = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 20); await vis(page.getByRole('option')).filter({ hasText: s.agent }).first().click(); await page.waitForTimeout(1500); }
  out.currencyAfterAgent = await m.locator('input').evaluateAll(e => e.map(x => x.value)).then(v => v.slice(0, 8));
  if (s.currency) { const c = m.getByPlaceholder(/currency|Select an agent first/i).first(); if (!(await c.inputValue()).includes(s.currency)) await pick(page, c, '', new RegExp(s.currency)); }
  if (s.name !== undefined) await m.getByPlaceholder('Quote Name').fill(s.name);
  if (s.exch) { const e = m.getByRole('combobox', { name: 'Exchange Type' }).or(m.getByLabel('Exchange Type')).first(); if (!(await e.inputValue())) await pick(page, e, '', new RegExp(s.exch)); }
  if (s.configs) {
    for (let i = 1; i < s.configs.length; i++) { await vis(m.getByRole('button', { name: /Add another configuration/i })).first().click(); await page.waitForTimeout(600); }
    const rows = vis(m.locator('tr, [class*=config i]')).filter({ has: page.locator('input') });
    const nums = m.locator('input[type=text]').filter({ hasNot: page.locator('xpath=.[@placeholder]') });
    const cfgInputs = await m.locator('input').evaluateAll(e => e.map((x, i) => ({ i, ph: x.placeholder, al: x.getAttribute('aria-label'), v: x.value, t: x.type, pg: !!x.closest('.MuiTablePagination-root, thead, tbody tr td:first-child') })));
    out.cfgInputs = cfgInputs.filter(c => !c.ph && !c.pg && c.t === 'text' && /^\d+$/.test(c.v));
    const all = m.locator('input');
    for (let r = 0; r < s.configs.length; r++) for (let k = 0; k < 4; k++) { const idx = out.cfgInputs[r * 4 + k]?.i; if (idx === undefined) continue; const inp = all.nth(idx); await inp.fill(String(s.configs[r][k])); await page.keyboard.press('Tab'); }
  }
  if (s.contact) await m.getByPlaceholder('Contact Person Name').fill(s.contact);
  if (s.sic) await vis(m.getByRole('button', { name: s.sic, exact: true })).first().click();
  await page.waitForTimeout(800); await shot(page, `p1-${s.key}-form`, false);
  out.form = clean(await m.innerText()).split('Add Quote').pop().slice(0, 1500);
  const n0 = api.length;
  await vis(m.getByRole('button', { name: 'Save Quote' })).first().click(); await page.waitForTimeout(9000);
  out.toast = await toast(page); out.url = page.url();
  out.errors = clean(await vis(page.locator('.Mui-error, [role=alert]')).allInnerTexts().then(a => a.join(' | ')));
  out.calls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 400)}`);
  out.blocked = log.filter(l => /BLOCKED/.test(l) && !/ai\/history/.test(l));
  const post = api.slice(n0).find(c => c.m === 'POST' && /\/quotes$/.test(c.url) && c.status < 300);
  if (post && !BLOCK) { const j = JSON.parse(post.res); out.id = j.id; out.ref = j.ref; rec({ type: 'quote', key: s.key, id: j.id, ref: j.ref, name: s.name }); }
  await shot(page, `p1-${s.key}-after`, false);
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, `p1-${s.key}-error`, false); }
fs.writeFileSync(`scratch/qt23/p1-${s.key}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify({ ...out, form: out.form?.slice(0, 700) }, null, 1).slice(0, 5000)); await browser.close();
