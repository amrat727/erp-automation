import { api } from '../scripts/seed/seed-lib.mjs';
const pax = { adults: 2, children: 0, teens: 0, infants: 0, extraBeds: 0, rooms: 1, roomList: [{ roomTypeId: 49, roomTypeName: 'Double', adults: 2, children: 0, teens: 0, infants: 0, extraBeds: 0, childExtraBeds: 0 }] };
const a = await api('POST', `/reservations/451/itinerary/contracted`, { supplierProductId: 94, serviceDate: '2027-01-12', nights: 3, mealPlanCode: 'BB', pax, serviceContractId: 182, quantity: 1, details: 'Rover Room Burj Khalifa View, bed and breakfast', notes: '' });
console.log('ADD', JSON.stringify(a.json).slice(0, 1500));
