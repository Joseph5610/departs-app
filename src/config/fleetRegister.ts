import type { CitySlug } from '@shared/cities';
import type { AppRouteType } from '@shared/api';

/** seznam-autobusu.cz, the fan-run Czech fleet register a vehicle number links to. */
export const FLEET_REGISTER = {
    SEARCH_URL: 'https://seznam-autobusu.cz/seznam',
    /**
     * By city, the operator a vehicle detail names mapped to the carrier name the site searches by.
     * Only names checked by hand on the site: a fleet number alone lists every carrier's vehicle with it.
     */
    CARRIERS: new Map<string, Record<string, string>>([
        ['prague', { 'DP PRAHA': 'Dopravní podnik hl. m. Prahy' }],
        ['brno', { 'Dopravní podnik města Brna': 'DPMB' }],
        ['presov', { 'Dopravný podnik mesta Prešov': 'DP mesta Prešov' }],
        ['idzk', { 'Dopravní společnost Zlín - Otrokovice': 'DSZO' }],
        ['jihlava', { 'Dopravní podnik města Jihlavy': 'DP města Jihlavy' }],
    ] satisfies [CitySlug, Record<string, string>][]),
    /**
     * By city, the site's carrier country (`operatorCountryId`) for vehicles of any other carrier: their
     * operator is unreliable (subcontracts), so the link lists that country's vehicles with the number.
     */
    COUNTRY_IDS: new Map<string, number>([
        ['prague', 1],
        ['idzk', 1],
    ] satisfies [CitySlug, number][]),
};

/** Modes whose feed vehicle id names one physical vehicle, so a rider can tell its model; a train's id is its train number. */
export const MODEL_REPORT_ROUTE_TYPES: ReadonlySet<AppRouteType> = new Set(['bus', 'tram', 'trolleybus']);
