import { useState, useRef, useMemo, useCallback, useEffect, memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import { toast } from 'sonner';
import { useMutation } from '@tanstack/react-query';
import { Activity, Bug, Lightbulb, MessageSquare, Loader2, Send } from 'lucide-react';
import '@/lib/zodConfig';
import { z } from 'zod/mini';
import { apiFetch } from '@/lib/apiClient';

import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { ToggleSection } from '@/components/SettingsControls';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Field, FieldLabel, FieldError } from '@/components/ui/field';

import { useUiStore } from '@/state/uiStore';
import { feedbackPayloadObject, type FeedbackPayload } from '@shared/feedback';
import { FEEDBACK_LIMITS } from '@shared/feedbackLimits';
import { getDiagnosticSnapshot } from '@/hooks/features/useDiagnosticData';
import { TURNSTILE_SITE_KEY } from '@/config/data';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { PrivacyNote } from './PrivacyNote';
import { Tabs, OptionsList, OptionsItem } from '@/components/ui/tabs';
import { CodeBlock, CodeBlockContent } from '@/components/ui/code-block';

const baseFormSchema = z.omit(feedbackPayloadObject(), { diagnostics: true, turnstileToken: true });
type FormValues = z.infer<typeof baseFormSchema>;

const EMPTY_FORM: FormValues = { type: 'other', message: '', email: '', includeDiagnostics: true };

const FIELD_LABEL = 'type-label text-muted-foreground px-0.5';

