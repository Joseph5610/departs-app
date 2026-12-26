import { BasePage } from './BasePage';
import { Locator } from '@playwright/test';

export class SettingsPage extends BasePage {
    readonly container: Locator = this.page.getByTestId('settings-modal-content');

    // Row, the label of its switch
    readonly disruptionPushRow: Locator = this.container.locator('label').filter({ hasText: /Disruptions on my lines|Mimořádnosti na mých linkách/i });
    
    // Close Button
    readonly closeButton: Locator = this.container.getByRole('button', { name: 'Close' });

    async changeLanguage(lang: 'en' | 'cs') {
        const langRegex = lang === 'en' ? /English|Angličtina/i : /Čeština|Czech/i;
        const btn = this.container.locator('button').filter({ hasText: langRegex });
        await btn.click();
    }

    async close() {
        await this.closeDialog(this.container);
    }
}
