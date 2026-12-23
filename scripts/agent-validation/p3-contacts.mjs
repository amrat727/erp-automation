// Agent ID > Contacts > Edit: Add Contact (2 people), primary address, Done. SAVE=0 blocks saves.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832; const SAVE = process.env.SAVE !== '0';
const { browser, page } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 700)}`); });
const fields = async root => root.locator('input, textarea').filter({ visible: true }).evaluateAll(e => e.map(x => {
  const lab = x.closest('.MuiFormControl-root, .MuiTextField-root')?.querySelector('label')?.innerText || x.getAttribute('aria-label') || x.placeholder || x.name || '';
  return `${lab.trim().replace(/\s+/g, ' ')} [${x.type}]=${x.type === 'checkbox' ? x.checked : (x.value || '')}`; }));
const main = () => vis(page.locator('main')).last();
const C = [
  { first: 'Rohit', last: 'Deshmukh', role: 'Owner', dept: 'Management', designation: 'Managing Director', email: 'rohit.deshmukh@bluelagoontravels.example.invalid', phone: '+91 22 4012 7788', mobile: '+91 98200 11843' },
  { first: 'Sneha', last: 'Kulkarni', role: 'Accounts', dept: 'Finance', designation: 'Accounts Manager', email: 'accounts@bluelagoontravels.example.invalid', phone: '+91 22 4012 7790', mobile: '+91 98330 27614' },
];
try {
  await page.goto(`/agents/${ID}/contacts`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(3000);
  for (const [i, c] of C.entries()) { if (i < Number(process.env.FROM || 0)) continue;
    await main().getByRole('button', { name: 'Add Contact' }).click(); await page.waitForTimeout(2500);
    const d = vis(page.locator('[role=dialog]')).last(); const root = (await d.count()) ? d : main();
    if (!out.contactForm) { out.contactForm = clean(await root.innerText()).slice(-1500); out.contactFields = (await fields(root)).filter(s => !/checkbox\]=(true|false)$/.test(s) || /\w \[checkbox/.test(s)).slice(-30); await shot(page, 'p3-add-contact-form'); }
    const fill = async (re, v) => { const f = root.getByLabel(re).or(root.getByPlaceholder(re)).first(); if (await f.count()) { await f.fill(v); return true; } (out.missingInput ||= []).push(String(re)); return false; };
    await root.getByPlaceholder('Full name').fill(`${c.first} ${c.last}`);
    { const r = root.getByPlaceholder(/^Reservations, Sales/).first(); await r.click(); await page.waitForTimeout(1500); const opts = await vis(page.getByRole('option')).allInnerTexts(); out['roleOptions' + i] = opts.slice(0, 15); let o = vis(page.getByRole('option')).filter({ hasText: new RegExp('^(' + c.role + ')') }).first(); if (!(await o.count())) o = vis(page.getByRole('option')).filter({ hasText: /^Sales/ }).first(); await o.click(); await page.waitForTimeout(500); if (await vis(page.getByRole('listbox')).count()) await page.keyboard.press('Escape'); }
    await root.getByPlaceholder('Reservations', { exact: true }).fill(c.dept); await root.getByPlaceholder('Mobile number').fill(c.mobile);
    await root.getByPlaceholder('Travel Consultant').fill(c.designation); await root.getByPlaceholder('name@agency.com').fill(c.email); await root.getByPlaceholder('Phone number').fill(c.phone);
    if (i > 0) { const pc = root.locator('input[role=switch]').first(); if (await pc.count() && await pc.isChecked()) await pc.uncheck(); }
    out['contact' + i] = (await fields(root)).filter(s => /=\S/.test(s) && !/checkbox/.test(s)).slice(-12);
    const ok = vis(root.getByRole('button', { name: /^(Add|Save|Done|OK)$/ })).last(); out['contactBtn' + i] = await ok.innerText().catch(() => ''); await ok.click(); await page.waitForTimeout(2000);
    out['contactErr' + i] = (await vis(page.locator('.Mui-error')).allInnerTexts()).map(clean).filter(Boolean);
  }
  const A = { 'Street, building': '402, Kanakia Wall Street', 'Area, landmark': 'Andheri-Kurla Road, Andheri East', 'Postal code': '400093', Phone: '+91 22 4012 7788', Email: 'reservations@bluelagoontravels.example.invalid' };
  for (const [ph, v] of Object.entries(A)) await main().getByPlaceholder(ph, { exact: true }).first().fill(v);
  for (const [ph, v] of [['Country', 'India'], ['State', 'Maharashtra'], ['City', 'Mumbai']]) { const c = main().getByPlaceholder(ph, { exact: true }).first(); await c.click(); await page.keyboard.type(v.slice(0, 5), { delay: 50 }); await page.waitForTimeout(1800); const o = vis(page.getByRole('option')).filter({ hasText: new RegExp('^' + v) }).first(); if (await o.count()) await o.click(); else out['noOption ' + ph] = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 5); await page.waitForTimeout(600); }
  out.before = (await fields(main())).filter(s => /=\S/.test(s) && !/checkbox/.test(s)).slice(-16);
  await shot(page, 'p3-contacts-filled');
  if (SAVE) { await vis(main().getByRole('button', { name: /^(Done|Save)$/ })).last().click(); await page.waitForTimeout(5000); }
  out.errors = (await vis(page.locator('.Mui-error, [role=alert]')).allInnerTexts()).map(clean).filter(Boolean);
  const t = clean(await main().innerText()); const i = t.indexOf('Contacts\n', t.indexOf('On-behalf activity')); out.after = t.slice(i, i + 1500); await shot(page, 'p3-contacts-after');
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p3-error'); }
fs.writeFileSync('scratch/agt23/p3.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 7000));
await browser.close();
