/** How old live positions may get, as the server drops them and the app stops holding its last ones. */
import { MINUTE_MS } from './time';

/** Positions older than this are dropped: no map is better than a wrong one. */
export const FEED_OFFLINE_AFTER_MS = 5 * MINUTE_MS;
