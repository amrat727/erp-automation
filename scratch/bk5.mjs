import { api } from '../scripts/seed/seed-lib.mjs';
const r = await api('POST', '/commercial/pricing-rules', { name: 'B2B hotels - standard markup 12%', notes: 'Default B2B markup on contracted hotels and resorts.', priority: 10, isActive: true, segment: 1, product: 'hotel', markupType: 1, value: 12 });
console.log(JSON.stringify(r.json).slice(0, 600));
const sim = await api('POST', '/commercial/pricing-rules/simulate', { agentId: 761, amount: 1000, currency: 'AED', product: 'hotel' }); console.log(JSON.stringify(sim.json).slice(0, 600));
