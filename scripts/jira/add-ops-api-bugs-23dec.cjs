// Adds the 23 Dec Operations API bugs to reports/Jira/pilot-api-bugs-plan-23dec.json (then run raise-pilot-api-bugs.mjs on it).
const fs = require('fs');
const p = 'reports/Jira/pilot-api-bugs-plan-23dec.json';
const plan = JSON.parse(fs.readFileSync(p, 'utf8'));
const H = 'Found on 23 Dec 2026 on company DMC (API https://pilottest.runasp.net), signed in as the company admin. Test: tests/api/operations/api-operations-validation.spec.ts.\n';
const have = new Set(plan.bugs.map(b => b.id));
const b = (id, priority, labels, summary, desc) => { if (!have.has(id)) plan.bugs.push({ id, epic: 'Operations', priority, labels: ['automation', 'operations', ...labels], summary: `${id}: ${summary}`, description: H + desc }); };

b('BUG-441', 'High', ['run-sheet', 'reservation'], 'New contracted transfer / tour lines have no city and no supplier on the line - Operations says "The service has no city"',
`Steps: create a reservation and add contracted lines (POST /reservations/{id}/itinerary/contracted), e.g. 000822: product 95 DXB Airport to Dubai Hotel - Private Sedan (Desert Falcon, Dubai) and product 110 Dubai City Tour - Half Day (Arabian Dunes, Dubai).
Actual: GET /reservations/822/itinerary shows cityId null and supplierId null on both lines, although payload.contracted has cityId 61 (Dubai) and supplierId 404 / 405. GET /operations/services and /operations/assignments/lines/551 show no city and no supplier; the candidate check says "The service has no city" for every driver.
Same on every new booking this week: 000822, 000823 (made by API), 000824, 000825 (made on the screens), 000813 lines 539-541, 000817 line 547. Older lines (e.g. 000457 line 213, 000692 line 423) do have city 61 and supplier 404.
Expected: a contracted line takes the city and supplier of its product, so the run-sheet city / supplier filters, the city check and city-based assignment rules work without setting them by hand (PUT /reservations/{id}/itinerary/{id}/operations).`);

b('BUG-442', 'High', ['duty-sheet'], 'Duty sheet answers HTTP 500 for every person and vehicle - GET /operations/assignments/resources/{id}/duty-sheet',
`Steps: GET /operations/assignments/resources/82/duty-sheet?from=2027-01-26&to=2027-01-26 (driver Yousef Haddad (API), assigned to 000822 and 000823 on 26 Jan).
Actual: HTTP 500 {"title":"An unexpected error occurred"}. Same for 20 Jan - 15 Feb, for vehicle 85, and for DMC driver Imran Qureshi (58).
Only the range checks work: more than 31 days -> 400 "A duty sheet covers at most 31 days"; to before from -> 400.
Expected: 200 with the jobs of that person (GET /operations/equipment/jobs-of/82 does list both jobs).`);

b('BUG-443', 'High', ['assignments'], 'Assign to several services (POST /operations/assignments/apply) always answers HTTP 500',
`Steps: POST /operations/assignments/apply with any body, e.g. {"reservationId":822,"rows":[{"personResourceId":84,"vehicleResourceId":null,"remarks":null}],"overrides":[]} (the first call the Assign panel makes), or {"lineIds":[552],"rows":[{"personResourceId":84}],"overrides":[]}, or lines 551 + 552 with a driver and a vehicle.
Actual: HTTP 500 {"title":"An unexpected error occurred"} every time, also for an unknown line id 999999999.
Assigning one service at a time (PUT /operations/assignments/lines/{id}) works.
Expected: 200 with the saved / refused lines; 400 / 404 for an unknown line.`);

b('BUG-444', 'Medium', ['assignments'], 'A job can be saved on a different day from the service: 26 Jan airport transfer saved with the driver booked 15 Mar 10:00-11:00',
`Steps: PUT /operations/assignments/lines/551 (000822 airport transfer on 26 Jan 2027) with one row: startAt 2027-03-15T10:00, endAt 2027-03-15T11:00, driver 82, vehicle 85.
Actual: 200 saved:true. The driver now shows busy on 15 Mar and free on 26 Jan, so the clash check no longer protects the real job.
Expected: the job time must fall on (or around) the service date; otherwise refused with a clear message.
(End before start and negative pax are refused correctly.)`);

b('BUG-445', 'Medium', ['vehicle-category', 'resource'], 'A vehicle can be given a switched-off vehicle category through the API',
`Steps: switch off our own category EXVAN-API (PUT /core/resource/vehicle-categories/{id}/active with isActive false). Then PUT /core/resource/85 (Toyota Camry (API)) with Category = that category.
Actual: 200, saved.
Expected: refused - the screen only offers active categories (GET /core/resource/vehicle-categories/active; includeId is only meant to keep the category on a vehicle that already has it). Re-saving a vehicle that already has it still works, as it should.`);

b('BUG-446', 'Low', ['assignment-rules'], 'Assignment rule input not checked: pax up to 100,000, and a Transfer rule saved on a City Tour product',
`Steps: POST /system/assignment-rules with kind 4 (Transfer), paxFrom 1, paxTo 100000 -> 200 saved (rule 2). Same with kind 4 and supplierProductId 110 (Dubai City Tour - Half Day, an excursion) -> 200 saved (rule 3).
Expected: a realistic pax limit, and the product must be of the rule's kind.
Refused correctly: pax from > to, negative pax, negative / zero duration, unknown city, unknown product, unknown kind / booking type, unknown or switched-off resource type, quantity 0 or -1, the same type twice.
Both wrong rules were switched off.`);

b('BUG-447', 'Medium', ['allowance'], 'Allowance rates: a second identical rate (same type, kind, city and dates) is accepted, and an amount of 1,000,000 too',
`Steps: with rate API-DRV-DAY in place (Airport Chauffeur (API), Per day, Dubai, transfers, 25-31 Jan 2027, AED 125), POST /operations/allowance-rates with the same type, kind, city, service kind and dates (code API-BAD-OVERLAP) -> 200 saved. Also amount 1000000 -> 200 saved (API-BAD-HUGE).
Expected: overlapping rates for the same case are refused (otherwise it is unclear which one the allowance sheet uses), and the amount has a sensible upper limit.
Refused correctly: negative / zero amount, from after to, duplicate code, empty name, no / unknown / asset type, per-trip rate on a per-day type, unknown city / category.
Both wrong rates were switched off.`);

fs.writeFileSync(p, JSON.stringify(plan, null, 1));
console.log(plan.bugs.map(x => x.id).join(' '));
