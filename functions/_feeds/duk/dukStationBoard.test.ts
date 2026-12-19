import { describe, expect, it } from 'vitest';
import { readBoardDeparture } from './dukStationBoard';

const raw = {
    LineName: 7,
    Direction: ' Ústí n.L.,Divadlo ',
    StationPost: 2,
    DepartureTimeOnlyByTO: false,
    TODepartureDT: '2026-12-19T07:30:00+01:00',
    DepartureDT: '2026-12-19T07:32:00+01:00',
    Delay: '0:02:00',
    Traction: 3,
    informations: ['Nízkopodlažní', 4],
};

describe('readBoardDeparture', () => {
    it('reads a live departure', () => {
        expect(readBoardDeparture(raw)).toEqual({
            line: '7',
            direction: 'Ústí n.L.,Divadlo',
            post: '2',
            scheduledMs: Date.parse('2026-12-19T07:30:00+01:00'),
            expectedMs: Date.parse('2026-12-19T07:32:00+01:00'),
            delay: 120,
            traction: 3,
            notes: ['Nízkopodlažní'],
        });
    });

    it('keeps a departure whose optional fields are missing or mistyped', () => {
        expect(readBoardDeparture({ LineName: 'S1', TODepartureDT: '2026-12-19T07:30:00+01:00', StationPost: '2', Traction: 'x' })).toMatchObject({
            line: 'S1', direction: '', post: null, expectedMs: Date.parse('2026-12-19T07:30:00+01:00'), delay: null, traction: null, notes: [],
        });
    });

    it('gives a delay only to a departure Portabo marks as tracked', () => {
        expect(readBoardDeparture({ ...raw, DepartureTimeOnlyByTO: true })?.delay).toBeNull();
        expect(readBoardDeparture({ ...raw, DepartureTimeOnlyByTO: undefined })?.delay).toBeNull();
    });

    it('drops a departure without a line or a readable timetable time', () => {
        expect(readBoardDeparture({ ...raw, LineName: null })).toBeNull();
        expect(readBoardDeparture({ ...raw, TODepartureDT: 'soon' })).toBeNull();
        expect(readBoardDeparture('departure')).toBeNull();
    });
});
