import { test, expect } from '../fixtures/test';
import { MapPage } from '../page-objects/MapPage';
import { FeedbackPage } from '../page-objects/FeedbackPage';

test.describe('Feedback form', () => {
    test('rejects a short message and a bad email, then sends a valid report', async ({ page }) => {
        const mapPage = new MapPage(page);
        const feedback = new FeedbackPage(page);
        await feedback.stubTurnstile();

        let sent: Record<string, unknown> | null = null;
        await page.route('**/api/feedback', async route => {
            sent = route.request().postDataJSON() as Record<string, unknown>;
            await route.fulfill({ json: { success: true } });
        });

        await mapPage.goto();
        await expect(mapPage.mapControls).toBeVisible({ timeout: 15000 });
        await feedback.open();
        await expect(feedback.container).toBeVisible();

        await feedback.message.fill('ab');
        await feedback.email.fill('not-an-email');
        await expect(feedback.container.getByText('at least 5 characters')).toBeVisible();
        await expect(feedback.container.getByText('valid email')).toBeVisible();

        await feedback.message.fill('The departure board froze.');
        await feedback.email.fill('');
        await feedback.submit.click();

        await expect(feedback.getToast('Thank you')).toBeVisible();
        await expect(feedback.container).toHaveCount(0);
        expect(sent).toMatchObject({
            type: 'other',
            message: 'The departure board froze.',
            email: '',
            includeDiagnostics: true,
            turnstileToken: 'e2e-turnstile-token',
            diagnostics: { url: expect.any(String) },
        });
    });
});
