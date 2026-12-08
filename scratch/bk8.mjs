import { api, items } from '../scripts/seed/seed-lib.mjs';
console.log(items((await api('GET', '/core/application/statuses?Page=1&PageSize=100')).json).map(s => `${s.id} ${s.name} st${s.stage} ${s.code ?? ''}`).join(' | '));
console.log(JSON.stringify((await api('GET', '/reservations/451/itinerary/status/board')).json).slice(0, 700));
