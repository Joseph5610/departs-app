import { useDataBuild } from '@/hooks/data/useDataBuild';
import { usePreferencesStore } from '@/state/preferencesStore';

/** Keeps asking for the selected city's published build, so its files are replaced (`refreshReplacedBuilds`) while the app is open. Mount exactly once (MapController). */
export const useDataBuildWatch = () => {
    useDataBuild(usePreferencesStore(s => s.selectedCity));
};
