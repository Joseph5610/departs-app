import { describe, expect, it } from 'vitest';
import { feedbackPayloadSchema, storedFeedbackSchema } from './feedback';
import { crashTexts, FEEDBACK_LIMITS } from './feedbackLimits';

const report = (over: object = {}) => ({ type: 'bug', message: 'The board froze.', includeDiagnostics: false, turnstileToken: 'token', ...over });
const diagnostics = (over: object = {}) => ({ url: 'https://departs.app/', userAgent: 'UA', appVersion: '1.0.0', ...over });
const accepts = (over: object) => feedbackPayloadSchema.safeParse(report(over)).success;

describe('feedback size limits', () => {
    it('leaves an ordinary report as it was sent', () => {
        const sent = report({ email: 'a@b.cz', diagnostics: diagnostics({ activeLayers: ['22'], crashInfo: { errorName: 'E', errorMessage: 'm', errorStack: 's' } }) });
        expect(feedbackPayloadSchema.parse(sent)).toEqual(sent);
    });

    it('refuses an over-long message, email or token', () => {
        expect(accepts({ message: 'x'.repeat(FEEDBACK_LIMITS.MESSAGE_MAX_CHARS + 1) })).toBe(false);
        expect(accepts({ email: `a@${'b.'.repeat(FEEDBACK_LIMITS.EMAIL_MAX_CHARS / 2)}cz` })).toBe(false);
        expect(accepts({ turnstileToken: 'x'.repeat(FEEDBACK_LIMITS.TURNSTILE_TOKEN_MAX_CHARS + 1) })).toBe(false);
    });

    it('cuts over-long diagnostics instead of refusing the report', () => {
        const long = 'x'.repeat(50_000);
        const parsed = feedbackPayloadSchema.parse(report({
            diagnostics: diagnostics({
                userAgent: long,
                activeLayers: Array.from({ length: 1000 }, () => long),
                crashInfo: { errorName: long, errorMessage: long, errorStack: long, componentStack: long },
            }),
        })).diagnostics;
        expect(parsed?.userAgent).toHaveLength(FEEDBACK_LIMITS.DIAGNOSTIC_MAX_CHARS);
        expect(parsed?.activeLayers).toHaveLength(FEEDBACK_LIMITS.DIAGNOSTIC_LIST_MAX_ITEMS);
        expect(parsed?.activeLayers?.[0]).toHaveLength(FEEDBACK_LIMITS.DIAGNOSTIC_MAX_CHARS);
        expect(parsed?.crashInfo?.errorMessage).toHaveLength(FEEDBACK_LIMITS.DIAGNOSTIC_MAX_CHARS);
        expect(parsed?.crashInfo?.errorStack).toHaveLength(FEEDBACK_LIMITS.STACK_MAX_CHARS);
        expect(parsed?.crashInfo?.componentStack).toHaveLength(FEEDBACK_LIMITS.STACK_MAX_CHARS);
    });

    it('takes a crash whose texts are all over the limits', () => {
        const error = Object.assign(new Error('x'.repeat(50_000)), { stack: 's'.repeat(50_000) });
        const { message, crashInfo } = crashTexts(error, 'c'.repeat(50_000));
        const sent = report({ type: 'crash', message, diagnostics: diagnostics({ crashInfo }) });
        expect(feedbackPayloadSchema.parse(sent)).toEqual(sent);
        expect(crashInfo.errorStack).toHaveLength(FEEDBACK_LIMITS.STACK_MAX_CHARS);
        expect(crashInfo.componentStack).toHaveLength(FEEDBACK_LIMITS.STACK_MAX_CHARS);
    });

    it('lists a report stored before the limits, whole', () => {
        const long = 'x'.repeat(50_000);
        const { turnstileToken: _, ...sent } = report({
            email: `a@${'b.'.repeat(150)}cz`,
            diagnostics: diagnostics({ userAgent: long, activeLayers: Array.from({ length: 100 }, () => 'A'), crashInfo: { errorName: 'E', errorMessage: long, errorStack: long } }),
        });
        const stored = { ...sent, id: 'id', timestamp: '2026-01-01T00:00:00Z' };
        expect(storedFeedbackSchema.parse(stored)).toEqual(stored);
    });
});
