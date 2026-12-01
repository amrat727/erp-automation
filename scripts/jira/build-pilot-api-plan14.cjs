// Builds reports/Jira/pilot-api-bugs-plan-1dec-14.json: Reservation API findings (epic Reservation)
//   node scripts/jira/build-pilot-api-plan14.cjs && node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-1dec-14.json
const fs = require('fs');
const env = 'STAGE API https://apiproxy.sahilprojects6856.workers.dev/pilot (Swagger: pilottest.runasp.net/swagger), company sb, 1 Dec 2026';
const L = (a) => ['automation', 'api', ...a];
const W = 'tests/api/api-reservation-writes.spec.ts', R = 'tests/api/api-reservation-reads.spec.ts';
const B = (id, labels, priority, summary, description, test) => ({ id, epic: 'Reservation', labels: L(labels), priority, summary: `${id}: ${summary}`, description: `${description}\nEnvironment: ${env} | Automated test: ${test}` });
const plan = { epics: ['Reservation'], bugs: [
  B('BUG-264', ['reservation-create', 'agent', 'business-rule'], 'High', 'A reservation can be created for a BLOCKED agent (rule: Blocked agent = no bookings)',
`Module: Reservation > create | Type: Business rule | Severity: High
Steps: set an agent to Blocked (status 3, still active), then POST /reservations with that agentId and a valid body.
Actual: HTTP 201, reservation created in Pending for the Blocked agent. (A deactivated agent IS refused: INACTIVE_REFERENCE.)
Expected: 400 - the product owner confirmed a Blocked agent can make no bookings (17 Nov answers).
Question: the same happens for an agent that is still ON HOLD (never approved) - is that allowed? If not, the same fix applies.`, `${W} "a Blocked (still active) agent cannot get a reservation", "an On hold agent (never approved) cannot get a reservation"`),
  B('BUG-265', ['reservation-create', 'validation', 'server-error'], 'Medium', 'POST /reservations answers HTTP 500 for a missing / unknown agent, currency, exchange type, branch or department',
`Module: Reservation > create | Type: Server error | Severity: Medium
Steps: POST /reservations with "agentId": 0 (or 999999999); with "currencyId": 999999999; "exchangeTypeId": 999999999; "branchId": 999999999; "departmentId": 999999999.
Actual: HTTP 500 {"title":"An unexpected error occurred","status":500} for all six.
Expected: 400 with the field name (like INACTIVE_REFERENCE for a deactivated agent).`, `${W} "reservation create refused: agent missing / agent that does not exist / currency / exchange type / branch / department"`),
  B('BUG-266', ['quote-create', 'validation', 'server-error'], 'Medium', 'POST /quotes answers HTTP 500 for a missing / unknown agent, currency or exchange type',
`Module: Quote > create | Type: Server error | Severity: Medium
Steps: POST /quotes with "agentId": 0 (or 999999999); "currencyId": 999999999; "exchangeTypeId": 999999999.
Actual: HTTP 500 for all four.
Expected: 400 with the field name.`, `${W} "quote create refused: agent missing / agent that does not exist / currency / exchange type"`),
  B('BUG-267', ['validation', 'server-error', 'long-text'], 'Medium', 'Long text answers HTTP 500: reservation name (300), remarks (100000), client reference (300); quote name and contact person (300); traveller name (300)',
`Module: Reservation / Quote / Traveller | Type: Server error | Severity: Medium
Steps: POST /reservations with "name" of 300 characters (and "remarks" of 100000, "clientReference" of 300); POST /quotes with "name" / "contactPersonName" of 300; POST .../configurations/{id}/travelers with "firstName" of 300.
Actual: HTTP 500 {"title":"An unexpected error occurred"} each time.
Expected: 400 with the maximum length. Same family as PAPI-74 (agent name).`, `${W} "reservation create refused: name of 300 characters / remarks / client reference", "quote create refused: name / contact person of 300 characters", "traveller input that must be refused"`),
  B('BUG-268', ['reservation-create', 'validation'], 'Medium', 'Reservation create accepts a quote that does not exist, itinerary source 99, 100000 adults, an arrival in 1990 and a stay of 400 nights',
`Module: Reservation > create | Type: Validation | Severity: Medium
Steps: POST /reservations with "quoteId": 999999999; "itinerarySource": 99; a group with "adult": 100000; "arrivalDate": "1990-01-01"; "departureDate" 400 nights after arrival.
Actual: HTTP 201 for each; a Pending reservation is saved. (Arrival after departure, invalid dates, 0 or negative adults and a missing configuration ARE refused.)
Expected: 400 - quote must exist, source must be 1-5, a realistic group size, no booking in the distant past, and a maximum stay.`, `${W} "reservation create refused: quote that does not exist / itinerary source 99 / a group with 100000 adults / arrival in the past (1990) / stay of 400 nights"`),
  B('BUG-269', ['quote-create', 'validation'], 'Low', 'Quote create accepts source 99, a group of -2 or 100000 people, group type 99, and SIC without a name',
`Module: Quote > create | Type: Validation | Severity: Low
Steps: POST /quotes with "source": 99; "configurations":[{"groupIndex":1,"type":1,"count":-2}] (also 100000, and "type": 99); "isSic": true with an empty "sicName".
Actual: HTTP 201 for each.
Expected: 400.`, `${W} "quote create refused: source 99 / a group with -2 people / a group with 100000 people / group type 99 / SIC without a name"`),
  B('BUG-270', ['traveller', 'validation'], 'Low', 'Traveller: age -1 and 200 and an empty first name are saved; a second lead traveller in one room is accepted; travellers in the create body are silently dropped',
`Module: Reservation > travellers | Type: Validation | Severity: Low
Steps: POST /reservations/{id}/configurations/{cfg}/travelers with "age": -1 (also 200); with "firstName": ""; with "isLead": true when a lead already exists. Also POST /reservations with "travelers":[...] inside the configuration.
Actual: HTTP 201 for the age and first-name cases and for the second lead. The travellers in the create body come back as an empty list (no message).
Expected: 400 for age and name, one lead per room, and either save the travellers of the create body or refuse them. (Date of birth in the future and a type that does not fit the room ARE refused.)`, `${W} "traveller input that must be refused", "a second lead traveller in the same room is refused"`),
  B('BUG-271', ['reservation-status', 'business-rule'], 'Medium', 'A reservation with no service can be set to Ticketed (status 6)',
`Module: Reservation > status | Type: Business rule | Severity: Medium
Steps: create a reservation without any itinerary service, then PUT /reservations/{id}/status {"statusId":6}.
Actual: HTTP 200, the reservation is Ticketed. Any status (Confirmed, On Request, Held, Ticketed, back to Pending, and Cancelled -> Pending) can be set freely.
Expected: Ticketed / Confirmed only when there is something to ticket or confirm. Question for the product owner: may a Cancelled reservation be reopened?`, `${W} "Ticketed (6) on a reservation that has no service is refused"`),
  B('BUG-272', ['reservation-transactions', 'validation', 'finance'], 'Medium', 'Reservation transaction is posted with an unknown currency ("ZZZ") and an unknown supplier id',
`Module: Reservation > transactions | Type: Validation | Severity: Medium
Steps: POST /reservations/{id}/transactions with "currency": "ZZZ"; and with "supplierId": 999999999.
Actual: HTTP 200, both are posted (and had to be voided). Amount 0 / negative, unknown type, unknown mode and a bad date ARE refused.
Expected: 400 - money lines must use a real currency and a real supplier.`, `${W} "transactions: bad input is refused, nothing is posted"`),
  B('BUG-273', ['reservation-list', 'quote-list', 'paging', 'server-error'], 'Medium', 'Reservation and quote lists answer HTTP 500 for Page=0, Page=-1 and PageSize=-5',
`Module: Reservation / Quote > list | Type: Server error | Severity: Medium
Steps: GET /reservations?Page=0&PageSize=5 (also Page=-1, PageSize=-5); the same on /quotes.
Actual: HTTP 500. Same family as PAPI-27, PAPI-56 area, PAPI-81 (agent list).
Expected: 400, or the first page.`, `${R} "page 0", "negative page", "negative page size"`),
  B('BUG-274', ['reservation-itinerary', 'quote-itinerary', 'not-found'], 'Low', 'GET /reservations/{id}/itinerary and /quotes/{id}/itinerary for an id that does not exist answer 200 []',
`Module: Reservation / Quote > itinerary | Type: Wrong status | Severity: Low
Steps: GET /reservations/999999999/itinerary and GET /quotes/999999999/itinerary.
Actual: HTTP 200 [] (all other sub-resources answer 404).
Expected: 404.`, `${R} "GET /reservations/{id}/itinerary: a reservation that does not exist -> 404", "GET /quotes/{id}/itinerary ..."`),
  B('BUG-275', ['amendments', 'not-found', 'integration'], 'Medium', 'Amendment reject / complete for an id that does not exist answer 400, and complete forwards the call to the B2B service first (503 text in the error)',
`Module: Reservation > Amendment requests | Type: Wrong status / error handling | Severity: Medium
Steps: POST /reservation-amendments/999999999/reject {"reason":"x"} and POST /reservation-amendments/999999999/complete {"note":"x","serviceUpdates":[]}.
Actual: reject -> 400; complete -> 400 "Pilot.Business answered 503: Pilot.Business isn't answering ..." - the amendment is not even looked up and the upstream service name and status are shown to the caller.
Expected: 404 "Amendment not found" before any upstream call; no internal service name in the message.
Note: GET /reservations/{id}/feedback-form shows the same kind of message ("Pilot.Business isn't answering right now") for an existing reservation.`, `${R} "writes on records that do not exist -> 404"`),
  B('BUG-276', ['enquiry', 'validation'], 'Low', 'Enquiry accepts 0 travellers in total and a phone number like "abc!!"',
`Module: Enquiry > create | Type: Validation | Severity: Low
Steps: POST /crm/enquiries with adults 0, children 0, infants 0; and with "customerPhone": "abc!!".
Actual: HTTP 200 for both. (Missing source, bad e-mail, negative numbers, dates reversed, unknown agent / user / currency / priority ARE refused.)
Expected: 400 - at least one traveller; phone in a standard format (product owner rule for agents).`, `${W} "enquiry create refused: 0 travellers in total", "phone that is not a phone number"`),
] };
fs.writeFileSync('reports/Jira/pilot-api-bugs-plan-1dec-14.json', JSON.stringify(plan, null, 1));
console.log('bugs:', plan.bugs.length);
