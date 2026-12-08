// 8 Dec 2026 (WRITE, NEW company only): back-office bookings for the B2B agencies from data/real-company/bookings.json:
// reservation + travellers + contracted lines (hotel / transfer / activity / visa) priced from the contracts with a markup,
// confirmation numbers, then agent invoice, agent receipts, and for travelled bookings supplier invoices + supplier payments.
// Re-runnable: a booking already in registry.booking is not created again and every money step checks what is already there.
import fs from 'fs';
import { api, idOf, note, registry } from './seed-lib.mjs';
const D = JSON.parse(fs.readFileSync('data/real-company/bookings.json', 'utf-8'));
const only = process.argv[2] ? process.argv[2].split(',') : null;
const TODAY = '2026-12-08';
const D_AGENT = Object.fromEntries(JSON.parse(fs.readFileSync('data/real-company/agents.json', 'utf-8')).agents.map(a => [a.key, a.termDays || 7])); // payment terms (days)
const ST = { pending: 54, onrequest: 55, confirmed: 57, cancelled: 59 };
const ROOM = { 1: [48, 'Single'], 2: [49, 'Double'], 3: [51, 'Triple'] };
const ACC = registry.account;   // code -> id
const REV = { hotel: ACC['4100'], transfer: ACC['4110'], activity: ACC['4120'], visa: ACC['4130'] };
const COST = { hotel: ACC['5100'], transfer: ACC['5110'], activity: ACC['5120'], visa: ACC['5130'] };
const BANK = { AED: ACC['1110'], USD: ACC['1120'], EUR: ACC['1130'], INR: ACC['1140'], GBP: ACC['1160'], SAR: ACC['1170'] };
const r2 = n => Math.round(n * 100) / 100;
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const code = (sup, i, b) => `${sup.replace(/[^A-Z]/gi, '').slice(0, 3).toUpperCase()}-${b.arrival.replace(/-/g, '').slice(2)}-${String(4100 + (b.key.length * 37 + i * 211) % 5800)}`;

