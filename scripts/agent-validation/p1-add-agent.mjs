// Usage: SPEC=<json file or inline json> [SAVE=0] node scripts/agent-validation/p1-add-agent.mjs
// Agents > Add Agent like a sales user: basic details, financial and portal settings, Save. Logs every call; records the new agent.
import { session, shot, clean, rec } from './lib.mjs';
import fs from 'fs';
const raw = process.env.SPEC; const S = JSON.parse(raw.trim().startsWith('{') ? raw : fs.readFileSync(raw, 'utf8'));
const SAVE = process.env.SAVE !== '0';
const { browser, page } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = { key: S.key, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 1500)}`); });
const fields = async root => root.locator('input, textarea').filter({ visible: true }).evaluateAll(e => e.map(x => {
  const lab = x.closest('.MuiFormControl-root, .MuiTextField-root')?.querySelector('label')?.innerText || x.getAttribute('aria-label') || x.placeholder || x.name || '';
  return `${lab.trim()} [${x.type}]=${x.type === 'checkbox' ? x.checked : (x.value || '')}`; }).filter(s => !/^(Inactive|Active)? ?\[checkbox\]=(true|false)$/.test(s) && !/^ \[text\]=10$/.test(s)));
const combo = async (ph, typed, re, nth = 0) => { const c = vis(page.getByPlaceholder(ph)).nth(nth); await c.click(); if (typed) await page.keyboard.type(typed, { delay: 50 }); await page.waitForTimeout(1800);
  const o = vis(page.getByRole('option')).filter({ hasText: re }).first(); if (!(await o.count())) throw Error(`no option ${re} for ${ph}; have ${(await vis(page.getByRole('option')).allInnerTexts()).slice(0, 10).join(' / ')}`); await o.click(); await page.waitForTimeout(700); };
try {
  await page.goto('/agents'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(2000);
  await vis(page.getByRole('button', { name: /^Add Agent/ })).first().click(); await page.waitForTimeout(4000);
  const f = vis(page.locator('[role=dialog], main')).last();
  if (S.name != null) await vis(page.getByPlaceholder('Enter agent name')).first().fill(S.name);
  if (S.email != null) await vis(page.getByPlaceholder('Enter email')).first().fill(S.email);
  if (S.exch) await combo('Search exchange types', '', new RegExp(S.exch));
  if (S.country) await combo('Search countries', S.country.slice(0, 5), new RegExp('^' + S.country + '$'), 0);
  if (S.state) { await combo('Search states', S.state.slice(0, 5), new RegExp(S.state)).catch(e => { out.stateError = String(e).slice(0, 300); }); }
  if (S.city) { await combo('Search cities', S.city.slice(0, 4), new RegExp(S.city)).catch(e => { out.cityError = String(e).slice(0, 300); }); }
  if (S.nationality) await combo('Search countries', S.nationality.slice(0, 5), new RegExp('^' + S.nationality + '$'), 1);
  if (S.manager) await combo('Search users', '', new RegExp('^' + S.manager));
  if (S.status) { await f.getByText(S.status, { exact: true }).first().click(); await page.waitForTimeout(500); }
  if (S.currency) await combo('Select a currency', '', new RegExp(S.currency));
  if (S.credit) { const t = f.getByLabel('Credit').or(f.locator('input[type=checkbox]').filter({ has: page.locator('xpath=.') })).first(); await f.getByText('Credit', { exact: true }).first().locator('xpath=following::input[@type="checkbox"][1]').check(); await page.waitForTimeout(1200);
    out.afterCredit = (await fields(f)).join(' ; ');
    const lim = vis(f.getByPlaceholder('Credit limit').or(f.getByRole('textbox', { name: 'Credit limit' }))).first(); if (await lim.count()) await lim.fill(String(S.credit)); else out.noLimitField = true; }
  if (S.termType) await combo('Days after invoice', '', new RegExp(S.termType)).catch(async () => { const c = f.locator('input[value="Days after invoice"]').first(); await c.click(); await page.waitForTimeout(1000); await vis(page.getByRole('option', { name: S.termType })).first().click(); });
  if (S.termDays != null) await f.getByPlaceholder('Number of days').fill(String(S.termDays));
  out.filled = await fields(f); out.formText = clean(await f.innerText()).split('Basic details').pop().slice(0, 1800);
  await shot(page, `p1-${S.key}-filled`);
  if (SAVE) {
    await vis(f.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(7000);
    out.errors = (await vis(page.locator('.Mui-error, .MuiFormHelperText-root.Mui-error, [role=alert]')).allInnerTexts()).map(clean).filter(Boolean);
    out.url = page.url(); await shot(page, `p1-${S.key}-after`);
    const post = out.saves.find(x => /^POST \/agent\/agents 20/.test(x)); out.post = post ? post.slice(0, 600) : null;
    const id = (post || '').match(/"agentId":(\d+)/)?.[1]; if (id) { out.id = +id; out.code = (post.match(/"code":"([^"]+)"/) || [])[1]; rec({ type: 'agent', key: S.key, id: +id, code: out.code, name: S.name }); }
  } else out.errorsBeforeSave = (await vis(page.locator('.Mui-error')).allInnerTexts()).map(clean).filter(Boolean);
} catch (e) { out.error = String(e).slice(0, 500); await shot(page, `p1-${S.key}-error`); }
fs.writeFileSync(`scratch/agt23/p1-${S.key}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 7000));
await browser.close();
