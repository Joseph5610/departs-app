import { useMemo, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import '@/lib/zodConfig';
import { z } from 'zod/mini';

import { EXTERNAL_URLS, QUERY_TIMING_MS } from '@/config/data';
import { GEOCODING_CONFIG } from '@/config/search';
import { apiFetch } from '@/lib/apiClient';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { viewCentre } from '@/domain/cities';
import { useViewportStore } from '@/state/viewportStore';
import { queryKeys } from '@/lib/queryKeys';

export interface GeocodingResult {
    id: string;
    name: string;
    subtitle: string;
    coordinates: [number, number];
}

const buildPhotonUrl = (query: string, [lng, lat]: [number, number], lang: string | undefined): string => {
    // Photon supports only default, de, en and fr.
    const photonLang = lang?.startsWith('en') ? 'en' : 'default';

    const params = new URLSearchParams({
        q: query,
        limit: String(GEOCODING_CONFIG.RESULT_LIMIT),
        lang: photonLang,
        // About 1 km, so a small move of the map asks for nothing new.
        lon: lng.toFixed(2),
        lat: lat.toFixed(2),
    });
    for (const country of GEOCODING_CONFIG.COUNTRIES) params.append('countrycode', country);

    return `${EXTERNAL_URLS.GEOCODER_API}?${params.toString()}`;
};

const photonFeatureSchema = z.object({
    properties: z.object({
        osm_id: z.number(),
        osm_type: z.string(),
        name: z.optional(z.string()),
        street: z.optional(z.string()),
        housenumber: z.optional(z.string()),
        city: z.optional(z.string()),
        state: z.optional(z.string()),
        type: z.optional(z.string()),
    }),
    geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
});

const photonResponseSchema = z.object({ features: z.array(z.unknown()) });

const parsePhotonFeature = (feature: z.infer<typeof photonFeatureSchema>): GeocodingResult | null => {
    const p = feature.properties;
    
    let primaryName = p.name || '';
    const address = p.street && p.housenumber ? `${p.street} ${p.housenumber}` : (p.street || '');

    // If there's no POI name, or the name is just the street name, use the full address (with number) as the primary name
    if (!primaryName || primaryName === p.street) {
        primaryName = address || primaryName;
    }

    if (!primaryName) return null;

    const subtitleParts: string[] = [];
    // If the primary name is a POI (e.g. "Kavárna"), put the address in the subtitle
    if (primaryName !== address && address) {
        subtitleParts.push(address);
    }
    
    if (p.city) subtitleParts.push(p.city);
    else if (p.state) subtitleParts.push(p.state);

    return {
        id: `photon-${p.osm_type}-${p.osm_id}`,
        name: primaryName,
        subtitle: subtitleParts.join(', '),
        coordinates: feature.geometry.coordinates,
    };
};

/** Places seen in results or history, for resolving the selected place ID; bounded, oldest dropped first. */
const geocodingCache = new Map<string, GeocodingResult>();
const placeListeners = new Set<() => void>();

export const rememberPlace = (place: GeocodingResult) => {
    geocodingCache.delete(place.id);
    geocodingCache.set(place.id, place);
    if (geocodingCache.size > GEOCODING_CONFIG.CACHE_LIMIT) {
        const oldest = geocodingCache.keys().next().value;
        if (oldest !== undefined) geocodingCache.delete(oldest);
    }
    placeListeners.forEach(notify => notify());
};

const subscribeToPlaces = (listener: () => void) => {
    placeListeners.add(listener);
    return () => { placeListeners.delete(listener); };
};

/** The remembered place with this ID; re-renders when it is remembered or evicted. */
export const useRememberedPlace = (id: string | null): GeocodingResult | null =>
    useSyncExternalStore(subscribeToPlaces, () => (id ? geocodingCache.get(id) ?? null : null));

const NO_RESULTS: GeocodingResult[] = [];

/**
 * Queries the Photon geocoding API (powered by OSM) for address/POI results across `GEOCODING_CONFIG.COUNTRIES`.
 *
 * - Ranks those near the middle of the map (`fallbackCentre` before it has a view) first, not the user's location (the privacy policy says so).
 * - Fires once typing pauses, for queries of at least `GEOCODING_CONFIG.MIN_QUERY_LENGTH` characters.
 */
export const useGeocoding = (
    query: string,
    fallbackCentre: [number, number]
): GeocodingResult[] => {
    const { i18n } = useTranslation();
    const debouncedQuery = useDebouncedValue(query.trim(), GEOCODING_CONFIG.DEBOUNCE_MS);

    const url = useMemo(() => {
        if (debouncedQuery.length < GEOCODING_CONFIG.MIN_QUERY_LENGTH) return null;
        // The view is read, not subscribed to: panning with a place's name left in the box must not search again.
        const centre = viewCentre(useViewportStore.getState().viewBox) ?? fallbackCentre;
        return buildPhotonUrl(debouncedQuery, centre, i18n.resolvedLanguage);
    }, [debouncedQuery, fallbackCentre, i18n.resolvedLanguage]);

    const { data } = useQuery({
        queryKey: queryKeys.geocoding(url),
        queryFn: async ({ signal }) => {
            if (!url) return [];
            
            const json = photonResponseSchema.parse(await apiFetch<unknown>(url, { signal }));

            const seen = new Set<string>();
            const results: GeocodingResult[] = [];
            for (const raw of json.features) {
                const feature = photonFeatureSchema.safeParse(raw);
                const place = feature.success ? parsePhotonFeature(feature.data) : null;
                // OSM splits a street into several ways; they list as one place.
                const label = place && `${place.name}|${place.subtitle}`;
                if (!place || !label || seen.has(place.id) || seen.has(label)) continue;
                seen.add(place.id);
                seen.add(label);
                results.push(place);
                rememberPlace(place);
            }
            return results;
        },
        enabled: !!url,
        staleTime: QUERY_TIMING_MS.GEOCODING_STALE,
        retry: false, // Don't retry on geocoding errors to avoid spamming the API
    });

    // Clear at once when the query gets too short instead of waiting for the debounce.
    if (query.trim().length < GEOCODING_CONFIG.MIN_QUERY_LENGTH) {
        return NO_RESULTS;
    }

    return data ?? NO_RESULTS;
};
