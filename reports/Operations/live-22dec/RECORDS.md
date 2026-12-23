# Operations screen validation (22-23 Dec 2026): DMC records used by this session

Shared with the "API testing pending items" session. That session uses only records named "... (API)" and lists its own in reports/Operations/api-23dec/README.md. Neither session edits the other's records.

## Existing records (our own, from 17 Dec)
- Driver 76 Farhan Siddiqui, vehicle 77 Toyota Fortuner - Dubai R 30562, mapping 17 (primary)
- Reservation 000691 (line without start time)

## Created by this session
- 23 Dec: vehicle category LUXSUV "Luxury SUV"

Planned (user OK 23 Dec): resource type "Hand Radio", assets "Motorola Radio R7 #01/#02", guide "Svetlana Orlova", team "Desert Safari Crew A", vehicle category "Luxury SUV" (LUXSUV), rules "Airport transfer - Dubai 1-3 pax" and "Dubai city tour", allowance rates DRV-DAY / DRV-TRIP, 2-3 new bookings for 26-28 Dec.
- 23 Dec: reservation 824 "Mehta family - Dubai, 26-29 Dec 2026" (agent Arabian Gulf Holidays LLC; lines 555 arrival sedan 26 Dec, 556 Dubai City Tour 27 Dec, 557 Evening Desert Safari 28 Dec, 558 departure sedan 29 Dec) - all Confirmed
- 23 Dec: reservation 825 "Okafor family - Dubai and Abu Dhabi, 27-28 Dec 2026" (5 adults; lines 559 arrival sedan 27 Dec, 560 Dubai -> Abu Dhabi sedan 28 Dec) - Confirmed

## Created / changed on 23 Dec 2026 (Operations screens session, all through the screens unless noted)
- Resource Type 68 "Hand Radio" (Asset, Equipment, not used on services)
- Assets 88 "Motorola Radio R7 #01", 89 "Motorola Radio R7 #02" (Hand Radio). #01 was issued to Svetlana, transferred to Farhan, returned: now Free
- Guide 90 "Svetlana Orlova" (Russian, English; base Dubai; 08:00-18:00; no operating days / cities on purpose -> warnings)
- Driver 76 Farhan Siddiqui edited: email Amratchoudhary727@gmail.com (user's own test address for Notify), hours 07:00-19:00, base Dubai, operating days Mon-Sun
- Team "Desert Safari Crew A" (Farhan + Svetlana + Toyota Fortuner)
- Assignment rules 4 "Airport transfer - Dubai 1-3 pax" (prio 20) and 5 "Dubai city tour and safari - guided" (prio 10)
- Allowance rates DRV-NIGHT (Night halt, Driver, 150) and OUT-AUH (Outstation, Driver + Guide, Abu Dhabi, 100)
- 000825 line 563 "Dhow Cruise Dinner - Dubai Marina" 27 Dec 19:30, added on the booking screen, confirmed ADS-61207 via Bulk Service Update
- WORKAROUND (API): cityId 61 + supplierId set on lines 555-560 and 563 (PAPI-190: lines added on a booking get no city/supplier)
- Assignments: 555 (26 Dec arrival) Farhan + Fortuner; 556 (27 Dec tour) Farhan + Svetlana + Fortuner; 559 (27 Dec Okafor arrival) Joseph Mwangi + Nissan Patrol (first saved with Farhan as a clash override, then replaced)
- Allowance sheet AS-000002 (26-29 Dec, everyone) built, recalculated, DISCARDED
