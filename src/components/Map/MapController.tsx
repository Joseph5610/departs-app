import { useGeolocationWatcher } from '@/hooks/features/useGeolocation';
import { useMapInterface } from '@/hooks/features/useMapInterface';
import { useAutoCitySwitch } from '@/hooks/features/useAutoCitySwitch';
import { useRouteCitySync } from '@/hooks/features/useRouteCitySync';
import { useCanonicalStopUrl } from '@/hooks/features/useCanonicalStopUrl';
import { useDataBuildWatch } from '@/hooks/features/useDataBuildWatch';
import { useSidebarWidth } from '@/hooks/features/useSidebarWidth';

const MapEngine = () => {
    useRouteCitySync();
    useCanonicalStopUrl();
    useDataBuildWatch();
    useSidebarWidth();
    useMapInterface();
    useGeolocationWatcher();
    useAutoCitySwitch();
    return null;
};

/** Runs the map's global hooks once, beside `children`. */
export const MapController = ({ children }: { children: React.ReactNode }) => {
    return (
        <>
            <MapEngine />
            {children}
        </>
    );
};


