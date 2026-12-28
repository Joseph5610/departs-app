import { describe, expect, it } from 'vitest';
import type { RssItem } from '../../../_core/utils/rssItems';
import { mapRssExclusions, routeIdsByName } from './rssAlertsMapper';

describe('mapRssExclusions', () => {
    // RSS names lines, GTFS-RT ids them; "L4" names a train while tram 4's id is also "L4", so names must become ids.
    it('sends known line names as their route ids and unknown ones as names', () => {
        const byName = routeIdsByName({ L4: { name: '4', type: 'tram' }, L1264: { name: 'L4', type: 'train' } });
        const item = { title: 'Výluka', lines: ['l4', '4', 'X9'] } as RssItem;

        expect(mapRssExclusions([item], byName)[0].lines).toEqual(['L1264', 'L4', 'X9']);
    });
});
