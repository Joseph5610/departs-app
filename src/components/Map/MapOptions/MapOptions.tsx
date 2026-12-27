import type React from 'react';
import { useTranslation } from 'react-i18next';
import { Bus, Construction, DoorOpen, Map as MapIcon, MapPin, Ticket, TrainTrack, Type, Waypoints } from 'lucide-react';
import { ChipStrip } from '@/components/ChipStrip';
import { FilterChip } from '@/components/FilterChip';
import { SectionHeading } from '@/components/SectionHeading';
import { routeTypeIcon } from '@/components/routeTypeIcons';
import { OptionsItem, OptionsList, Tabs } from '@/components/ui/tabs';
import { Toggle } from '@/components/ui/toggle';
import { DELAY_TIERS, ROUTE_TYPE_ORDER } from '@/config/transit';
import { toggled } from '@/lib/strings';
import { usePreferencesStore } from '@/state/preferencesStore';

interface LayerTileProps {
    label: string;
    icon: React.ElementType;
    isOn: boolean;
    onToggle: (on: boolean) => void;
    disabled?: boolean;
    /** Half the row instead of a third. */
    isWide?: boolean;
    testId: string;
}

/** One thing the map can show, lit while it does. */
const LayerTile = ({ label, icon: Icon, isOn, onToggle, disabled, isWide, testId }: LayerTileProps) => (
    <Toggle size="tile" pressed={isOn} onPressedChange={onToggle} disabled={disabled} className={isWide ? 'col-span-3' : 'col-span-2'} data-testid={testId}>
        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
        <span className="leading-tight">{label}</span>
    </Toggle>
);

interface FilterRowProps {
    title: string;
    options: readonly { id: string; label: string; icon?: React.ElementType; dotColor?: string; testId?: string }[];
    /** The picked options; none picked shows everything. */
    picked: string[];
    onChange: (picked: string[]) => void;
}

/** A filter of the map: "All" and a chip per option, each toggling on its own. */
const FilterRow = ({ title, options, picked, onChange }: FilterRowProps) => {
    const { t } = useTranslation();
    return (
        <section className="flex flex-col gap-2" aria-label={title}>
            <SectionHeading>{title}</SectionHeading>
            <ChipStrip bleed wrapsOnDesktop>
                <FilterChip label={t('common.all')} isActive={picked.length === 0} onClick={() => onChange([])} />
                {options.map(({ id, ...option }) => (
                    <FilterChip key={id} {...option} isActive={picked.includes(id)} onClick={() => onChange(toggled(picked, id))} />
                ))}
            </ChipStrip>
        </section>
    );
};

/** What the map shows, the same choices in every region: the body of the desktop's map panel and of the phone's map card. */
export const MapOptions = () => {
    const { t } = useTranslation();

    const showVehicles = usePreferencesStore(s => s.showVehicles);
    const showStops = usePreferencesStore(s => s.showStops);
    const routeTypeFilter = usePreferencesStore(s => s.routeTypeFilter);
    const stopTypeFilter = usePreferencesStore(s => s.stopTypeFilter);
    const showStopLabels = usePreferencesStore(s => s.showStopLabels);
    const showPointsOfSale = usePreferencesStore(s => s.showPointsOfSale);
    const showAlertsOnMap = usePreferencesStore(s => s.showAlertsOnMap);
    const showNetworkLines = usePreferencesStore(s => s.showNetworkLines);
    const showPlatforms = usePreferencesStore(s => s.showPlatforms);
    const showInteriors = usePreferencesStore(s => s.showInteriors);
    const mapBaseStyle = usePreferencesStore(s => s.mapBaseStyle);
    const colorVehiclesByDelay = usePreferencesStore(s => s.colorVehiclesByDelay);
    const delayFilter = usePreferencesStore(s => s.delayFilter);
    const actions = usePreferencesStore(s => s.actions);

    const typeOptions = (kind: 'vehicle' | 'stop') =>
        ROUTE_TYPE_ORDER.map(type => ({ id: type, icon: routeTypeIcon(type), label: t(`settings.vehicleTypes.${type}`), testId: `${kind}-type-${type}` }));

    return (
        <div className="flex flex-col gap-4 pb-6">
            <section className="flex flex-col gap-2" aria-label={t('mapOptions.display')}>
                <SectionHeading>{t('mapOptions.display')}</SectionHeading>
                <div className="grid grid-cols-6 gap-2">
                    <LayerTile label={t('mapOptions.layers.vehicles')} icon={Bus} isOn={showVehicles} onToggle={actions.setShowVehicles} testId="layer-vehicles" />
                    <LayerTile label={t('mapOptions.layers.stops')} icon={MapPin} isOn={showStops} onToggle={actions.setShowStops} testId="layer-stops" />
                    <LayerTile label={t('mapOptions.layers.lines')} icon={Waypoints} isOn={showNetworkLines} onToggle={actions.setShowNetworkLines} testId="layer-lines" />
                    <LayerTile isWide label={t('mapOptions.layers.stopNames')} icon={Type} isOn={showStops && showStopLabels} onToggle={actions.setShowStopLabels} disabled={!showStops} testId="layer-stop-names" />
                    <LayerTile isWide label={t('mapOptions.layers.mapLabels')} icon={MapIcon} isOn={mapBaseStyle === 'labels'} onToggle={on => actions.setMapBaseStyle(on ? 'labels' : 'nolabels')} testId="layer-map-labels" />
                    <LayerTile isWide label={t('mapOptions.layers.platforms')} icon={TrainTrack} isOn={showPlatforms} onToggle={actions.setShowPlatforms} testId="layer-platforms" />
                    <LayerTile isWide label={t('mapOptions.layers.interiors')} icon={DoorOpen} isOn={showInteriors} onToggle={actions.setShowInteriors} testId="layer-interiors" />
                    <LayerTile isWide label={t('mapOptions.layers.alerts')} icon={Construction} isOn={showAlertsOnMap} onToggle={actions.setShowAlertsOnMap} testId="layer-alerts" />
                    <LayerTile isWide label={t('mapOptions.layers.pointsOfSale')} icon={Ticket} isOn={showPointsOfSale} onToggle={actions.setShowPointsOfSale} testId="layer-points-of-sale" />
                </div>
            </section>

            {showVehicles && (
                <>
                    <FilterRow title={t('mapOptions.vehicleTypes')} options={typeOptions('vehicle')} picked={routeTypeFilter} onChange={actions.setRouteTypeFilter} />
                    <FilterRow
                        title={t('mapOptions.delay')}
                        options={DELAY_TIERS.map(({ key, color }) => ({ id: key, label: t(`mapOptions.delayTiers.${key}`), dotColor: color }))}
                        picked={delayFilter}
                        onChange={actions.setDelayFilter}
                    />
                    <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 type-row text-foreground">{t('mapOptions.colourBy.title')}</span>
                        <Tabs value={colorVehiclesByDelay ? 'delay' : 'line'} className="shrink-0" onValueChange={(by: string) => actions.setColorVehiclesByDelay(by === 'delay')}>
                            <OptionsList size="sm" aria-label={t('mapOptions.colourBy.title')}>
                                <OptionsItem value="line">{t('mapOptions.colourBy.line')}</OptionsItem>
                                <OptionsItem value="delay">{t('mapOptions.colourBy.delay')}</OptionsItem>
                            </OptionsList>
                        </Tabs>
                    </div>
                </>
            )}
            {showStops && (
                <FilterRow title={t('mapOptions.stopTypes')} options={typeOptions('stop')} picked={stopTypeFilter} onChange={actions.setStopTypeFilter} />
            )}
        </div>
    );
};
