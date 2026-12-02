import { useMemo } from 'react';
import { useRouteParams } from '@/hooks/useRouteParams';
import { usePointsOfSale } from '@/hooks/data/usePointsOfSale';

/** The point of sale the URL opens, or null while none is open or the list is loading. */
export const useSelectedPos = () => {
    const { posId } = useRouteParams();
    const { data: posList } = usePointsOfSale();
    return useMemo(() => (posId ? posList?.find(pos => pos.id === posId) ?? null : null), [posId, posList]);
};
