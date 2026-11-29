import { describe, expect, it } from 'vitest';
import type { ITranslation } from '../../../_core/gtfsRtTypes';
import { createPidAlertsMapper } from './pidAlertsMapper';

const alertWithCause = (translation: ITranslation[]) => ({
    id: 'a1',
    alert: { headerText: { translation: [{ text: 'Výluka', language: 'cs' }] }, causeDetail: { translation } },
});

describe('PID alerts mapper', () => {
    it('reads causeDetail by language, whatever the order', () => {
        const [alert] = createPidAlertsMapper().mapAlerts([alertWithCause([{ text: 'Repair', language: 'en' }, { text: 'Oprava', language: 'cs' }])]);
        expect(alert?.causeDetail).toEqual({ cs: 'Oprava', en: 'Repair' });
    });

    it('takes the first text as Czech when none is labelled Czech', () => {
        const [alert] = createPidAlertsMapper().mapAlerts([alertWithCause([{ text: 'Oprava' }])]);
        expect(alert?.causeDetail).toEqual({ cs: 'Oprava' });
    });
});
