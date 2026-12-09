import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Reorder } from 'framer-motion';
import { AlertTriangle, MapPin, Network, Star } from 'lucide-react';
import { usePreferencesStore } from '@/state/preferencesStore';
import { moveShown } from '@/domain/departures';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import { SortableFavorite } from '@/components/DetailPanel/FavoritesPanel/SortableFavorite';
import { DragHandleButton } from '@/components/DetailPanel/FavoritesPanel/DragHandleButton';
import type { HomeSectionId } from '@/types';

const SECTION_ICONS: Record<HomeSectionId, typeof Star> = {
    disruptions: AlertTriangle,
    favorites: Star,
    nearby: MapPin,
    network: Network,
};

/** Shows, hides and reorders the home sheet's sections, each a row with a switch and a drag handle. */
export const HomeSectionsEditor = () => {
    const { t } = useTranslation();
    const sections = usePreferencesStore(s => s.homeSections);
    const setSections = usePreferencesStore(s => s.actions.setHomeSections);
    const ids = useMemo(() => sections.map(section => section.id), [sections]);
    const titles: Record<HomeSectionId, string> = {
        disruptions: t('home.disruptions'),
        favorites: t('favorites.title'),
        nearby: t('home.nearby'),
        network: t('home.network'),
    };

    const reorder = (order: readonly HomeSectionId[]) => {
        const byId = new Map(sections.map(section => [section.id, section]));
        setSections(order.flatMap(id => byId.get(id) ?? []));
    };
    const setHidden = (id: HomeSectionId, isHidden: boolean) =>
        setSections(sections.map(section => (section.id === id ? { ...section, isHidden } : section)));

    return (
        <Card size="none" className="overflow-hidden" data-testid="home-sections-editor">
            <Reorder.Group as="div" axis="y" values={ids} onReorder={reorder}>
                {sections.map(section => {
                    const Icon = SECTION_ICONS[section.id];
                    return (
                        <SortableFavorite key={section.id} value={section.id} sortable onMove={(id, delta) => reorder(moveShown(ids, id, delta))}>
                            {(handle) => (
                                <Item data-testid={`home-section-row-${section.id}`}>
                                    <ItemMedia variant="icon"><Icon size={20} strokeWidth={1.75} /></ItemMedia>
                                    <ItemContent><ItemTitle className="type-row text-foreground">{titles[section.id]}</ItemTitle></ItemContent>
                                    <ItemActions>
                                        <Switch
                                            checked={!section.isHidden}
                                            onCheckedChange={(isShown) => setHidden(section.id, !isShown)}
                                            aria-label={t('home.showSection', { section: titles[section.id] })}
                                        />
                                        {handle && <DragHandleButton handle={handle} />}
                                    </ItemActions>
                                </Item>
                            )}
                        </SortableFavorite>
                    );
                })}
            </Reorder.Group>
        </Card>
    );
};
