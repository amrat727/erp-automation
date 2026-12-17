# Package bugs found 17 Dec 2026 - Dynamic and multi-city (all in Jira)

Tested on DMC as Amrat. Own records: package 92 (Dynamic, Dubai 3 nights), package 93 (Contracted, Dubai 2 nights + Abu Dhabi 2 nights),
quotes QT-000195 and QT-000196, reservation 000695. Both packages are unpublished again.

## 1. Transfer pick-up, drop-off and time do not reach the reservation fields (High, KAN + PAPI, package) - KAN-309
1. Package 93, transfer "Dubai Hotel to Abu Dhabi Hotel - Private Sedan": pick-up "Bastakiya Courtyard Hotel", drop-off "W Abu Dhabi - Yas Island", time 11:00 AM.
2. Publish it. Reservation > New > From a Package > 12-16 Apr 2027 > Save (000695).
3. Itinerary > line 432 > Edit details.
- Actual: Start time, Pick-up and Drop-off are empty (API: startTime, pickupPoint, dropoffPoint and transfer are null). The values exist only as text inside the description.
- Expected: the three fields are filled from the package. Quote QT-000196 has the same gap in the API.

## 2. Two hotels can overlap in one package (Medium, KAN + PAPI, package) - KAN-310
1. Package of 4 nights: Courtyard Room (Dubai) day 1 for 3 nights, Wonderful Room (Abu Dhabi) from day 3 for 2 nights. Night 3 is in both cities.
- Actual: the API saves it (200) and publishes it (200). The Add Package screen sends it without any warning (that save was stopped on purpose).
- Expected: refused, or a clear warning before saving or publishing.

## 3. A night without a hotel is not pointed out (Low, KAN + PAPI, package) - KAN-312
1. Same package, Dubai hotel 1 night, Abu Dhabi from day 3: night 2 has no hotel.
- Actual: saved and published (API 200), and no warning on the screen.
- Expected: at least a warning. Guests may book that night themselves, so a full block may not be wanted.

## 4. A city can be removed while its services stay in the package (Medium, KAN, package) - KAN-311
1. Package 93 > Edit > remove Abu Dhabi from Cities > Save Changes.
- Actual: saved with no message. Cities shows only Dubai, but the Abu Dhabi hotel and tour are still inside.
- Expected: refused or warned, as these services no longer belong to a city of the package. (The city was put back.)

## Seen again, already in Jira
- KAN-298: 2 adults get 2 Single rooms. Courtyard 3 nights 2,041.20 (= 2 x 1,020.60), 2 nights 1,360.80 (= 2 x 680.40); Wonderful Room 2 nights 3,900.23 (= 2 x 1,950.11, rounding).
- KAN-300: the quote offers no start date. It used 17 Dec 2026 for packages valid only in April 2027, so the hotels were left out with a "Not added" message.
- KAN-295: second hotel day 3 + 3 nights in a 4-night package is saved and published.
