import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { usePreferencesStore } from '@/state/preferencesStore';
import { isSameFavoriteStop } from '@/domain/stops';
import type { FavoriteStop } from '@/types';

/** Unpins a stop under all its pins, with an undo that puts each pin back where it stood. */
export const useUnpinStop = () => {
    const { t } = useTranslation();
    const { removeFavoriteStops, restoreFavoriteStops } = usePreferencesStore(s => s.actions);

    return (pins: FavoriteStop[], stopName: string) => {
        const all = usePreferencesStore.getState().favoriteStops;
        const removed = all.flatMap((item, index) => (pins.some(pin => isSameFavoriteStop(item, pin)) ? [{ item, index }] : []));
        removeFavoriteStops(pins);
        toast.success(t('favorites.stopUnpinned', { stop: stopName }), {
            action: { label: t('favorites.undo'), onClick: () => restoreFavoriteStops(removed) },
        });
    };
};
