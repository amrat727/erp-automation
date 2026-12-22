// Our documents: accountant-expected journal vs what the system posted (from after-journals.json)
import fs from 'fs';
const J = JSON.parse(fs.readFileSync('scratch/acct22/after-journals.json', 'utf8'));
const E = [
 ['E0', 'Share capital paid in', 'JV-2026-00305', [['1110', 50000, 0], ['3000', 0, 50000]]],
 ['E10a', 'Office rent Al Fahidi (cheque)', 'JV-2026-00306', [['6200', 12500, 0], ['1110', 0, 12500]]],
 ['E10b', 'Bank charges', 'JV-2026-00307', [['6500', 52.5, 0], ['1110', 0, 52.5]]],
 ['E11a', 'Dell laptop purchase', 'JV-2026-00308', [['1500', 4299, 0], ['1110', 0, 4299]]],
 ['E11b', 'Laptop depreciation Dec', 'JV-2026-00309', [['6600', 119.42, 0], ['1590', 0, 119.42]]],
 ['E12', 'December salaries accrued', 'JV-2026-00310', [['6100', 38000, 0], ['2400', 0, 38000]]],
 ['E9', 'Contra: bank to petty cash', 'CV-2026-00001', [['1010', 2000, 0], ['1110', 0, 2000]]],
 ['E1x', 'INV-2026-00030 (hotel 000819, VAT 5% chosen)', 'JV-2026-00311', [['1200', 840, 0], ['4100', 0, 800], ['2300', 0, 40]], 'VAT code chosen but tax amount not calculated - posted without VAT'],
 ['E1x', 'Cancel INV-2026-00030 (reversal)', 'JV-2026-00312', [['4100', 800, 0], ['1200', 0, 800]], 'mirror of what was posted'],
 ['E1', 'INV-2026-00031 hotel 000819', 'JV-2026-00313', [['1200', 840, 0], ['4100', 0, 800], ['2300', 0, 40]]],
 ['E4', 'INV-2026-00032 USD 228.73 @3.6725 (000820)', 'JV-2026-00314', [['1200', 840.01, 0], ['4100', 0, 800.02], ['2300', 0, 39.99]]],
 ['E13a', 'INV-2026-00033 hotel 000821', 'JV-2026-00315', [['1200', 840, 0], ['4100', 0, 800], ['2300', 0, 40]]],
 ['E3', 'RCT-2026-00002 receipt AED 1,680', 'JV-2026-00316', [['1110', 1680, 0], ['1200', 0, 1680]]],
 ['E4b', 'RCT-2026-00003 receipt USD 228.73', 'JV-2026-00317', [['1120', 840.01, 0], ['1200', 0, 840.01]]],
 ['E6', 'PI-2026-00008 Bastakiya (000819)', 'JV-2026-00318', [['5100', 800, 0], ['1400', 40, 0], ['2100', 0, 840]]],
 ['E6b', 'PI-2026-00009 Bastakiya USD (000820)', 'JV-2026-00319', [['5100', 800.02, 0], ['1400', 39.99, 0], ['2100', 0, 840.01]]],
 ['E8', 'PAY-2026-00001 pay Bastakiya', 'JV-2026-00320', [['2100', 840, 0], ['1110', 0, 840]]],
 ['E13', 'CN-2026-00014 cancellation 000821 (420 refundable)', 'JV-2026-00321', [['4100', 400, 0], ['2300', 20, 0], ['1200', 0, 420]], 'retained 400 stays as Hotel Sales; 4210 Cancellation Fees would show it better'],
 ['E13b', 'Refund of credit to agent', 'JV-2026-00322', [['1200', 420, 0], ['1110', 0, 420]]],
 ['E13c', 'PI-2026-00010 hotel cancellation charge', 'JV-2026-00323', [['5100', 400, 0], ['1400', 20, 0], ['2100', 0, 420]]],
 ['E5', 'RCT-2026-00004 agent advance AED 2,000', 'JV-2026-00324', [['1110', 2000, 0], ['1200', 0, 2000]], 'system keeps advances in 1200 (negative receivable) - 2200 Agent Deposits not used'],
 ['E16', 'INV-2026-00034 city tour add-on (Service Accounts: City Tour -> 4120)', 'JV-2026-00325', [['1200', 199.5, 0], ['4120', 0, 190], ['2300', 0, 9.5]], 'mapping set on Service Accounts'],
];
const res = [];
for (const [ev, what, no, exp, note] of E) {
  const j = J.find(x => x.header.number === no); const act = (j?.lines || []).map(l => [l.accountCode, l.baseDebit, l.baseCredit]);
  const key = a => a.map(x => x.join(':')).sort().join(' ');
  const ok = j && key(act) === key(exp);
  res.push({ ev, what, journal: no, date: j?.header.entryDate, expected: exp.map(x => `${x[0]} ${x[1] ? 'Dr ' + x[1] : 'Cr ' + x[2]}`).join(', '), actual: act.map(x => `${x[0]} ${x[1] ? 'Dr ' + x[1] : 'Cr ' + x[2]}`).join(', '), match: ok ? 'YES' : 'NO', note: note || '' });
}
fs.writeFileSync('scratch/acct22/ours.json', JSON.stringify(res, null, 1));
res.forEach(r => console.log(r.match, r.ev, r.journal, r.date, r.what, r.match === 'NO' ? `\n     expected ${r.expected}\n     actual   ${r.actual}` : ''));
const rec = J.filter(x => /Al Fahidi/.test(x.header.narration) && x.header.number !== 'JV-2026-00306'); console.log('recurring journal posts (should be none while paused):', rec.map(x => x.header.number));
