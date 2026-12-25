import { describe, expect, it } from 'vitest';
import type { VehicleCollection } from '@/types';
import { vehicle } from '@/test/factories';
import { concatCollections, tagCity, vehiclesOfOthers } from './overlay';

const fleet = (...trips: string[]): VehicleCollection => ({ type: 'FeatureCollection', features: trips.map(tripId => vehicle(tripId)) });
const shown = (collection: VehicleCollection | null) => collection?.features.map(f => [f.properties.city_slug, f.properties.gtfs_trip_id]);

describe('vehiclesOfOthers', () => {
    const own = fleet('pid-1');
    const overlay = concatCollections(tagCity(fleet('duk-1'), 'duk'), tagCity(fleet('idzk-1'), 'idzk'));

    it('is the overlay for a trip of the selected region', () => {
        expect(vehiclesOfOthers('prague', 'prague', own, overlay)).toBe(overlay);
    });

    // Else a DÚK trip opened in the Prague region would be found as its own twin.
    it('swaps the open trip\'s network for the region\'s own vehicles', () => {
        expect(shown(vehiclesOfOthers('duk', 'prague', own, overlay))).toEqual([['prague', 'pid-1'], ['idzk', 'idzk-1']]);
        expect(shown(vehiclesOfOthers('duk', 'prague', own, null))).toEqual([['prague', 'pid-1']]);
    });
});
