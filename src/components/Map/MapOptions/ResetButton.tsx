import { useTranslation } from 'react-i18next';
import { PanelAction } from '@/components/PanelAction';
import { isMapCustomized, usePreferencesStore } from '@/state/preferencesStore';

/** Puts the map's layers and filters back to their defaults; shown while any differs. */
export const ResetButton = () => {
    const { t } = useTranslation();
    const isCustomized = usePreferencesStore(isMapCustomized);
    const { resetMapOptions } = usePreferencesStore(s => s.actions);
    if (!isCustomized) return null;
    return (
        <PanelAction onClick={resetMapOptions} data-testid="map-options-reset">
            {t('mapOptions.reset')}
        </PanelAction>
    );
};
