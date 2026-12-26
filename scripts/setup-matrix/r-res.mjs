// READ: find ERP reservation by lead name + B2B confirmation; print status, itinerary lines, allotment balance on given dates
import { get } from '../deep/api.mjs';
const [lead, conf, datesCsv] = process.argv.slice(2); const list = b => Array.isArray(b) ? b : (b?.items ?? b?.data ?? []);
let hit = null;
for (let t = 0; t < 12 && !hit; t++) { const rs = list((await get(`/reservations?Page=1&PageSize=25&Search=${encodeURIComponent(lead)}`)).body);
  for (const r of rs) { const lines = list((await get(`/reservations/${r.id}/itinerary`)).body); const line = lines.find(l => l.confirmationCode === conf); if (line) { hit = { r, lines, line }; break; } }
  if (!hit) await new Promise(r => setTimeout(r, 10000)); }
if (!hit) { console.log('not found'); process.exit(); }
const res = (await get(`/reservations/${hit.r.id}`)).body;
console.log('RES', hit.r.id, res.reservationNumber || res.code || res.number, 'status', JSON.stringify(res.status ?? res.statusName), 'booking', res.bookingStatus ?? '', 'total', res.totalAmount ?? res.total, res.currency ?? '');
for (const l of hit.lines) console.log('LINE', l.id, l.serviceName || l.title, '| status', JSON.stringify(l.status), '| supplierStatus', JSON.stringify(l.supplierStatus ?? l.confirmationStatus ?? null), '| conf', l.confirmationCode, '| onReq', l.isOnRequest ?? l.onRequest, '| amt', l.amount, l.costAmount ?? l.cost);
console.log('LINEKEYS', Object.keys(hit.line).join(','));
if (datesCsv) { const a = (await get('/suppliers/services/allotments/52')).body; for (const d of a.days.filter(d => datesCsv.split(',').includes(d.allotmentDate))) console.log('ALLOT', d.allotmentDate, 'p' + d.supplierProductId, 'm' + d.marketId, 'max', d.maxUnits, 'used', d.consumedUnits, 'bal', d.balance, 'req', d.isOnRequest, 'blk', d.isBlocked); }
