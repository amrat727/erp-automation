// 29/30 Dec (v1.0.2) shared bits for the p15-* scripts on booking 000894: open the booking, guard that the header shows 000894.
import { session, shot, clean } from './lib.mjs';
export { clean };
export const vis = l => l.filter({ visible: true });
export async function start({ allowWrites = false, ID = '894', TAG = 'A' } = {}) {
  const s = await session({ allowWrites }); const { page } = s; await page.setViewportSize({ width: 1500, height: 1400 });
  const REF = String(ID).padStart(6, '0');
  const sh = n => shot(page, `../29dec/shots/${TAG}-${n}`);
  const main = () => vis(page.locator('main')).last();
  const shownRef = () => page.evaluate(() => { const e = [...document.querySelectorAll('main *')].find(x => /^\d{6}$/.test(x.textContent.trim()) && x.children.length === 0 && x.getBoundingClientRect().top > 90 && x.getBoundingClientRect().top < 220 && x.offsetParent); return e ? e.textContent.trim() : null; });
  const toTop = () => page.evaluate(() => { window.scrollTo(0, 0); for (const e of document.querySelectorAll('*')) if (e.scrollTop > 0) e.scrollTop = 0; });
  const guard = async k => { let r = null; for (let i = 0; i < 10 && !r; i++) { r = await shownRef(); if (!r) { await toTop(); await page.waitForTimeout(1500); } } if (!page.url().includes('/reservations/' + ID)) throw Error('WRONG PAGE ' + page.url() + ' - step ' + k + ' stopped'); if (r !== REF) throw Error('WRONG BOOKING on screen: ' + r + ' (wanted ' + REF + ') - step ' + k + ' stopped'); return r; };
  const open = async (tab) => { await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 150000 }); await page.waitForTimeout(4000); await guard('open');
    if (tab) { await vis(page.getByRole('tab', { name: new RegExp('^' + tab) })).first().click(); await page.waitForTimeout(3500); await guard('tab ' + tab); } };
  const tip = async () => clean(await vis(page.locator('[role=tooltip]')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
  const toast = async () => clean(await vis(page.locator('.MuiAlert-message, [role=alert], .notistack-MuiContent, [class*=Snackbar]')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
  const btns = async loc => (await vis(loc.locator('button')).evaluateAll(e => e.map(b => (b.innerText.trim() || b.getAttribute('aria-label') || b.title || '?') + (b.disabled ? '[dis]' : ''))));
  const inputs = async loc => vis(loc.locator('input, textarea, [role=combobox]')).evaluateAll(e => e.map(x => (x.placeholder || x.getAttribute('aria-label') || x.name || x.id || '?') + '=' + (x.value ?? x.innerText) + (x.disabled ? '[dis]' : '')));
  return { ...s, REF, sh, main, guard, open, tip, toast, btns, inputs };
}
