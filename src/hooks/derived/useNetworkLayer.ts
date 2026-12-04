import { useNetworkLines } from '@/hooks/data/useNetworkLines';
import { usePreferencesStore } from '@/state/preferencesStore';
import { colorNetwork, type ColoredNetwork } from '@/domain/routes';
import { useModeColors } from '@/hooks/data/useNetworkCoverage';
import { memoizeLast } from '@/lib/memoize';

const colored = memoizeLast(colorNetwork);

/** The city's network as drawn: coloured by mode where a piece has no colour of its own; null when hidden or absent. */
export function useNetworkLayer(): ColoredNetwork | null {
    const network = useNetworkLines();
    const city = usePreferencesStore(s => s.selectedCity);
    const show = usePreferencesStore(s => s.showNetworkLines);
    const modeColors = useModeColors(city);
    return show && network ? colored(network, modeColors) : null;
}
