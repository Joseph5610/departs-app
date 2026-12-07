import type { StopConnection } from '@/types';
import { timeToSeconds, wrapDaySeconds } from '@shared/time';
import { TRANSFER_HOLD_MIN_S } from '@/config/transit';

/** `ok`: the onward trip leaves late enough anyway; `held`: it waits for the passenger; `missed`: it will not wait that long. */
export type TransferKind = 'ok' | 'held' | 'missed';

/**
 * How a timed transfer works out. `neededHoldS` is how long past its scheduled departure the onward
 * trip has to leave for the passenger to make it; it covers that with its own delay, else by waiting
 * up to `maxWaitS`. `holdS` is how long it waits beyond its own delay; under `TRANSFER_HOLD_MIN_S` it counts as no wait.
 */
export function transferOutcome(neededHoldS: number, onwardDelayS: number, maxWaitS: number): { kind: TransferKind; holdS: number } {
    const lateAnyway = Math.max(0, onwardDelayS);
    if (neededHoldS - lateAnyway < TRANSFER_HOLD_MIN_S) return { kind: 'ok', holdS: 0 };
    if (neededHoldS > maxWaitS) return { kind: 'missed', holdS: 0 };
    return { kind: 'held', holdS: neededHoldS - lateAnyway };
}

export interface ConnectionOutlook {
    /** `scheduled` without the viewed trip's live delay: only the timetable applies. */
    kind: TransferKind | 'scheduled';
    /** How late the onward trip is expected to leave, its wait for the passenger included; null when only the timetable applies. */
    delayS: number | null;
    holdS: number;
}

const SCHEDULED: ConnectionOutlook = { kind: 'scheduled', delayS: null, holdS: 0 };

/**
 * An onward connection weighed against the viewed trip arriving at `arrivalTime` with `ownDelayS`.
 * Without that live delay (a past stop, a timetable-only trip) it stays scheduled. Wrapped so a
 * `24:05` arrival and a `00:10` departure compare as minutes apart, not a day.
 */
export function connectionOutlook(
    connection: Pick<StopConnection, 'departure_time' | 'delay' | 'max_wait_s' | 'min_transfer_s'>,
    arrivalTime: string,
    ownDelayS: number | null,
): ConnectionOutlook {
    if (ownDelayS === null) return SCHEDULED;
    const neededHoldS = wrapDaySeconds(timeToSeconds(arrivalTime) + ownDelayS + connection.min_transfer_s - timeToSeconds(connection.departure_time));
    const { kind, holdS } = transferOutcome(neededHoldS, connection.delay ?? 0, connection.max_wait_s);
    return { kind, holdS, delayS: kind === 'held' ? neededHoldS : connection.delay };
}
