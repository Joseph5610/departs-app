import { useEffect } from 'react';
import { useMapMetadataStore } from '@/state/mapMetadataStore';
import { useNetworkCoverage } from '@/hooks/data/useNetworkCoverage';
import { redrawStopBadges } from '@/lib/map/stopBadges';

/** Redraws the stop badges whenever a network's coverage file, and with it its mode colours, loads or changes. */
export function useStopBadgeColors(): void {
    const coverage = useNetworkCoverage();
    const mapLoaded = useMapMetadataStore(s => s.mapLoaded);
    const mapRef = useMapMetadataStore(s => s.mapRef);
    useEffect(() => {
        const map = mapLoaded ? mapRef.current?.getMap() : undefined;
        if (map) redrawStopBadges(map);
    }, [coverage, mapLoaded, mapRef]);
}
