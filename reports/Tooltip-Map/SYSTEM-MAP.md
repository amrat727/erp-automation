# Pilot ERP: system map from the ⓘ tooltips (13 Dec 2026)

**How this was made:** a read-only script logged in as the DMC admin. It visited all **87 screens** in the side menu, and on each one the list page, every tab, the Add form and one opened record (saves blocked: 0 writes sent). It read every ⓘ icon's tooltip, which is the same text the popup shows on hover.
It found **981 tooltips (497 different texts)**. Raw data: `tooltips-raw.json`. Script: `scripts/probes/tooltip-map.mjs`.

---

## 1. How the system fits together (as the tooltips describe it)

```
CORE (masters)                      SUPPLIER                                  AGENT
 Region: country/state/city,        Overview: status (only Approved books),   Status (only Approved books), sales channel
 market, landmark, airport    ──▶   products offered, sales channel,   ──┐    Access: products it may book, Internal/Dynamic
 Product: product type/class,       ad-hoc bookings, portal login         │    suppliers, markets (which RATES it sees),
 room type (default occupancy),     Products tab: rooms / tours / tickets │    allotment markets (which ALLOTMENTS),
 supplement (meal plan sequence),   (sub services = vehicle/language/     │    portal login + payments, login-on-behalf
 addon, amenity                     timing/luggage options, group pricing │    Financials: currencies, ONE credit line,
 Application: currency, sales       pax bands, age policy, height)        │    wallet, ledger
 channel (B2B / B2C / API), status  Contract / Allotment / Promotions /   │              │
                                    Rate Check                            │              ▼
                                                                          ▼    PRODUCT SEARCH (back office) / AGENT PORTAL
                                    CONTRACTS: net cost per season,  ──▶  PRICE RULES (company markup/commission,
                                    pax band or room; markets; priority     lowest priority no. wins) ──▶ agent's own markup
                                    (higher wins); child & cancel policy    │
                                                                            ▼
                         QUOTES ──(From a Quote)──▶ RESERVATION ◀──(From a Package)── PACKAGE
                                                      │ pricing (base, tax, cost, commission, margin), emails,
                                                      │ amendments from the portal, feedback
                                                      ▼
FINANCE: agent invoices (agent owes more) / credit notes · supplier invoices / debit notes · receivables · payables ·
accrual · vouchers · bank reconciliation. Accounts come from Supplier › Financials cost account ▶ Service Accounts ▶
Accounting Settings defaults. Month close: receivable + payable first, then general ledger.

CONTENT STUDIO: everything the agent portal shows (branding, offers, deal cards, login slider, documents, checkout fields,
emails, scheduler, storefront). Edits are drafts until published; agents see them within a minute.
SYSTEM: users, restriction groups (pricing access, module access), configurations (date/time, search limits),
help center, data retention.
```

**Key rules the tooltips state (useful for testing):**
- Supplier and agent can only be booked when **Approved**. New ones start **On hold**.
- An agent's **Markets** decide which contract rates it sees, and **Allotment markets** decide which allotments it can book from. A contract with no markets sells into every market.
- **Contract priority: the higher number wins.** **Price rule priority: the lowest number wins.**
- A contract prices **either by pax type or by pax bands, not both**. Pax bands must run on from each other (1–10, 11–99,999).
- Saving an approved contract sends it back to Draft (seen before; the tooltip says only an active contract can be approved).
- Agent credit is **one line** in the default currency. Other currencies show it converted.
- Price rule order: company price rule ▶ agent's own markup ▶ sub-agent markup.
- Costs post to: supplier's own cost account ▶ Service Accounts ▶ Accounting Settings default.
- Content Studio edits are drafts until published.

---

## 2. What each screen is for

