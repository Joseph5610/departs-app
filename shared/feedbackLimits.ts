/** Ceilings on a report's texts. Kept free of zod: the crash screen reads them in the app's first bundle. */
export const FEEDBACK_LIMITS = {
    MESSAGE_MIN_CHARS: 5,
    MESSAGE_MAX_CHARS: 2000,
    EMAIL_MAX_CHARS: 254,
    TURNSTILE_TOKEN_MAX_CHARS: 2048,
    DIAGNOSTIC_MAX_CHARS: 500,
    STACK_MAX_CHARS: 10_000,
    DIAGNOSTIC_LIST_MAX_ITEMS: 50,
};

/** What a crash report says about the error, cut to the limits so its length never gets the report refused. */
export const crashTexts = (error: Error, componentStack?: string | null) => ({
    message: `${error.name}: ${error.message}`.slice(0, FEEDBACK_LIMITS.MESSAGE_MAX_CHARS),
    crashInfo: {
        errorName: error.name.slice(0, FEEDBACK_LIMITS.DIAGNOSTIC_MAX_CHARS),
        errorMessage: error.message.slice(0, FEEDBACK_LIMITS.DIAGNOSTIC_MAX_CHARS),
        errorStack: error.stack?.slice(0, FEEDBACK_LIMITS.STACK_MAX_CHARS),
        componentStack: componentStack?.slice(0, FEEDBACK_LIMITS.STACK_MAX_CHARS) || undefined,
    },
});
