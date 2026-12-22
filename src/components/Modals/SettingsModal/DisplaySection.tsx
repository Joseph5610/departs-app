import { useTranslation } from 'react-i18next';
import { useTheme } from 'next-themes';
import { Eye, EyeOff, MapPin, Type, Map as MapIcon, Palette, Ticket, Construction, Timer, Waypoints, Sun, Moon, SunMoon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemMedia } from '@/components/ui/item';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useCityConfig } from '@/hooks/data/useCities';
import { DELAY_TIERS, ROUTE_TYPE_ORDER } from '@/config/transit';
import { ROUTE_TYPE_ICONS, routeTypeIcon } from '@/components/routeTypeIcons';
import { RefreshIntervalPicker } from '@/components/RefreshIntervalPicker';
import { ChoiceFilter, RowDetails, RowText, ToggleSection } from '@/components/SettingsControls';
import { SectionHeading } from '@/components/SectionHeading';
import { Tabs, OptionsList, OptionsItem } from '@/components/ui/tabs';

const vehicleTypes = ROUTE_TYPE_ORDER.map(id => ({ id, icon: routeTypeIcon(id) }));

const THEMES = [{ id: 'light', icon: Sun }, { id: 'dark', icon: Moon }, { id: 'system', icon: SunMoon }] as const;

/** Stop types a city may offer as a stop filter, in display order. */
const STOP_FILTER_TYPES = ['metro', 'train'] as const;

