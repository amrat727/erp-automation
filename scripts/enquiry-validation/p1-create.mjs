// Creates one enquiry through Enquiries > Add Enquiry, like a user. Spec = JSON in env SPEC (see PLAN.md E1-E3).
//   SPEC='{"key":"E1",...}' node scripts/enquiry-validation/p1-create.mjs        (BLOCK=1 -> saves blocked, for wrong-input checks)
import { session, shot, rec, typeDate, pick, toast, clean } from './lib.mjs';
import fs from 'fs';
const s = JSON.parse(process.env.SPEC); const BLOCK = !!process.env.BLOCK;
const { browser, page, log, api } = await session({ allowWrites: !BLOCK });
const out = { key: s.key, spec: s };
try {
  await page.goto('/enquiries'); await page.waitForTimeout(9000);
  await page.getByRole('button', { name: 'Add Enquiry' }).click(); await page.waitForTimeout(3000);
  const d = page.locator('[role=dialog]').last();
  if (s.source) await pick(page, d.getByPlaceholder('Select source'), '', new RegExp(`^${s.source}$`));
  if (s.priority) await d.getByRole('button', { name: s.priority, exact: true }).click();
  if (s.agent) await pick(page, d.getByPlaceholder('None — a direct customer'), s.agent, new RegExp(s.agent, 'i'));
  if (s.name !== undefined) await d.getByPlaceholder(/^(Full name|Defaults to the agency)$/).fill(s.name);
  if (s.email !== undefined) await d.getByPlaceholder('Enter email').fill(s.email);
  if (s.phone !== undefined) await d.getByPlaceholder('Enter phone').fill(s.phone);
  if (s.subject !== undefined) await d.getByPlaceholder('e.g. Family holiday in Dubai').fill(s.subject);
  if (s.destination) await d.getByPlaceholder('Enter destination').fill(s.destination);
  const dates = d.getByPlaceholder('DD MMM YYYY');
  if (s.from) await typeDate(page, dates.nth(0), s.from);
  if (s.to) await typeDate(page, dates.nth(1), s.to);
  for (const k of ['Adults', 'Children', 'Infants']) if (s[k.toLowerCase()] !== undefined) { const i = d.getByRole('textbox', { name: k, exact: true }); await i.fill(String(s[k.toLowerCase()])); await page.keyboard.press('Tab'); }
  await page.waitForTimeout(800);
  out.afterTravellers = clean(await d.innerText()).slice(0, 2500);
  if (s.childAges) { const ages = d.getByLabel(/age/i); out.ageFields = await ages.count(); for (let i = 0; i < Math.min(out.ageFields, s.childAges.length); i++) await ages.nth(i).fill(String(s.childAges[i])); }
  if (s.products?.length) { const pid = await d.getByPlaceholder(/products of interest/i).getAttribute('id'); const pin = page.locator(`[id="${pid}"]`);
    for (const p of s.products) { await pick(page, pin, p, new RegExp(`^${p}`, 'i')); await page.keyboard.press('Escape').catch(() => {}); } }
  if (s.budget !== undefined) await d.getByRole('spinbutton', { name: 'Budget' }).fill(String(s.budget));
  if (s.currency) await pick(page, d.getByPlaceholder('Select currency'), s.currency, new RegExp(`^${s.currency}`));
  if (s.asked) await d.getByPlaceholder('Enter what they asked for').fill(s.asked);
  if (s.assign) await pick(page, d.getByPlaceholder('Nobody'), '', new RegExp(s.assign, 'i'));
  if (s.followUp) await typeDate(page, dates.nth(2), s.followUp);
  await page.waitForTimeout(800); await d.screenshot({ path: `reports/Enquiry-Validation/shots/p1-${s.key}-form.png` }).catch(() => {});
  out.form = clean(await d.innerText());
  await d.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(6000);
  out.toast = await toast(page);
  out.dialogOpen = await d.isVisible().catch(() => false);
  if (out.dialogOpen) out.formAfter = clean(await d.innerText());
  out.errors = clean(await d.locator('.Mui-error, [class*=error], [role=alert]').allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
  out.url = page.url();
  await shot(page, `p1-${s.key}-after-save`);
  const post = api.find(a => a.m === 'POST' && /\/crm\/enquiries$/.test(a.url));
  if (post) { out.post = post; let j; try { j = JSON.parse(post.res); } catch {} out.id = j?.id ?? j?.data?.id; out.ref = j?.ref ?? j?.data?.ref;
    if (post.status < 300 && !BLOCK) rec({ type: 'enquiry', key: s.key, id: out.id, ref: out.ref, name: s.name }); }
} catch (e) { out.error = e.message.slice(0, 500); await shot(page, `p1-${s.key}-error`); }
out.blocked = log.filter(l => l.startsWith('BLOCKED') && !/ai\/history/.test(l));
fs.writeFileSync(`scratch/enq23/p1-${s.key}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify({ ...out, afterTravellers: undefined, form: out.form?.slice(0, 900) }, null, 1));
await browser.close();
