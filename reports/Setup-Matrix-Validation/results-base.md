# Base rows: built and checked in the main session (27 Dec 2026)

Hotel **Al Ras Heritage Inn** (supplier 603, DXB-196). Contract 236 is all markets (1 Mar–30 Apr 2027, BB, AED: Superior 90 single / 100 double, Deluxe Creek View 130 / 150). Allotment 52.
Searches go through the B2B search form (2 adults, 1 room), using two agents:
- **Blue Lagoon (AG-00832):** Indian Subcontinent rate and allotment market, USD
- **Sahil (761):** GCC / GCC, AED

| Row | Setup | Dates | Blue Lagoon (Indian Subcontinent) | Sahil (GCC) | Result |
|---|---|---|---|---|---|
| U2 | Contract all markets, **no allotment** yet | 10–12 Mar | Hotel not shown (0 of 5 hotels for "Al Ras") | – | PASS (owner: no allotment = no access) |
| U1 | Contract + allotment all markets, agent Indian Subcontinent only | 3–5 Mar | Shown: Superior USD 54.46, Deluxe USD 81.69 | Shown: Superior AED 200, Deluxe AED 300 | PASS (54.46 = 200 / 3.6725) |
| C1 | Allotment Indian Subcontinent only | 25–27 Mar | Shown | Hidden | PASS |
| C2/C3 | Allotment GCC only | 28–30 Mar | Hidden | Shown | PASS |
| R1 (search) | Deluxe On request | 10–12 Mar | Deluxe "On request", Superior open | Same | PASS (KAN-240 fix holds) |
| R4 (search) | 1 On request night in the stay | 9–11 Mar | Deluxe "On request" | Same | PASS |
| R5 (search) | Deluxe Stop sale | 15–17 Mar | Only Superior | Only Superior | PASS |
| R6 (search) | 1 Stop sale night in the stay | 14–16 Mar | Only Superior | Only Superior | PASS |
| C8 | No Deluxe allotment day (0 units) | 20–21 Mar | Only Superior | Only Superior | PASS |

Screenshots are in shots/ (832-*, 761-*, U1-*, U2-*). Raw search answers are in b2b-automation/scratch/mx27/out/b832.json and b761.json.

Finding to check: an allotment row with **0 units** saves no day at all (20 Mar Deluxe is missing from allotment 52). It isn't saved as a day with 0 units. The result is the same on B2B (hidden), but the board can't show "0 left" for that night.

**Caveat (added after the markets fork):** C1 and C2/C3 here passed only because each agent's default guest nationality happened to match its market (Blue Lagoon IN, Sahil AE). The markets fork showed that the agent's Markets setting is ignored and only the guest nationality counts (PB2B-110, KAN-520).
