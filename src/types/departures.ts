import type { AppDeparture, AppDepartureFeeder } from '@shared/api';
import type { Continuation } from './vehicles';

/** Opens a departure's trip; the departure itself seeds the trip view while its detail loads. */
export type DepartureClickHandler = (tripId: string, vehicleId?: string, initialData?: Partial<Departure>) => void;

/** The same trip as another network lists it, opened from the trip's panel. */
export interface TripTwin {
    city: string;
    tripId: string;
    vehicleId: string | null;
}

/** A departure as the API sends it, plus what the app derives for the board. */
export interface Departure extends AppDeparture {
    delayDelta?: number;
    lastDelayUpdate?: number;
    /** Set in the app for a platform without a code: the direction it serves (`withStopPlatforms`). */
    platformDirection?: string;
    route_color?: string;
    /** Set in the app where the timetable names the line otherwise than the live board (`route_id`): its name there. */
    timetableLine?: string;
    connections?: DepartureFeeder[];
    continues_as?: Continuation;
    /** Set in the app on a neighbouring network's departure shown on this board (`withNetworkDepartures`). */
    city?: string;
    /** Set in the app on a board two networks share: those running the departure's line there, the board's own first. */
    networks?: string[];
    /** The same trip in the neighbouring network, where both list it. */
    twin?: TripTwin;
}

/** An arriving trip a departure waits for; `hold_s`/`will_miss` are computed in the app from its live delay (`withFeederHold`). */
export interface DepartureFeeder extends AppDepartureFeeder {
    route_color?: string;
    hold_s?: number | null;
    will_miss?: boolean;
}
