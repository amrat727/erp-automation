# Group G - booking, quote, cancel (27 Dec 2026)

- G37 B2B booking as AG-00832 (Work as Another Agent, rule HTL-BLT-10 +10%): Bastakiya Courtyard Room BB 10-11 Feb 2027, 2 adults, Mr Rohan / Mrs Priya Mehta, USD 163.54 from the credit line. **#000848, PH261226-PSQ4YJ**, Confirmed. ERP line: amount (sell) 163.54, cost 148.67 -> margin 14.87 = 10% - OK. Line fields markupType/markupValue stay 0 (margin comes from the rule).
- G38 quote path: hotel search forQuote:true ignores the rule (same as Product Search); POST /contracted/price applies it (420 -> 462). Comment added to KAN-492. Details: findings-G-pricing-paths.md.
- G40 invoice: not raised/posted (no accounting entries made for this test).
- G41 cancel on the portal as AG-00832: dialog "Cancelled now when you confirm", $0 charge, refund $163.54; confirm FAILED ("needs your agency's approval for the Agent role"), AMD-73 Failed -> **PB2B-102**. ERP cancel (staff): first try "Pilot.Business isn't answering", retried.
- G41 ERP cancel (staff, Reservation header status > Cancelled, reason "Guest changed travel plans"): 000848 Cancelled on the retry, no charge.
- G39 (edit rule after booking keeps the booked price): booking 000848 was made at +10%; rule 21 was not changed afterwards - not separately tested.