for (const b of D.bookings) {
  if (only && !only.includes(b.key)) continue;
  const agentId = registry.agent[b.agent];
  const cur = b.currency === 'AED' ? 179 : registry.currency[b.currency];
  let id = registry.booking?.[b.key];
  const body = { arrivalDate: b.arrival, departureDate: b.departure, agentId, currencyId: cur, name: b.name, exchangeTypeId: registry.exchangeType['Corporate Rate'], isGroupBooking: false, itinerarySource: 1,
    reservationFor: b.pax[0].slice(0, 3).join(' '), clientReference: `${b.agent.slice(0, 3).toUpperCase()}/${b.arrival.slice(2, 4)}/${String(1000 + b.key.length * 53).slice(-4)}`, remarks: b.remark ?? null,
    configurations: [{ id: 0, groupIndex: 1, adult: b.pax.length, child: 0, infant: 0, travelers: [] }], isActive: true };
  if (!id) {
    const r = await api('POST', '/reservations', body);
    id = idOf(r.json); if (!id) { console.log(`!! ${b.key} not created`); continue; }
    note('booking', b.key, id);
  } else {
    const cur0 = (await api('GET', `/reservations/${id}`)).json;
    if (cur0.name !== b.name || cur0.arrivalDate !== b.arrival) await api('PUT', `/reservations/${id}`, { ...cur0, ...body, configurations: cur0.configurations });
  }
  const res = (await api('GET', `/reservations/${id}`)).json;
  // travellers
  const tb = `/reservations/${id}/configurations/${res.configurations[0].id}/travelers`;
  const have = (await api('GET', tb)).json || [];
  for (const [title, firstName, lastName, age, lead] of b.pax) if (!have.some(t => t.firstName === firstName && t.lastName === lastName))
    await api('POST', tb, { type: 1, title, firstName, lastName, age, isLead: !!lead, ...(lead ? { phone: '+971 50 ' + String(4000000 + b.key.length * 7919).slice(0, 7) } : {}) });
  // services
  let it = (await api('GET', `/reservations/${id}/itinerary`)).json || [];
  if (!it.length) for (const [kind, pid, date, nights, meal, rooms] of b.lines) {
    const n = b.pax.length;
    const pax = { adults: n, children: 0, teens: 0, infants: 0, extraBeds: 0,
      ...(rooms ? { rooms: rooms.length, roomList: rooms.map(a => ({ roomTypeId: ROOM[a][0], roomTypeName: ROOM[a][1], adults: a, children: 0, teens: 0, infants: 0, extraBeds: 0, childExtraBeds: 0 })) } : {}) };
    const q = { supplierProductId: pid, serviceDate: date, pax, quantity: 1, ...(kind === 'hotel' ? { nights, mealPlanCode: meal } : {}) };
    const rates = (await api('POST', `/reservations/${id}/itinerary/contracted/rates`, q)).json;
    const a = await api('POST', `/reservations/${id}/itinerary/contracted`, { ...q, serviceContractId: rates.currentServiceContractId ?? rates.contracts?.[0]?.serviceContractId, details: '', notes: '' });
    if (!a.ok || !a.json?.price?.available) console.log(`   !! ${b.key} line ${pid} not added: ${JSON.stringify(a.json).slice(0, 200)}`);
  }
  it = (await api('GET', `/reservations/${id}/itinerary`)).json || [];
  // sell = cost + markup (company plan has no pricing rules)
  for (const [i, x] of it.entries()) {
    const kind = b.lines[i]?.[0] ?? 'hotel', pct = D.markup[kind];
    if (x.markupValue === pct) continue;
    await api('PUT', `/reservations/${id}/itinerary/${x.id}/pricing`, { amount: r2(x.cost * (1 + pct / 100)), currency: x.currency, focCount: 0, taxScheme: x.taxScheme, sellTaxAmount: 0, discountType: 0, discountValue: 0, discountAmount: 0,
      cost: x.cost, costTaxAmount: 0, markupType: 1, markupValue: pct, commissionType: 0, commissionValue: 0, commissionAmount: 0, commissionDue: x.commissionDue });
  }
  it = (await api('GET', `/reservations/${id}/itinerary`)).json || [];
  // status per line, with the supplier's confirmation number
  const want = ST[b.status === 'cancelled' ? 'confirmed' : b.status];
  const move = it.filter(x => x.status.id !== want && x.status.id !== ST.cancelled);
  if (want !== ST.pending && move.length) await api('PUT', `/reservations/${id}/itinerary/status`, { itemIds: move.map(x => x.id), statusId: want, note: want === ST.confirmed ? 'Confirmed by the suppliers' : 'Requested from the hotel',
    changes: move.map(x => ({ itemId: x.id, statusId: want, ...(want === ST.confirmed ? { confirmationCode: code(x.providerName, it.indexOf(x), b) } : {}) })) });
  if (b.status === 'cancelled') {
    it = (await api('GET', `/reservations/${id}/itinerary`)).json || [];
    const live = it.filter(x => x.status.id !== ST.cancelled);
    if (live.length) await api('PUT', `/reservations/${id}/itinerary/status`, { itemIds: live.map(x => x.id), statusId: ST.cancelled, note: b.remark, confirmSupplierCancellations: true,
      changes: live.map(x => ({ itemId: x.id, statusId: ST.cancelled, cancellationCharge: 0, supplierCharge: 0 })) });
  }
  it = (await api('GET', `/reservations/${id}/itinerary`)).json || [];
  const sell = r2(it.filter(x => x.status.id !== ST.cancelled).reduce((s, x) => s + x.amount, 0));
  // agent invoice: one line per service, revenue account by product
  if (b.invoice) {
    const inv = ((await api('GET', `/accounts/agent-invoices?reservationId=${id}&page=1&pageSize=50`)).json.items || []).filter(x => x.kind === 1 && x.status !== 2);
    if (!inv.length) await api('POST', '/accounts/agent-invoices', { reservationId: id, agentId, invoiceDate: TODAY, dueDate: addDays(TODAY, (D_AGENT[b.agent] ?? 30)), currencyId: cur, currencyCode: b.currency,
      notes: `Services for reservation ${res.ref} - ${b.name}`,
      lines: it.map((x, i) => ({ description: x.description, netAmount: x.amount, taxAmount: 0, accountId: REV[b.lines[i]?.[0] ?? 'hotel'], reservationItineraryItemId: x.id })) });
  }
  // agent receipt (bank transfer) for the paid share
  if (b.invoice && b.paid) {
    const tx = ((await api('GET', `/reservations/${id}/transactions`)).json || []).filter(t => !t.isVoided);
    const got = tx.filter(t => t.type === 1 || t.type?.id === 1).reduce((s, t) => s + t.amount, 0);
    const amount = r2(sell * b.paid - got);
    if (amount > 0) await api('POST', `/reservations/${id}/transactions`, { type: 1, mode: 2, amount, currency: b.currency, transactionDate: TODAY, partyName: (await api('GET', `/agent/agents/${agentId}`)).json.agentName,
      reference: `TT-${b.currency}-${String(id).padStart(6, '0')}`, notes: b.paid === 1 ? 'Full payment received by bank transfer' : `Deposit ${Math.round(b.paid * 100)}% received by bank transfer`, accountId: BANK[b.currency] ?? BANK.AED });
  }
  // supplier side for travelled bookings: one invoice per supplier, then payment
  if (b.supplierInvoice) {
    const have = ((await api('GET', `/accounts/supplier-invoices?reservationId=${id}&page=1&pageSize=50`)).json.items || []).filter(x => x.status !== 2);
    const bySup = {};
    for (const [i, x] of it.entries()) { const sid = x.payload?.contracted?.supplierId; (bySup[sid] ??= []).push([x, b.lines[i][0]]); }
    for (const [sid, xs] of Object.entries(bySup)) {
      if (have.some(h => h.supplierId === +sid)) continue;
      const cost = r2(xs.reduce((s, [x]) => s + x.cost, 0));
      await api('POST', '/accounts/supplier-invoices', { supplierId: +sid, supplierReference: `INV-${sid}-${res.ref}`, reservationId: id, invoiceDate: TODAY, dueDate: addDays(TODAY, 30), currencyId: cur, currencyCode: b.currency,
        notes: `${xs[0][0].providerName} invoice for reservation ${res.ref}`, lines: xs.map(([x, k]) => ({ description: x.description, netAmount: x.cost, taxAmount: 0, accountId: COST[k], reservationItineraryItemId: x.id })) });
      if (b.supplierPaid) await api('POST', `/reservations/${id}/transactions`, { type: 3, mode: 2, amount: cost, currency: b.currency, transactionDate: TODAY, supplierId: +sid, partyName: xs[0][0].providerName,
        reference: `PAY-${sid}-${res.ref}`, notes: `Payment to ${xs[0][0].providerName} by bank transfer`, accountId: BANK[b.currency] ?? BANK.AED });
    }
  }
  const st = (await api('GET', `/reservations/${id}/statement`)).json;
  const fin = (await api('GET', `/reservations/${id}`)).json;
  console.log(`-> ${b.key} #${fin.ref} ${fin.status.name} ${b.currency} sell ${sell} lines ${it.length} | ${JSON.stringify(st?.totals ?? st).slice(0, 220)}`);
}

