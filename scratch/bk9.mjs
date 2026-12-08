import { api } from '../scripts/seed/seed-lib.mjs';
const it = (await api('GET', '/reservations/451/itinerary')).json[0];
const sell = Math.round(it.cost * 1.12 * 100) / 100;
const p = await api('PUT', `/reservations/451/itinerary/${it.id}/pricing`, { amount: sell, currency: 'AED', focCount: 0, taxScheme: it.taxScheme, sellTaxAmount: 0, discountType: 0, discountValue: 0, discountAmount: 0, cost: it.cost, costTaxAmount: 0, markupType: 1, markupValue: 12, commissionType: 0, commissionValue: 0, commissionAmount: 0, commissionDue: it.commissionDue });
const back = (await api('GET', '/reservations/451/itinerary')).json[0]; console.log('after pricing', back.amount, back.cost, back.markupType, back.markupValue);
const s = await api('PUT', `/reservations/451/itinerary/status`, { itemIds: [it.id], statusId: 57, confirmationCode: 'RVD-260117-4482', note: 'Confirmed by Rove Downtown reservations', changes: [{ itemId: it.id, statusId: 57, confirmationCode: 'RVD-260117-4482' }] });
const r = (await api('GET', '/reservations/451')).json; console.log('res status', r.status.name);
const un = (await api('GET', '/accounts/agent-invoices/uninvoiced')).json; console.log('uninvoiced', JSON.stringify(un).slice(0, 600));
