/*
 * DMC company ("Destination management", id 3) - known REAL ids, checked with GET calls on 13-14 Dec 2026.
 * DMC holds the user's REAL data: tests may READ these records, and may use them as references
 * (e.g. a cityId, a currencyId), but must NEVER edit, deactivate, block, cancel or delete them.
 * Records a test needs to change must be its own realistic records (see REAL_NAMES below), found by name and reused.
 */
export const DMC = {
  companyId: 3, adminUserId: 33 /* Amrat */, otherUserId: 35 /* Sahil */,
  currency: { AED: 179, USD: 180 },
  exchangeTypeId: 60,                                   // "Corporate Rate" (the only one)
  country: { UAE: 282, India: 283, SaudiArabia: 285, Oman: 286 },
  city: { Dubai: 61, AbuDhabi: 60 },
  productType: { Hotel: 68, Resort: 69, HotelApartment: 70, PrivateVilla: 71, CityTour: 72, DesertSafari: 73, ThemePark: 74, AttractionTicket: 75,
    WaterActivity: 76, CulturalExperience: 77, PrivateTransfer: 78, SharedTransfer: 79, InterCityTransfer: 80, Visa: 81, DinnerCruise: 82, DhowCruise: 87, YachtCharter: 88 },
  // existing REAL suppliers - read / reference only
  supplier: { AtlantisThePalm: 401, RoveDowntown: 403, DesertFalcon: 404, ArabianDunes: 405, CapitalLeisureTickets: 406, GulfGatewayVisa: 407 /* On hold */, CreeksideHeritage: 408, AlBaharYacht: 409 },
  // existing REAL agents - read / reference only
  agent: { SahilChauhan: 761, CornicheCorporateTravel: 762 },
  // chart of accounts (ids of the account rows)
  account: { bankAED_1110: 10, bankUSD_1120: 11, gatewayClearing_1150: 14, receivablesAgents_1200: 15, receivablesDirect_1210: 16 },
  // reservation / quote statuses on DMC (by name, GET /core/application/statuses 14 Dec) - Sandbox ids (1,2,3,6,11,12) do NOT exist here; no Vouchered on DMC
  status: { Pending: 54, OnRequest: 55, Held: 56, Confirmed: 57, Ticketed: 58, Cancelled: 59, Failed: 60, Quoted: 61, Accepted: 62 },
  // products that the contracted price endpoint prices (read / calculate only)
  product: { excursionPriced: 111, hotelRoomPriced: 93 },
};

/** realistic names for records that tests create and then reuse on every run (find by name first) */
export const REAL_NAMES = {
  supplier: ['Al Khayma Desert Camp LLC', 'Hatta Mountain Adventures LLC', 'Pearl Coast Dhow Cruises LLC'],
  agent: ['Blue Lagoon Travels Pvt Ltd', 'Silk Route Holidays LLC', 'Nile Star Tours'],
  person: [['Arjun', 'Mehta'], ['Priya', 'Mehta'], ['Fatima', 'Al Hashimi'], ['Daniel', 'Okafor'], ['Elena', 'Novak'], ['Rahul', 'Iyer']],
  email: (who: string) => `${who.toLowerCase().replace(/[^a-z]+/g, '.')}@example.invalid`,   // .invalid: can never receive mail
  phone: '+971 50 123 4567',
};

/** date n days from today, YYYY-MM-DD (UTC) */
export const day = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
