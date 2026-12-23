// Prints the outcome of wrong-input cases (scratch/enq23/p1-<key>.json)
import fs from 'fs';
for (const k of process.argv.slice(2)) { const o = JSON.parse(fs.readFileSync(`scratch/enq23/p1-${k}.json`, 'utf8'));
  const post = o.post || o.api?.find(a => a.m === 'POST' && /\/crm\/enquiries$/.test(a.url));
  const msgs = (o.formAfter || '').split('\n').filter(l => /required|must|invalid|valid|before|after|least|cannot|can.t|negative|greater|less|reached|max|long|error/i.test(l)).join(' / ');
  console.log(`${k} | ${post ? `HTTP ${post.status} ${post.res.slice(0, 200)}` : (o.blocked?.length ? 'BLOCKED by me' : 'not sent')} | dialog open: ${o.dialogOpen} | on screen: ${msgs || '-'} | toast: ${(o.toast || '').replace(/[| ]+/g, ' ').trim().slice(0, 150)}${o.error ? ' | ERR ' + o.error.slice(0, 100) : ''}${o.id ? ' | CREATED ' + o.ref : ''}`); }
