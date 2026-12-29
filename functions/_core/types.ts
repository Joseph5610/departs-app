import type { DurableObjectNamespace, Fetcher, KVNamespace } from "@cloudflare/workers-types";
import type { AppVehicleCollection, AppVehicleDetail, AppVehicleFeature, AppVehicleProperties } from "../../shared/api";

export interface Env {
    ASSETS: Fetcher;
    FEEDBACK_STORE: KVNamespace;
    // Secrets are typed as possibly-undefined: a missing binding is a runtime reality, not a type error.
    GOLEMIO_API_KEY: string | undefined;
    TURNSTILE_SECRET_KEY: string | undefined;
    /**
     * Local dev only, bound by `npm run dev`: the DPMP CSV via the Vite relay, since local workerd
     * rejects the upstream's legacy TLS. Not in `.dev.vars`: `[secrets] required` filters it out there.
     */
    DPMP_REALTIME_URL?: string;
    /** The ride-push Worker's `RideWatch` Durable Objects; unbound where that Worker isn't deployed. */
    RIDE_WATCH?: DurableObjectNamespace;
    /** The same Worker's `DisruptionWatch` Durable Objects, one per city. */
    DISRUPTION_WATCH?: DurableObjectNamespace;
}

/**
 * What a city use-case actually reads off a request: the query, the bindings, and a way to run work
 * past the response. Callers with a real Cloudflare `EventContext` derive this from `request.url`;
 * MCP builds one directly, with no `Request` object to fake.
 */
export interface CityRequestContext {
    url: URL;
    env: Env;
    waitUntil: (promise: Promise<unknown>) => void;
}

/** What the server knows of a vehicle beyond the fleet list, for details, boards and MCP. */
export type LiveVehicleExtras = Pick<AppVehicleDetail, 'origin_timestamp' | 'last_stop_id' | 'trip_headsign' | 'last_stop_sequence' | 'run_number' | 'vehicle_descriptor'>;

/** A vehicle as the server holds it; `/vehicles` lists only its `AppVehicleProperties`. */
export type LiveVehicleProperties = AppVehicleProperties & LiveVehicleExtras;

export interface LiveVehicleFeature extends AppVehicleFeature {
    properties: LiveVehicleProperties;
}

export interface LiveVehicleCollection extends AppVehicleCollection {
    features: LiveVehicleFeature[];
}

export type {
    AppVehicleDescriptor,
    AppRouteType,
    AppVehicleState,
    AppStopTimeProperties,
    AppContinuation,
    AppStopConnection,
    AppDepartureFeeder,
    AppVehicleCollection,
    AppVehicleProperties,
    AppVehicleFeature,
    AppVehicleDetail,
    AppFleetField,
    AppDeparture,
    AppDepartureResponse,
    AppAlert,
    AppInfotext,
    AppAlertsResponse,
} from '../../shared/api';
