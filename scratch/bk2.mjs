import { api, idOf } from '../scripts/seed/seed-lib.mjs';
const body = { arrivalDate: '2027-01-12', departureDate: '2027-01-15', agentId: 761, currencyId: 179, name: 'Al Noor - Khan family Dubai Jan 2027', exchangeTypeId: 60, isGroupBooking: false, itinerarySource: 1, reservationFor: 'Mr Imtiaz Khan', configurations: [{ id: 0, groupIndex: 1, adult: 2, child: 0, infant: 0, travelers: [] }], isActive: true };
const r = await api('POST', '/reservations', body); const id = idOf(r.json); console.log('res', id);
const rates = await api('POST', `/reservations/${id}/itinerary/contracted/rates`, { supplierProductId: 94, serviceDate: '2027-01-12', nights: 3, mealPlanCode: 'BB', pax: { adults: 2, children: 0, teens: 0, infants: 0, extraBeds: 0, rooms: 1 } });
console.log(JSON.stringify(rates.json).slice(0, 1500));
const d = (await api('GET', `/reservations/${id}`)).json; console.log(JSON.stringify(d).slice(0, 1200));
