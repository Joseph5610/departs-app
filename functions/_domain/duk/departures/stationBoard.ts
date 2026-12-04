import type { DukBoardDeparture } from '../../../_feeds/duk/dukStationBoard';

const slotOf = (entry: DukBoardDeparture) => `${entry.line.toUpperCase()}|${entry.scheduledMs}`;

/**
 * A station's board: the whole node's, plus the virtual post's entries it lacks. Portabo lists a city line both
 * live at its real post and from the timetable at the virtual post, under another destination text; the whole
 * node's board carries one copy, so a virtual entry counts as present when an entry of its line and time is.
 */
export function stationBoard(whole: readonly DukBoardDeparture[], virtual: readonly DukBoardDeparture[]): DukBoardDeparture[] {
    const present = new Map<string, number>();
    for (const entry of whole) present.set(slotOf(entry), (present.get(slotOf(entry)) ?? 0) + 1);
    const missing = virtual.filter(entry => {
        const count = present.get(slotOf(entry)) ?? 0;
        if (count === 0) return true;
        present.set(slotOf(entry), count - 1);
        return false;
    });
    return [...whole, ...missing].sort((a, b) => a.scheduledMs - b.scheduledMs);
}
