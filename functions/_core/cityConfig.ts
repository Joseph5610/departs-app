import type { AppFleetField } from '../../shared/api';
import type { CityFacts } from '../../shared/cities';

interface FeedConfig {
    realtimeUrl?: string;
    /** A GTFS-RT feed of the alerts alone, where they are not in `realtimeUrl`'s. */
    alertsUrl?: string;
    /** A GTFS-RT TripUpdates feed, whose delays the vehicles and departures take. */
    tripUpdatesUrl?: string;
    hasTripAliases?: boolean;
    [key: string]: string | boolean | undefined;
}

/** A city as the server runs it: its shared facts plus how its feeds are read. */
export interface CityConfig extends CityFacts {
    feed?: FeedConfig;
    /** Operator shown on a vehicle detail whose own operator is unknown (a timetable-only detail, a feed naming none). */
    networkOperator?: string;
    /** What `/vehicles` lists beyond the fields every network's fleet has. */
    fleetFields?: readonly AppFleetField[];
}