| Area | Screen | What the tooltip says it is for |
|---|---|---|
| Company | Company | Every company on the platform: licences, users, settings, provider mapping, portal payments, credit for agents, branding, B2C storefront, domains |
| Core › Application | Sales Channel | B2B and B2C are built in. Each API channel is for one partner integration, and its agent is created on save |
| | Status | "Behaves as" tells the booking engine which stage a status is. "Can be changed = Off" locks a quote or reservation on it |
| | Feedback Question | Trip questionnaire (agents on the portal, travellers by email link). English is required |
| | Flex (dashboard) | Charts: bookings, contracts ending, allotments, look-to-book, quotes, enquiries, feedback |
| Core › Region | City | City images are used by the portal Package Builder |
| | Desk Location | Hotels a desk serves |
| Core › Product | Room Type | Default occupancy. Ticked types are the rows every new room product starts with |
| Core › Resource | Resource Type | Resource class can't change once the type is in use |
| Supplier | Supplier | See section 1. Products tab: rooms, tours, tickets, with sub services, group pricing and age policy |
| Agent | Agent | Access (products, suppliers, markets, portal, payments, login on behalf), Financials (credit, wallet, ledger), portal users |
| Quotes | Quotes | Pax / escorts / driver / guide configurations, SIC |
| Reservation | Reservation | Built from scratch, from a quote (the quote isn't changed) or from a package. Tabs: pricing, emails, amendments, feedback |
| Contracts | Contracts | Rates per season, group rates, supplements, child and cancellation policy, notes printed on the voucher |
| Finance › Transactions | Journals, Contra, Payment, Receipt, Recurring | Every book entry. Contra = bank ↔ cash. Payment/Receipt vouchers are for people who are not suppliers or agents |
| | Bank Reconciliation, Recon Accounts | Tick the statement lines and finish. A recon account groups GL bank/cash accounts into one statement |
| | Agent / Supplier Invoices | Post on save. A posted invoice is never edited: raise a credit or debit note |
| | Receivables, Payables, Accrual, Statements, Refund Payouts | Settle against invoices, advances, month-end accrual, statement matching, refunds of failed online payments |
| Finance › Configuration | Accounting Settings | Control accounts, base currency, exchange types, defaults, commission, financial year |
| | Exchange Rate | Multiply or Divide factor. An earlier rate ends the day before a new one |
| | Financial Periods | Close receivable + payable, then the ledger, oldest month first |
| | Price Rules | Company markup or commission on what agents buy in the portal |
| System | User, Restriction Group, Configurations, Help Center, Data Retention | Access, pricing access, search limits, help articles linked to screens, removal of personal data |
| Content Studio | 12 screens | What the agent portal and storefront show. Drafts until published |
| Product Search | Product Search | Live rates for hotels, activities and transfers for a selected agent |
| Enquiries | Enquiries | From agents (portal › Enquiry), signed-in customers, the website form, and phone/email/walk-in. A new portal enquiry rings the account manager's bell |
| Amendment Requests | Amendment Requests | Suppliers can't be amended online: arrange each change by hand, then complete it here |
| Reports | Reports | Reports your team has published (from Playground). They always show today's data |
| Playground | Playground | Build your own reports from templates (bookings over time, top agents, supplier health, agent wallet flow…), with linked tables and charts |
| Feedback | Feedback | Per reservation: the agent's questionnaire and each traveller's, sent by Content Studio › Scheduler, by the agent, or with "Send feedback form" |

---

## 3. Tooltip gaps

### 3a. Screens with NO ⓘ at all
Raised in Jira: Core KAN-261, Package KAN-262, Finance (Tax, Tax Detail, Chart of Accounts, Exchange Type) KAN-263. Excursion Setup not raised (not fully read).

Currency, Role, Language, Theme, Country, State, Market, Landmark, Province, Airport, Product Type, Product Class,
View Type, Room Category, Supplement, Allotment (Core), Addon, Amenity, Personnel, Asset, Resource Mapping,
Branch, Department, **Package**, **Chart of Accounts**, Exchange Type, **Tax**, **Tax Detail**,
Excursion Setup (only its first page was read).

The ones that matter most are **Package, Chart of Accounts, Tax and Tax Detail**. Their fields are not self-explanatory:
- Tax: "Factor", "Applied", "With Hold", "Central", "Include", "Tax Seq", "Applied On"
- Chart of Accounts: "Control Account", "IC Account"
- Supplement: "Sequence". The contract tooltip says meal upgrades are the plans with a *higher sequence*, but the Supplement screen itself doesn't say so.
- Room Type: "Ad chk"

### 3b. Important fields without ⓘ on screens that do have some
Raised in Jira: Supplier KAN-264, Agent KAN-265, Contracts KAN-266, Reservation KAN-267, Quotes KAN-268, Price Rules KAN-269.

| Screen | Fields without ⓘ (with ⓘ / without) |
|---|---|
| Supplier (44 / 49) | Default currency, **Payment due / Days**, Advance type, Nearest airport, distances |
| Agent (46 / 31) | **Payment due**, Terms, **Markup**, Access ends on, Nationality |
| Contracts (91 / 101) | **Rate for**, Valid from/to, Season, Min stay, Charge, Value, Check-in/out time, Room category |
| Reservation (15 / 25) | **Booking Type**, Exchange Type, Reservation For, Client Reference |
| Quotes (7 / 14) | Source, SIC, Next follow-up |
| Price Rules (18 / 25) | Applies to, Market, Service type, Meal plan, Star rating, Booked from/until |

### 3c. Tooltips that look WRONG
| # | Screen › field | Tooltip says | Why it looks wrong | Jira |
|---|---|---|---|---|
| 1 | Reservation › Feedback tab | "…as in **Crm › Feedback**" | There is no "Crm" menu. Feedback is its own top-level menu item | KAN-252 |
| 2 | Contract › Rates | "Margin comes from **Commercial › Pricing rules**" | There is no "Commercial" menu. The screen is **Finance › Configuration › Price Rules** | KAN-253 |
| 3 | Supplier Overview › Amenities | "From **Core › Application › Amenity**" | Amenity is under **Core › Product**, not Core › Application | KAN-254 |
| 4 | Payment / Receipt Voucher › Realization mode | "Set up under **Finance › Configuration › Realization**" | Finance › Configuration has no Realization screen in the menu | KAN-255 |
| 5 | Accounting Settings › Journals need approval | "…wait under **Journal Approvals**" | No Journal Approvals screen in the menu | KAN-256 |
| 6 | Agent › **API access** | "On — this agent's people can use the **agent portal**" | The label says API access but the text describes portal access. One of them is wrong | KAN-257 |
| 7 | **Priority** (several screens) | Contract: "the **higher** number wins". Price Rules, Sponsored Offers, Deal Cards: "**lowest** number first" | Same word, opposite meaning. Users will mix them up | KAN-258 |
| 8 | Contract › Tourism fee | "Per room per night, **in AED**" | Looks hard-coded, but NOT proven: the USD contract (195) has no Tourism fee field and all hotel contracts are AED | not raised |
| 9 | Accounting Settings › Retained earnings | "A **Liability** account" | **Not a tooltip bug.** The system has only 4 account classes (Assets, Liability, Revenue, Expense) - no Equity - and your own 3100 Retained Earnings and 3000 Share Capital are Liability. A design question for your accountant | not raised |
| 10 | Receivables, Payables, Accounting Settings | "**v1's** Receivable tools…", "**v1** counts…" | "v1" is internal version talk. A user doesn't know what v1 is | KAN-259 |
| 11 | Rate Check › Agent | "Adds the agent's **Pricing Rule**" | The menu calls it **Price Rules**. Same thing, two names | KAN-260 |

### 3d. Tooltips that are UNCLEAR
| Screen › field | Tooltip | Problem |
|---|---|---|
| Supplier product › Service on | "What the service is charged on. Starts on Service." | Doesn't explain the options (Pax / Service / Day) or how it differs from Service by |
| Supplier product › Service by | "How the service is delivered. Starts on Pax." | Same. Both read alike |
| Supplier product › Max capacity | "Starts at 1." | Doesn't say capacity of what: per booking, per day or per slot |
| Price Rules › Type | "A % of net: 100 at 20% sells at 120." | Only explains markup. Commission isn't explained |
| Sales Channel › Name (add) | "An API channel for one partner integration…" | Describes the channel, not the Name field |
| Supplier › Selling priority | "Higher priority is offered first." | Doesn't say whether that means a higher or lower number (see #7) |
| Agent add › City | "Choose a country first." | There is a State field in between. The Supplier screen says the city fills in the state |
| Company › Online payments | "…on Company › Mapping" | The tab is called **Provider Mapping** |

### 3e. Not fully covered by this run
- Excursion Setup: the run only read the first page, because a product has to be picked first.
- Package: no record was opened.
- Product Search: only the agent picker was read.
- Supplier Allotment / Promotions forms: read only on a hotel supplier.
