import type { PointOfSaleType } from '@/types';

/** Stops listed under "Nearby" on the mobile home sheet. */
export const NEARBY_STOPS = {
    LIMIT: 4,
    MAX_DISTANCE_M: 1500,
    /** The list is worked out again only once the user has moved this far, so GPS jitter does not refetch its departures. */
    REFRESH_DISTANCE_M: 50,
};

export const STOP_SEARCH = {
    MIN_QUERY_LENGTH: 2,
    RESULT_LIMIT: 10,
    /** Word boundaries in stop names; the comma splits CIS-style "Town,Stop" names. */
    TOKEN_SEPARATORS: /[-\s/,]+/,
    /** Line badges shown per search result before the rest are cut. */
    LINE_BADGE_LIMIT: 5,
    /** Relevance points; a stop's score is the sum of the rules it matches. */
    SCORES: {
        STOP_ID_EXACT: 2000,
        STOP_ID_PREFIX: 1500,
        NAME_EXACT: 1000,
        NAME_PREFIX: 500,
        TOKENS_IN_ORDER: 250,
        FIRST_TOKEN: 100,
    },
};

export const VEHICLE_SEARCH = {
    /** Only digit-bearing queries without spaces or commas are checked against vehicle numbers. */
    QUERY_SHAPE: /^(?=.*\d)[A-Z0-9-]+$/,
    RESULT_LIMIT: 5,
};

export const LINE_SEARCH = {
    /** Shape of a line name accepted before any line data is known: short, no spaces, contains a digit. */
    GENERIC_LINE_SHAPE: /^(?=.*\d)[A-Z0-9-]{1,6}$/,
};

export const POS_SEARCH = {
    MIN_QUERY_LENGTH: 3,
    /** Points of sale are a side answer next to stops, so the dropdown keeps the group short. */
    RESULT_LIMIT: 3,
    TOKEN_SEPARATORS: /[-\s/,.()]+/,
    /** Diacritics are stripped before matching, so these are written without them. */
    INTENT_KEYWORDS: ['jizdenka', 'jizdenky', 'listek', 'listky', 'ticket', 'tickets', 'kupon', 'kupony', 'predplatne', 'litacka', 'prodej', 'koupit', 'buy'],
    TYPE_KEYWORDS: {
        ticketMachine: ['automat', 'automaty', 'machine'],
        ticketOfficeMetro: ['pokladna', 'predprodej', 'office', 'metro'],
        informationCenter: ['info', 'infocentrum', 'informace', 'information'],
        trainStation: ['pokladna', 'nadrazi', 'vlak', 'train', 'station', 'railway'],
        carrierOffice: ['dopravce', 'kancelar', 'carrier', 'office'],
        chipCardDispense: ['karta', 'karty', 'cipova', 'card'],
    } satisfies Record<PointOfSaleType, string[]>,
    SCORES: {
        NAME_EXACT: 500,
        NAME_PREFIX: 400,
        NAME_TOKENS: 300,
        ADDRESS: 200,
        INTENT: 100,
    },
};

export const GEOCODING_CONFIG = {
    MIN_QUERY_LENGTH: 3,
    /** Photon is a shared public service: one request once typing pauses, not one per keystroke. */
    DEBOUNCE_MS: 300,
    RESULT_LIMIT: 5,
    /** The countries places are searched in, whichever region is selected. */
    COUNTRIES: ['CZ', 'SK'],
    /** Places kept for resolving the selected place by ID; older entries are dropped. */
    CACHE_LIMIT: 100,
};
