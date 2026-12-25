import { TRIP_CONFIG } from '@/config/transit';
import { isTripEnded } from '@/domain/vehicles';
import { useCityConfig } from '@/hooks/data/useCities';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { useNowEvery } from '@/hooks/useNow';
import { liveStopSequence } from '@shared/rides';
import type { VehicleDetail } from '@/types';

/** Whether the open trip has reached its end; false without a trip. */
export const useTripEnded = (vehicle: VehicleDetail | null | undefined): boolean => {
    const { timezone } = useCityConfig(useOpenedCity());
    const now = useNowEvery(TRIP_CONFIG.ENDED_CHECK_MS);
    return !!vehicle && isTripEnded(vehicle.stop_times?.features ?? [], vehicle.delay, liveStopSequence(vehicle), now, timezone);
};
