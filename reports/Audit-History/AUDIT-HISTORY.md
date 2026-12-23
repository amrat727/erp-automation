# Audit History - every screen (DMC, 14 Dec 2026)

How it was checked: every screen of the 87-screen map plus record pages was opened with saves blocked, every "Audit History" button was clicked,
and the dialog was read (who, when, what, old → new), checked for raw JSON / ids / "null" / bad dates, and measured for text spilling out.
Supplier 548 (Arabian Oryx, created today) was compared field by field with the saves I made, and long text was saved on it to see the layout.

**Screens checked:** 95 · **with Audit History:** 61 · **without:** 34

## Findings

| # | Where | What is wrong | Jira |
|---|---|---|---|
| 1 | Supplier > Overview (548) | Supplier detail read gets slower with landmarks x themes x amenities: W Abu Dhabi ~30 s, Arabian Oryx 500/524 after ~2 min; the record page silently falls back to the supplier list. | PAPI-176 |
| 2 | Agent / Supplier record > History icon | Record History shows only the main record: agent 761 shows 9 of 26 changes (credit limit, currency, bank, addresses, products missing), supplier 408 shows 2 of 14. Reservation (19/19) and Quote History tab (7/7) are correct. | KAN-270 |
| 3 | Supplier > Content (548) | Content was saved 3 times (all 12 photos replaced, EN + AR descriptions sent each time) but Audit History has only the first 'created' entry; photo and description changes are never recorded, not even on create. | KAN-271 |
| 4 | Supplier > Overview (548), every detail save | Unchanged amenities / themes / landmarks / sales channels are logged on every save ('updated amenity 6 rows', '11 removed' then '11 added', sales channel removed + created), which floods the history (180 entries for one new supplier). | KAN-272 |
| 5 | Supplier > Overview, list fields | List changes only say '8 added' / '11 removed' - not WHICH theme, landmark or amenity was added or removed. | KAN-272 |
| 6 | Supplier > Financials > Bank | Bank entry shows 'SupplierCurrency: 462' (internal id) instead of the currency (UAE Dirham). | KAN-273 |
| 7 | Supplier > Overview / Documents | Document changes show the stored file path ('/uploads/suppliers/<32 hex>.pdf') and the profile photo its full Cloudinary URL, instead of a file name or a link. | KAN-273 |
| 8 | Audit API (child entries) | Address, currency, bank, content and documents entries have entityLabel null; theme / landmark / amenity entries have an empty entityId. The UI shows 'updated address' without saying Primary or Correspondence. | KAN-274 |
| 9 | Accounts > Journals / Contra / Payment / Receipt Vouchers | All 4 screens show the SAME 405 entries: the history is not filtered by voucher type, so Payment Vouchers shows journal and receipt changes too. | asked owner (may be by design) |
| 10 | Accounts > Journals, Vouchers, Agent Invoices; Contracts; Resource Mapping | Entries say "Amrat created / updated this record" with no voucher, invoice or contract number, so you cannot tell WHICH record changed. | KAN-274 |
| 11 | Accounts, Contracts, Quotes, Agent Invoices | Internal ids shown as values: Financial period 36, Reversed by 532, Source 207, Cancelled by 33, Approved by 33, Agent invoice 51, Service contract 217, Service promotion 51; internal field "Created by name" also listed. | KAN-273 |
| 12 | Accounts > Recurring Journals | "Lines" shows raw JSON ([{"accountId":10,"debit":1,...,"partyId":null}]) instead of account names and amounts. | KAN-273 |
| 13 | System > Users | Avatar changes show the full image URL, and one shows a whole base64 image blob (data:image/jpeg;base64,...); field name typo "Theme bg patten" (pattern), and it is an internal setting name. | KAN-273, KAN-275 |
| 14 | Agents | One credit-limit change is logged twice in two formats: "updated currency 251000.00 -> 26000" and "updated credit, Credit line changed AED 251,000.00 -> AED 26,000.00". | KAN-275 |
| 15 | Supplier list Audit History | Supplier 548 service types: my own reset save (22:28 IST) set 20 types; the audit recorded it correctly (entry 58648) and the restore at 23:17. Not a bug - shows the audit works. | n/a |
| 16 | Excursion Setup, Service Accounts, Amendment Requests, Configurations, Bank Reconciliation | No Audit History anywhere on these screens that change data. | KAN-276 |

