import { describe, expect, it } from 'vitest';
import type { DukBoardDeparture } from '../../../_feeds/duk/dukStationBoard';
import { DUK_CONFIG } from '../../../_feeds/duk/config';
import { distinctEntries, indexTimetable, linkBoard } from './boardLinks';

const AT = Date.UTC(2026, 11, 25, 19, 58);
const MIN = 60_000;
const TRAIN = 5;
const BUS = 3;

const entry = (line: string, direction: string, traction: number | null = TRAIN, minutesLater = 0): DukBoardDeparture => ({
    line, direction, post: null, traction,
    scheduledMs: AT + minutesLater * MIN, expectedMs: AT + minutesLater * MIN,
    delay: null, notes: [],
});

/** Links `entries` at node 30 to a timetable of `[trip, line, headsign, minutes later?]`; a line is a train's unless all digits. */
const link = (entries: DukBoardDeparture[], timetable: Array<[string, string, string, number?]>) => {
    const routes = Object.fromEntries(timetable.map(([, line]) => [`r-${line}`, { name: line, type: /^\d+$/.test(line) ? 'bus' as const : 'train' as const }]));
    const index = indexTimetable(timetable.map(([trip, line, headsign, later = 0]) => ({ stopId: '30', tuple: [trip, `r-${line}`, headsign, AT + later * MIN, 0, 0] })), routes);
    const links = linkBoard(entries, '30', index);
    return entries.map(e => links.get(e)?.tripId);
};

describe('linkBoard', () => {
    it('links a departure to its line\'s trip of that minute, or one heading the same way within two minutes', () => {
        expect(link([entry('41', 'Skalka', BUS), entry('58', 'Vaňov', BUS)], [['a', '41', 'Skalka'], ['b', '58', 'Vaňov', 2]])).toEqual(['a', 'b']);
    });

    // DÚK's boards call the timetable's S57 `U57`.
    it('links a train the timetable names otherwise to the only train of that minute', () => {
        expect(link([entry('U57', 'Blatno u Jesenice')], [['s57', 'S57', 'Blatno u Jesenice']])).toEqual(['s57']);
    });

    // Benešov n.Pl. at 20:58: the L4 to Doksy runs as L2 as far as Česká Lípa, while another L2 leaves for Děčín.
    it('leaves a train the trip no other train of its line took', () => {
        const timetable: Array<[string, string, string]> = [['6616', 'L2', 'Děčín hlavní nádraží'], ['6631', 'L4', 'Doksy']];
        expect(link([entry('L2', 'Česká Lípa hlavní nádraží'), entry('L2', 'Děčín hlavní nádraží')], timetable)).toEqual(['6631', '6616']);
    });

    it('tells trains of one minute apart by where they head, and links none it cannot tell', () => {
        const timetable: Array<[string, string, string]> = [['up', 'S32', 'Ústí nad Labem západ'], ['down', 'S4', 'Mělník']];
        expect(link([entry('U4', 'Mělník'), entry('U32', 'Ústí nad Labem západ')], timetable)).toEqual(['down', 'up']);
        expect(link([entry('U57', 'Žatec')], timetable)).toEqual([undefined]);
    });

    it('links no train by another minute under another line', () => {
        expect(link([entry('U57', 'Žatec')], [['s57', 'S57', 'Žatec', 1]])).toEqual([undefined]);
    });

    it('never links a bus, or an arriving train, to another line\'s trip', () => {
        expect(link([entry('17', 'Žatec', BUS)], [['bus', '18', 'Žatec']])).toEqual([undefined]);
        expect(link([entry('17', 'Žatec', BUS)], [['train', 'S57', 'Žatec']])).toEqual([undefined]);
        expect(link([entry('U57', DUK_CONFIG.TERMINATING_DIRECTION)], [['s57', 'S57', 'Žatec']])).toEqual([undefined]);
    });
});

it('drops the repeats of a trip the board lists from two sources, keeping the first', () => {
    const live = { ...entry('41', 'Ústí n.L.,Skalka', BUS), delay: 60 };
    expect(distinctEntries([live, entry('41', 'Skalka', BUS), entry('41', 'Skalka', BUS, 5)])).toEqual([live, entry('41', 'Skalka', BUS, 5)]);
});
