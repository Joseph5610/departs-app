import { isFields } from '../../_core/utils/fields';

/** An ArcGIS layer's features, read field by field; null when the answer has none (a failed query). */
export const layerFeatures = (body: unknown): unknown[] | null => (isFields(body) && Array.isArray(body.features) ? body.features : null);