/** Theme, refresh interval and the map's layer toggles and filters. */
export const DisplaySection = () => {
    const { t } = useTranslation();
    const { theme, setTheme } = useTheme();

    const showVehicles = usePreferencesStore(s => s.showVehicles);
    const showStops = usePreferencesStore(s => s.showStops);
    const routeTypeFilter = usePreferencesStore(s => s.routeTypeFilter);
    const stopTypeFilter = usePreferencesStore(s => s.stopTypeFilter);
    const showStopLabels = usePreferencesStore(s => s.showStopLabels);
    const showPointsOfSale = usePreferencesStore(s => s.showPointsOfSale);
    const showAlertsOnMap = usePreferencesStore(s => s.showAlertsOnMap);
    const showNetworkLines = usePreferencesStore(s => s.showNetworkLines);
    const mapBaseStyle = usePreferencesStore(s => s.mapBaseStyle);
    const colorVehiclesByDelay = usePreferencesStore(s => s.colorVehiclesByDelay);
    const delayFilter = usePreferencesStore(s => s.delayFilter);

    const {
        setShowVehicles,
        setShowStops,
        setShowPointsOfSale,
        setShowAlertsOnMap,
        setShowNetworkLines,
        setRouteTypeFilter,
        setStopTypeFilter,
        setShowStopLabels,
        setMapBaseStyle,
        setColorVehiclesByDelay,
        setDelayFilter,
    } = usePreferencesStore(s => s.actions);

    const cityConfig = useCityConfig();

    const allowedVehicles = cityConfig.filters?.vehicles || vehicleTypes.map(v => v.id);
    const allowedStops = cityConfig.filters?.stops || [];
    const isStopsFilterEnabled = allowedStops.length > 0;

    return (
        <>
            <section className="flex flex-col gap-2">
                <SectionHeading>{t('settings.theme.title')}</SectionHeading>
                <Tabs value={theme ?? 'system'} onValueChange={setTheme}>
                    <OptionsList aria-label={t('settings.theme.title')}>
                        {THEMES.map(({ id, icon: Icon }) => (
                            <OptionsItem key={id} value={id} data-testid={`theme-${id}`}><Icon size={15} strokeWidth={1.75} />{t(`settings.theme.${id}`)}</OptionsItem>
                        ))}
                    </OptionsList>
                </Tabs>
            </section>

            <section className="flex flex-col gap-2">
                <SectionHeading>{t('settings.sections.data')}</SectionHeading>
                <Card size="none">
                    <Item className="flex-wrap">
                        <ItemMedia variant="icon">
                            <Timer strokeWidth={1.75} />
                        </ItemMedia>
                        <RowText title={t('settings.refreshInterval.title')} description={t('settings.refreshInterval.description')} className="basis-36" />
                        <ItemActions className="ml-auto">
                            <RefreshIntervalPicker />
                        </ItemActions>
                    </Item>
                </Card>
            </section>

            <section className="flex flex-col gap-2">
                <SectionHeading>{t('settings.sections.display')}</SectionHeading>
                <div className="flex flex-col gap-5">
                    <Card size="none">
                        <ToggleSection
                            title={t('settings.liveVehicles.title')}
                            icon={showVehicles ? Eye : EyeOff}
                            isChecked={showVehicles}
                            onToggle={setShowVehicles}
                        >
                            <RowDetails>
                                <ChoiceFilter
                                    title={t('settings.liveVehicles.filterTitle')}
                                    options={vehicleTypes.filter(({ id }) => allowedVehicles.includes(id)).map(({ id, icon }) => ({ id, icon, label: t(`settings.vehicleTypes.${id}`), testId: `vehicle-type-${id}` }))}
                                    selected={routeTypeFilter}
                                    onChange={setRouteTypeFilter}
                                />
                                <ChoiceFilter
                                    title={t('settings.colorVehiclesByDelay.filterTitle')}
                                    options={DELAY_TIERS.map(({ key, color }) => ({ id: key, label: t(`settings.colorVehiclesByDelay.${key}`), dotColor: color }))}
                                    selected={delayFilter}
                                    onChange={setDelayFilter}
                                />
                            </RowDetails>
                        </ToggleSection>
                        <ToggleSection
                            title={t('settings.colorVehiclesByDelay.title')}
                            description={t('settings.colorVehiclesByDelay.description')}
                            icon={Palette}
                            isChecked={colorVehiclesByDelay}
                            onToggle={setColorVehiclesByDelay}
                        />
                    </Card>

                    <Card size="none">
                        <ToggleSection
                            title={t('settings.showStops.title')}
                            icon={MapPin}
                            isChecked={showStops}
                            onToggle={setShowStops}
                        >
                            <ToggleSection
                                title={t('settings.showStops.labels')}
                                icon={Type}
                                isChecked={showStopLabels}
                                onToggle={setShowStopLabels}
                            />
                            {isStopsFilterEnabled && (
                                <RowDetails>
                                    <ChoiceFilter
                                        title={t('settings.showStops.filterTitle')}
                                        options={STOP_FILTER_TYPES.filter(type => allowedStops.includes(type)).map(type => ({ id: type, icon: ROUTE_TYPE_ICONS[type], label: t(`settings.vehicleTypes.${type}`) }))}
                                        selected={stopTypeFilter}
                                        onChange={setStopTypeFilter}
                                    />
                                </RowDetails>
                            )}
                        </ToggleSection>
                    </Card>

                    <Card size="none">
                        {cityConfig.hasNetworkLines && (
                            <ToggleSection
                                title={t('settings.showNetworkLines.title')}
                                icon={Waypoints}
                                isChecked={showNetworkLines}
                                onToggle={setShowNetworkLines}
                            />
                        )}
                        {cityConfig.hasAlertLocations && (
                            <ToggleSection
                                title={t('settings.showAlertsOnMap.title')}
                                icon={Construction}
                                isChecked={showAlertsOnMap}
                                onToggle={setShowAlertsOnMap}
                            />
                        )}
                        {cityConfig.hasPointsOfSale && (
                            <ToggleSection
                                title={t('settings.showPointsOfSale.title')}
                                icon={Ticket}
                                isChecked={showPointsOfSale}
                                onToggle={setShowPointsOfSale}
                            />
                        )}
                        <ToggleSection
                            title={t('settings.mapStyle.title')}
                            description={t('settings.mapStyle.description')}
                            icon={MapIcon}
                            isChecked={mapBaseStyle === 'labels'}
                            onToggle={(c) => setMapBaseStyle(c ? 'labels' : 'nolabels')}
                        />
                    </Card>
                </div>
            </section>
        </>
    );
};
