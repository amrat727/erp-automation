import { session, postJournal, addToBook } from './post-lib.mjs';
const { browser, page, log } = await session();
const E = { key: 'E0-capital', date: '22 Dec 2026', narration: 'Additional share capital introduced by the partners - Emirates NBD transfer', reference: 'TT 4471902',
  lines: [{ acc: '1110', desc: 'Capital received by bank transfer', dr: 50000 }, { acc: '3000', desc: 'Partners capital contribution', cr: 50000 }] };
const r = await postJournal(page, E); console.log(JSON.stringify(r, null, 1));
if (r.status < 300) addToBook({ event: 'E0', type: 'Journal', number: r.number, id: r.id, date: '2026-12-22', narration: E.narration, lines: E.lines.map(l => ({ acc: l.acc, dr: l.dr || 0, cr: l.cr || 0 })) });
console.log(log.filter(x => !/ai\/history/.test(x)).join('\n'));
await browser.close();
