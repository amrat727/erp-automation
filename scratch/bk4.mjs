import { api } from '../scripts/seed/seed-lib.mjs';
console.log(JSON.stringify((await api('GET', '/commercial/pricing-rules?Page=1&PageSize=50')).json).slice(0, 800));
