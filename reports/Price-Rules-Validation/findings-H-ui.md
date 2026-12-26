# Price Rules - UI/UX review (agent H, 27 Dec 2026)

Read-only on DMC. Every POST/PUT/DELETE was blocked by the probe (log: "NO WRITES"). Nothing was saved, switched or deleted.
Scripts: `scratch/pr27/h/h1-list.mjs` .. `h6.mjs`, raw output `scratch/pr27/h/h*.out`. Screenshots: `shots/H-*.png`.

## Works
- List fits its card at 1366x768 and 1920x1080 (no cut-off columns, no visible horizontal scrollbar); header is `position: sticky`; row height 43 px (1366) / 52 px (1920). (H-list-1366.png, H-list-1920.png)
- Column filter (magnifier in each header, 7 columns) works; zero rows shows a clean empty state "There are no records in price rules" with an icon, paging "0–0 of 0". Clear All Filters / Clear Sort buttons appear when used. (H-list-empty.png)
- Sorting works on Code, Description, Priority, Applies to (asc/desc both correct).
- Paging (10 per page, 1–3 of 3), Columns chooser hides/shows columns, screen Audit History opens a side panel with All / Created / Updated / Inactivated filters and field-level diffs. (H-columns-chooser.png, H-columns-hidden.png, H-audit.png)
- Same look as Exchange Rates / Tax lists: title card with main button top right, Audit History left + Columns right on the table toolbar, same paging. (H-compare-exchangerates.png, H-compare-tax.png)
- Add form at 1366: 4-column grid, clean, sections Rule / Who it applies to / What it applies to / Where and when booked / Value by travel date. Section collapse/expand works (click the title). (H-form-1366.png, H-form-collapsed.png)
- Tab order is logical: Code > Description > Priority > Type > Notes > Active > Sales channel > Agent > Market > Nationality > Branch > Department > Service type > Online supplier > Supplier > Meal plan > Star rating > Destination country > Destination city (disabled Service is skipped).
- Dropdown search works: Agent "blue" > 2 hits, Market "gcc" > GCC, Nationality "ind" > India (IN), Destination city "dub" > Dubai — Dubai, Destination country "united" > UAE + UK.
- Service is disabled with "Pick a supplier first" until a supplier is chosen.
- Priority spinner: + / – work, – is disabled at 1; ArrowUp works.
- Booked from/until date picker opens on click, closes on Esc; typing works: "15032027" > 15 Mar 2027, "tomorrow" > 28 Dec 2026; "31/02/2027" shows "Not a date — e.g. 15/10/2026, 15 Oct, tomorrow".
- Add Period adds a row that continues the previous one (01 Jan 2027 – 31 Dec 2027); "Remove period" (with tooltip) removes it at once; the last row cannot be removed: the bin is swapped for a hint "A rule needs at least one period". (H-period-added.png, H-period-none.png)
- Cancel and the tab "x" both ask "Discard unsaved changes? You have changes you haven't saved yet. Discard / Cancel". (H-cancel.png, H-tabx.png)
- Simulate a Price: Agent* and Currency* marked required, Net price pre-filled 1000, Close and the red X close it.

## Possible bugs

1. **Price Rules list > Description column – note cut off with no tooltip (1366x768)**
   Steps: open /price-rules at 1366x768, look at the grey second line under each Description (e.g. "Peak season margin for Blue Lagoon Travels (AG-...").
   Expected: full text visible, wrapped, or shown on hover.
   Actual: the note is cut with an ellipsis and hovering shows nothing (no `title`, no tooltip). At 1920 it fits.
   Screenshot: H-list-1366.png, H-desc-hover.png

2. **Price Rules list > Current value – column cannot be sorted**
   Steps: open /price-rules, hover the "Current value" header.
   Expected: sortable like the other data columns (Code, Description, Type, Priority, Applies to, Active all have "Sort by ...").
   Actual: no sort button on Current value (it is the main number on the list).
   Screenshot: H-list-1366.png

3. **Add Price Rule > Priority – leading zero stays, 0 / decimals accepted without any message**
   Steps: Add Price Rule, clear Priority, type 0, then -3, 2.5, 99999, tab out each time.
   Expected: whole number, minimum 1 (the – button stops at 1), clear error otherwise.
   Actual: field shows "00", "03", "02.5", "099999"; typing letters leaves "0". No red message on 0 or 2.5 (the – button is disabled at 0 but 0 is kept). Minus sign silently dropped.
   Screenshot: H-form-1366.png (field), raw output scratch/pr27/h/h4.out

4. **Simulate a Price > Price It without Agent – validation shown as an error toast "Something went wrong"**
   Steps: list > Simulate a Price > leave Agent empty > Price It.
   Expected: Agent field turns red with "Choose an agent" under it (normal required-field message).
   Actual: red toast top-right titled "Something went wrong" with "Choose an agent to price for."; the Agent field is not highlighted. (Same pattern as KAN-488, but on the Simulate dialog.)
   Screenshot: H-simulate-noagent.png

5. **Simulate a Price vs Add Price Rule – same fields behave differently**
   Steps: compare the two screens.
   Expected: same controls and wording.
   Actual: Destination city is a free-text box ("Enter destination city") in Simulate but a searchable dropdown ("Any city") in the rule; empty pickers say "None" in Simulate but "Any ..." in the rule; Online supplier has a dropdown arrow in Simulate but none in the rule form.
   Screenshot: H-simulate.png, H-form-1366.png

6. **Add Price Rule > Type dropdown – no accessible label**
   Steps: Tab from Priority.
   Expected: focused control announced as "Type".
   Actual: the focused input has no label/aria-label (every other field has one). Screen readers say nothing.
   Screenshot: — (raw output scratch/pr27/h/h4.out "TAB ORDER")

7. **Simulate a Price > Price It button placement**
   Expected: main action in the footer next to Close (like the form's Save).
   Actual: small "Price It" button floats in the grid next to Currency; footer has only Close.
   Screenshot: H-simulate.png

## Needs a check (not raised as bug)
- Audit History shows "Amrat inactivated Hotels +15% peak – Blue Lagoon Travels: Active Turned off, **Star rating 3 → —**". If that came from the list Active switch, switching a rule off also wipes its Star rating. I could not test (switching is a write). (H-audit.png)

## Suggestions
- Columns chooser choice is lost on reload (Description hidden > reload > back). Other users will expect it to stick.
- When a column filter is open the header label disappears and the filter box is very small (~60 px); keep the label or widen the box.
- Header icons: "Applies to" uses a calendar icon and "Priority" a text icon (Tт); a target/people icon and the # icon would match the content.
- Exchange Rates / Tax have an empty last header, Price Rules says "Actions" – pick one style for all lists.
- Simulate a Price: default Currency to the company base currency, and put (i) tooltips on all fields (only Travel date, Sale date, Net price have one).
- List has inline Active switches: confirm before switching off a live rule (Delete already asks; switching off has the same effect on agents right away).
