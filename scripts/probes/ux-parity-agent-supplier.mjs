// 15 Dec 2026 (READ-ONLY, DMC): Agent vs Supplier record parity + "edit mode" check.
// For one agent and one supplier: list the record's tabs, then on every tab record headings, field labels, table columns, buttons,
// and how many inputs are EDITABLE as soon as the tab opens (before any Edit click). Saves are BLOCKED.
// Output: reports/UX-Review/parity.json + shots/parity-*.png
// Usage: node scripts/probes/ux-parity-agent-supplier.mjs [agentId] [supplierId]
import fs from 'fs';
import { open } from '../lib/probe-lib.mjs';
const OUT = 'reports/UX-Review'; fs.mkdirSync(OUT + '/shots', { recursive: true });
const agentId = process.argv[2] || '762', supplierId = process.argv[3] || '409';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1366, height: 768 });

const read = () => page.evaluate(() => {
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const main = document.querySelector('main') || document.body;
  const t = el => (el.innerText || el.ariaLabel || el.title || el.placeholder || '').replace(/\s+/g, ' ').trim();
  const inputs = [...main.querySelectorAll('input:not([type=hidden]), textarea, select, [role=combobox], [role=switch], [role=checkbox]')].filter(vis);
  const editable = inputs.filter(i => !i.disabled && !i.readOnly && i.getAttribute('aria-disabled') !== 'true' && i.getAttribute('aria-readonly') !== 'true' && !i.closest('fieldset[disabled]') && !/search/i.test(i.placeholder || '') && !i.closest('[role=search], thead'));
  return {
    headings: [...main.querySelectorAll('h1,h2,h3,h4,legend')].filter(vis).map(t).filter(Boolean),
    labels: [...new Set([...main.querySelectorAll('label, dt, [class*=label]')].filter(vis).map(t).filter(s => s && s.length < 60))],
    columns: [...main.querySelectorAll('thead th')].filter(vis).map(t).filter(Boolean),
    buttons: [...new Set([...main.querySelectorAll('button')].filter(vis).map(t).filter(Boolean))],
    inputs: inputs.length,
    editableNow: editable.map(i => (i.labels?.[0]?.innerText || i.name || i.placeholder || i.ariaLabel || i.id || i.tagName).replace(/\s+/g, ' ').trim()).slice(0, 30),
  };
});

const result = {};
for (const [kind, base] of [['agent', `/agents/${agentId}/overview`], ['supplier', `/suppliers/${supplierId}/overview`]]) {
  await page.goto(base); await page.waitForTimeout(9000);
  // the record's own tabs: links under the same record path, or role=tab
  const root = base.replace(/\/overview$/, '');
  const tabs = await page.evaluate(root => {
    const links = [...document.querySelectorAll('a[href]')].map(a => ({ name: a.innerText.replace(/\s+/g, ' ').trim(), href: new URL(a.href).pathname })).filter(l => l.href.startsWith(root + '/') && l.name);
    const roleTabs = [...document.querySelectorAll('[role=tab]')].map(t => ({ name: t.innerText.replace(/\s+/g, ' ').trim(), href: null })).filter(t => t.name);
    const seen = new Set(); return [...links, ...roleTabs].filter(l => !seen.has(l.name) && seen.add(l.name));
  }, root);
  result[kind] = { url: base, tabs: tabs.map(t => t.name), pages: {} };
  for (const tb of tabs) {
    if (tb.href) { await page.goto(tb.href); await page.waitForTimeout(7000); }
    else { await page.getByRole('tab', { name: tb.name, exact: true }).first().click().catch(() => {}); await page.waitForTimeout(5000); }
    const r = await read(); r.url = page.url().replace(/^https:\/\/[^/]+/, '');
    r.shot = `shots/parity-${kind}-${tb.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    await page.screenshot({ path: `${OUT}/${r.shot}`, fullPage: true });
    result[kind].pages[tb.name] = r;
    console.log(`${kind} > ${tb.name}: labels=${r.labels.length} cols=${r.columns.length} editableNow=${r.editableNow.length} buttons=${r.buttons.slice(0, 8).join(' | ')}`);
  }
}
fs.writeFileSync(OUT + '/parity.json', JSON.stringify(result, null, 1));
if (log.length) fs.writeFileSync(OUT + '/parity-blocked-writes.log', log.join('\n'));
await browser.close();
