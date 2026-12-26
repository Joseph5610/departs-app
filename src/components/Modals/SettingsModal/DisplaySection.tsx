import { useTranslation } from 'react-i18next';
import { useTheme } from 'next-themes';
import { Moon, Sun, SunMoon, Timer } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemMedia } from '@/components/ui/item';
import { RefreshIntervalPicker } from '@/components/RefreshIntervalPicker';
import { RowText } from '@/components/SettingsControls';
import { SectionHeading } from '@/components/SectionHeading';
import { Tabs, OptionsList, OptionsItem } from '@/components/ui/tabs';

const THEMES = [{ id: 'light', icon: Sun }, { id: 'dark', icon: Moon }, { id: 'system', icon: SunMoon }] as const;

/** Theme and refresh interval; what the map shows has its own panel (`MapOptions`). */
export const DisplaySection = () => {
    const { t } = useTranslation();
    const { theme, setTheme } = useTheme();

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
        </>
    );
};
