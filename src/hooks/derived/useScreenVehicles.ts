import { useMapVehicles } from '@/hooks/derived/useMapVehicles';
import { useViewportStore } from '@/state/viewportStore';
import { filterVehiclesToView } from '@/domain/vehicles';
import { memoizeLast } from '@/lib/memoize';

const NO_TYPES: string[] = [];

const inView = memoizeLast(filterVehiclesToView);

/** The map's vehicles inside the visible view, for counting: `useMapVehicles` also holds those past its edges, and whole fleets zoomed out. */
export const useScreenVehicles = () => inView(useMapVehicles(), useViewportStore(s => s.viewBox), null, NO_TYPES) ?? null;
