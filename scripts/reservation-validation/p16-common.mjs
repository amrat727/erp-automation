// 30 Dec (v1.0.2) READ-ONLY helpers for p16-* scripts: writes are blocked (session allowWrites:false).
// Workspace tabs keep other records in the DOM off-screen (negative x), so everything is scoped to the ON-SCREEN booking panel.
import { session, shot, clean } from './lib.mjs';
export { clean };
export async function start(w = 1500, h = 1400) {
  const s = await session({ allowWrites: false }); await s.page.setViewportSize({ width: w, height: h });
  const page = s.page; const vis = l => l.filter({ visible: true });
  const sh = (n, full = true) => shot(page, `../29dec/shots/B-${n}`, full);
  const tip = async () => clean(await vis(page.locator('[role=tooltip]')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
  const root = id => page.locator(`xpath=//*[@id="reservation-sections-${id}"]/ancestor::*[.//button[@aria-label="Copy reference"]][1]`).first();
  // the booking really on screen: a 6-digit ref next to "Copy reference" whose box is inside the viewport
  const shownRef = () => page.evaluate(() => { const vw = innerWidth; const b = [...document.querySelectorAll('button[aria-label="Copy reference"]')].map(x => ({ x, r: x.getBoundingClientRect() })).filter(o => o.r.width > 0 && o.r.left >= 0 && o.r.left < vw && o.r.top >= 0 && o.r.top < innerHeight);
    if (!b.length) return null; const p = b[0].x.parentElement; const m = (p.innerText || '').match(/\d{6}/); return m ? m[0] : null; });
  const guard = async (want, k) => { const r = await shownRef(); if (r !== want) throw Error('WRONG BOOKING on screen: ' + r + ' (wanted ' + want + ') at ' + k); };
  const openRes = async id => { const want = String(id).padStart(6, '0'); await page.goto(`/reservations/${id}`); await page.locator(`#reservation-sections-${id}`).waitFor({ timeout: 150000 }).catch(() => {}); await page.waitForTimeout(4000);
    for (let i = 0; i < 12 && (await shownRef()) !== want; i++) await page.waitForTimeout(1500); return shownRef(); };
  return { ...s, vis, sh, tip, root, shownRef, guard, openRes };
}
