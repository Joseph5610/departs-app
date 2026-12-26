import type { VehicleDetail } from '@/types';

/** The selected vehicle plus the fields the panel derives from it once. */
export interface DisplayVehicle extends VehicleDetail {
    routeName: string;
    isStaticFallback: boolean;
    /** The delay live data reports; null for a timetable-only trip, whose static fallback may still carry a 0. */
    liveDelay: number | null;
    effectiveSequence: number | null;
}

export type TimelineStop = Required<Required<DisplayVehicle>['stop_times']>['features'][number];

export interface StopTimelineProps {
    stopTimes: TimelineStop[];
    /** The same trip in another network, whose own stops and zones the timeline shows too. */
    joined: DisplayVehicle['joined'];
    routeName: DisplayVehicle['routeName'];
    routeType: DisplayVehicle['route_type'];
    /** The line's colour, which the route's rail is drawn in. */
    routeColor: string;
    effectiveSequence: DisplayVehicle['effectiveSequence'];
    /** The live vehicle's state, which tells standing at its last stop from travelling on. */
    statePosition: DisplayVehicle['state_position'];
    delay?: number | null;
    /** What onward transfers are weighed against; null keeps them on the timetable. */
    liveDelay: number | null;
    tripId: string;
    /** The live vehicle on the trip; a ride needs one to follow. */
    vehicleId: string | null;
    hasEnded: boolean;
}

export interface VehicleHeroProps {
    displayVehicle: DisplayVehicle;
    isFollowing: boolean;
    onToggleFollow: () => void;
    isDetailLoading?: boolean;
    /** The city streams live patches (push channel), so a vehicle without one is still connecting. */
    hasEnrichment: boolean;
    hasEnded: boolean;
}
