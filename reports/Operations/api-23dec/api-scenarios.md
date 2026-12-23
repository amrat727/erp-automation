# Operations module: API test plan (23 Dec 2026)

**Scope:** the new Operations endpoints, the new Core resource setup and Staff payables, tested on **DMC** at https://pilottest.runasp.net.
**Split with the other session:** that session ("Operation module testing") does the screens; this one does the API. The two keep apart:
- **Mine:** every record I create has "(API)" in its name. I list each one in `README.md` here.
- **Theirs:** driver 76 Farhan Siddiqui, vehicle 77, mapping 17 and reservation 000691. They will also create a Hand Radio type, guide Svetlana Orlova, team "Desert Safari Crew A", category LUXSUV, two rules, rates DRV-DAY / DRV-TRIP and 2-3 bookings for 26-28 Dec. I touch none of these.
- **Real DMC data:** reservations 000451-000486, all other people and vehicles, and 000817 (kept for the PEXT-11 retest). Read only.

**Already checked (read-only, 23 Dec):**
- All new reads answer 200.
- Without a sign-in, every endpoint answers 401.
- Bad dates and ranges get clear 400 messages ("To is before From", "at most 31 / 400 days").
- Unknown ids get 404.
- **Bug PAPI-189:** `GET /system/assignment-rules/test` answers 500.

Each group below goes from basic to edge cases. ⚠ marks a step that needs your separate OK.

## A. Setup records
1. **Vehicle categories:** I add "Executive Van (API)" (code EXVAN-API) and edit it.
   - Refused: empty code or name, a duplicate code (also in another letter case or with spaces), 150+ characters, HTML text.
   - Switching it off removes it from the `/active` list; `includeId` still returns it. Switching it on again works.
   - A category that vehicles use: switching it off must warn or be refused (checked on my own (API) vehicle only).
2. **Resource teams:** I add "Marina Transfers Team (API)" with my own (API) people and edit its members.
   - Refused: empty name, a duplicate, an unknown member id, an inactive member, an asset as a member.
   - Switching it off and on works. The team appears in `/assignments/lines/{id}/teams` only for a line that fits.
3. **Assignment rules:** I add "Airport transfer - Dubai 1-4 pax (API)" (Transfer, Dubai, 1-4 pax, needs Driver + Vehicle), then edit it.
   - Refused: pax from > pax to, negative pax, priority out of range, an unknown city or type, no requirement.
   - `test` must then return my rule for my own transfer line (this is the PAPI-189 retest).
4. **Allowance rates:** I add rates for my (API) driver type: per day, per trip, night halt, outstation, extras.
   - Refused: negative or zero amount, from date after to date, overlapping rates, an unknown resource type, an asset type.
5. **Operations settings:** I read them, then PUT back the **same** values to check the save works. I never switch a channel on.
6. **Time zones:** the list is complete, has no duplicates, and the GMT labels match the offsets.

## B. Assignments (on my own new bookings)
Setup:
- **Two realistic bookings:** 26 and 27 Jan 2027, each with a DXB airport transfer (Desert Falcon) and a half-day city tour.
- **My own (API) resources:** a driver, a guide and a vehicle. The vehicle has 4 seats and insurance expiring in Jan 2027.
- **Clean-up:** at the end both bookings are cancelled and the (API) resources switched off.

Checks:
1. **Reads:** the line, its resource types, the candidates list and the checks on each candidate: clash, seats, papers, working days and hours, languages, city.
2. **Save:** I assign my driver and vehicle to the transfer.
   - The line shows them, and the run-sheet services show "assigned".
   - Duty sheet, resource dashboard and the `jobs-of` list all agree.
3. **Clash:** the same driver on both bookings at overlapping times is refused unless an override reason is given; the override is stored.
4. **Seats:** 6 guests on the 4-seat vehicle is refused or flagged. 5 guests in a 13-seat van passes.
5. **Papers:** a vehicle whose papers expire before the service date is flagged.
6. **Stale version:** saving with an old `assignmentVersion` is refused (409). The second writer does not silently win.
7. **Apply to many lines** with one template. Lines of a Cancelled booking or a hotel line are refused.
8. **Reviewed** with a wrong version is refused. After a pax change, `needsReview` turns on.
9. **Bad input:** unknown resource, a resource of the wrong type, an inactive resource, a line id from another company's range, an empty body, broken JSON. All answer 400/404, never 500.
10. ⚠ **Notify:** sends a real e-mail or WhatsApp. Without your OK I only check the refusals (nothing assigned, no contact details). **With your OK**, I send one notification to my (API) driver, whose only contact is our own test mailbox.

## C. Equipment
1. I add an equipment type "First Aid Kit (API)" with two kits.
2. Issue to my (API) driver, transfer to my (API) guide, then return. The history shows all three steps, and `held-by` is correct.
3. Refused: issuing twice, returning one that isn't issued, issuing to an inactive person, a return date before the issue date, a date far in the future.

## D. Bulk tools (my own lines only)
1. **Service update:** I set the start time, pick-up, drop-off, flight and remarks on my lines.
   - A stale `reservationVersion` is refused, and so is a line of someone else's booking from my list.
   - Script text is stored as text.
2. **Close and reopen:** I close my own bookings. A closed one refuses edits. Reopening needs a reason. The history shows the run.
3. **Reprice:** preview on all lines (read only). Apply only on my own line. The price history shows old and new prices.
4. **Reservation upload:**
   - The template downloads.
   - A file with bad rows → error file with a reason per row, and nothing created.
   - One good row with `create=true` → one realistic booking, which I check and then cancel.
   - Refused: a non-Excel file, an empty file, 10,000 rows (refused or capped).

## E. Allowance sheets (only my (API) driver and guide)
1. I build a sheet for 26-27 Jan, filtered to my (API) driver only. The lines come from my assignments, at my rates.
2. I edit a line (actual times, night halt, extras, adjustment with a reason) and recalculate. The totals are right.
   - Refused: an adjustment with no reason, end before start, negative extras.
3. Workflow: approve → back to draft → approve. A sheet can only be discarded while in draft.
4. ⚠ **Post** creates journals in DMC's **live** accounts, and **reverse** takes them back. **Only with your OK**: post one sheet, check the journal, then reverse it the same day. No year-end or close.
5. Statements for my two people.

## F. Staff payables (Accounts)
1. **Read only:** balance, open items and settlements for my (API) driver.
2. ⚠ **With your OK:** a small advance (AED 100) to my (API) driver, a settlement against the posted allowance, then cancel or reverse everything the same day.

## G. Company messaging and WhatsApp templates
- **Read only:** the list must never return secret values (tokens, auth keys).
- I will **not** save, delete or "test" the company's messaging account. This is the lesson of the 14 Dec e-mail settings reset.

## H. Rights
- A view-only user must be refused (403) on every save above.
- This needs you to sign in as "Group" in the browser pane once. Optional.

## Clean-up at the end
- My bookings are cancelled.
- My (API) setup records are switched off.
- Any posted allowance is reversed and any payment cancelled.
- Everything is listed in `README.md`.
