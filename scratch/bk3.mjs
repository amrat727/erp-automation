import { api } from '../scripts/seed/seed-lib.mjs';
const pax = { adults: 2, children: 0, teens: 0, infants: 0, extraBeds: 0, rooms: 1, roomList: [{ roomTypeId: 49, roomTypeName: 'Double', adults: 2, children: 0, teens: 0, infants: 0, extraBeds: 0, childExtraBeds: 0 }] };
for (const mp of ['BB', 'RO']) { const r = await api('POST', `/reservations/451/itinerary/contracted/rates`, { supplierProductId: 94, serviceDate: '2027-01-12', nights: 3, mealPlanCode: mp, pax }); console.log(mp, JSON.stringify(r.json).slice(0, 900)); }
