import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { usePreferencesStore } from '@/state/preferencesStore';

/** Clears the search history, confirming it with an undo. */
export const useClearHistory = () => {
    const { t } = useTranslation();
    const { clearHistory, restoreHistory } = usePreferencesStore(s => s.actions);

    return () => {
        const cleared = usePreferencesStore.getState().searchHistory;
        clearHistory();
        toast.success(t('settings.clearHistory.success'), {
            action: { label: t('favorites.undo'), onClick: () => restoreHistory(cleared) },
        });
    };
};