export const FeedbackModal = memo(() => {
    const { t } = useTranslation();
    const isOpen = useUiStore(s => s.isFeedbackOpen);
    const draft = useUiStore(s => s.feedbackDraft);
    const { setIsFeedbackOpen, finishFeedback } = useUiStore(s => s.actions);
    const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
    /** Sending was tried before the check passed; says so under it until it does. */
    const [isCheckMissing, setIsCheckMissing] = useState(false);
    const turnstileRef = useRef<TurnstileInstance>(null);

    const formSchema = useMemo(() => z.extend(baseFormSchema, {
        message: z.string().check(
            z.minLength(FEEDBACK_LIMITS.MESSAGE_MIN_CHARS, t('feedback.validation.messageTooShort', { count: FEEDBACK_LIMITS.MESSAGE_MIN_CHARS })),
            z.maxLength(FEEDBACK_LIMITS.MESSAGE_MAX_CHARS, t('feedback.validation.messageTooLong', { count: FEEDBACK_LIMITS.MESSAGE_MAX_CHARS })),
        ),
        email: z.optional(z.union([z.email(t('feedback.validation.invalidEmail')).check(z.maxLength(FEEDBACK_LIMITS.EMAIL_MAX_CHARS, t('feedback.validation.invalidEmail'))), z.literal('')])),
    }), [t]);

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: EMPTY_FORM,
        mode: 'onChange'
    });

    // Leaving a draft (the menu opens the form) empties it; closing keeps it, with what was typed.
    const drafted = useRef(false);
    useEffect(() => {
        if (draft) form.reset({ ...EMPTY_FORM, ...draft });
        else if (drafted.current) form.reset(EMPTY_FORM);
        drafted.current = !!draft;
    }, [draft, form]);

    const diagnosticSnapshot = useMemo(() => {
        return isOpen ? getDiagnosticSnapshot() : undefined;
    }, [isOpen]);

    const submitMutation = useMutation({
        mutationFn: (payload: FeedbackPayload) =>
            apiFetch<{ success: boolean }>('/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        onSuccess: () => {
            toast.success(t('feedback.success'));
            form.reset(EMPTY_FORM);
            setTurnstileToken(null);
            if (turnstileRef.current) {
                turnstileRef.current.reset();
            }
            finishFeedback();
        },
        onError: () => {
            toast.error(t('feedback.error'));
            if (turnstileRef.current) {
                turnstileRef.current.reset();
            }
            setTurnstileToken(null);
        }
    });

    const onSubmit = (data: FormValues) => {
        if (!turnstileToken) {
            setIsCheckMissing(true);
            return;
        }

        const payload: FeedbackPayload = {
            ...data,
            turnstileToken,
            diagnostics: data.includeDiagnostics ? diagnosticSnapshot : undefined,
        };

        submitMutation.mutate(payload);
    };

    const onClose = useCallback(() => {
        setIsFeedbackOpen(false);
    }, [setIsFeedbackOpen]);

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent phoneLayout="page" size="lg" data-testid="feedback-modal-content">
                <DialogHeader inset>
                    <DialogTitle>{t('feedback.title')}</DialogTitle>
                    <DialogDescription className="type-meta text-muted-foreground">
                        {t('feedback.description')}
                    </DialogDescription>
                </DialogHeader>

                <ScrollArea className="flex-1 min-h-0 px-(--panel-gutter)">
                    <form id="feedback-form" onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5 pt-2 pb-4">
                        
                        <Controller
                            control={form.control}
                            name="type"
                            render={({ field, fieldState }) => (
                                <Field className="gap-2">
                                    <FieldLabel className={FIELD_LABEL}>
                                        {t('feedback.type')}
                                    </FieldLabel>
                                    <Tabs value={field.value} onValueChange={field.onChange}>
                                        <OptionsList aria-label={t('feedback.type')}>
                                            <OptionsItem value="bug"><Bug size={15} strokeWidth={1.75} />{t('feedback.typeBug')}</OptionsItem>
                                            <OptionsItem value="feature_request"><Lightbulb size={15} strokeWidth={1.75} />{t('feedback.typeFeature')}</OptionsItem>
                                            <OptionsItem value="other"><MessageSquare size={15} strokeWidth={1.75} />{t('feedback.typeOther')}</OptionsItem>
                                        </OptionsList>
                                    </Tabs>
                                    <FieldError className="type-meta" errors={[fieldState.error]} />
                                </Field>
                            )}
                        />

                        <Controller
                            control={form.control}
                            name="message"
                            render={({ field, fieldState }) => (
                                <Field className="gap-2">
                                    <FieldLabel htmlFor="feedback-message" className={FIELD_LABEL}>
                                        {t('feedback.message')} *
                                    </FieldLabel>
                                    <Textarea
                                        id="feedback-message"
                                        aria-invalid={fieldState.invalid}
                                        placeholder={t('feedback.messagePlaceholder')}
                                        className="min-h-28 resize-none"
                                        {...field}
                                    />
                                    <FieldError className="type-meta" errors={[fieldState.error]} />
                                </Field>
                            )}
                        />

                        <Controller
                            control={form.control}
                            name="email"
                            render={({ field, fieldState }) => (
                                <Field className="gap-2">
                                    <FieldLabel htmlFor="feedback-email" className={FIELD_LABEL}>
                                        {t('feedback.email')}
                                    </FieldLabel>
                                    <Input
                                        id="feedback-email"
                                        aria-invalid={fieldState.invalid}
                                        type="email"
                                        placeholder={t('feedback.emailPlaceholder')}
                                        {...field} 
                                        value={field.value || ''}
                                    />
                                    <FieldError className="type-meta" errors={[fieldState.error]} />
                                </Field>
                            )}
                        />

                        <Controller
                            control={form.control}
                            name="includeDiagnostics"
                            render={({ field }) => (
                                <Field className="gap-0">
                                    <Card size="none">
                                        <ToggleSection
                                            title={t('feedback.diagnostics')}
                                            description={t('feedback.diagnosticsDesc')}
                                            icon={Activity}
                                            isChecked={field.value}
                                            onToggle={field.onChange}
                                        >
                                            {diagnosticSnapshot && (
                                                <div className="p-3.5">
                                                    <CodeBlock>
                                                        <CodeBlockContent className="max-h-48">
                                                            {JSON.stringify(diagnosticSnapshot, null, 2)}
                                                        </CodeBlockContent>
                                                    </CodeBlock>
                                                </div>
                                            )}
                                        </ToggleSection>
                                    </Card>
                                </Field>
                            )}
                        />

                        {TURNSTILE_SITE_KEY ? (
                            <div className="mt-1 flex flex-col items-center gap-2">
                                <Turnstile
                                    ref={turnstileRef}
                                    siteKey={TURNSTILE_SITE_KEY}
                                    onSuccess={(token) => { setTurnstileToken(token); setIsCheckMissing(false); }}
                                    onExpire={() => setTurnstileToken(null)}
                                    onError={() => setTurnstileToken(null)}
                                    options={{
                                        theme: 'auto'
                                    }}
                                />
                                {isCheckMissing && <FieldError className="type-meta">{t('feedback.errorTurnstile')}</FieldError>}
                            </div>
                        ) : (
                            <Alert variant="warning">
                                <AlertDescription className="type-note">{t('feedback.unavailable')}</AlertDescription>
                            </Alert>
                        )}

                        <PrivacyNote />
                    </form>
                </ScrollArea>
                
                <div className="flex shrink-0 px-(--panel-gutter) pt-2 pb-4">
                    <Button
                        type="submit"
                        form="feedback-form"
                        size="lg"
                        disabled={!TURNSTILE_SITE_KEY || submitMutation.isPending}
                        className="w-full"
                    >
                        {submitMutation.isPending ? (
                            <Loader2 className="size-4 animate-spin" />
                        ) : (
                            <Send className="size-4" />
                        )}
                        {t('feedback.submit')}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
});

FeedbackModal.displayName = 'FeedbackModal';
