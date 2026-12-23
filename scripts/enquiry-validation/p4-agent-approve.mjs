// Own client agent (created from an enquiry): Overview > Edit > Status = Approved > Save, like a user.
import { session, shot, toast, clean } from './lib.mjs';
const AGENT = process.env.AGENT;
const { browser, page, api } = await session();
const vis = l => l.filter({ visible: true });
await page.goto(`/agents/${AGENT}`); await page.waitForTimeout(10000);
await vis(page.locator('main').getByRole('button', { name: /^Edit$/ })).last().click(); await page.waitForTimeout(3000);
const st = vis(page.getByText('Status', { exact: true })).last().locator('xpath=following::*[@role="combobox"][1]');
await st.click(); await page.waitForTimeout(1500);
console.log('options', await vis(page.getByRole('option')).allInnerTexts());
await vis(page.getByRole('option', { name: 'Approved', exact: true })).first().click(); await page.waitForTimeout(800);
await shot(page, `p4-agent${AGENT}-approve-form`, false);
const n0 = api.length; await vis(page.getByRole('button', { name: /^Save$/ })).first().click(); await page.waitForTimeout(8000);
console.log('toast', await toast(page)); console.log(api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 160)}`).join('\n'));
await shot(page, `p4-agent${AGENT}-approved`, false); await browser.close();
