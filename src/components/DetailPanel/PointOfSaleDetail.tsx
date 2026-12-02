import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRange, ClipboardPen, IdCard, Info, Printer, Receipt, Ticket } from 'lucide-react';
import type { PointOfSale } from '@/types';
import { cn } from '@/lib/cn';
import { PointOfSaleHero } from '@/components/DetailPanel/PointOfSaleHero';
import { FactRow } from '@/components/FactRow';
import { usePointOfSaleStatus } from '@/hooks/derived/usePointOfSaleStatus';
import { coversDay } from '@/domain/pointsOfSale';
import { weekdayShortNames } from '@/domain/time';
import { Card } from '@/components/ui/card';
import { Item, ItemMedia, ItemContent, ItemTitle } from '@/components/ui/item';
import { SectionHeading } from '@/components/SectionHeading';

interface PointOfSaleDetailProps {
    pos: PointOfSale;
}

const SERVICE_ICONS: Record<PointOfSale['services'][number], React.ElementType> = {
    card_application: ClipboardPen,
    card_issuance: IdCard,
    coupons: CalendarRange,
    paper_tickets: Ticket,
    penalties: Receipt,
    information: Info,
    tkt_prep: Printer,
};

/** One group of rows on the point-of-sale panel, with an optional heading above it. */
const PosSection = ({ title, children }: { title?: string; children: React.ReactNode }) => (
    <section className="flex flex-col gap-2">
        {title && <SectionHeading>{title}</SectionHeading>}
        <Card size="none" className="overflow-hidden gap-0">
            {children}
        </Card>
    </section>
);

/** A row of a section: a muted icon, then the text. */
const PosRow = ({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) => (
    <Item>
        <ItemMedia variant="icon">
            <Icon strokeWidth={1.5} />
        </ItemMedia>
        <ItemContent>
            <ItemTitle className="block type-row text-foreground whitespace-normal wrap-break-word">{children}</ItemTitle>
        </ItemContent>
    </Item>
);

function formatDayRange(from: number, to: number, days: string[]): string {
    if (from === to) return days[from] || '';
    return `${days[from]}–${days[to]}`;
}

export const PointOfSaleDetail = ({ pos }: PointOfSaleDetailProps) => {
    const { t, i18n } = useTranslation();
    const weekdayNames = useMemo(() => weekdayShortNames(i18n.resolvedLanguage), [i18n.resolvedLanguage]);
    const { today, status } = usePointOfSaleStatus(pos);

    return (
        <div className="flex flex-col gap-4 pb-4">
            <PointOfSaleHero pos={pos} status={status} />

            {pos.openingHours && pos.openingHours.length > 0 && (
                <PosSection title={t('pos.openingHours')}>
                    {pos.openingHours.map((oh) => {
                        const isToday = coversDay(oh, today);
                        return (
                            <FactRow
                                key={`${oh.from}-${oh.to}-${oh.hours}`}
                                label={<span className={cn(isToday && "text-foreground")}>{formatDayRange(oh.from, oh.to, weekdayNames)}</span>}
                                value={<span className={cn("text-right", !isToday && "font-normal text-muted-foreground")}>{oh.hours.replace(/,/g, ', ')}</span>}
                            />
                        );
                    })}
                </PosSection>
            )}

            {pos.services && pos.services.length > 0 && (
                <PosSection title={t('pos.servicesTitle')}>
                    {pos.services.map((srv) => (
                        <PosRow key={srv} icon={SERVICE_ICONS[srv]}>{t(`pos.services.${srv}`, srv)}</PosRow>
                    ))}
                </PosSection>
            )}
        </div>
    );
};
