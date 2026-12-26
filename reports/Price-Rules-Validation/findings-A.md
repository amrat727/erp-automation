# Group A - screen basics (26 Dec 2026, read-only, nothing saved)

- List: columns Code, Description, Type, Priority, Applies to, Current value, Active, Actions. Buttons: Simulate a Price, Add Price Rule, Audit History, Columns, sort on every column, Edit / Delete / Audit History per row, paging 10. OK.
- Form sections: Rule (Code*, Description*, Priority* default 1, Type Markup/Commission, Notes, Active) · Who (Sales channel B2B/B2C, Agent, Market, Nationality, Branch, Department) · What (Service type: Hotel, Activity, Transfers, Flight, Visa, Packages, Add-ons, Insurance, Meals, Self drive; Online supplier TBO/HotelBeds; Supplier; Service; Meal plan RO/BB/HB/FB/AI; Star rating 1-7) · Where/when (Destination country, city, Booked from/until) · Value by travel date (rows: From, To, Percentage/Amount, Value, Round None/Up/Down) · Min / Max amount.
- Empty Save: "Something went wrong - Check the highlighted fields", Code is required, Description is required. Note: "Something went wrong" sounds like a crash for a plain validation message.
- First period row is pre-filled 27 Dec 2026 - 31 Dec 2026 (only 5 days). A user who doesn't notice gets a rule that stops on 31 Dec.
- Tooltips (24 on form, 1 on list) read by hover. Missing (i): Description, Notes, Sales channel, Agent, Branch, Department, Service, Destination country, and the period columns From / To / Type / Value.
- Tooltip gaps: Type only explains Markup ("100 at 20% sells at 120"); nothing says what Commission does. Min / Max amount only talk about a percentage; nothing says what happens with type Amount.
- Star rating offers 6★ and 7★.

## Raised in Jira (26 Dec 2026, epic KAN-7 Accounts, assigned Sahil)
- KAN-487 (Low): missing (i) on Description, Notes, Sales channel, Agent, Branch, Department, Service, Destination country, period columns
- KAN-488 (Low): empty Save says "Something went wrong"
- KAN-489 (Medium): first travel period pre-filled 27-31 Dec 2026
- KAN-490 (Low): Commission type not explained (also Min/Max with Amount)
- KAN-491 (Low): Star rating offers 6★ / 7★
