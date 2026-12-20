import { BasePage } from './BasePage';
import { Locator } from '@playwright/test';

/** Stands in for Turnstile's script: a widget that passes at once, so the form gets a token without Cloudflare. */
const TURNSTILE_STUB = `
window.turnstile = {
    render: (_el, options) => { setTimeout(() => options.callback && options.callback('e2e-turnstile-token')); return 'e2e-widget'; },
    reset: () => {}, remove: () => {}, getResponse: () => 'e2e-turnstile-token', isExpired: () => false, execute: () => {},
};
const onload = new URL(document.currentScript.src).searchParams.get('onload');
if (onload && typeof window[onload] === 'function') window[onload]();
`;

export class FeedbackPage extends BasePage {
    readonly container: Locator = this.page.getByTestId('feedback-modal-content');
    readonly message: Locator = this.container.getByRole('textbox').first();
    readonly email: Locator = this.container.locator('input[type="email"]');
    readonly submit: Locator = this.container.getByRole('button', { name: 'Submit' });

    async stubTurnstile() {
        await this.page.route(/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/, route =>
            route.fulfill({ contentType: 'application/javascript', body: TURNSTILE_STUB }));
    }

    async open() {
        await this.page.getByTestId('map-settings-btn').click();
        await this.page.getByTestId('settings-modal-content').getByRole('button', { name: 'Send feedback' }).click();
    }
}
