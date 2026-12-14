// 14 Dec 2026: build reports/Audit-History/AUDIT-HISTORY.md from reports/Audit-History/crawl.json (made by scripts/probes/audit-history-crawl.mjs)
// plus the hand-checked findings in reports/Audit-History/findings.json.
import fs from 'fs';
const D = 'reports/Audit-History';
const crawl = JSON.parse(fs.readFileSync(`${D}/crawl.json`, 'utf-8'));
const findings = fs.existsSync(`${D}/findings.json`) ? JSON.parse(fs.readFileSync(`${D}/findings.json`, 'utf-8')) : [];
const rows = Object.values(crawl);
const latest = t => { const m = (t || '').match(/\n([^\n]+?) (created|updated|deactivated|reactivated|removed|deleted|inactivated)[^\n]*\n+(\d{2} \w{3} \d{4}, \d{1,2}:\d{2} [AP]M)/i); return m ? `${m[1]} ${m[2]} · ${m[3]}` : ''; };
const lines = [];
lines.push('# Audit History - every screen (DMC, 14 Dec 2026)', '',
  'How it was checked: every screen of the 87-screen map plus record pages was opened with saves blocked, every "Audit History" button was clicked,',
  'and the dialog was read (who, when, what, old → new), checked for raw JSON / ids / "null" / bad dates, and measured for text spilling out.',
  'Supplier 548 (Arabian Oryx, created today) was compared field by field with the saves I made, and long text was saved on it to see the layout.', '');
const withBtn = rows.filter(r => r.buttons?.length), noBtn = rows.filter(r => !r.buttons?.length);
lines.push(`**Screens checked:** ${rows.length} · **with Audit History:** ${withBtn.length} · **without:** ${noBtn.length}`, '');
if (findings.length) {
  lines.push('## Findings', '', '| # | Where | What is wrong | Jira |', '|---|---|---|---|');
  findings.forEach((f, i) => lines.push(`| ${i + 1} | ${f.where} | ${f.what} | ${f.jira || '-'} |`));
  lines.push('');
}
lines.push('## Every screen', '', '| Group | Screen | Button(s) | Changes | Latest entry | Problems seen | Screenshot |', '|---|---|---|---|---|---|---|');
for (const r of rows) {
  const d = r.dialogs || [];
  const probs = [...new Set(d.flatMap(x => [...(x.smells || []), ...(x.expandedSmells || []), ...((x.layout?.bad || []).map(b => 'layout: ' + b)), ...(x.layout?.hScroll ? ['horizontal scroll'] : []), ...(x.error ? [x.error] : [])]))];
  lines.push(`| ${r.group} | ${r.name} | ${r.buttons?.join(', ') || '**none**'} | ${d.map(x => x.count ?? (x.empty ? 'empty' : '?')).join(', ') || '-'} | ${d.map(x => latest(x.text)).filter(Boolean)[0] || '-'} | ${probs.join('; ').replace(/\|/g, '/') || (r.error ? 'error: ' + r.error.slice(0, 80) : '-')} | ${d.map(x => `[shot](${x.shot})`).join(' ')} |`);
}
fs.writeFileSync(`${D}/AUDIT-HISTORY.md`, lines.join('\n') + '\n');
console.log('written', `${D}/AUDIT-HISTORY.md`, rows.length, 'screens');
