import { session, postJournal, addToBook } from './post-lib.mjs';
const { browser, page, log } = await session();
const J = [
 { ev: 'E10a', key: 'E10a-rent', date: '22 Dec 2026', iso: '2026-12-22', narration: 'Office rent December 2026 - Al Fahidi office, Bur Dubai (cheque 000318)', reference: 'CHQ 000318',
   lines: [{ acc: '6200', desc: 'Office rent - December 2026', dr: 12500 }, { acc: '1110', desc: 'Cheque 000318 to Al Fahidi Properties LLC', cr: 12500 }] },
 { ev: 'E10b', key: 'E10b-bankcharges', date: '22 Dec 2026', iso: '2026-12-22', narration: 'Emirates NBD account maintenance and transfer charges - December 2026', reference: 'ENBD-SC-1226',
   lines: [{ acc: '6500', desc: 'Bank charges December 2026', dr: 52.5 }, { acc: '1110', desc: 'Debited by Emirates NBD', cr: 52.5 }] },
 { ev: 'E11a', key: 'E11a-laptop', date: '22 Dec 2026', iso: '2026-12-22', narration: 'Dell Latitude 7450 laptop for the reservations team - Jumbo Electronics invoice 88213', reference: 'JE-INV-88213',
   lines: [{ acc: '1500', desc: 'Dell Latitude 7450 laptop', dr: 4299 }, { acc: '1110', desc: 'Paid by bank transfer to Jumbo Electronics', cr: 4299 }] },
 { ev: 'E11b', key: 'E11b-depreciation', date: '31 Dec 2026', iso: '2026-12-31', narration: 'Depreciation December 2026 - office equipment (36 months straight line)', reference: 'DEP-1226',
   lines: [{ acc: '6600', desc: 'Depreciation - Dell Latitude 7450', dr: 119.42 }, { acc: '1590', desc: 'Accumulated depreciation - IT hardware', cr: 119.42 }] },
 { ev: 'E12', key: 'E12-salary', date: '31 Dec 2026', iso: '2026-12-31', narration: 'Salaries for December 2026 - accrued, paid through WPS on 3 Jan 2027', reference: 'PAY-1226',
   lines: [{ acc: '6100', desc: 'Staff salaries December 2026', dr: 38000 }, { acc: '2400', desc: 'Salaries payable December 2026', cr: 38000 }] },
];
for (const E of J) {
  try {
    const r = await postJournal(page, E);
    console.log(E.ev, r.status, r.number, r.id, r.status >= 300 ? r.body : '');
    if (r.status < 300) addToBook({ event: E.ev, type: 'Journal', number: r.number, id: r.id, date: E.iso, narration: E.narration, lines: E.lines.map(l => ({ acc: l.acc, dr: l.dr || 0, cr: l.cr || 0 })) });
  } catch (e) { console.log(E.ev, 'ERROR', e.message.slice(0, 300)); }
}
console.log(log.filter(x => /SENT/.test(x)).map(x => x.slice(0, 160)).join('\n'));
await browser.close();
