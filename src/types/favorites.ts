import type { BoardStop } from './stops';

/** A line in one direction at one stop, pinned to the favourites panel. */
export interface FavoriteLine {
    /** Stop ids repeat across networks, so a pin belongs to the city it was made in. */
    city: string;
    stopId: string;
    line: string;
    headsign: string;
}

/** A stop pinned in one city. */
export interface FavoriteStop {
    /** Stop ids repeat across networks, so a pin belongs to the city it was made in. */
    city: string;
    /** As pinned, which may be an alias or a pre-stops.json PID id. */
    stopId: string;
}

/** A pinned stop as listed: its first pin, every pin that opens it (all of which unpinning removes), and the stop. */
export interface PinnedStop {
    pin: FavoriteStop;
    pins: FavoriteStop[];
    stop: BoardStop;
}

/** The line a trip was opened under: from a stop's board (`boardId`, as its URL names it) or from a card showing a departure of `stopId`. */
export interface OpenedLine {
    tripId: string;
    line: string;
    headsign: string;
    stopId: string;
    boardId: string | null;
}
