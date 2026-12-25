import { Layer } from 'react-map-gl/maplibre';
import { MAP_LAYER_SLOTS } from '@/config/mapLayers';

interface LayerSlotsProps {
    mapLoaded: boolean;
}

/**
 * Invisible layers that hold the map's drawing order. Each source adds its layers again after a style change whenever
 * it next renders, so an order kept only by JSX breaks; a layer placed before a slot stays under everything added later.
 */
export function LayerSlots({ mapLoaded }: LayerSlotsProps) {
    if (!mapLoaded) return null;
    return Object.values(MAP_LAYER_SLOTS).map(id => <Layer key={id} id={id} type="background" layout={{ visibility: 'none' }} />);
}
