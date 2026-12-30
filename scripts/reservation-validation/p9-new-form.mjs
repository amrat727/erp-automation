// 29 Dec: new Add Reservation form (v1.0.2) like a user - hover every (i), fill realistic data, Build Now, Save, see where it lands.
// Usage: SPEC='{"key":"N1","from":"2027-03-12","to":"2027-03-16","agent":"Arabian Gulf Holidays","name":"...","adults":2,"children":1,"childAges":[8],"note":"...","forName":"...","ref":"...","start":"Build Now"}' [SAVE=0] node scripts/reservation-validation/p9-new-form.mjs
import { session, shot, clean, rec } from './lib.mjs';
import fs from 'fs';
const S = JSON.parse(process.env.SPEC);
const SAVE = process.env.SAVE !== '0';
const { browser, page, api } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const sh = n => shot(page, `../29dec/shots/${n}`);
const out = { key: S.key, tooltips: {}, steps: [] };
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const label = async re => ((await vis(page.getByRole('button', { name: re })).first().getAttribute('aria-label')) || '').replace(/^Choose an? (month|year), | now$/g, '');
const pickDay = async iso => {
  const d = new Date(iso + 'T00:00:00'); const want = `${MON[d.getMonth()]} ${d.getFullYear()}`;
  for (let k = 0; k < 30; k++) {
    const hdr = `${await label(/^Choose a month/)} ${await label(/^Choose a year/)}`;
    if (hdr === want) break;
    await vis(page.getByRole('button', { name: new Date(`1 ${hdr}`) < d ? 'Next month' : 'Previous month', exact: true })).first().click(); await page.waitForTimeout(350);
  }
  const cell = vis(page.locator('button.MuiPickerDay-root')).filter({ hasText: new RegExp(`^${d.getDate()}$`) }).first();
  await cell.click(); await page.waitForTimeout(600);
};
const opts = async () => (await vis(page.getByRole('option')).allInnerTexts()).map(clean).slice(0, 15);
try {
  await page.goto('/reservations/new'); const dates = vis(page.getByPlaceholder('Arrival – Departure')).first();
  await dates.waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  // (i) tooltips: hover each info icon in the form
  // small svg icons (<= 18px) outside buttons/inputs, below the page header = the (i) icons next to labels
  const hs = await page.evaluate(() => [...document.querySelectorAll('main svg')].filter(v => { const r = v.getBoundingClientRect(); return r.width > 0 && r.width <= 18 && r.top > 150 && r.top < 900 && !v.closest('button,input,[role=button],.MuiInputBase-root,table'); })
    .map(v => { const r = v.getBoundingClientRect(); let p = v.parentElement, t = ''; for (let k = 0; k < 4 && p && !t; k++, p = p.parentElement) t = (p.innerText || '').trim().split('\n')[0]; return { x: r.x + r.width / 2, y: r.y + r.height / 2, t }; }));
  out.iconCount = hs.length;
  for (const h of hs) { await page.mouse.move(h.x, h.y); await page.waitForTimeout(1000);
    const tip = clean(await vis(page.locator('[role=tooltip]')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
    out.tooltips[h.t + ' @' + Math.round(h.y)] = tip; await page.mouse.move(5, 1300); await page.waitForTimeout(300); }
  // dates
  await dates.click(); await page.waitForTimeout(1200); await pickDay(S.from); await pickDay(S.to); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  out.dates = await dates.inputValue();
  // agent -> currency, exchange type
  const ag = vis(page.getByPlaceholder('Agent', { exact: true })).first(); await ag.click(); await page.keyboard.type(S.agent.slice(0, 10), { delay: 60 }); await page.waitForTimeout(2500);
  out.agentOptions = await opts(); await vis(page.getByRole('option')).filter({ hasText: new RegExp(S.agent, 'i') }).first().click(); await page.waitForTimeout(2500);
  out.afterAgent = await vis(page.locator('main input')).evaluateAll(e => e.map(x => (x.placeholder || '?') + '=' + x.value));
  if (!out.afterAgent.some(v => /Currency|Select an agent/.test(v) && /=\S/.test(v))) {
    const c = vis(page.getByPlaceholder(/currency|Select an agent/i)).first(); await c.click(); await page.waitForTimeout(1500); out.currencyOptions = await opts();
    await vis(page.getByRole('option')).filter({ hasText: new RegExp(S.currency || 'AED|Dirham', 'i') }).first().click(); await page.waitForTimeout(800);
  }
  const ex = vis(page.getByPlaceholder('Exchange type')).first();
  if (!(await ex.inputValue())) { await ex.click(); await page.waitForTimeout(1500); out.exchOptions = await opts(); await vis(page.getByRole('option')).filter({ hasText: new RegExp(S.exch || '.', 'i') }).first().click(); await page.waitForTimeout(800); }
  if (S.name) await vis(page.getByPlaceholder('Reservation name')).first().fill(S.name);
  // pax: counters by column (Adult, Child)
  const counters = vis(page.locator('main input[type=number], main input[inputmode=numeric]'));
  out.counterValues = await counters.evaluateAll(e => e.map(x => x.value));
  const setN = async (i, v) => { const c = counters.nth(i); await c.click({ clickCount: 3 }); await c.fill(String(v)); await page.keyboard.press('Tab'); await page.waitForTimeout(800); };
  if (S.adults !== undefined && out.counterValues.length >= 2) await setN(out.counterValues.length >= 4 ? 1 : 0, S.adults);
  if (S.children) {
    await setN(out.counterValues.length >= 4 ? 2 : 1, S.children); await page.waitForTimeout(1200);
    out.afterChild = clean(await vis(page.locator('main')).last().innerText()).split('Configuration')[1]?.slice(0, 500);
    out.afterChildInputs = await vis(page.locator('main input')).evaluateAll(e => e.map(x => (x.placeholder || x.getAttribute('aria-label') || '?') + '=' + x.value));
    await sh(`${S.key}-child-ages`);
    const ageIn = vis(page.getByPlaceholder(/child.*age/i));
    for (let i = 0; i < (S.childAges || []).length && i < (await ageIn.count()); i++) {
      const a = ageIn.nth(i); await a.click(); await page.waitForTimeout(800);
      const o = vis(page.getByRole('option')); if (await o.count()) await o.filter({ hasText: new RegExp(`^${S.childAges[i]}\\b`) }).first().click(); else await a.fill(String(S.childAges[i]));
      await page.waitForTimeout(500);
    }
  }
  if (S.note) await vis(page.getByPlaceholder('Note to agent')).first().fill(S.note);
  if (S.forName) await vis(page.getByPlaceholder('Actual Name')).first().fill(S.forName);
  if (S.ref) await vis(page.getByPlaceholder('Client reference')).first().fill(S.ref);
  if (S.start) { await vis(page.getByRole('button', { name: new RegExp('^' + S.start) }).or(page.getByText(S.start, { exact: true }))).first().click(); await page.waitForTimeout(2000); }
  out.formText = clean(await vis(page.locator('main')).last().innerText()).split('Add Reservation').pop().slice(0, 2500);
  out.formInputs = await vis(page.locator('main input, main textarea')).evaluateAll(e => e.map(x => (x.placeholder || x.getAttribute('aria-label') || '?') + '=' + x.value));
  await sh(`${S.key}-form-filled`);
  if (SAVE) {
    await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(9000);
    out.errors = (await vis(page.locator('.Mui-error, .MuiFormHelperText-root')).allInnerTexts().catch(() => [])).filter(t => t.trim() && t !== '\u200b');
    out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
    out.url = page.url(); await sh(`${S.key}-after-save`);
    out.afterText = clean(await vis(page.locator('main')).last().innerText()).slice(0, 3000);
    const m = api.find(a => a.m === 'POST' && /\/reservations$/.test(a.url) && a.status < 300);
    if (m) { try { const j = JSON.parse(m.res); out.id = j.id; out.ref = j.ref ?? j.reservationRef; } catch {} }
    if (out.id || /reservations\/\d+/.test(out.url)) rec({ key: S.key, what: 'reservation (new form 29 Dec)', id: out.id ?? out.url.match(/reservations\/(\d+)/)?.[1], ref: out.ref, name: S.name });
  }
} catch (e) { out.error = String(e).slice(0, 400); await sh(`${S.key}-error`); }
out.api = api.filter(a => !/notification|presence/i.test(a.url)).map(a => `${a.m} ${a.url} ${a.status} ${a.req.slice(0, 600)} => ${a.res.slice(0, 300)}`);
fs.writeFileSync(`scratch/res29/p9-${S.key}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
