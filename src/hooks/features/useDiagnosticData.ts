import type { DiagnosticData } from '@shared/feedback';
import { useViewportStore } from '@/state/viewportStore';
import { useSelectionStore } from '@/state/selectionStore';
import { useGeolocationStore } from '@/state/geolocationStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { version } from '../../../package.json';
import { matchRoutePath } from '@/lib/routes';

const START_TIME = Date.now();

export function getDiagnosticSnapshot(): DiagnosticData {
    const viewport = useViewportStore.getState();
    const selection = useSelectionStore.getState();
    const geolocation = useGeolocationStore.getState();
    const preferences = usePreferencesStore.getState();

    const connectionType = 
        typeof navigator !== 'undefined' && 'connection' in navigator 
            // @ts-expect-error - navigator.connection is not standard
            ? navigator.connection?.effectiveType 
            : undefined;
            
    const isPwa = window.matchMedia('(display-mode: standalone)').matches;
    const route = matchRoutePath(window.location.pathname);

    return {
        // Origin and path only: the query holds the map centre, which is often the user's position.
        url: `${window.location.origin}${window.location.pathname}`,
        userAgent: navigator.userAgent,
        appVersion: version,
        windowSize: {
            width: window.innerWidth,
            height: window.innerHeight
        },
        connectionType,
        sessionDurationSec: Math.floor((Date.now() - START_TIME) / 1000),
        
        devicePixelRatio: window.devicePixelRatio,
        hardwareConcurrency: navigator.hardwareConcurrency,
        // @ts-expect-error - navigator.deviceMemory is not standard
        deviceMemory: navigator.deviceMemory,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,

        activeLayers: viewport.routeFilter || undefined,
        
        selectedVehicleId: route.vehicleId,
        selectedStopId: route.stopId,
        isFollowing: selection.isFollowing,

        selectedCity: preferences.selectedCity,
        showVehicles: preferences.showVehicles,
        showStops: preferences.showStops,
        mapBaseStyle: preferences.mapBaseStyle,
        vehicleFilters: activeVehicleFilters(preferences),
        lineFilter: selection.selectedLine ?? undefined,
        
        theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
        locale: navigator.language,
        isPwa: isPwa,
        gpsEnabled: geolocation.userLocation !== null,
    };
}

/** The departure-board vehicle filters left on; they hide departures quietly, so support needs to see them. */
const activeVehicleFilters = (p: { requireAirConditioned: boolean; requireWheelchairAccessible: boolean }) => {
    const active = [
        ...(p.requireAirConditioned ? ['airConditioned'] : []),
        ...(p.requireWheelchairAccessible ? ['wheelchairAccessible'] : []),
    ];
    return active.length > 0 ? active : undefined;
};
