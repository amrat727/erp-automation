// Works one enquiry on its detail page like a user: opened from the list (All tab, click the row), then actions in order.
//   REF=ENQ-000030 ACTS='[{"do":"assign","v":"Amrat"},{"do":"follow","v":"24 Dec 2026"},{"do":"note","v":"..."},{"do":"reply","v":"..."},
//        {"do":"attach","v":"C:/.../file.pdf"},{"do":"status","v":"In progress","reason":"..."}]' TAG=E1a node scripts/enquiry-validation/p2-work.mjs
import { session, shot, rec, typeDate, toast, clean } from './lib.mjs';
import fs from 'fs';
const REF = process.env.REF, TAG = process.env.TAG || REF, ACTS = JSON.parse(process.env.ACTS || '[]');
const { browser, page, log, api } = await session({ allowWrites: !process.env.BLOCK });
const vis = l => l.filter({ visible: true });
const out = { ref: REF, steps: [] };
async function openFromList() {
  await page.goto('/enquiries'); await page.waitForTimeout(9000);
  await vis(page.getByRole('tab', { name: /^All/ })).first().click(); await page.waitForTimeout(4000);
  const row = vis(page.locator('tbody tr')).filter({ hasText: REF }).first();
  out.listRow = clean(await row.innerText());
  await row.click(); await page.waitForTimeout(7000);
  out.header = clean(await vis(page.getByText(/^ENQ-\d{6}$/)).allInnerTexts().then(a => a.join(','))); out.url = page.url();
}
const detailText = async () => clean(await page.locator('body').innerText()).split('Page 1 of').pop();
try {
  await openFromList();
  for (const a of ACTS) {
    const st = { ...a }; const n0 = api.length;
    try {
      if (a.do === 'assign') {
        const c = vis(page.getByText('Assigned to', { exact: true })).last().locator('xpath=following::*[@role="combobox"][1]');
        await c.click(); await page.waitForTimeout(2000);
        st.options = await page.getByRole('option').allInnerTexts();
        await page.getByRole('option', { name: a.v, exact: true }).click();
      } else if (a.do === 'follow') {
        const i = vis(page.getByText('Follow up on', { exact: true })).last().locator('xpath=following::input[1]');
        await typeDate(page, i, a.v);
      } else if (a.do === 'note' || a.do === 'reply') {
        await vis(page.getByRole('button', { name: a.do === 'note' ? 'Internal Note' : 'Reply to customer' })).first().click(); await page.waitForTimeout(800);
        const box = vis(page.locator('textarea')).filter({ hasNot: page.locator('[aria-hidden=true]') }).first();
        st.placeholder = await box.getAttribute('placeholder'); await box.fill(a.v); await page.waitForTimeout(500);
        const btns = (await vis(page.getByRole('button')).allInnerTexts()).map(s => s.trim()).filter(s => /send|add|save|note/i.test(s)); st.buttons = btns;
        const b = vis(page.getByRole('button', { name: a.do === 'note' ? /^(Add note|Save note|Add Note|Save Note|Add|Save)$/ : /^Send Reply$/ })).first();
        await b.click();
      } else if (a.do === 'attach') {
        const fc = page.waitForEvent('filechooser', { timeout: 15000 });
        await vis(page.getByRole('button', { name: /^Attach$/ })).first().click();
        (await fc).setFiles(a.v);
      } else if (a.do === 'status') {
        const cur = vis(page.getByRole('button', { name: /^(New|In progress|Quoted|Won|Lost|Closed)$/ })).first();
        st.from = (await cur.innerText()).trim(); await cur.click(); await page.waitForTimeout(1200);
        await vis(page.getByRole('menuitem', { name: a.v, exact: true }).or(page.getByRole('option', { name: a.v, exact: true }))).first().click(); await page.waitForTimeout(2500);
        const dlg = page.locator('[role=dialog]').filter({ visible: true });
        if (await dlg.count()) { st.dialog = clean(await dlg.last().innerText());
          await page.screenshot({ path: `reports/Enquiry-Validation/shots/p2-${TAG}-${a.do}-dialog.png` });
          if (a.reason !== undefined) { const t = dlg.last().locator('textarea, input[type=text]').filter({ visible: true }).first(); if (await t.count()) await t.fill(a.reason); }
          if (a.dialogBtn !== 'none') { const ok = dlg.last().getByRole('button').filter({ hasNotText: /^Cancel$/ }).last(); st.dialogBtn = (await ok.innerText()).trim(); await ok.click(); } }
      } else if (a.do === 'edit') {
        await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(2500);
        const d = page.locator('[role=dialog]').last();
        for (const [ph, v] of Object.entries(a.fields || {})) { const i = d.getByPlaceholder(ph); await i.fill(String(v)); }
        if (a.priority) await d.getByRole('button', { name: a.priority, exact: true }).click();
        await d.getByRole('button', { name: 'Save' }).click();
      } else if (a.do === 'reload') { await openFromList(); }
      await page.waitForTimeout(4500);
      st.toast = await toast(page);
      st.calls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 220)}`);
      st.blocked = log.filter(l => l.startsWith('BLOCKED') && !/ai\/history/.test(l)).slice(-3);
    } catch (e) { st.error = e.message.slice(0, 300); }
    await shot(page, `p2-${TAG}-${out.steps.length + 1}-${a.do}`, false);
    out.steps.push(st);
    console.log(`${a.do} ${a.v ? String(a.v).slice(0, 40) : ''} | ${st.error ? 'ERR ' + st.error.slice(0, 200) : ''} | toast: ${st.toast?.replace(/[| ]+/g, ' ').slice(0, 120)} | ${(st.calls || []).join(' || ').slice(0, 400)}${st.dialog ? ' | DIALOG: ' + st.dialog.slice(0, 300) : ''}`);
  }
  out.final = await detailText(); await shot(page, `p2-${TAG}-final`);
} catch (e) { out.error = e.message.slice(0, 400); console.log('FATAL', out.error); await shot(page, `p2-${TAG}-fatal`); }
fs.writeFileSync(`scratch/enq23/p2-${TAG}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log('HEADER', out.header, out.url, '\nROW', out.listRow);
await browser.close();
