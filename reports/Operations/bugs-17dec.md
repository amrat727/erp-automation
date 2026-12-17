# Bugs found 17 Dec 2026 - Resource module and service details (all in Jira)

Tested on DMC as Amrat. Own records: driver Farhan Siddiqui (76), vehicle Toyota Fortuner - Dubai R 30562 (77), mapping 17, reservation 000691.
Every wrong value was saved only on these own records and put back straight away.

## 1. Service voucher does not print the start time, pick-up and drop-off (High, KAN, reservation) - KAN-304
1. Reservation 000691 > Itinerary > line 422 (Abu Dhabi City Tour): start time 09:00, pick-up and drop-off "Bastakiya Courtyard Hotel lobby" are saved and shown.
2. Click the line's voucher > Service voucher > View.
- Actual: the voucher VCH-000691-422 shows only the date; no time, pick-up or drop-off.
- Expected: they are printed. The traveller has to show this voucher at the pick-up.

## 2. One driver can have two active primary vehicles (High, PAPI + KAN, resource) - PAPI-178
1. Farhan Siddiqui has an active primary mapping to the Toyota Fortuner.
2. POST /core/resource/mappings {"sourceResourceId":76,"targetResourceId":75,"isPrimary":true}
- Actual: 201. Both mappings are primary and active. The screen also lets the second primary through without a warning.
- Expected: refused, or the first one stops being primary. The BRD (RS-08) uses "the" primary vehicle as the suggestion.

## 3. The same pair can be saved again in the other direction (Medium, PAPI, resource) - PAPI-179
1. Mapping driver 76 > vehicle 77 exists. POST with source 77 and target 76.
- Actual: 201, a second active mapping for the same pair, with the asset as the source.
- Expected: refused: the source must be Personnel, or "already exists" (same family as KAN-141).

## 4. A resource can be saved with an empty name (Medium, PAPI, resource) - PAPI-180
1. PUT /core/resource/76 with name "" or only spaces.
- Actual: 200, the name is stored empty. Expected: 400 "Name is required". Only edit was tried, not create. The screen does block an empty name on add.

## 5. Passenger Capacity accepts 0, -3 and 4.5 (Medium, KAN + PAPI, resource) - KAN-305
1. Assets > Toyota Fortuner > Passenger Capacity -3 (or 0, or 4.5) > Save.
- Actual: the screen sends it without a message and the API stores it. Expected: a whole number of 1 or more. The BRD's Seats check will use this field.

## 6. Date of Birth in the future is accepted (Medium, KAN + PAPI, resource) - KAN-306
1. Personnel > Farhan Siddiqui > Date of Birth 14 Jun 2030 > Save.
- Actual: no message, stored. Expected: refused.

## 7. The API stores values that are not in the list (Medium, PAPI, resource) - PAPI-181
PUT /core/resource/{id} with operating day "FUNDAY", operating days as "MON,TUE" (not a list), time slot "NIGHT", city 999999, category "PLANE".
- Actual: all 200 and stored. Expected: 400. The BRD's day and city checks will read these fields.

## 8. Add Personnel / Add Asset report only one missing field at a time (Low, KAN, resource) - KAN-307
1. Assets > Add Asset > type Vehicle > Save with everything empty.
- Actual: only "Name is required". With a name: only "Category is required", and so on through all 7 required vehicle fields.
- Expected: every required field is marked at once (as agreed in KAN-180, which is Complete).

## 9. Start time is cut off in the service details (Low, KAN, reservation) - KAN-308
1. Reservation 000691 > Itinerary > open line 422, window 1500 or 1920 px wide.
- Actual: the field shows "09..." and the time cannot be read. Expected: "09:00" / "9:00 AM" is fully visible.

## Checked and fine
- Add, reopen and compare a driver, a vehicle and a mapping: every value that was entered is kept.
- Refused correctly: name over 150 characters, missing required fields (API), fields of another type, changing personnel to a vehicle type, unknown type, person-to-person, self, same pair again, inactive or unknown vehicle.
- Service details: wrong time and pick-up over 300 characters are refused; good values are kept.

## 10. The same name can be used for two drivers (Medium, PAPI, resource) - PAPI-182
- PUT /core/resource/76 with the name of another own driver: 200. Expected: refused, as for assets (KAN-163). Only edit through the API was tried.
