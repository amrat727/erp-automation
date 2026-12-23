# reports/

Results of every validation run. Each module folder has the same shape where possible:
`RESULT.md` (what works, bugs raised, open questions) · `PLAN.md` · `bugs-<date>.json` (what was raised) ·
`jira-map.json` (bug id → Jira key) · `records.json` (records created on DMC) · `shots/` (screenshots).

## Module validations (DMC, real-user runs)

| Folder | What | Date |
|---|---|---|
| `Accounts-Validation/` | Finance screens + reports, missing-screens Excel | 22–23 Dec |
| `Enquiry-Validation/` | Enquiry → quote → booking | 23 Dec |
| `Quote-Validation/` | Quotes: versions, markup, convert, copy | 23 Dec |
| `Reservation-Validation/` | Reservations: travellers, confirm, documents, money, cancel, agent portal | 23 Dec |
| `Package-Validation/` | Packages: build Static / Contracted / bundle, rules, booking + quote from a package, missing-fields list | 23 Dec |
| `Agent-Validation/` | Agents: create Blue Lagoon (AG-00832) through every tab, wrong inputs, audit, booking 000833 + invoice, portal on-behalf, list, tooltips, missing-fields Excel | 23 Dec |
| `Supplier-Validation/` | Supplier: create Al Wasl Desert Adventures (DXB-195) through every tab, wrong inputs, VAT, currencies, payables / invoice / statement, content photos, retests, missing-fields Excel | 23 Dec |
| `Contract-Validation/` | Contracts: safari + transfer products, contracts with priority, route grid (KAN-249), group rates (KAN-250), roll-over, list, audit, blocking a supplier in use, missing-fields Excel | 23 Dec |
| `Operations/` | Operations BRD test cases, live module checks, Operations API bugs | 17–23 Dec |
| `Extranet/` | Supplier extranet test cases + API run | 20 Dec |
| `Package/` | Package module bugs | 16–19 Dec |
| `Portal-CMS/` | Agent-portal CMS live saves | 18 Dec |
| `View-Only/` | View-only user check | 18 Dec |
| `Audit-History/` | Audit History on every screen (re-run 23 Dec: AUDIT-HISTORY-23Dec2026.md, 128 screens + record trails) | 14–15 Dec, 23 Dec |
| `UX-Review/` | Real-user UX review of all ERP + B2B screens | 15 Dec |
| `Dashboard-Validation/` | Dashboard figures | Nov |
| `Supplier-Revalidation/` | Supplier module re-check | Nov |

## Cross-module

| Folder | What |
|---|---|
| `API/` | API test runs (`dmc/` = runs on DMC, `rt7dec/`, `rt8dec/` = Sandbox) and the swagger copies |
| `Jira/` | Bug lists that were raised, retest results, `jira-map.json`, `pilot-api-map.json`, `ready-for-testing.json` |
| `Linear/` | Older bug tracking (before Jira) |
| `Tooltip-Map/` | Every (i) tooltip of 87 screens (`SYSTEM-MAP.md`) |
| `UI-Consistency/` | Look-and-feel checks across screens; column alignment of every list (Column-Alignment-23Dec2026.json, 23 Dec) |
| `UI-Text-Audit/` | Wording / title-case audit |
| `ERP-Bug-Report/` | The full bug report Excel (`npm run bug-report`) |
| `Test-Cases/`, `Reference-Manual/` | Test-case sheets and business-scenario reference |
| `Agent-Questions/`, `Supplier-Questions/`, `Round3-Questions/` | Question sheets for the owner |
| `Probes/` | Output of one-off probe scripts |

Throw-away output goes to `scratch/` at the repository root, which is not in git.
