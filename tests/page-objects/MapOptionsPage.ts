import { BasePage } from './BasePage';
import { Locator } from '@playwright/test';

/** What the map shows: a panel beside the map on a desktop, a card in the sheet on a phone. */
export class MapOptionsPage extends BasePage {
    readonly container: Locator = this.page.getByTestId('map-options-content');

    readonly vehiclesTile: Locator = this.page.getByTestId('layer-vehicles');
    readonly stopsTile: Locator = this.page.getByTestId('layer-stops');
    readonly stopNamesTile: Locator = this.page.getByTestId('layer-stop-names');
    readonly platformsTile: Locator = this.page.getByTestId('layer-platforms');
    readonly interiorsTile: Locator = this.page.getByTestId('layer-interiors');
    readonly resetButton: Locator = this.page.getByTestId('map-options-reset');

    readonly closeButton: Locator = this.container.getByRole('button', { name: 'Close' });
}
