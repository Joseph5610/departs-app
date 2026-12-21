import { describe, expect, it } from 'vitest';
import { readDataBuildFailure } from './staticData';

describe('readDataBuildFailure', () => {
    it('reads the failure a failed build left next to the published one', () => {
        const file = { build: 'abc123', failure: { code: 'source_broken', detail: 'trips.txt missing from GTFS zip', since: '2026-12-19T02:21:30Z' } };
        expect(readDataBuildFailure(file)).toEqual({ code: 'source_broken', detail: 'trips.txt missing from GTFS zip', since: '2026-12-19T02:21:30Z' });
    });

    it('is null while builds succeed', () => {
        expect(readDataBuildFailure({ build: 'abc123' })).toBeNull();
    });

    it('reads a code it does not know as a build error', () => {
        expect(readDataBuildFailure({ build: 'abc123', failure: { code: 'new_code', detail: 'x', since: '2026-12-19T02:21:30Z' } }))
            .toMatchObject({ code: 'build_error' });
    });

    it('ignores a failure without a readable since', () => {
        expect(readDataBuildFailure({ build: 'abc123', failure: { code: 'source_broken', detail: 'x' } })).toBeNull();
    });
});
