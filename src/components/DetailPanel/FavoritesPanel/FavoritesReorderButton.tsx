import { useTranslation } from 'react-i18next';
import { useFavorites } from '@/hooks/derived/useFavorites';
import { useUiStore } from '@/state/uiStore';
import { PanelAction } from '@/components/PanelAction';

/** Starts and ends editing (removing and reordering), beside the panel's close button; hidden with nothing listed. */
export const FavoritesReorderButton = () => {
    const { t } = useTranslation();
    const { lines, stops, isLoading } = useFavorites();
    const isReordering = useUiStore(s => s.isReorderingFavorites);
    const setIsReordering = useUiStore(s => s.actions.setIsReorderingFavorites);

    if (lines.length === 0 && stops.length === 0) return null;

    return (
        <PanelAction onClick={() => setIsReordering(!isReordering)} disabled={isLoading} data-testid="favorites-reorder-toggle">
            {isReordering ? t('favorites.reorderDone') : t('favorites.edit')}
        </PanelAction>
    );
};
