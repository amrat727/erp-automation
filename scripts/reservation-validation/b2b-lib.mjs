// B2B portal session (agent Sahil Chauhan, company dmc) from ../b2b-automation/playwright/.auth/b2b.json. Saves blocked unless allowWrites.
import { chromium } from '@playwright/test';
export async function b2b({ allowWrites = false } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ baseURL: 'https://b2b.nexgenpilot.com', storageState: '../b2b-automation/playwright/.auth/b2b.json', viewport: { width: 1500, height: 950 } });
  const log = [], api = [];
  await ctx.route(u => /pilottest\.runasp\.net|apiproxy\./.test(u.host), r => { const q = r.request();
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(q.method()) && !/negotiate|\/auth\/|search/i.test(q.url())) { log.push(`${allowWrites ? 'SENT' : 'BLOCKED'} ${q.method()} ${q.url().replace(/^https:\/\/[^/]+/, '')} ${(q.postData() || '').slice(0, 600)}`); return allowWrites ? r.continue() : r.abort(); }
    return r.continue(); });
  const page = await ctx.newPage(); page.setDefaultTimeout(45000);
  page.on('response', async r => { const m = r.request().method(); if (/apiproxy\.|pilottest/.test(r.url()) && m !== 'GET' && !/negotiate|\/auth\//.test(r.url())) api.push({ m, url: r.url().replace(/^https:\/\/[^/]+(\/pilot)?/, ''), status: r.status(), req: (r.request().postData() || '').slice(0, 1200), res: (await r.text().catch(() => '')).slice(0, 1200) }); });
  return { browser, ctx, page, log, api };
}
