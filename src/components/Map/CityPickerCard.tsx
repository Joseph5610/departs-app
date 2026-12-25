import { useVisibleCities } from '@/hooks/data/useCities';
import { switchRegion } from '@/hooks/features/switchRegion';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useUiStore } from '@/state/uiStore';
import { CitySelectionList } from './CitySelectionList';
import type { CityFacts } from '@shared/cities';

/** The phone's city picker, shown as a card in the map sheet; picking a city switches to it and closes the card. */
export const CityPickerCard = () => {
    const cities = useVisibleCities();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const { setIsCityPickerOpen } = useUiStore(s => s.actions);

    const pick = (city: CityFacts) => {
        switchRegion(city.slug, 'overview');
        setIsCityPickerOpen(false);
    };

    return (
        <div className="pt-1">
            <CitySelectionList cities={cities} selectedCitySlug={selectedCity || ''} onSelect={pick} />
        </div>
    );
};
