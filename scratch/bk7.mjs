import { api } from '../scripts/seed/seed-lib.mjs';
console.log(JSON.stringify((await api('GET', '/reservations/451/itinerary')).json).slice(0, 1500));
console.log('STATUSES', JSON.stringify((await api('GET', '/reservations/status-options')).json).slice(0, 300), JSON.stringify((await api('GET', '/core/reservation-statuses')).json).slice(0, 600));
