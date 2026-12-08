import { api, registry } from '../scripts/seed/seed-lib.mjs';
for (const [k, id] of Object.entries(registry.agent)) {
  const c = (await api('GET', `/agent/agents/${id}/credit`)).json;
  const inv = ((await api('GET', `/accounts/agent-invoices?agentId=${id}&page=1&pageSize=50`)).json.items || []).map(i => `${i.number} ${i.currencyCode} ${i.totalAmount} paid ${i.paidAmount ?? i.amountPaid ?? '?'} st${i.status}`);
  console.log(k, JSON.stringify(c).slice(0, 260), '|', inv.join('; '));
}
console.log('uninvoiced', JSON.stringify((await api('GET', '/accounts/agent-invoices/uninvoiced')).json.map(u => u.reservationRef + ' ' + u.currencyCode + ' ' + u.toInvoice)));
