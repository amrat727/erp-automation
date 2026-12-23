// READ-ONLY: dump the audit trail of records (API GET /core/audit) as one line per entry: time, user, entity, action, property old -> new.
//   node scripts/audit-validation/ledger.mjs Agent:832 Reservation:833 ...   (writes scratch/audit23/ledger-<Entity>-<id>.txt)
import fs from 'fs';
import { execFileSync } from 'child_process';
fs.mkdirSync('scratch/audit23', { recursive: true });
for (const a of process.argv.slice(2)) {
  const [ent, id] = a.split(':');
  const raw = execFileSync('node', ['scripts/lib/api-get.mjs', `core/audit?entityName=${ent}&entityId=${id}&includeChildren=true&pageSize=500`], { env: { ...process.env, MAX: '4000000' }, maxBuffer: 1e8 }).toString();
  const body = raw.slice(raw.indexOf('\n') + 1); let j; try { j = JSON.parse(body); } catch { console.log(a, 'NOT JSON', raw.slice(0, 200)); continue; }
  const items = j.items || j; const lines = [];
  for (const e of [...items].reverse()) {
    const ch = (e.changes || []).map(c => `${c.propertyName}: ${c.oldValue ?? '-'} -> ${c.newValue ?? '-'}`.slice(0, 160));
    lines.push(`${e.changedAt?.slice(0, 16)} ${e.userName} ${e.action} ${e.entityName}#${e.entityId} "${e.entityLabel ?? ''}" | ${ch.join(' ; ')}`);
  }
  fs.writeFileSync(`scratch/audit23/ledger-${ent}-${id}.txt`, lines.join('\n'));
  console.log(`== ${a}: ${items.length} entries (total ${j.totalCount ?? '?'})`); console.log(lines.map(l => l.slice(0, 230)).join('\n'));
}
