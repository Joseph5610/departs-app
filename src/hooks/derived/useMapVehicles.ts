import { useVehicles } from '@/hooks/data/useVehicles';
import { useOverlayVehicles } from '@/hooks/data/useOverlayNetworks';
import { withNeighbourVehicles } from '@/domain/vehicles';
import { memoizeLast } from '@/lib/memoize';

const joined = memoizeLast(withNeighbourVehicles);

/** The vehicles the map shows: the selected region's in view and its neighbours', one both report drawn once. */
export const useMapVehicles = () => joined(useVehicles().vehicles, useOverlayVehicles());
