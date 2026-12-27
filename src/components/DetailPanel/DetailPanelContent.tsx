import { memo, useEffect, useRef } from 'react';
import { VehicleDetail } from './VehicleDetail/VehicleDetail';
import { useSelectionStore } from '@/state/selectionStore';
import { useVehicleDetail } from '@/hooks/data/useVehicleDetail';
import { useRouteParams } from '@/hooks/useRouteParams';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { useSelectedStop } from '@/hooks/derived/useSelectedStop';
import { useSelectedVehicle } from '@/hooks/derived/useSelectedVehicle';
import { useRememberTwin } from '@/hooks/features/useRememberTwin';
import { DepartureBoard } from './DepartureBoard/DepartureBoard';
import { closeDetail, navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { usePreferencesStore } from '@/state/preferencesStore';


import { PointOfSaleDetail } from './PointOfSaleDetail';
import { useSelectedPos } from '@/hooks/derived/useSelectedPos';

/**
 * DetailPanelContent
 *
 * Orchestrator for the content area of the DetailPanel.
 * Switches between VehicleDetail, DepartureBoard, and PointOfSaleDetail based on selection.
 */
export const DetailPanelContent = memo(() => {
    const isFollowing = useSelectionStore(s => s.isFollowing);
    const setIsFollowing = useSelectionStore(s => s.actions.setIsFollowing);
    const resetStopSelection = useSelectionStore(s => s.actions.resetStopSelection);
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const openedCity = useOpenedCity();
    const { tripId, stopId } = useRouteParams();

    const selectedStop = useSelectedStop();
    const selectedVehicle = useSelectedVehicle();
    useRememberTwin(selectedVehicle);

    const selectedPos = useSelectedPos();

    const { 
        data: vehicleDetail, 
        isFetching: loadingDetail,
        isError: isVehicleError,
        error: vehicleError,
        refetch: refetchVehicle
    } = useVehicleDetail();

    const leave = () => closeDetail(paths.city(selectedCity));

    const showDepartureBoard = selectedStop && !selectedVehicle;

    useEffect(() => {
        if (tripId) {
            setIsFollowing(true);
        } else {
            setIsFollowing(false);
        }
    }, [tripId, setIsFollowing]);

    const filterResetForStop = useRef<string | null | undefined>(undefined);
    useEffect(() => {
        if (filterResetForStop.current === stopId) return;
        filterResetForStop.current = stopId;
        resetStopSelection();
    }, [stopId, resetStopSelection]);

    return (
        <div className="flex flex-col gap-0 pt-0">
            {selectedPos ? (
                <PointOfSaleDetail pos={selectedPos} />
            ) : (
                <>
                    <VehicleDetail
                        selectedVehicle={selectedVehicle}
                        vehicleDetail={vehicleDetail || null}
                        loadingDetail={loadingDetail}
                        isError={isVehicleError}
                        error={vehicleError}
                        onRetry={refetchVehicle}
                        onLeave={leave}
                        isFollowing={isFollowing}
                        onToggleFollow={() => setIsFollowing(!isFollowing)}
                    />

                    {showDepartureBoard && (
                        <DepartureBoard
                            key={selectedStop.id}
                            selectedStop={selectedStop}
                            onLeave={leave}
                            onDepartureClick={(tripId, vehicleId, departure) => {
                                navigate(paths.trip(departure?.city ?? openedCity, tripId, vehicleId));
                            }}
                        />
                    )}
                </>
            )}
        </div>
    );
});

DetailPanelContent.displayName = 'DetailPanelContent';