## Every screen

| Group | Screen | Button(s) | Changes | Latest entry | Problems seen | Screenshot |
|---|---|---|---|---|---|---|
| Core > Application | Currency | Audit History | 6 | Amrat created · 07 Dec 2026, 11:59 PM | - | [shot](shots/currency-0.png) |
| Core > Application | Role | Audit History | 98 | Amrat updated · 14 Dec 2026, 11:53 AM | - | [shot](shots/role-0.png) |
| Core > Application | Language | Audit History | 98 | Amrat updated · 14 Dec 2026, 11:55 AM | - | [shot](shots/language-0.png) |
| Company | Company | Audit History | 8 | Amrat updated · 14 Dec 2026, 11:04 AM | - | [shot](shots/company-0.png) |
| Core > Application | Theme | Audit History | 87 | Amrat updated · 14 Dec 2026, 11:54 AM | - | [shot](shots/theme-0.png) |
| Core > Application | Feedback Question | Audit History | 23 | Amrat removed · 14 Dec 2026, 11:18 AM | - | [shot](shots/feedback-question-0.png) |
| Core > Application | Status | **none** | - | - | - |  |
| Core > Application | Sales Channel | **none** | - | - | - |  |
| Core > Application | Flex | **none** | - | - | - |  |
| Core > Region | Country | Audit History | 7 | Amrat inactivated · 14 Dec 2026, 01:16 AM | - | [shot](shots/country-0.png) |
| Core > Region | State | **none** | - | - | - |  |
| Core > Region | City | Audit History | 28 | Amrat inactivated · 14 Dec 2026, 11:15 AM | - | [shot](shots/city-0.png) |
| Core > Region | Market | **none** | - | - | - |  |
| Core > Region | Desk Location | **none** | - | - | - |  |
| Core > Region | Landmark | Audit History | 107 | Amrat updated · 14 Dec 2026, 11:56 AM | - | [shot](shots/landmark-0.png) |
| Core > Region | Province | Audit History | 23 | Amrat inactivated · 14 Dec 2026, 11:16 AM | - | [shot](shots/province-0.png) |
| Core > Region | Airport | Audit History | 0 | - | - | [shot](shots/airport-0.png) |
| Core > Product | Product Type | Audit History | 44 | Amrat inactivated · 14 Dec 2026, 11:16 AM | - | [shot](shots/product-type-0.png) |
| Core > Product | Product Class | Audit History | 119 | Amrat updated · 14 Dec 2026, 12:01 PM | - | [shot](shots/product-class-0.png) |
| Core > Product | Room Type | Audit History | 96 | Amrat updated · 14 Dec 2026, 11:58 AM | - | [shot](shots/room-type-0.png) |
| Core > Product | View Type | Audit History | 123 | Amrat updated · 14 Dec 2026, 11:58 AM | - | [shot](shots/view-type-0.png) |
| Core > Product | Room Category | Audit History | 113 | Amrat updated · 14 Dec 2026, 11:59 AM | - | [shot](shots/room-category-0.png) |
| Core > Product | Supplement | Audit History | 115 | Amrat updated · 14 Dec 2026, 12:00 PM | - | [shot](shots/supplement-0.png) |
| Core > Product | Allotment | Audit History | 6 | Amrat updated · 13 Dec 2026, 04:02 PM | - | [shot](shots/allotment-0.png) |
| Core > Product | Addon | Audit History | 22 | Amrat inactivated · 14 Dec 2026, 11:16 AM | - | [shot](shots/addon-0.png) |
| Core > Product | Excursion Setup | **none** | - | - | - |  |
| Core > Product | Amenity | Audit History | 96 | Amrat updated · 14 Dec 2026, 11:54 AM | - | [shot](shots/amenity-0.png) |
| Core > Resource | Resource Type | Audit History | 163 | Amrat updated · 14 Dec 2026, 12:04 PM | - | [shot](shots/resource-type-0.png) |
| Core > Resource | Personnel | Audit History | 28 | Amrat inactivated · 14 Dec 2026, 11:05 AM | - | [shot](shots/personnel-0.png) |
| Core > Resource | Asset | Audit History | 28 | Amrat inactivated · 14 Dec 2026, 11:05 AM | - | [shot](shots/asset-0.png) |
| Core > Resource | Resource Mapping | Audit History | 10 | Amrat inactivated · 14 Dec 2026, 12:04 PM | code-style names: HiAce | [shot](shots/resource-mapping-0.png) |
| Core > Organization | Branch | Audit History | 95 | Amrat reactivated · 14 Dec 2026, 11:52 AM | - | [shot](shots/branch-0.png) |
| Core > Organization | Department | Audit History | 116 | Amrat reactivated · 14 Dec 2026, 11:52 AM | - | [shot](shots/department-0.png) |
| Supplier | Supplier | Audit History | 357 | Amrat updated · 14 Dec 2026, 11:17 PM | - | [shot](shots/supplier-0.png) |
| Package | Package | Audit History | 24 | Amrat created · 14 Dec 2026, 11:22 AM | - | [shot](shots/package-0.png) |
| Agent | Agent | Audit History | 553 | Amrat updated · 14 Dec 2026, 11:16 PM | - | [shot](shots/agent-0.png) |
| Quotes | Quotes | Audit History | 226 | Amrat updated · 14 Dec 2026, 12:48 PM | - | [shot](shots/quotes-0.png) |
| Reservation | Reservation | Audit History | 660 | Amrat updated · 14 Dec 2026, 10:14 PM | - | [shot](shots/reservation-0.png) |
| Finance > Transactions | Journals | Audit History | 405 | Amrat created · 14 Dec 2026, 12:49 PM | missing / unknown user? | [shot](shots/journals-0.png) |
| Finance > Transactions | Contra Vouchers | Audit History | 405 | Amrat created · 14 Dec 2026, 12:49 PM | missing / unknown user? | [shot](shots/contra-vouchers-0.png) |
| Finance > Transactions | Payment Vouchers | Audit History | 405 | Amrat created · 14 Dec 2026, 12:49 PM | missing / unknown user? | [shot](shots/payment-vouchers-0.png) |
| Finance > Transactions | Receipt Vouchers | Audit History | 405 | Amrat created · 14 Dec 2026, 12:49 PM | missing / unknown user? | [shot](shots/receipt-vouchers-0.png) |
| Finance > Transactions | Recurring Journals | Audit History | 6 | Amrat updated · 14 Dec 2026, 10:57 AM | raw JSON; "null" | [shot](shots/recurring-journals-0.png) |
| Finance > Transactions | Bank Reconciliation | **none** | - | - | - |  |
| Finance > Transactions | Recon Accounts | Audit History | 0 | - | - | [shot](shots/recon-accounts-0.png) |
| Finance > Transactions | Agent Invoices | Audit History | 91 | Amrat updated · 14 Dec 2026, 12:49 PM | missing / unknown user? | [shot](shots/agent-invoices-0.png) |
| Finance > Transactions | Supplier Invoices | Audit History | 13 | Amrat created · 08 Dec 2026, 10:55 PM | - | [shot](shots/supplier-invoices-0.png) |
| Finance > Transactions | Receivables | **none** | - | - | - |  |
| Finance > Transactions | Agent Wallet vs GL | **none** | - | - | - |  |
| Finance > Transactions | Payables | **none** | - | - | - |  |
| Finance > Transactions | Payables Accrual | **none** | - | - | - |  |
| Finance > Transactions | Supplier Statements | **none** | - | - | - |  |
| Finance > Transactions | Refund Payouts | **none** | - | - | - |  |
| Finance > Configuration | Account Group | Audit History | 23 | Amrat inactivated · 14 Dec 2026, 10:55 AM | - | [shot](shots/account-group-0.png) |
| Finance > Configuration | Chart of Accounts | Audit History | 59 | Amrat created · 08 Dec 2026, 10:54 PM | - | [shot](shots/chart-of-accounts-0.png) |
| Finance > Configuration | Exchange Type | Audit History | 19 | Amrat inactivated · 14 Dec 2026, 10:56 AM | - | [shot](shots/exchange-type-0.png) |
| Finance > Configuration | Exchange Rate | Audit History | 62 | Amrat inactivated · 14 Dec 2026, 10:56 AM | - | [shot](shots/exchange-rate-0.png) |
| Finance > Configuration | Accounting Settings | Audit History | 1 | Amrat created · 08 Dec 2026, 12:00 AM | - | [shot](shots/accounting-settings-0.png) |
| Finance > Configuration | Financial Periods | Audit History | 24 | Amrat created · 08 Dec 2026, 12:00 AM | - | [shot](shots/financial-periods-0.png) |
| Finance > Configuration | Service Accounts | **none** | - | - | - |  |
| Finance > Configuration | Tax | Audit History | 18 | Amrat inactivated · 14 Dec 2026, 10:55 AM | - | [shot](shots/tax-0.png) |
| Finance > Configuration | Tax Detail | Audit History | 52 | Amrat inactivated · 14 Dec 2026, 10:55 AM | - | [shot](shots/tax-detail-0.png) |
| Finance > Configuration | Price Rules | Audit History | 0 | - | - | [shot](shots/price-rules-0.png) |
| System | User | Audit History | 10 | Sahil updated · 09 Dec 2026, 02:22 AM | missing / unknown user? | [shot](shots/user-0.png) |
| System | Restriction Group | Audit History | 17 | Amrat inactivated · 14 Dec 2026, 11:17 AM | - | [shot](shots/restriction-group-0.png) |
| System | Configurations | **none** | - | - | - |  |
| System | Help Center | **none** | - | - | - |  |
| System | Data Retention | Audit History | 0 | - | - | [shot](shots/data-retention-0.png) |
| Content Studio | Overview | **none** | - | - | - |  |
| Content Studio | Sponsored Offers | **none** | - | - | - |  |
| Content Studio | Deal Cards | **none** | - | - | - |  |
| Content Studio | Login Slider | **none** | - | - | - |  |
| Content Studio | Branding | **none** | - | - | - |  |
| Content Studio | Listing Layout | **none** | - | - | - |  |
| Content Studio | Package Options | **none** | - | - | - |  |
| Content Studio | Documents | Audit History | 49 | Amrat created · 08 Dec 2026, 10:42 PM | - | [shot](shots/documents-0.png) |
| Content Studio > Checkout Fields | Self drive | **none** | - | - | - |  |
| Content Studio | Email Templates | Audit History | 49 | Amrat created · 08 Dec 2026, 10:42 PM | - | [shot](shots/email-templates-0.png) |
| Content Studio | Scheduler | **none** | - | - | - |  |
| Content Studio | Storefront | **none** | - | - | - |  |
| Product Search | Product Search | **none** | - | - | - |  |
| Contracts | Contracts | Audit History | 522 | Amrat updated · 14 Dec 2026, 12:29 PM | missing / unknown user? | [shot](shots/contracts-0.png) |
| Enquiries | Enquiries | Audit History | 24 | Amrat updated · 14 Dec 2026, 11:40 AM | - | [shot](shots/enquiries-0.png) |
| Amendment Requests | Amendment Requests | **none** | - | - | - |  |
| Feedback | Feedback | Audit History | 0 | - | - | [shot](shots/feedback-0.png) |
| Playground | Playground | **none** | - | - | - |  |
| Reports | Reports | **none** | - | - | - |  |
| Record | Supplier 548 Arabian Oryx | Audit History | 357 | Amrat updated · 14 Dec 2026, 11:17 PM | - | [shot](shots/supplier-548-arabian-oryx-0.png) |
| Record | Supplier 548 contacts | **none** | - | - | - |  |
| Record | Supplier 548 financials | **none** | - | - | - |  |
| Record | Supplier 548 content | Audit History | 357 | Amrat updated · 14 Dec 2026, 11:17 PM | - | [shot](shots/supplier-548-content-0.png) |
| Record | Supplier 409 products | Audit History | 357 | Amrat updated · 14 Dec 2026, 11:17 PM | - | [shot](shots/supplier-409-products-0.png) |
| Record | Reservation 000470 | **none** | - | - | - |  |
| Record | Agent Corniche | Audit History | 556 | Amrat created · 14 Dec 2026, 11:33 PM | - | [shot](shots/agent-corniche-0.png) |
| Record | Contract 195 | Audit History | 357 | Amrat updated · 14 Dec 2026, 11:17 PM | - | [shot](shots/contract-195-0.png) |
