import { useMemo } from 'react';
import type { CityFacts } from '@shared/cities';
import { isCityVisible, lineRulesOf } from '@/domain/cities';
import { CITY_LIST, FALLBACK_CITY_CONFIG, FRONTEND_CITIES_CONFIG, type CityConfig, type LineRules } from '@/config/cities';
import { usePreferencesStore } from '@/state/preferencesStore';
import { memoizeLast } from '@/lib/memoize';

/** Config for one city (the selected city by default). */
export function useCityConfig(slug?: string): CityConfig {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    return FRONTEND_CITIES_CONFIG[slug ?? selectedCity] ?? FALLBACK_CITY_CONFIG;
}

/** A city's line conventions (the selected city's by default), with the generic defaults for anything it doesn't define. */
export function useLineRules(city?: string): LineRules {
    const lineRules = useCityConfig(city).lineRules;
    return useMemo(() => lineRulesOf(lineRules), [lineRules]);
}

/** The cities a user may pick: the hidden ones only on a device that unlocked them with `?beta=<slug>`. */
export function useVisibleCities(): CityFacts[] {
    return visibleCitiesOf(usePreferencesStore(s => s.unlockedCities));
}

// One list for every caller, so memos shared across components keyed on it hold.
const visibleCitiesOf = memoizeLast((unlockedCities: readonly string[]): CityFacts[] => CITY_LIST.filter(city => isCityVisible(city, unlockedCities)));
