import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useClearHistory } from '@/hooks/features/useClearHistory';
import { cn } from '@/lib/cn';

/** Clears the recent searches from their heading, the same on the phone and the desktop. */
export const ClearHistoryButton = ({ className }: { className?: string }) => {
    const { t } = useTranslation();
    const clearHistory = useClearHistory();
    return (
        <Button variant="link" size="inline" className={cn("shrink-0", className)} onClick={clearHistory} aria-label={t('settings.clearHistory.button')} data-testid="search-clear-history">
            {t('search.clearRecent')}
        </Button>
    );
};
