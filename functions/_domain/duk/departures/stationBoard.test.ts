import { describe, expect, it } from 'vitest';
import type { DukBoardDeparture } from '../../../_feeds/duk/dukStationBoard';
import { stationBoard } from './stationBoard';

const AT = Date.UTC(2026, 11, 3, 22, 12);
const entry = (line: string, direction: string, post: string, minutesLater = 0): DukBoardDeparture => ({
    line, direction, post,
    scheduledMs: AT + minutesLater * 60_000,
    expectedMs: AT + minutesLater * 60_000,
    delay: null, traction: null, notes: [],
});

describe('stationBoard', () => {
    // Ústí hl.n.: DPMÚL's 41 live at post 4 and again from the timetable at the virtual post.
    it('leaves out the virtual post\'s copy of a departure the whole node lists, whatever its destination text', () => {
        const live = entry('41', 'Mojžíř - Skalka', '4');
        expect(stationBoard([live], [entry('41', 'Ústí n.L.,Skalka', '999')])).toEqual([live]);
    });

    it('adds the virtual post\'s departures the whole node\'s board left out', () => {
        const city = entry('85', 'Ústí n.L.,Vaňov', '999', 5);
        expect(stationBoard([entry('41', 'Mojžíř - Skalka', '4')], [entry('41', 'Ústí n.L.,Skalka', '999'), city]).map(e => e.line))
            .toEqual(['41', '85']);
    });

    it('keeps a second departure of the line at that time when the whole node lists only one', () => {
        const board = stationBoard([entry('85', 'Vaňov', '4')], [entry('85', 'Ústí n.L.,Vaňov', '999'), entry('85', 'Ústí n.L.,Strážky', '999')]);
        expect(board.map(e => e.direction)).toEqual(['Vaňov', 'Ústí n.L.,Strážky']);
    });
});
