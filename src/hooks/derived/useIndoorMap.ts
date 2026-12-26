import { useMemo } from 'react';
import type { FeatureCollection } from 'geojson';
import { useIndoorIndex } from '@/hooks/data/useIndoorIndex';
import { useIndoorPlan } from '@/hooks/data/useIndoorPlan';
import { useViewportStore } from '@/state/viewportStore';
import { shownIndoorLevel, toIndoorMap } from '@/domain/indoor';
import { memoizeLast } from '@/lib/memoize';
import { EMPTY_FEATURE_COLLECTION } from '@/lib/geojson';
import { INDOOR_MAP } from '@/config/map';

const NO_LEVELS: readonly number[] = [];

const mapOf = memoizeLast(toIndoorMap);

export interface IndoorMap {
    /** The station whose plan is shown; null without a plan on screen. */
    station: string | null;
    data: FeatureCollection;
    /** The station's floors, ascending. */
    levels: readonly number[];
    level: number;
}

/** The floor plan of the station in view (`useIndoorView` picks it), and the floor shown; nothing while zoomed out. */
export const useIndoorMap = (): IndoorMap => {
    const shown = useViewportStore(s => s.indoorStation);
    const picked = useViewportStore(s => (s.indoorStation === null ? undefined : s.indoorFloors[s.indoorStation]));
    const { data: index } = useIndoorIndex(shown !== null);
    const summary = shown === null ? undefined : index?.stations[shown];
    const station = summary ? shown : null;
    const { data: plan } = useIndoorPlan(station, summary?.v);

    const levels = summary?.levels ?? NO_LEVELS;
    const level = station ? shownIndoorLevel(levels, picked, INDOOR_MAP.DEFAULT_LEVEL) : INDOOR_MAP.DEFAULT_LEVEL;
    const data = station && plan ? mapOf(plan) : EMPTY_FEATURE_COLLECTION;
    return useMemo(() => ({ station, data, levels, level }), [station, data, levels, level]);
};
