# Enquiry module: end-to-end validation plan (DMC, 23 Dec 2026)

Done as a real user through the ERP screens (and the B2B portal for agent enquiries). The API is used only to confirm what a screen showed.

## What the module has (read-only look, 23 Dec)
- List: tabs Open / New / In progress / Quoted / Won / Lost / Closed / All, search, Source / Assigned to / Follow-up filters, Columns, Audit History.
- Add Enquiry: Source*, Priority, Agent (or "None — a direct customer"), Customer name*, Email, Phone, Subject*, Destination, Travel from / to, Adults / Children / Infants, Products of interest, Budget + Currency, What they asked for, Assigned to, Follow up on.
- Detail: Edit, Create Client (direct customers only), Create Quote, Create Reservation, status menu, Reply to customer (e-mails the "Reply to an enquiry" template, and shows in the agent's portal), Internal Note, Assigned to, Follow up on, Files (Attach, up to 10 MB), Data Retention.
- Existing enquiries on DMC: ENQ-000024..029. **Not touched.** ENQ-000029 is a real agent-portal enquiry.

## Records I will create (realistic; customer e-mails end in @example.invalid so no real mail goes out)
| # | Source | Who | Trip | Path |
|---|---|---|---|---|
| E1 | Phone | Direct customer Rohan & Priya Mehta | Honeymoon, Dubai, 10-14 Feb 2027, 2 adults, Hotel + Activity, AED 9,000, High | assign → note → reply → follow-up → file → In progress → Create Client → Create Quote → Quoted → Create Reservation → Won |
| E2 | Email | Agent Blue Lagoon Travels (Mumbai) | Group of 6, Dubai + Abu Dhabi, 3-8 Mar 2027 | Create Quote → Quoted → Lost "Price too high" → reopen |
| E3 | Walk-in | Direct customer Khalid Al Mansoori | Family 2+2 (children 6 and 9), Abu Dhabi, Urgent | In progress → Closed (no answer) |
| E4 | Agent portal | B2B agent Sahil Chauhan (761) | Sent from the B2B portal | lands with right source + agent → reply from ERP → reply visible in the portal |
| E5 | Storefront / public form | Only if DMC has a live storefront / form | — | lands with right source |

Quote and reservation made from E1/E2 are kept as real DMC records. A hotel is added only if the screen needs a service. Nothing is confirmed with a supplier, and nothing is invoiced.

## Checks
1. Each status change moves the enquiry to the right tab, and the tab counts change.
2. Quote and reservation carry the enquiry's agent, customer, travellers and dates, link back to the enquiry, and set the status (Quoted / Won).
3. Lost needs a reason; Lost and Closed can be reopened; Won can't be changed back without warning.
4. Notes, replies, assignment, follow-up and files appear in the conversation, the list and the Audit History.
5. Filters: Source, Assigned to (Me / Nobody), Follow-up "Due or overdue", search by name / e-mail / ref.
6. Wrong input: required fields, travel-to before travel-from, 0 adults, negative budget, bad e-mail / phone, very long text, file over 10 MB or of a wrong type.
7. Dashboard enquiry figures and trend match the list.
8. UI / UX: times and dates (the "GMT+9" seen on every row), widths, messages, at 1366 / 1920.

Bugs go to Jira (KAN for screens, PB2B for the portal, PAPI for the API), assigned to Sahil.
